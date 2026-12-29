import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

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
      return require(id);
    },
    mod,
    mod.exports
  );
  return mod.exports;
}

const {
  MAX_REVIEW_COMMENT_LENGTH,
  MAX_REVIEW_REPLY_LENGTH,
  validateReviewInput,
  validateReplyInput,
  computeReviewStats,
} = loadTsModule('src/lib/reviewService.ts', {
  'next/server': { NextResponse: { json: () => ({}) } },
  mongoose: { isValidObjectId: () => true, Types: { ObjectId: String } },
  '@/lib/dbConnect': async () => {},
  '@/lib/security': { isOwnerOrAdmin: () => false, requireAuth: async () => ({}) },
  '@/lib/rateLimit': {
    checkSharedRateLimitWithMeta: async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 60 }),
    getRequestClientIp: () => '127.0.0.1',
  },
});

test('C4.1: validateReviewInput and validateReplyInput enforce strict bounds and reject empty/invalid content', () => {
  assert.equal(validateReviewInput(0, 'Too low').ok, false);
  assert.equal(validateReviewInput(6, 'Too high').ok, false);
  assert.equal(validateReviewInput(3.5, 'Half star').ok, false);
  assert.equal(validateReviewInput(NaN, 'NaN rating').ok, false);
  assert.equal(validateReviewInput(5, '   ').ok, false);
  assert.equal(validateReviewInput(5, 'x'.repeat(MAX_REVIEW_COMMENT_LENGTH + 1)).ok, false);

  assert.deepEqual(validateReviewInput(5, '  Excellent faculty!  '), {
    ok: true,
    rating: 5,
    comment: 'Excellent faculty!',
  });

  assert.equal(validateReplyInput('').ok, false);
  assert.equal(validateReplyInput('   ').ok, false);
  assert.equal(validateReplyInput(null).ok, false);
  assert.equal(validateReplyInput('r'.repeat(MAX_REVIEW_REPLY_LENGTH + 1)).ok, false);

  assert.deepEqual(validateReplyInput('  Thank you for reviewing!  '), {
    ok: true,
    replyText: 'Thank you for reviewing!',
  });
});

test('C4.2: computeReviewStats maintains exact platform_rating and platform_reviews_count invariants', () => {
  assert.deepEqual(computeReviewStats([]), {
    platform_rating: 0,
    platform_reviews_count: 0,
  });

  assert.deepEqual(
    computeReviewStats([{ rating: 5 }, { rating: 4 }, { rating: 3 }]),
    { platform_rating: 4, platform_reviews_count: 3 }
  );
});

test('C4.3: Coaching & School review APIs enforce rate limits, ObjectIds, suspension checks, normalized ownership, and safe 500s', () => {
  const serviceSrc = read('src/lib/reviewService.ts');
  assert.match(serviceSrc, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(serviceSrc, /checkSharedRateLimitWithMeta/);
  assert.match(serviceSrc, /isValidObjectId\(id\)/);
  assert.match(serviceSrc, /isValidObjectId\(user\.id\)/);
  assert.match(serviceSrc, /isValidObjectId\(reviewId\)/);
  assert.match(serviceSrc, /isOwnerOrAdmin/);
  assert.match(serviceSrc, /\$pull:/);
  assert.doesNotMatch(serviceSrc, /\$inc:\s*\{\s*platform_reviews_count:\s*-1/);
  assert.doesNotMatch(serviceSrc, /NextResponse\.json\(\s*\{\s*error:\s*\(error as Error\)\.message/);

  for (const routeFile of [
    'src/app/api/coaching/[id]/review/route.ts',
    'src/app/api/schools/[id]/review/route.ts',
  ]) {
    const src = read(routeFile);
    assert.match(src, /handleCreateReview/);
    assert.match(src, /handlePatchReview/);
    assert.match(src, /handleDeleteReview/);
    assert.match(src, /platform_rating/);
    assert.doesNotMatch(src, /\(error as Error\)\.message/);
  }
});

test('C4.4: ReviewSection, SchoolProfileView, CoachingProfileView, and modals pass UI & accessibility contracts', () => {
  const reviewUi = read('src/components/ReviewSection.jsx');
  assert.doesNotMatch(reviewUi, /Button Posting\.\.\./);
  assert.doesNotMatch(reviewUi, /key=\{idx\}/);
  assert.doesNotMatch(reviewUi, /\balert\(/);
  assert.doesNotMatch(reviewUi, /\bconfirm\(/);
  assert.match(reviewUi, /role="tablist"/);
  assert.match(reviewUi, /role="radiogroup"/);
  assert.match(reviewUi, /aria-label=\{`Rate \$\{star\} out of 5 stars`\}/);
  assert.match(reviewUi, /role="alert"/);
  assert.match(reviewUi, /deleteReply:\s*true/);

  const schoolView = read('src/components/SchoolProfileView.jsx');
  assert.doesNotMatch(schoolView, /canReply=\{true\}/, 'SchoolProfileView must not hardcode canReply=true for all visitors');
  assert.match(schoolView, /canReply=\{Boolean\(canEdit\)\}/);

  const schoolPage = read('src/app/schools/[id]/page.jsx');
  assert.match(schoolPage, /isRecordOwner/);
  assert.match(schoolPage, /canEdit=\{canEdit\}/);

  const coachingView = read('src/components/CoachingProfileView.jsx');
  assert.match(coachingView, /coaching\.reviews\s*\|\|\s*coaching\.platform_reviews/);

  const discDetail = read('src/app/discussion/[id]/page.jsx');
  assert.match(discDetail, /role="dialog"/);
  assert.match(discDetail, /aria-modal="true"/);
  assert.match(discDetail, /Escape/);

  const inboxPage = read('src/app/inbox/page.jsx');
  assert.match(inboxPage, /role="dialog"/);
  assert.match(inboxPage, /aria-modal="true"/);
  assert.match(inboxPage, /Escape/);
  assert.doesNotMatch(inboxPage, /<li[^>]*onClick=/, 'Inbox messages must use focusable button elements, not clickable li tags');
});
