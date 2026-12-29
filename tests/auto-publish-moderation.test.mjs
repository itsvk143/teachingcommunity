import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Vacancy and HomeTuition models default isApproved to true while keeping moderation field', () => {
  const vacancyModel = read('src/model/Vacancy.ts');
  assert.match(vacancyModel, /isApproved:\s*\{\s*type:\s*Boolean,\s*default:\s*true/);

  const homeTuitionModel = read('src/model/HomeTuition.ts');
  assert.match(homeTuitionModel, /isApproved:\s*\{\s*type:\s*Boolean,\s*default:\s*true/);
});

test('Vacancy API & SSR auto-publish by default while enforcing auth, role checks, and post-publication moderation', () => {
  const vacancyApi = read('src/app/api/vacancies/route.ts');
  assert.match(vacancyApi, /isApproved:\s*\{\s*\$ne:\s*false\s*\}/);
  assert.match(vacancyApi, /const isApproved = true;/);
  assert.match(vacancyApi, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(vacancyApi, /pickAllowedFields/);
  assert.doesNotMatch(vacancyApi, /VACANCY_CREATE_ALLOWED_FIELDS[\s\S]*['"]isApproved['"]/);

  const vacancyIdApi = read('src/app/api/vacancies/[id]/route.ts');
  assert.match(vacancyIdApi, /vacancy\.isApproved !== false/);
  assert.match(vacancyIdApi, /user\.role === ['"]admin['"]/);
  assert.match(vacancyIdApi, /isOwnerOrAdmin/);

  const vacancyAdminApi = read('src/app/api/vacancies/admin/route.ts');
  assert.match(vacancyAdminApi, /requireAdmin\(\)/);

  const applicationsApi = read('src/app/api/applications/route.ts');
  assert.match(applicationsApi, /vacancy\.isApproved === false/);
});

test('HomeTuition API & admin moderation auto-publish while preserving rate limits, auth, ownership, and privacy', () => {
  const htApi = read('src/app/api/hometuition/route.ts');
  assert.match(htApi, /checkSharedRateLimitWithMeta/);
  assert.match(htApi, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(htApi, /query\.isApproved = \{\s*\$ne:\s*false\s*\}/);
  assert.match(htApi, /isApproved:\s*true/);
  assert.doesNotMatch(htApi, /HOMETUITION_CREATE_FIELDS[\s\S]*['"]isApproved['"]/);

  const htIdApi = read('src/app/api/hometuition/[id]/route.ts');
  assert.match(htIdApi, /post\.isApproved === false && !viewer\.isAdmin && !isRecordOwner/);
  assert.match(htIdApi, /user\.role === ['"]admin['"]/);
  assert.match(htIdApi, /isOwnerOrAdmin/);

  const htEnquireApi = read('src/app/api/hometuition/[id]/enquire/route.ts');
  assert.match(htEnquireApi, /post\.isApproved === false/);

  const htAdminUi = read('src/app/admin/hometuition/page.jsx');
  assert.match(htAdminUi, /handleToggleModeration/);
  assert.match(htAdminUi, /Published/);
  assert.match(htAdminUi, /Unpublished/);
});
