import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

test('Stage 4.1: Application ATS model and /api/applications/[id] support stage transitions, notes, notifications, and withdrawal', () => {
  const appModel = read('src/model/Application.ts');
  assert.match(
    appModel,
    /APPLICATION_STATUSES\s*=\s*\[\s*'Applied',\s*'Shortlisted',\s*'Interview',\s*'Rejected',\s*'Hired'/
  );
  assert.match(appModel, /employerNotes:/);
  assert.match(appModel, /statusHistory:/);
  assert.match(appModel, /updatedBy:/);

  assert.ok(exists('src/lib/vacancyAuth.ts'));
  assert.ok(exists('src/app/api/applications/[id]/route.ts'));

  const appIdApi = read('src/app/api/applications/[id]/route.ts');
  assert.match(appIdApi, /export async function PATCH/);
  assert.match(appIdApi, /export async function DELETE/);
  assert.match(appIdApi, /isAuthorizedForVacancy/);
  assert.match(appIdApi, /after\(/);
  assert.match(appIdApi, /sendTransactionalEmail/);
  assert.match(appIdApi, /escapeHtml/);
  assert.match(appIdApi, /String\(application\.userId\) === String\(user\.id\)/);

  const applicantsApi = read('src/app/api/vacancies/[id]/applicants/route.ts');
  assert.match(applicantsApi, /isAuthorizedForVacancy/);
  assert.match(applicantsApi, /employerNotes/);
});

test('Stage 4.2: Applicants ATS UI and Candidate Dashboard expose stages, notes, withdrawal, and Saved Jobs', () => {
  const applicantsUi = read('src/app/vacancies/[id]/applicants/page.jsx');
  assert.match(applicantsUi, /\/api\/applications\/\$\{applicationId\}/);
  assert.match(applicantsUi, /employerNotes/);
  assert.match(applicantsUi, /Shortlisted/);
  assert.match(applicantsUi, /Interview/);
  assert.match(applicantsUi, /Hired/);

  const dashboardUi = read('src/app/dashboard/page.js');
  assert.match(dashboardUi, /savedItems/);
  assert.match(dashboardUi, /Withdraw Application/);
  assert.match(dashboardUi, /\/api\/applications\/\$\{withdrawAppTarget\._id\}/);
  assert.match(dashboardUi, /Saved Jobs &amp; Shortlisted Profiles/);

  const dashboardApi = read('src/app/api/dashboard/route.ts');
  assert.match(dashboardApi, /SavedItem\.find/);
  assert.match(dashboardApi, /savedItems/);
});

test('Stage 4.3: M0-consolidated SavedItem model and /api/saved enforce uniqueness, role gating, and bookmark UI', () => {
  assert.ok(exists('src/model/SavedItem.ts'));
  assert.ok(exists('src/app/api/saved/route.ts'));

  const savedModel = read('src/model/SavedItem.ts');
  assert.match(savedModel, /SAVED_ITEM_TYPES\s*=\s*\[\s*'vacancy',\s*'candidate',\s*'resource'/);
  assert.match(savedModel, /SavedItemSchema\.index\(\s*\{\s*userId:\s*1,\s*itemType:\s*1,\s*itemId:\s*1\s*\},\s*\{\s*unique:\s*true\s*\}/);
  assert.match(savedModel, /folderName:/);

  const savedApi = read('src/app/api/saved/route.ts');
  assert.match(savedApi, /export async function GET/);
  assert.match(savedApi, /export async function POST/);
  assert.match(savedApi, /export async function DELETE/);
  assert.match(savedApi, /CANDIDATE_SHORTLIST_ROLES/);
  assert.match(savedApi, /sanitizeTeacherListItem/);
  assert.match(savedApi, /11000/);

  assert.match(read('src/app/vacancies/VacanciesClient.jsx'), /\/api\/saved/);
  assert.match(read('src/app/vacancies/[id]/VacancyDetailClient.jsx'), /\/api\/saved/);
  assert.match(read('src/app/teacherspublic/TeachersPublicClient.jsx'), /\/api\/saved/);
});

test('Stage 4.4: Teacher model, privacy sanitizer, and directory search expose availability & recruiter filters safely', () => {
  const teacherModel = read('src/model/Teacher.ts');
  assert.match(teacherModel, /isImmediateAvailable:\s*\{\s*type:\s*Boolean/);
  assert.match(teacherModel, /noticePeriod:\s*\{\s*type:\s*String/);

  const teacherApi = read('src/app/api/teachers/route.ts');
  assert.match(teacherApi, /isImmediateAvailable/);
  assert.match(teacherApi, /noticePeriod/);
  assert.match(teacherApi, /allowSalaryFilter:/);

  const privacy = read('src/lib/privacy.ts');
  assert.match(privacy, /isImmediateAvailable:\s*Boolean\(raw\.isImmediateAvailable\)/);
  assert.match(privacy, /hasResume:\s*Boolean\(raw\.resumeLink/);

  const directoryQueries = read('src/lib/directoryQueries.ts');
  assert.match(directoryQueries, /allowSalaryFilter/);
  assert.match(directoryQueries, /preferedState/);
  assert.match(directoryQueries, /immediateOnly/);
  assert.match(directoryQueries, /verifiedOnly/);
  assert.match(directoryQueries, /hasResumeOnly/);
  assert.match(directoryQueries, /ctcBand/);

  const teachersUi = read('src/app/teacherspublic/TeachersPublicClient.jsx');
  assert.match(teachersUi, /Filter by School Board/);
  assert.match(teachersUi, /Filter by Preferred State/);
  assert.match(teachersUi, /Filter by CTC Band/);
  assert.match(teachersUi, /Immediate Joiners Only/);
  assert.match(teachersUi, /Verified Educators Only/);
  assert.match(teachersUi, /Has Resume Only/);
  assert.match(teachersUi, /Shortlist Candidate/);
});
