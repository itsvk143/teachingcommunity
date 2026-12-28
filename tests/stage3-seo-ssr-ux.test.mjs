import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

test('Stage 3.1: Converted public routes are Server Components with generateMetadata and thin client wrappers', () => {
  const ssrPairs = [
    {
      page: 'src/app/hometuition/page.jsx',
      client: 'src/app/hometuition/HomeTuitionListClient.jsx',
      sanitizer: 'sanitizeHomeTuitionRecord',
    },
    {
      page: 'src/app/hometuition/[id]/page.jsx',
      client: 'src/app/hometuition/[id]/HomeTuitionDetailClient.jsx',
      sanitizer: 'sanitizeHomeTuitionRecord',
    },
    {
      page: 'src/app/consultants/page.jsx',
      client: 'src/app/consultants/ConsultantsClient.jsx',
      sanitizer: 'sanitizeConsultantRecord',
    },
    {
      page: 'src/app/consultants/[id]/page.jsx',
      client: 'src/app/consultants/[id]/ConsultantDetailClient.jsx',
      sanitizer: 'sanitizeConsultantRecord',
    },
    {
      page: 'src/app/nonteacherspublic/[id]/page.jsx',
      client: 'src/app/nonteacherspublic/[id]/NonTeacherDetailClient.jsx',
      sanitizer: 'sanitizeNonTeacherDetail',
    },
  ];

  for (const item of ssrPairs) {
    assert.ok(exists(item.client), `${item.client} must exist`);
    const pageSrc = read(item.page);
    const clientSrc = read(item.client);

    assert.doesNotMatch(pageSrc, /^\s*['"]use client['"]/m, `${item.page} must be a Server Component`);
    assert.match(pageSrc, /export async function generateMetadata/, `${item.page} must export generateMetadata`);
    assert.match(pageSrc, new RegExp(item.sanitizer), `${item.page} must enforce ${item.sanitizer}`);
    assert.match(clientSrc, /^\s*['"]use client['"]/m, `${item.client} must be a Client Component`);
  }

  // Detail pages for schools and coaching also expose generateMetadata
  assert.match(read('src/app/schools/[id]/page.jsx'), /export async function generateMetadata/);
  assert.match(read('src/app/coaching/[id]/page.jsx'), /export async function generateMetadata/);
});

test('Stage 3.2: Dynamic sitemap includes bounded active entities, DB fallback, and excludes /discussion', () => {
  const sitemapSrc = read('src/app/sitemap.ts');
  assert.match(sitemapSrc, /SITEMAP_PER_COLLECTION_LIMIT = 200/);
  assert.match(sitemapSrc, /\.limit\(SITEMAP_PER_COLLECTION_LIMIT\)/);
  assert.match(sitemapSrc, /Vacancy\.find\(\{\s*isApproved:\s*\{\s*\$ne:\s*false\s*\}/);
  assert.match(sitemapSrc, /Teacher\.find/);
  assert.match(sitemapSrc, /NonTeacher\.find/);
  assert.match(sitemapSrc, /School\.find\(\{\s*is_approved:\s*\{\s*\$ne:\s*false\s*\}/);
  assert.match(sitemapSrc, /Coaching\.find\(\{\s*is_approved:\s*\{\s*\$ne:\s*false\s*\}/);
  assert.match(sitemapSrc, /HomeTuition\.find\(\{\s*isApproved:\s*\{\s*\$ne:\s*false\s*\}/);
  assert.match(sitemapSrc, /catch\s*\(/, 'Sitemap must gracefully fall back to static entries if DB fails');
  assert.doesNotMatch(sitemapSrc, /['"]\/discussion['"]/, 'Sitemap must keep /discussion excluded per Approach B SEO');
});

test('Stage 3.3: JsonLd component and privacy-safe schema builders omit private contact/DOB fields', () => {
  assert.ok(exists('src/components/JsonLd.tsx'));
  assert.ok(exists('src/lib/jsonLd.ts'));

  const jsonLdComponent = read('src/components/JsonLd.tsx');
  assert.match(jsonLdComponent, /application\/ld\+json/);
  assert.match(jsonLdComponent, /replace\(\/<\/g,\s*['"]\\\\u003c['"]\)/);

  const jsonLdLib = read('src/lib/jsonLd.ts');
  assert.match(jsonLdLib, /'@type':\s*'JobPosting'/);
  assert.match(jsonLdLib, /'@type':\s*'Person'/);
  assert.match(jsonLdLib, /'@type':\s*'EducationalOrganization'/);

  // Ensure JSON-LD builders do not emit email, telephone, whatsapp, or dob/birthDate keys
  assert.doesNotMatch(jsonLdLib, /\btelephone\b\s*:/);
  assert.doesNotMatch(jsonLdLib, /\bbirthDate\b\s*:/);
  assert.doesNotMatch(jsonLdLib, /\bemail\b\s*:/);

  assert.match(read('src/app/vacancies/[id]/page.jsx'), /buildJobPostingJsonLd/);
  assert.match(read('src/app/teacherspublic/[id]/page.jsx'), /buildPersonJsonLd/);
  assert.match(read('src/app/nonteacherspublic/[id]/page.jsx'), /buildPersonJsonLd/);
  assert.match(read('src/app/schools/[id]/page.jsx'), /buildEducationalOrganizationJsonLd/);
  assert.match(read('src/app/coaching/[id]/page.jsx'), /buildEducationalOrganizationJsonLd/);
});

test('Stage 3.4: Shared PaginationBar is rolled out to /vacancies, /coaching, /schools, and /nonteacherspublic', () => {
  assert.ok(exists('src/components/ui/PaginationBar.jsx'));
  const barSrc = read('src/components/ui/PaginationBar.jsx');
  assert.match(barSrc, /Previous/);
  assert.match(barSrc, /Next/);
  assert.match(barSrc, /Go to page/);
  assert.match(barSrc, /role="alert"/);

  for (const dirClient of [
    'src/app/vacancies/VacanciesClient.jsx',
    'src/app/coaching/CoachingClient.jsx',
    'src/app/schools/SchoolsClient.jsx',
    'src/app/nonteacherspublic/NonTeachersClient.jsx',
  ]) {
    const src = read(dirClient);
    assert.match(src, /PaginationBar/, `${dirClient} must render shared PaginationBar`);
    assert.match(src, /handleGoToPageSubmit/, `${dirClient} must wire Go-to-page navigation`);
  }
});

test('Stage 3.5: Native alert() and confirm() replaced with react-hot-toast and accessible ConfirmDialog', () => {
  assert.ok(exists('src/components/ui/ConfirmDialog.tsx'));
  const dialogSrc = read('src/components/ui/ConfirmDialog.tsx');
  assert.match(dialogSrc, /role="alertdialog"/);
  assert.match(dialogSrc, /aria-modal="true"/);
  assert.match(dialogSrc, /Escape/);

  const cleanedFiles = [
    'src/app/vacancies/VacanciesClient.jsx',
    'src/app/admin/vacancies/page.jsx',
    'src/app/admin/hometuition/page.jsx',
    'src/components/NonTeacherProfileView.jsx',
  ];

  for (const file of cleanedFiles) {
    const src = read(file);
    assert.doesNotMatch(src, /\balert\s*\(/, `${file} must not use native alert()`);
    assert.doesNotMatch(src, /\bconfirm\s*\(/, `${file} must not use native confirm()`);
    assert.match(src, /react-hot-toast/, `${file} must use react-hot-toast notifications`);
  }

  for (const adminFile of [
    'src/app/admin/vacancies/page.jsx',
    'src/app/admin/hometuition/page.jsx',
  ]) {
    assert.match(read(adminFile), /ConfirmDialog/, `${adminFile} must use accessible ConfirmDialog`);
  }
});
