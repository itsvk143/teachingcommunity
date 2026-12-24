import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

test('Phase 1: Root middleware removed, src/middleware.ts active and hardened', () => {
  assert.equal(exists('middleware.js'), false, 'Root middleware.js must not exist');
  assert.equal(exists('src/middleware.ts'), true, 'src/middleware.ts must exist');
  const mw = read('src/middleware.ts');
  assert.match(mw, /\/admin\/:path\*/);
  assert.match(mw, /\/dashboard\/:path\*/);
  assert.match(mw, /\/teachersadmin\/:path\*/);
  assert.match(mw, /\/nonteachersadmin\/:path\*/);
  assert.match(mw, /\/inbox\/:path\*/);
  assert.doesNotMatch(mw, /console\.log\([^)]*token/i, 'Must not log JWT tokens');
  assert.equal(exists('src/app/unauthorized/page.tsx'), true, '/unauthorized page must exist');
});

test('Phase 1: Debug endpoint removed and legacy admin-auth bypass eliminated', () => {
  assert.equal(exists('src/app/api/debug-env/route.ts'), false, 'debug-env must be removed');
  const adminLogin = read('src/app/api/admin/login/route.ts');
  assert.doesNotMatch(adminLogin, /admin-auth/, 'Static admin-auth cookie must be removed');
  assert.doesNotMatch(adminLogin, /ADMIN_USERNAME/, 'Compete password check must be removed');
  assert.match(adminLogin, /status:\s*410/);
});

test('Phase 1: All sensitive API routes enforce auth/admin/ownership checks', () => {
  const adminOnlyRoutes = [
    'src/app/api/admin/stats/route.ts',
    'src/app/api/admin/messages/route.ts',
    'src/app/api/admin/messages/[id]/route.ts',
    'src/app/api/admin/users/[userId]/suspend/route.ts',
    'src/app/api/teachers/reorder/route.ts',
    'src/app/api/vacancies/admin/route.ts',
    'src/app/api/coaching/admin/route.ts',
    'src/app/api/consultants/admin/route.ts',
    'src/app/api/discussions/[id]/reply/[replyId]/route.ts',
  ];
  for (const route of adminOnlyRoutes) {
    const src = read(route);
    assert.match(src, /requireAdmin|role.*!==\s*['"]admin['"]/, `${route} must require admin role`);
  }

  const protectedMutationRoutes = [
    'src/app/api/teachers/route.ts',
    'src/app/api/teachers/[id]/route.ts',
    'src/app/api/non-teachers/route.ts',
    'src/app/api/non-teachers/[id]/route.ts',
    'src/app/api/coaching/route.ts',
    'src/app/api/coaching/[id]/route.ts',
    'src/app/api/consultants/route.ts',
    'src/app/api/consultants/[id]/route.ts',
    'src/app/api/schools/route.ts',
    'src/app/api/schools/[id]/route.ts',
    'src/app/api/vacancies/route.ts',
    'src/app/api/vacancies/[id]/route.ts',
    'src/app/api/parents/route.ts',
    'src/app/api/parents/[id]/route.ts',
    'src/app/api/students/route.ts',
    'src/app/api/students/[id]/route.ts',
    'src/app/api/hometuition/route.ts',
    'src/app/api/hometuition/[id]/route.ts',
    'src/app/api/messages/route.ts',
  ];
  for (const route of protectedMutationRoutes) {
    const src = read(route);
    assert.match(src, /requireAuth|getServerSession/, `${route} must check session`);
  }

  const ownershipRoutes = [
    'src/app/api/teachers/[id]/route.ts',
    'src/app/api/non-teachers/[id]/route.ts',
    'src/app/api/consultants/[id]/route.ts',
    'src/app/api/vacancies/[id]/route.ts',
    'src/app/api/parents/[id]/route.ts',
    'src/app/api/students/[id]/route.ts',
    'src/app/api/schools/[id]/route.ts',
    'src/app/api/coaching/[id]/route.ts',
    'src/app/api/hometuition/[id]/route.ts',
  ];
  for (const route of ownershipRoutes) {
    const src = read(route);
    assert.match(src, /isOwnerOrAdmin/, `${route} must verify ownership or admin`);
    assert.match(src, /isValidObjectId/, `${route} must validate ObjectId`);
    assert.match(src, /pickAllowedFields/, `${route} must filter allowed update fields`);
  }

  const discussionsId = read('src/app/api/discussions/[id]/route.ts');
  assert.match(discussionsId, /getSessionUser/, 'GET /api/discussions/[id] must check session');

  const vacanciesRoute = read('src/app/api/vacancies/route.ts');
  assert.match(vacanciesRoute, /canViewUnapproved/, 'postedBy must not leak unapproved vacancies');
});

test('Phase 2: NextAuth, User model, and role integrity safeguards', () => {
  const auth = read('src/lib/auth.js');
  assert.doesNotMatch(auth, /debug:\s*true/, 'debug must not be hardcoded true');
  assert.doesNotMatch(auth, /allowDangerousEmailAccountLinking:\s*true/);
  assert.match(auth, /isUserSuspended/);
  assert.match(auth, /if\s*\(!user\s*\|\|\s*!user\.password\)/);
  assert.match(auth, /return false;[\s\S]*Fail closed/i);
  assert.match(auth, /NEXTAUTH_SECRET\s*\|\|\s*process\.env\.JWT_SECRET/);

  const userModel = read('src/model/User.js');
  assert.match(userModel, /"parent"/);
  assert.match(userModel, /"student"/);
  assert.match(userModel, /lowercase:\s*true/);

  const profileCreationRoutes = [
    'src/app/api/teachers/route.ts',
    'src/app/api/non-teachers/route.ts',
    'src/app/api/coaching/route.ts',
    'src/app/api/consultants/route.ts',
    'src/app/api/schools/route.ts',
  ];
  for (const route of profileCreationRoutes) {
    const src = read(route);
    assert.match(src, /upgradeUserRoleSafely/, `${route} must use upgradeUserRoleSafely`);
    assert.doesNotMatch(src, /User\.findByIdAndUpdate/, `${route} must not overwrite admin/hr roles`);
  }
});

test('Phase 3: Regex escaping, signup validation, email escaping, and no memory scans', () => {
  const regexRoutes = [
    'src/app/api/teachers/route.ts',
    'src/app/api/teachers/lookup/route.js',
    'src/app/api/non-teachers/route.ts',
    'src/app/api/coaching/route.ts',
    'src/app/api/consultants/route.ts',
    'src/app/api/schools/route.ts',
    'src/app/api/vacancies/route.ts',
  ];
  for (const route of regexRoutes) {
    const src = read(route);
    assert.match(src, /escapeRegex/, `${route} must escape regex inputs`);
  }

  const lookup = read('src/app/api/teachers/lookup/route.js');
  assert.doesNotMatch(lookup, /Teacher\.find\(\{\}\)/, 'lookup must not scan all teachers into memory');

  const emailLib = read('src/lib/email.ts');
  assert.match(emailLib, /escapeHtml/);

  const signup = read('src/app/api/signup/route.js');
  assert.match(signup, /rawPassword\.length\s*<\s*8/);
  assert.match(signup, /checkRateLimit/);
  assert.match(signup, /toLowerCase\(\)/);
});

test('Phase 4-7: dbConnect fail-safe, homepage SSR, SEO files, and hygiene', () => {
  const db = read('src/lib/dbConnect.ts');
  assert.doesNotMatch(db, /localhost:27017\/coachingreview/, 'Must not silently fall back to localhost DB');

  const home = read('src/app/page.tsx');
  assert.doesNotMatch(home, /^['"]use client['"]/, 'Homepage must be a Server Component');
  assert.doesNotMatch(home, /href="#"/, 'Footer must not have dead # links');

  const header = read('src/components/Header.tsx');
  assert.doesNotMatch(header, /<h1/, 'Header logo must not use h1');
  assert.match(header, /aria-expanded/);
  assert.match(header, /aria-haspopup/);

  assert.equal(exists('src/app/sitemap.ts'), true);
  assert.equal(exists('src/app/robots.ts'), true);
  assert.equal(exists('src/app/not-found.tsx'), true);
  assert.equal(exists('src/app/error.tsx'), true);
  assert.equal(exists('src/app/terms/page.tsx'), true);

  assert.equal(exists('check_db.js'), false);
  assert.equal(exists('src/components/ui/button.jsx'), false);
  assert.equal(exists('src/app/api/teachers/[id].js'), false);
  assert.equal(exists('src/app/api/teachers/[slug].ts'), false);
  assert.equal(exists('src/app/api/teachers/[id]/edit/page.jsx'), false);
});
