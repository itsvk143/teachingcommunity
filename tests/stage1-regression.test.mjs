import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

test('Stage 1.1: Privacy & contact visibility enforcement across APIs and SSR', () => {
  assert.equal(exists('src/lib/privacy.ts'), true, 'Central privacy helper must exist');
  const privacy = read('src/lib/privacy.ts');
  assert.match(privacy, /getViewerAccess/);
  assert.match(privacy, /sanitizeTeacherListItem/);
  assert.match(privacy, /sanitizeTeacherDetail/);
  assert.match(privacy, /sanitizeHomeTuitionRecord/);
  assert.match(privacy, /isStudentPost/);

  const sanitizedApis = [
    'src/app/api/teachers/route.ts',
    'src/app/api/teachers/[id]/route.ts',
    'src/app/api/non-teachers/route.ts',
    'src/app/api/non-teachers/[id]/route.ts',
    'src/app/api/coaching/route.ts',
    'src/app/api/coaching/[id]/route.ts',
    'src/app/api/schools/route.ts',
    'src/app/api/schools/[id]/route.ts',
    'src/app/api/consultants/route.ts',
    'src/app/api/consultants/[id]/route.ts',
    'src/app/api/hometuition/route.ts',
    'src/app/api/hometuition/[id]/route.ts',
  ];
  for (const file of sanitizedApis) {
    const src = read(file);
    assert.match(src, /getViewerAccess/, `${file} must apply server-side viewer access filtering`);
  }

  assert.equal(exists('src/app/api/hometuition/[id]/enquire/route.ts'), true, 'Controlled tuition enquiry route must exist');

  const teachersClient = read('src/app/teacherspublic/TeachersPublicClient.jsx');
  assert.doesNotMatch(teachersClient, /teacher\.email/, 'Public teacher cards must not render candidate emails');

  const nonTeachersClient = read('src/app/nonteacherspublic/NonTeachersClient.jsx');
  assert.doesNotMatch(nonTeachersClient, /staff\.email/, 'Public non-teacher table must not render staff emails');

  const coachingDetail = read('src/app/coaching/[id]/page.jsx');
  assert.match(coachingDetail, /coaching\.email\s*&&\s*canViewContact/, 'Coaching email must honor hr_only');

  const vacanciesId = read('src/app/api/vacancies/[id]/route.ts');
  assert.match(vacanciesId, /canViewUnapproved/, 'Single vacancy GET must not expose unapproved drafts');
});

test('Stage 1.2: Employer applicant tracking route, org check, and non-teacher hydration', () => {
  const dash = read('src/app/dashboard/page.js');
  assert.doesNotMatch(dash, /\/jobs\/\$\{job\._id\}\/applicants/, 'Dead /jobs/ link must be removed');
  assert.match(dash, /\/vacancies\/\$\{job\._id\}\/applicants/);

  assert.equal(exists('src/app/vacancies/[id]/applicants/page.jsx'), true);

  const applicantsApi = read('src/app/api/vacancies/[id]/applicants/route.ts');
  assert.match(applicantsApi, /NonTeacher/);
  assert.match(applicantsApi, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(applicantsApi, /isAuthorizedOrgOwner/);
});

test('Stage 1.3: Discussion category enum and reply/vote authorization', () => {
  assert.equal(exists('src/lib/discussionCategories.ts'), true);
  const categoriesHelper = read('src/lib/discussionCategories.ts');
  for (const cat of ['General', 'Teacher', 'Non-Teacher', 'Coaching', 'School', 'Home Tuition', 'Consultant', 'Parents', 'Student', 'BOARD', 'NEET', 'JEE', 'NEET/JEE', 'FOUNDATION']) {
    assert.ok(categoriesHelper.includes(`'${cat}'`), `Missing category ${cat}`);
  }

  const discModel = read('src/model/Discussion.ts');
  assert.match(discModel, /DISCUSSION_CATEGORIES/);

  const discPost = read('src/app/api/discussions/route.ts');
  assert.match(discPost, /isValidDiscussionCategory/);
  assert.match(discPost, /canRoleAccessDiscussionCategory/);

  for (const subRoute of [
    'src/app/api/discussions/[id]/reply/route.ts',
    'src/app/api/discussions/[id]/vote/route.ts',
    'src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts',
  ]) {
    const src = read(subRoute);
    assert.match(src, /canRoleAccessDiscussionCategory/, `${subRoute} must verify category access`);
    assert.match(src, /checkUserSuspension/, `${subRoute} must enforce suspension`);
  }
});

test('Stage 1.4 & 1.5: Coaching review fields and Parent/Student userEmail queries', () => {
  const coachingModel = read('src/model/Coaching.ts');
  assert.match(coachingModel, /platform_reviews_count/);

  const reviewApi = read('src/app/api/coaching/[id]/review/route.ts');
  assert.doesNotMatch(reviewApi, /platform_reviews_rating/, 'Must use canonical platform_rating field');
  assert.match(reviewApi, /platform_rating/);

  const canMsg = read('src/app/api/user/can-message/route.ts');
  assert.match(canMsg, /ParentProfile\.exists\(\{\s*userEmail/);
  assert.match(canMsg, /StudentProfile\.exists\(\{\s*userEmail/);

  const msgApi = read('src/app/api/messages/route.ts');
  assert.match(msgApi, /ParentProfile\.exists\(\{\s*userEmail/);
  assert.match(msgApi, /StudentProfile\.exists\(\{\s*userEmail/);

  const teacherPage = read('src/app/teacherspublic/[id]/page.jsx');
  assert.match(teacherPage, /ParentProfile\.exists\(\{\s*userEmail\s*\}\)/);
  assert.match(teacherPage, /StudentProfile\.exists\(\{\s*userEmail\s*\}\)/);
});

test('Stage 1.6-1.10: Links, image sanitization, SEO, live stats, contact API, library cleanup', () => {
  const teacherDetail = read('src/components/TeacherDetail.jsx');
  assert.doesNotMatch(teacherDetail, /href="\/teacher"/);
  assert.match(teacherDetail, /href="\/teacherspublic"/);

  assert.equal(exists('src/lib/imageUtils.ts'), true);
  assert.equal(exists('src/lib/siteUrl.ts'), true);

  const siteUrl = read('src/lib/siteUrl.ts');
  assert.match(siteUrl, /https:\/\/teachingcommunity\.vercel\.app/);

  const robots = read('src/app/robots.ts');
  assert.match(robots, /getSiteUrl/);
  const sitemap = read('src/app/sitemap.ts');
  assert.match(sitemap, /getSiteUrl/);

  for (const pageFile of [
    'src/app/vacancies/page.jsx',
    'src/app/teacherspublic/page.jsx',
    'src/app/nonteacherspublic/page.jsx',
    'src/app/coaching/page.jsx',
    'src/app/schools/page.jsx',
    'src/app/library/page.jsx',
    'src/app/unauthorized/page.tsx',
  ]) {
    const src = read(pageFile);
    assert.doesNotMatch(src, /title:\s*['"][^'"]*\|\s*Teaching Community['"]/, `${pageFile} must not duplicate title suffix`);
  }

  const vacanciesClient = read('src/app/vacancies/VacanciesClient.jsx');
  assert.match(vacanciesClient, /<h1[^>]*>Access Denied<\/h1>/);

  const discClient = read('src/app/discussion/DiscussionClient.jsx');
  assert.match(discClient, /<h1[^>]*>Community Discussion Access Restricted<\/h1>/);

  const statsSection = read('src/components/home/StatsSection.tsx');
  assert.doesNotMatch(statsSection, /5000\+|800\+|1500\+/);

  const bento = read('src/components/home/BentoFeatures.tsx');
  assert.doesNotMatch(bento, /Aadhaar\/PAN Verified|100% Verified Profiles|subscription model/);

  const contactPage = read('src/app/contact/page.jsx');
  assert.doesNotMatch(contactPage, /setTimeout|500\+|10k\+/);
  assert.match(contactPage, /fetch\(['"]\/api\/contact['"]/);
  assert.equal(exists('src/app/api/contact/route.ts'), true);

  const libraryPage = read('src/app/library/page.jsx');
  assert.doesNotMatch(libraryPage, /<button[^>]*>\s*\{category\.label\}/);
});

test('Stage 1 Review Fixes: DOB masking UI, Coaching legacy fields, replyToMessageId, Clear Filters & + email encoding', () => {
  const tv = read('src/components/TeacherProfileView.jsx');
  assert.match(tv, /\\d\{2\}\\\/\\d\{2\}\\\/XXXX/);
  assert.match(tv, /Number\.isNaN\(d\.getTime\(\)\)/);

  const ntv = read('src/components/NonTeacherProfileView.jsx');
  assert.match(ntv, /\\d\{2\}\\\/\\d\{2\}\\\/XXXX/);
  assert.match(ntv, /Number\.isNaN\(d\.getTime\(\)\)/);

  const privacy = read('src/lib/privacy.ts');
  assert.match(privacy, /delete result\.logoUrl/);
  assert.match(privacy, /delete result\.ownerName/);

  const msgRoute = read('src/app/api/messages/route.ts');
  assert.match(msgRoute, /isValidObjectId\(replyToMessageId\)/);
  assert.match(msgRoute, /origReceiverEmail === normalizedUserEmail/);

  const teachersClient = read('src/app/teacherspublic/TeachersPublicClient.jsx');
  assert.match(teachersClient, /setFilters\(\{\s*search:\s*'',\s*category:\s*''/);

  const parentDash = read('src/app/parents/dashboard/page.jsx');
  assert.match(parentDash, /encodeURIComponent\(session\.user\.email\)/);

  const studentDash = read('src/app/students/dashboard/page.jsx');
  assert.match(studentDash, /encodeURIComponent\(session\.user\.email\)/);
});
