import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(
    (id) => {
      if (id in mocks) return mocks[id];
      if (id.startsWith('@/')) {
        const mapped = path.join('src', id.slice(2));
        if (fs.existsSync(path.join(ROOT, `${mapped}.ts`))) {
          return loadTsModule(`${mapped}.ts`, mocks);
        }
        if (fs.existsSync(path.join(ROOT, `${mapped}.js`))) {
          return require(path.join(ROOT, `${mapped}.js`));
        }
      }
      return require(id);
    },
    mod,
    mod.exports
  );
  return mod.exports;
}

const rateBuckets = new Map();
const privacyMocks = {
  '@/model/Discussion': {
    DISCUSSION_REPORT_REASONS: ['spam', 'harassment', 'misinformation', 'off_topic', 'pii_exposure', 'other'],
    MAX_REPORTS_PER_TARGET: 25,
  },
  '@/lib/rateLimit': {
    async checkSharedRateLimitWithMeta(key, maxRequests, windowMs) {
      const now = Date.now();
      const entry = rateBuckets.get(key);
      if (!entry || now > entry.resetAt) {
        rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: maxRequests - 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      }
      if (entry.count >= maxRequests) {
        return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      }
      entry.count += 1;
      return { allowed: true, remaining: maxRequests - entry.count, retryAfterSeconds: Math.ceil(windowMs / 1000) };
    },
    getRequestClientIp(req) {
      return req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-forwarded-for') || '127.0.0.1';
    },
  },
};

const {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  serializeDiscussionSummary,
  serializeDiscussionDetail,
  serializeDiscussionReply,
  serializeVoteResponse,
  parseJsonBodyWithLimit,
  validateDiscussionCreatePayload,
  validateDiscussionReplyPayload,
  enforceDiscussionRateLimit,
} = loadTsModule('src/lib/discussionPrivacy.ts', privacyMocks);

function assertNoSensitiveKeysRecursively(obj, forbidden = ['authorEmail', 'authorId', 'upvotes', 'downvotes']) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const item of obj) assertNoSensitiveKeysRecursively(item, forbidden);
    return;
  }
  for (const key of forbidden) {
    assert.equal(Object.prototype.hasOwnProperty.call(obj, key), false, `Must not expose ${key}`);
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      assertNoSensitiveKeysRecursively(val, forbidden);
    }
  }
}

const sampleThreadDoc = {
  _id: 'thread-1',
  title: 'Rotational Mechanics Question',
  content: 'How should students approach moment of inertia problems?',
  category: 'General',
  authorId: 'user-author-1',
  authorEmail: 'secret.author@example.com',
  authorName: 'Prof. Sharma',
  authorRole: 'teacher',
  upvotes: ['user-author-1', 'user-peer-2'],
  downvotes: ['user-other-3'],
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T10:05:00.000Z',
  replies: [
    {
      _id: 'reply-1',
      content: 'Start with parallel axis theorem.',
      authorId: 'user-peer-2',
      authorEmail: 'peer.email@example.com',
      authorName: 'Dr. Verma',
      authorRole: 'teacher',
      upvotes: ['user-author-1'],
      downvotes: [],
      createdAt: '2026-12-24T10:02:00.000Z',
    },
    {
      _id: 'reply-2',
      content: 'Thanks, also draw free body diagrams.',
      authorId: 'user-author-1',
      authorEmail: 'secret.author@example.com',
      authorName: 'Prof. Sharma',
      authorRole: 'teacher',
      upvotes: [],
      downvotes: ['user-peer-2'],
      createdAt: '2026-12-24T10:04:00.000Z',
    },
  ],
};

test('C1.1: Serializers strip authorEmail, authorId, upvotes[], downvotes[] across summary, detail, reply & vote responses', () => {
  const peerViewer = buildDiscussionViewer({ id: 'user-peer-2', role: 'teacher', email: 'peer.email@example.com' }, false);
  const summary = serializeDiscussionSummary(sampleThreadDoc, peerViewer);
  const detail = serializeDiscussionDetail(sampleThreadDoc, peerViewer);
  const replyOut = serializeDiscussionReply(sampleThreadDoc.replies[0], 'user-author-1', peerViewer, true);
  const voteOut = serializeVoteResponse(['user-author-1', 'user-peer-2'], ['user-other-3'], 'user-peer-2');

  for (const payload of [summary, detail, replyOut, voteOut]) {
    assertNoSensitiveKeysRecursively(payload, ['authorEmail', 'authorId', 'upvotes', 'downvotes', 'moderationTargetId']);
  }

  assert.equal(summary.upvoteCount, 2);
  assert.equal(summary.downvoteCount, 1);
  assert.equal(summary.userVote, 'upvote');
  assert.equal(summary.replyCount, 2);
  assert.equal(summary.isAuthor, false);
  assert.equal(summary.permissions.canEdit, false);
  assert.equal(summary.permissions.canDelete, false);
  assert.equal(summary.permissions.canModerate, false);
  assert.equal(summary.permissions.canReply, true);
  assert.equal(summary.permissions.canVote, true);

  assert.equal(detail.replies[0].isAuthor, true);
  assert.equal(detail.replies[0].isOp, false);
  assert.equal(detail.replies[0].permissions.canEdit, true);
  assert.equal(detail.replies[1].isAuthor, false);
  assert.equal(detail.replies[1].isOp, true);

  assert.deepEqual(voteOut, {
    message: 'Vote recorded',
    upvoteCount: 2,
    downvoteCount: 1,
    userVote: 'upvote',
  });
});

test('C1.1: Author and Admin permissions computed accurately on server', () => {
  const authorViewer = buildDiscussionViewer({ id: 'user-author-1', role: 'teacher' }, false);
  const authorDetail = serializeDiscussionDetail(sampleThreadDoc, authorViewer);
  assert.equal(authorDetail.isAuthor, true);
  assert.equal(authorDetail.permissions.canEdit, true);
  assert.equal(authorDetail.permissions.canDelete, true);
  assert.equal(authorDetail.permissions.canModerate, false);
  assert.equal('moderationTargetId' in authorDetail, false);

  const suspendedAuthor = buildDiscussionViewer({ id: 'user-author-1', role: 'teacher' }, true);
  const suspendedDetail = serializeDiscussionDetail(sampleThreadDoc, suspendedAuthor);
  assert.equal(suspendedDetail.permissions.canEdit, false);
  assert.equal(suspendedDetail.permissions.canReply, false);
  assert.equal(suspendedDetail.permissions.canVote, false);

  const adminViewer = buildDiscussionViewer({ id: 'admin-99', role: 'admin' }, false);
  const adminDetail = serializeDiscussionDetail(sampleThreadDoc, adminViewer);
  assert.equal(adminDetail.isAuthor, false);
  assert.equal(adminDetail.permissions.canDelete, true);
  assert.equal(adminDetail.permissions.canModerate, true);
  assert.equal(adminDetail.moderationTargetId, 'user-author-1');
  assertNoSensitiveKeysRecursively(adminDetail, ['authorEmail', 'authorId', 'upvotes', 'downvotes']);
});

test('C1.3: Payload size limits, field length bounds & rate limits reject invalid inputs', async () => {
  const tooBigReq = new Request('http://localhost/api/discussions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Valid Title', content: 'A'.repeat(DISCUSSION_LIMITS.MAX_CREATE_BODY_BYTES + 100), category: 'General' }),
  });
  const bigRes = await parseJsonBodyWithLimit(tooBigReq, DISCUSSION_LIMITS.MAX_CREATE_BODY_BYTES);
  assert.equal(bigRes.ok, false);
  assert.equal(bigRes.status, 413);

  const badJsonReq = new Request('http://localhost/api/discussions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  const badJson = await parseJsonBodyWithLimit(badJsonReq, DISCUSSION_LIMITS.MAX_CREATE_BODY_BYTES);
  assert.equal(badJson.ok, false);
  assert.equal(badJson.status, 400);

  const shortTitle = validateDiscussionCreatePayload({ title: 'Hi', content: 'Enough details', category: 'General' });
  assert.equal(shortTitle.ok, false);

  const longContent = validateDiscussionCreatePayload({
    title: 'Valid Topic Title',
    content: 'X'.repeat(DISCUSSION_LIMITS.MAX_CONTENT_LENGTH + 1),
    category: 'General',
  });
  assert.equal(longContent.ok, false);

  const longReply = validateDiscussionReplyPayload({ content: 'R'.repeat(DISCUSSION_LIMITS.MAX_REPLY_LENGTH + 1) });
  assert.equal(longReply.ok, false);

  rateBuckets.clear();
  const fakeReq = new Request('http://localhost/api/discussions');
  for (let i = 0; i < DISCUSSION_LIMITS.RATE_LIMITS.create.maxRequests; i++) {
    assert.equal(await enforceDiscussionRateLimit('create', fakeReq, 'burst-user'), true);
  }
  assert.equal(await enforceDiscussionRateLimit('create', fakeReq, 'burst-user'), false);
});

test('C1.4: Discussion routes and SSR enforce central serialization, limits & safe errors', () => {
  const discussionRoutes = [
    'src/app/api/discussions/route.ts',
    'src/app/api/discussions/[id]/route.ts',
    'src/app/api/discussions/[id]/reply/route.ts',
    'src/app/api/discussions/[id]/vote/route.ts',
    'src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts',
  ];

  for (const file of discussionRoutes) {
    const src = read(file);
    assert.match(src, /enforceDiscussionRateLimit/, `${file} must enforce rate limit`);
    assert.match(src, /checkUserSuspension/, `${file} must enforce suspension`);
    assert.match(src, /serialize/, `${file} must serialize response`);
    assert.doesNotMatch(src, /error\.message.*status:\s*500/, `${file} must not leak raw 500 error messages`);
  }

  const ssrPage = read('src/app/discussion/page.jsx');
  assert.match(ssrPage, /serializeDiscussionSummary/);
  assert.match(ssrPage, /checkUserSuspension/);
});
