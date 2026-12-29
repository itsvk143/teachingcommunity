import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

function loadTs(relPath, mocks = {}) {
  const source = read(relPath);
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
          return loadTs(`${mapped}.ts`, mocks);
        }
      }
      return require(id);
    },
    mod,
    mod.exports
  );
  return mod.exports;
}

test('Phase 1: Admin moderation UI, sidebar link, and status-aware report API enforce requireAdmin & strip reporter PII', () => {
  const modPage = read('src/app/admin/discussions/page.jsx');
  assert.match(modPage, /\/api\/admin\/discussions\/reports/);
  assert.match(modPage, /Mark Reviewed/);
  assert.match(modPage, /Confirm Dismiss/);
  assert.match(modPage, /Confirm Delete/);
  assert.doesNotMatch(modPage, /\b(?:confirm|alert)\(/);

  const adminHome = read('src/app/admin/page.jsx');
  assert.match(adminHome, /href="\/admin\/discussions"/);

  const api = read('src/app/api/admin/discussions/reports/route.ts');
  assert.match(api, /requireAdmin/);
  assert.doesNotMatch(api, /reporterId:\s*r\.reporterId/);
  assert.match(api, /rawAction === 'review'/);
  assert.match(api, /totalPending/);
});

test('Phase 2: GET & PATCH /api/discussions/[id] use MongoDB $slice pagination and reply limit guards document growth', () => {
  const threadApi = read('src/app/api/discussions/[id]/route.ts');
  assert.match(threadApi, /\$slice:/);
  assert.match(threadApi, /\$size:/);
  assert.match(threadApi, /serializeDiscussionDetail\(payloadDoc,\s*viewer,\s*replyPagination\)/);

  const replyApi = read('src/app/api/discussions/[id]/reply/route.ts');
  assert.match(replyApi, /MAX_REPLIES_PER_THREAD/);
  assert.match(replyApi, /status:\s*409/);

  const { buildDiscussionViewer, serializeDiscussionDetail } = loadTs('src/lib/discussionPrivacy.ts', {
    '@/model/Discussion': {
      DISCUSSION_REPORT_REASONS: ['spam', 'harassment', 'misinformation', 'off_topic', 'pii_exposure', 'other'],
      MAX_REPORTS_PER_TARGET: 25,
    },
    '@/lib/rateLimit': {
      checkSharedRateLimitWithMeta: async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 60 }),
      getRequestClientIp: () => '127.0.0.1',
    },
  });

  // Pre-sliced MongoDB aggregate document with 60 total replies on page 2 (10 returned)
  const viewer = buildDiscussionViewer({ id: 'u1', role: 'teacher' }, false);
  const out = serializeDiscussionDetail(
    {
      _id: 'd9',
      title: 'Paginated Topic',
      content: 'Paginated content text',
      category: 'General',
      authorId: 'u1',
      replyCount: 60,
      replies: Array.from({ length: 10 }, (_, idx) => ({
        _id: `r${51 + idx}`,
        content: `Reply ${51 + idx}`,
        authorId: 'u2',
        upvotes: [],
        downvotes: [],
        createdAt: '2026-12-27T00:00:00Z',
      })),
    },
    viewer,
    { page: 2, limit: 50, skip: 50 }
  );

  assert.equal(out.replyCount, 60);
  assert.equal(out.replies.length, 10);
  assert.deepEqual(out.repliesPagination, {
    page: 2,
    limit: 50,
    total: 60,
    totalPages: 2,
    hasNextPage: false,
    hasPreviousPage: true,
  });
});

test('Phase 3 & 4: Suspension blocks render cleanly, modals capture/restore focus, and native confirm/alert removed', () => {
  const newSsr = read('src/app/discussion/new/page.jsx');
  assert.match(newSsr, /checkUserSuspension/);
  assert.match(newSsr, /accessState="suspended"/);

  const newClient = read('src/app/discussion/new/NewDiscussionClient.jsx');
  assert.match(newClient, /Account Suspended/);
  assert.match(newClient, /href="\/dashboard"/);

  const detailPage = read('src/app/discussion/[id]/page.jsx');
  assert.match(detailPage, /lastTriggerRef\.current\s*=/);
  assert.match(detailPage, /editReplyError/);
  assert.match(detailPage, /deleteTarget/);
  assert.match(detailPage, /Return to Dashboard/);
  assert.doesNotMatch(detailPage, /\b(?:window\.)?(?:confirm|alert)\(/);
});

test('Phase 5 & 6: Validation limits synced, homepage links gated, categories unique, search escaped, and Retry-After headers included', () => {
  const { DISCUSSION_LIMITS } = loadTs('src/lib/discussionLimits.ts');
  assert.equal(DISCUSSION_LIMITS.MIN_TITLE_LENGTH, 3);
  assert.equal(DISCUSSION_LIMITS.MAX_TITLE_LENGTH, 200);
  assert.equal(DISCUSSION_LIMITS.MIN_CONTENT_LENGTH, 5);
  assert.equal(DISCUSSION_LIMITS.MAX_CONTENT_LENGTH, 5000);
  assert.equal(DISCUSSION_LIMITS.MIN_REPLY_LENGTH, 1);
  assert.equal(DISCUSSION_LIMITS.MAX_REPLY_LENGTH, 3000);

  const { DISCUSSION_CATEGORIES, getCategoryDisplayLabel } = loadTs('src/lib/discussionCategories.ts');
  const displayLabels = DISCUSSION_CATEGORIES.map((c) => getCategoryDisplayLabel(c));
  assert.equal(new Set(displayLabels).size, DISCUSSION_CATEGORIES.length, 'Every category must have a unique display label');

  const hero = read('src/components/home/HeroSection.tsx');
  assert.match(hero, /canAccessDiscussion/);
  const footerLink = read('src/components/home/FooterDiscussionLink.jsx');
  assert.match(footerLink, /canAccessDiscussion/);

  const listApi = read('src/app/api/discussions/route.ts');
  assert.match(listApi, /escapeRegex\(searchQuery/);
  assert.match(listApi, /rateLimitExceededResponse/);
});
