import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

test('Stage 2.1: Remaining GET endpoints enforce parsePagination with bounded skip/limit and preserve compatibility', () => {
  const boundedRoutes = [
    { path: 'src/app/api/coaching/route.ts', countModel: 'Coaching.countDocuments' },
    { path: 'src/app/api/consultants/route.ts', countModel: 'Consultant.countDocuments' },
    { path: 'src/app/api/applications/route.ts', countModel: 'Application.countDocuments' },
    { path: 'src/app/api/vacancies/admin/route.ts', countModel: 'Vacancy.countDocuments' },
    { path: 'src/app/api/admin/messages/route.ts', countModel: 'Message.countDocuments' },
  ];

  for (const route of boundedRoutes) {
    const src = read(route.path);
    assert.match(src, /parsePagination\(/, `${route.path} must use parsePagination`);
    assert.match(src, /\.skip\(skip\)/, `${route.path} must apply .skip(skip)`);
    assert.match(src, /\.limit\(limit\)/, `${route.path} must apply .limit(limit)`);
    assert.match(src, new RegExp(route.countModel), `${route.path} must count total documents`);
    assert.match(src, /X-Total-Count/, `${route.path} must include X-Total-Count pagination header`);
  }
});

test('Stage 2.2: /api/vacancies/[id]/applicants eliminates N+1 lookups in favor of two batch $in queries', () => {
  const src = read('src/app/api/vacancies/[id]/applicants/route.ts');
  assert.doesNotMatch(src, /Teacher\.findOne/, 'Must not run per-applicant Teacher.findOne queries');
  assert.doesNotMatch(src, /NonTeacher\.findOne/, 'Must not run per-applicant NonTeacher.findOne queries');
  assert.match(src, /Teacher\.find\(\{\s*email:\s*\{\s*\$in:\s*queryEmails/, 'Must batch-fetch Teachers using $in');
  assert.match(src, /NonTeacher\.find\(\{\s*email:\s*\{\s*\$in:\s*queryEmails/, 'Must batch-fetch NonTeachers using $in');
  assert.match(src, /new Map</, 'Must index hydrated applicant profiles by normalized email Map');
});

test('Stage 2.3: All 5 directories use true server-side query/filter pagination synced with URL params', () => {
  assert.ok(exists('src/lib/directoryQueries.ts'));
  assert.ok(exists('src/hooks/useServerDirectory.js'));

  const ssrPages = [
    { file: 'src/app/teacherspublic/page.jsx', limitCap: 1000, expectedFn: 'buildTeacherDirectoryQuery' },
    { file: 'src/app/nonteacherspublic/page.jsx', limitCap: 1000, expectedFn: 'buildNonTeacherDirectoryQuery' },
    { file: 'src/app/coaching/page.jsx', limitCap: 1000, expectedFn: 'buildCoachingDirectoryQuery' },
    { file: 'src/app/schools/page.jsx', limitCap: 1000, expectedFn: 'buildSchoolDirectoryQuery' },
    { file: 'src/app/vacancies/page.jsx', limitCap: 200, expectedFn: 'buildVacancyDirectoryQuery' },
  ];

  for (const page of ssrPages) {
    const src = read(page.file);
    assert.match(src, /searchParams/, `${page.file} must accept searchParams`);
    assert.match(src, /countDocuments/, `${page.file} must compute exact server total`);
    assert.match(src, /\.skip\(skip\)/, `${page.file} must paginate via .skip(skip)`);
    assert.match(src, /\.limit\(ITEMS_PER_PAGE\)/, `${page.file} must fetch only one page`);
    assert.match(src, new RegExp(page.expectedFn), `${page.file} must reuse shared directoryQueries builder`);
    assert.doesNotMatch(
      src,
      new RegExp(`\\.limit\\(${page.limitCap}\\)`),
      `${page.file} must no longer bulk-load ${page.limitCap} rows on SSR`
    );
  }

  const directoryApis = [
    { file: 'src/app/api/teachers/route.ts', fn: 'buildTeacherDirectoryQuery' },
    { file: 'src/app/api/non-teachers/route.ts', fn: 'buildNonTeacherDirectoryQuery' },
    { file: 'src/app/api/coaching/route.ts', fn: 'buildCoachingDirectoryQuery' },
    { file: 'src/app/api/schools/route.ts', fn: 'buildSchoolDirectoryQuery' },
    { file: 'src/app/api/vacancies/route.ts', fn: 'buildVacancyDirectoryQuery' },
  ];
  for (const api of directoryApis) {
    const src = read(api.file);
    assert.match(src, new RegExp(api.fn), `${api.file} must use ${api.fn} for server-side filtering`);
  }

  const hookSrc = read('src/hooks/useServerDirectory.js');
  assert.match(hookSrc, /new AbortController/);
  assert.match(hookSrc, /pushState/);
  assert.match(hookSrc, /replaceState/);
  assert.match(hookSrc, /popstate/);
});

test('Stage 2.4: Media adapter and strict image URL/base64 guardrails are enforced across profile routes', () => {
  assert.ok(exists('src/lib/mediaStorage.ts'));
  const mediaSrc = read('src/lib/mediaStorage.ts');
  assert.match(mediaSrc, /export interface MediaStorageAdapter/);
  assert.match(mediaSrc, /getMediaStorageAdapter/);
  assert.match(mediaSrc, /validateExternalMediaReference/);

  const imageUtilsSrc = read('src/lib/imageUtils.ts');
  assert.match(imageUtilsSrc, /MAX_IMAGE_URL_LENGTH = 2048/);
  assert.match(imageUtilsSrc, /isDataUriOrBase64Image/);
  assert.match(imageUtilsSrc, /validateAndNormalizeImageFields/);
  assert.match(imageUtilsSrc, /\^?\(\?:data:\|blob:\|javascript:\|vbscript:\)\|;base64,/);

  const profileMutationRoutes = [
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
  ];

  for (const route of profileMutationRoutes) {
    const src = read(route);
    assert.match(
      src,
      /validateAndNormalizeImageFields/,
      `${route} must validate image fields and reject base64/oversized URLs`
    );
  }
});

test('Stage 2.5: Atlas M0 schema indexes remain minimal and match directory sort predicates', () => {
  assert.match(read('src/model/Teacher.ts'), /TeacherSchema\.index\(\{\s*sequence:\s*1,\s*createdAt:\s*1\s*\}\)/);
  assert.match(read('src/model/NonTeacher.ts'), /NonTeacherSchema\.index\(\{\s*createdAt:\s*-1\s*\}\)/);
  assert.match(read('src/model/Coaching.ts'), /CoachingSchema\.index\(\{\s*is_approved:\s*1,\s*createdAt:\s*-1\s*\}\)/);
  assert.match(read('src/model/School.ts'), /SchoolSchema\.index\(\{\s*is_approved:\s*1,\s*createdAt:\s*-1\s*\}\)/);
  assert.match(read('src/model/Vacancy.ts'), /VacancySchema\.index\(\{\s*isApproved:\s*1,\s*vacancyCategory:\s*1,\s*createdAt:\s*-1\s*\}\)/);
});
