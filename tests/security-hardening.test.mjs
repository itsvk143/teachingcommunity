import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(root, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) {
      return mocks[spec];
    }
    return {};
  };

  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    require: customRequire,
    URL,
    Buffer,
    console,
    Date,
    RegExp,
    Error,
    Math,
    Object,
    Array,
    Set,
    Map,
    Promise,
  });

  return mod.exports;
}

const securityMod = loadTsModule('src/lib/security.ts', {
  'next/server': { NextResponse: { json: () => ({}) } },
  'next-auth': { getServerSession: async () => null },
  mongoose: { isValidObjectId: () => true },
  '@/lib/auth': { authOptions: {} },
  '@/lib/dbConnect': async () => {},
  '@/model/User': {},
});

const imageUtilsMod = loadTsModule('src/lib/imageUtils.ts', {});

const rateLimitMod = loadTsModule('src/lib/rateLimit.ts', {
  '@/lib/dbConnect': async () => {},
  '@/model/RateLimit': {},
});

const privacyMod = loadTsModule('src/lib/privacy.ts', {
  '@/model/Coaching': {},
  '@/model/Consultant': {},
  '@/model/School': {},
  '@/lib/imageUtils': imageUtilsMod,
  '@/lib/security': securityMod,
  '@/lib/rateLimit': rateLimitMod,
});

const vacancyAuthMod = loadTsModule('src/lib/vacancyAuth.ts', {
  '@/model/Coaching': { exists: async () => null },
  '@/model/School': { exists: async () => null },
  '@/model/Consultant': { exists: async () => null },
});

test('1. Unverified email accounts cannot claim ownership via email matching', async () => {
  const { isOwnerOrAdmin } = securityMod;
  const { isRecordOwner } = privacyMod;

  // Unverified user with matching email must be denied
  assert.equal(
    isOwnerOrAdmin(
      { id: 'u-unverified', email: 'victim@school.edu', role: 'user', emailVerified: false },
      { ownerEmail: 'victim@school.edu' }
    ),
    false
  );

  // Unverified user STILL owns records explicitly keyed by their own userId
  assert.equal(
    isOwnerOrAdmin(
      { id: 'u-unverified', email: 'victim@school.edu', role: 'user', emailVerified: false },
      { ownerId: 'u-unverified', ownerEmail: 'other@school.edu' }
    ),
    true
  );

  // Verified user and legacy user (emailVerified undefined) retain email-based ownership
  assert.equal(
    isOwnerOrAdmin(
      { id: 'u-verified', email: 'victim@school.edu', role: 'teacher', emailVerified: true },
      { ownerEmail: 'VICTIM@school.edu' }
    ),
    true
  );
  assert.equal(
    isOwnerOrAdmin(
      { id: 'u-legacy', email: 'victim@school.edu', role: 'teacher' },
      { ownerEmail: 'victim@school.edu' }
    ),
    true
  );

  // Privacy isRecordOwner also blocks emailVerified === false
  const unverifiedViewer = {
    user: { id: 'u-unverified', email: 'victim@school.edu', role: 'user', emailVerified: false },
    isAuthenticated: true,
    isSuspended: false,
    isAdmin: false,
    isAuthorizedRecruiter: false,
    isAuthorizedEducator: false,
    emailNormalized: 'victim@school.edu',
  };
  assert.equal(isRecordOwner(unverifiedViewer, 'victim@school.edu'), false);
  assert.equal(isRecordOwner(unverifiedViewer, 'victim@school.edu', 'u-unverified'), true);

  // sync-role route enforces email verification before email queries
  const syncRoleSrc = read('src/app/api/user/sync-role/route.ts');
  assert.match(syncRoleSrc, /emailVerified\s*!==\s*false/);
  assert.match(syncRoleSrc, /isEmailVerified\s*&&\s*userEmail/);

  // vacancyAuth prevents unverified email org-claim unless direct postedBy matches
  assert.equal(
    await vacancyAuthMod.isAuthorizedForVacancy(
      { id: 'u-unverified', email: 'org@school.edu', role: 'user', emailVerified: false },
      { postedBy: 'other-owner', contactEmail: 'org@school.edu' }
    ),
    false
  );
});

test('2. isSafeHttpUrl and validateExternalUrlFields reject javascript:, data:, blob:, and // URLs', () => {
  const unsafe = [
    'javascript:alert(1)',
    '  JAVASCRIPT:alert(document.cookie) ',
    'data:text/html,<script>alert(1)</script>',
    'blob:https://example.com/uuid',
    'vbscript:msgbox(1)',
    '//evil.com/phish',
    'https://evil.com/\n',
    'ftp://example.com/file.pdf',
  ];

  for (const url of unsafe) {
    assert.equal(securityMod.isSafeHttpUrl(url), false, `security.isSafeHttpUrl must reject ${url}`);
    assert.equal(imageUtilsMod.isSafeHttpUrl(url), false, `imageUtils.isSafeHttpUrl must reject ${url}`);
  }

  for (const okUrl of ['https://example.com/resume.pdf', 'http://localhost:3000/form']) {
    assert.equal(securityMod.isSafeHttpUrl(okUrl), true);
    assert.equal(imageUtilsMod.isSafeHttpUrl(okUrl), true);
  }

  assert.equal(
    securityMod.validateExternalUrlFields({ googleFormLink: 'javascript:alert(1)' }, ['googleFormLink']).ok,
    false
  );
  assert.equal(
    securityMod.validateExternalUrlFields({ website_url: '//evil.com' }, ['website_url']).ok,
    false
  );
  assert.equal(
    securityMod.validateExternalUrlFields(
      { social_links: { linkedin: 'javascript:alert(1)' } },
      [],
      ['social_links']
    ).ok,
    false
  );
  assert.equal(
    securityMod.validateExternalUrlFields(
      { website_url: '', social_links: { linkedin: 'https://linkedin.com/in/test', twitter: '' } },
      ['website_url'],
      ['social_links']
    ).ok,
    true
  );

  // API write handlers validate URL fields
  const apiChecks = [
    ['src/app/api/vacancies/route.ts', 'googleFormLink'],
    ['src/app/api/vacancies/[id]/route.ts', 'googleFormLink'],
    ['src/app/api/coaching/route.ts', 'enquiry_link'],
    ['src/app/api/coaching/[id]/route.ts', 'enquiry_link'],
    ['src/app/api/schools/route.ts', 'social_links'],
    ['src/app/api/schools/[id]/route.ts', 'social_links'],
    ['src/app/api/consultants/route.ts', 'website_url'],
    ['src/app/api/consultants/[id]/route.ts', 'website_url'],
    ['src/app/api/teachers/route.ts', 'teachingVideoLink'],
    ['src/app/api/teachers/[id]/route.ts', 'teachingVideoLink'],
    ['src/app/api/non-teachers/route.ts', 'introVideoLink'],
    ['src/app/api/non-teachers/[id]/route.ts', 'introVideoLink'],
  ];
  for (const [file, field] of apiChecks) {
    const src = read(file);
    assert.match(src, /validateExternalUrlFields/, `${file} must call validateExternalUrlFields`);
    assert.match(src, new RegExp(field), `${file} must validate ${field}`);
  }

  // UI views guard external links with isSafeHttpUrl and rel="noopener noreferrer"
  const uiChecks = [
    'src/app/vacancies/[id]/VacancyDetailClient.jsx',
    'src/components/CoachingProfileView.jsx',
    'src/app/coaching/[id]/page.jsx',
    'src/components/SchoolProfileView.jsx',
    'src/components/ConsultantProfileView.jsx',
    'src/components/TeacherDetail.jsx',
    'src/components/NonTeacherProfileView.jsx',
    'src/app/teachersadmin/[id]/page.jsx',
    'src/components/TeacherProfileView.jsx',
  ];
  for (const file of uiChecks) {
    const src = read(file);
    assert.match(src, /isSafeHttpUrl/, `${file} must guard links with isSafeHttpUrl`);
    assert.doesNotMatch(src, /target="_blank"(?![^>]*rel=["']noopener noreferrer["'])/, `${file} target="_blank" links must include rel="noopener noreferrer"`);
  }

  const tpvSrc = read('src/components/TeacherProfileView.jsx');
  assert.match(tpvSrc, /startsWith\(['"]\/\/['"]\)/, 'TeacherProfileView ensureAbsoluteUrl must reject // protocol-relative URLs');
});

test('3. DELETE routes enforce checkSuspension and suspend endpoint uses requireAdmin()', () => {
  const deleteRoutes = [
    'src/app/api/teachers/[id]/route.ts',
    'src/app/api/non-teachers/[id]/route.ts',
    'src/app/api/vacancies/[id]/route.ts',
    'src/app/api/hometuition/[id]/route.ts',
    'src/app/api/schools/[id]/route.ts',
  ];
  for (const file of deleteRoutes) {
    const src = read(file);
    const deleteBlock = src.slice(src.indexOf('export async function DELETE'));
    assert.match(
      deleteBlock,
      /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/,
      `${file} DELETE handler must enforce checkSuspension: true`
    );
  }

  const suspendSrc = read('src/app/api/admin/users/[userId]/suspend/route.ts');
  assert.match(suspendSrc, /requireAdmin\(\)/);
});

test('4. Security headers, platform IP extraction, and shared distributed rate limiting', async () => {
  const nextCfg = read('next.config.ts');
  for (const hdr of [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Strict-Transport-Security',
    'Permissions-Policy',
  ]) {
    assert.match(nextCfg, new RegExp(hdr), `next.config.ts must configure ${hdr}`);
  }

  // getRequestClientIp prefers x-vercel-forwarded-for and cf-connecting-ip over spoofable x-forwarded-for
  const spoofedReq = {
    headers: new Headers({
      'x-forwarded-for': '1.2.3.4',
      'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1',
    }),
  };
  assert.equal(rateLimitMod.getRequestClientIp(spoofedReq), '203.0.113.9');

  const cfReq = {
    headers: new Headers({
      'x-forwarded-for': '1.2.3.4',
      'cf-connecting-ip': '198.51.100.7',
    }),
  };
  assert.equal(rateLimitMod.getRequestClientIp(cfReq), '198.51.100.7');

  const sharedCallers = [
    'src/app/api/messages/route.ts',
    'src/lib/discussionPrivacy.ts',
    'src/lib/reviewService.ts',
    'src/app/api/teacher/resume/parse/route.ts',
    'src/app/api/hometuition/route.ts',
    'src/app/api/hometuition/[id]/enquire/route.ts',
  ];
  for (const file of sharedCallers) {
    const src = read(file);
    assert.match(src, /checkSharedRateLimitWithMeta/, `${file} must use shared distributed rate limiter`);
    assert.doesNotMatch(src, /checkEndpointRateLimit/, `${file} must not use process-local checkEndpointRateLimit`);
  }
});
