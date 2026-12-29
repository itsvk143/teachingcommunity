import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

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

const discussionMocks = {
  '@/model/Discussion': {
    DISCUSSION_REPORT_REASONS: ['spam', 'harassment', 'misinformation', 'off_topic', 'pii_exposure', 'other'],
    MAX_REPORTS_PER_TARGET: 25,
  },
  '@/lib/rateLimit': {
    checkSharedRateLimitWithMeta: async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 60 }),
    getRequestClientIp: () => '127.0.0.1',
  },
};

const {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  parseBoundedPagination,
  serializeDiscussionDetail,
  validateDiscussionEditPayload,
  validateReportPayload,
} = loadTsModule('src/lib/discussionPrivacy.ts', discussionMocks);

test('C2.1: parseBoundedPagination enforces max page size 50 and rejects invalid params', () => {
  assert.deepEqual(parseBoundedPagination(null, null), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(parseBoundedPagination('2', '100'), { page: 2, limit: 50, skip: 50 });
  assert.deepEqual(parseBoundedPagination('-3', '0'), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(parseBoundedPagination('abc', 'xyz'), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(parseBoundedPagination('3', '15'), { page: 3, limit: 15, skip: 30 });
});

test('C2.1 & C2.6: serializeDiscussionDetail paginates replies and strips embedded reports even from admin views', () => {
  const doc = {
    _id: 'd1',
    title: 'Thread Title',
    content: 'Thread body details',
    category: 'General',
    authorId: 'u1',
    authorEmail: 'u1@example.com',
    authorName: 'Teacher A',
    authorRole: 'teacher',
    reports: [{ reporterId: 'u2', reason: 'spam', details: 'secret reporter note' }],
    replies: Array.from({ length: 5 }, (_, i) => ({
      _id: `r${i + 1}`,
      content: `Reply ${i + 1}`,
      authorId: `u${i + 2}`,
      authorEmail: `u${i + 2}@example.com`,
      reports: [{ reporterId: 'u9', reason: 'harassment' }],
      upvotes: [],
      downvotes: [],
      createdAt: '2026-12-24T12:00:00.000Z',
    })),
    upvotes: [],
    downvotes: [],
    createdAt: '2026-12-24T12:00:00.000Z',
  };

  const adminViewer = buildDiscussionViewer({ id: 'admin1', role: 'admin' }, false);
  const out = serializeDiscussionDetail(doc, adminViewer, { page: 2, limit: 2, skip: 2 });

  assert.equal('reports' in out, false);
  assert.equal(out.replies.length, 2);
  assert.equal(out.replies[0]._id, 'r3');
  assert.equal(out.replies[1]._id, 'r4');
  assert.equal('reports' in out.replies[0], false);
  assert.deepEqual(out.repliesPagination, {
    page: 2,
    limit: 2,
    total: 5,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  });
});

test('C2.5 & C2.6: Edit and report validators enforce strict bounds and enum reasons', () => {
  assert.equal(validateDiscussionEditPayload({}).ok, false);
  assert.equal(validateDiscussionEditPayload({ title: 'No' }).ok, false);
  assert.equal(validateDiscussionEditPayload({ title: 'Valid Updated Title' }).ok, true);

  assert.equal(validateReportPayload({ reason: 'invalid_reason' }).ok, false);
  assert.equal(
    validateReportPayload({ reason: 'spam', details: 'D'.repeat(DISCUSSION_LIMITS.MAX_REPORT_DETAILS_LENGTH + 1) }).ok,
    false
  );
  assert.deepEqual(validateReportPayload({ reason: 'pii_exposure', details: ' Phone number posted ' }), {
    ok: true,
    reason: 'pii_exposure',
    details: 'Phone number posted',
  });
});

test('C2.2 & C2.3: DiscussionSchema disables autoIndex for Atlas M0 and votes use atomic updates', () => {
  const modelSrc = read('src/model/Discussion.ts');
  assert.match(modelSrc, /autoIndex:\s*false/, 'DiscussionSchema must disable automatic index creation on M0');

  for (const voteFile of [
    'src/app/api/discussions/[id]/vote/route.ts',
    'src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts',
  ]) {
    const src = read(voteFile);
    assert.match(src, /\$addToSet/, `${voteFile} must use $addToSet`);
    assert.match(src, /\$pull/, `${voteFile} must use $pull`);
    assert.doesNotMatch(src, /\.save\(/, `${voteFile} must not use read-modify-save`);
  }

  const threadRoute = read('src/app/api/discussions/[id]/route.ts');
  assert.match(threadRoute, /export async function PATCH/);
  assert.match(threadRoute, /export async function DELETE/);

  const replyRoute = read('src/app/api/discussions/[id]/reply/[replyId]/route.ts');
  assert.match(replyRoute, /export async function PATCH/);
  assert.match(replyRoute, /role !== 'admin'/);

  const reportRoute = read('src/app/api/discussions/[id]/report/route.ts');
  assert.match(reportRoute, /reports\.reporterId/);

  const adminReportRoute = read('src/app/api/admin/discussions/reports/route.ts');
  assert.match(adminReportRoute, /requireAdmin/);
});
