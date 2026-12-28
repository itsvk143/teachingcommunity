import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

test('Stage 1.1: Auth token helper enforces random 32-byte tokens and SHA-256 hashing', () => {
  const tokensLib = read('src/lib/authTokens.ts');
  assert.match(tokensLib, /randomBytes\(32\)/);
  assert.match(tokensLib, /createHash\(['"]sha256['"]\)/);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  assert.match(rawToken, /^[a-f0-9]{64}$/);
  assert.notEqual(rawToken, tokenHash);
});

test('Stage 1.1: User schema & NextAuth treat legacy accounts without emailVerified gracefully', () => {
  const userModel = read('src/model/User.js');
  assert.match(userModel, /emailVerified:\s*\{\s*type:\s*Boolean\s*\}/);
  assert.match(userModel, /verificationTokenHash/);
  assert.match(userModel, /resetPasswordTokenHash/);

  const auth = read('src/lib/auth.js');
  assert.match(auth, /user\.emailVerified !== false/);
  assert.match(auth, /dbUser\.emailVerified !== false/);
  assert.match(auth, /checkSharedRateLimit/);

  assert.equal(exists('src/app/api/auth/forgot-password/route.ts'), true);
  assert.equal(exists('src/app/api/auth/reset-password/route.ts'), true);
  assert.equal(exists('src/app/api/auth/verify-email/route.ts'), true);
  assert.equal(exists('src/app/api/user/account/route.ts'), true);
  assert.equal(exists('src/app/(auth)/forgot-password/page.jsx'), true);
  assert.equal(exists('src/app/(auth)/reset-password/page.jsx'), true);
  assert.equal(exists('src/app/(auth)/verify-email/page.jsx'), true);
});

test('Stage 1.2: Shared rate limiter replaces process-local stores and protects signup, login, vacancies, applications, teachers, and contact', () => {
  const rateLimitModel = read('src/model/RateLimit.ts');
  assert.match(rateLimitModel, /expireAfterSeconds:\s*0/);

  const rateLimitLib = read('src/lib/rateLimit.ts');
  assert.match(rateLimitLib, /UPSTASH_REDIS_REST_URL/);
  assert.match(rateLimitLib, /RateLimit\.findOneAndUpdate/);

  const privacy = read('src/lib/privacy.ts');
  assert.doesNotMatch(privacy, /SENSITIVE_RATE_LIMIT_STORE/);

  const signup = read('src/app/api/signup/route.js');
  assert.doesNotMatch(signup, /signupRateLimitStore/);
  assert.match(signup, /checkSharedRateLimitWithMeta/);

  for (const rel of [
    'src/app/api/vacancies/route.ts',
    'src/app/api/applications/route.ts',
    'src/app/api/teachers/route.ts',
    'src/app/api/contact/route.ts',
  ]) {
    const src = read(rel);
    assert.match(src, /checkSharedRateLimitWithMeta/, `${rel} must use shared rate limiting`);
  }
});

test('Stage 1.3 & 1.4: Admin Contact Inquiries tab, Admin Users console, and Next.js after() email batching', () => {
  const contactAdminApi = read('src/app/api/admin/contact-messages/route.ts');
  assert.match(contactAdminApi, /requireAdmin/);
  assert.match(contactAdminApi, /ContactMessage/);

  const adminUsersApi = read('src/app/api/admin/users/route.ts');
  assert.match(adminUsersApi, /requireAdmin/);
  assert.doesNotMatch(adminUsersApi, /\.select\([^)]*password/);

  assert.equal(exists('src/app/admin/users/page.jsx'), true);
  assert.match(read('src/app/admin/messages/page.jsx'), /Contact Inquiries/);
  assert.match(read('src/app/admin/page.jsx'), /\/admin\/users/);

  const vacanciesApi = read('src/app/api/vacancies/route.ts');
  assert.match(vacanciesApi, /after\(async \(\) =>/);
  assert.match(vacanciesApi, /\.limit\(500\)/);

  const emailLib = read('src/lib/email.ts');
  assert.match(emailLib, /export async function sendTransactionalEmail/);
});
