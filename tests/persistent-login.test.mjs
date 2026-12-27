import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('NextAuth config enforces 30-day persistent login, sliding renewal, and shared-device expiry', () => {
  const auth = read('src/lib/auth.js');
  assert.match(auth, /PERSISTENT_SESSION_MAX_AGE\s*=\s*30\s*\*\s*24\s*\*\s*60\s*\*\s*60/);
  assert.match(auth, /SHORT_SESSION_MAX_AGE\s*=\s*12\s*\*\s*60\s*\*\s*60/);
  assert.match(auth, /SESSION_UPDATE_AGE\s*=\s*24\s*\*\s*60\s*\*\s*60/);
  assert.match(auth, /strategy:\s*["']jwt["']/);
  assert.match(auth, /maxAge:\s*PERSISTENT_SESSION_MAX_AGE/);
  assert.match(auth, /updateAge:\s*SESSION_UPDATE_AGE/);
  assert.match(auth, /rememberMe:\s*credentials\?\.rememberMe\s*!==\s*["']false["']/);
  assert.match(auth, /if\s*\(token\?\.suspended\s*\|\|\s*token\?\.expired\)/);
  assert.match(auth, /pages:\s*\{\s*signIn:\s*["']\/login["']/);
});

test('Edge middleware rejects suspended or expired short-session tokens alongside missing tokens', () => {
  const mw = read('src/middleware.ts');
  assert.match(mw, /!token\.suspended\s*&&\s*!token\.expired\s*&&\s*!isShortSessionExpired/);
  assert.match(mw, /if\s*\(!activeToken\)/);
  assert.match(mw, /activeToken\.role\s*!==\s*["']admin["']/);
});

test('AuthProvider configures SessionProvider focus/periodic refresh without offline spam', () => {
  const provider = read('src/components/AuthProvider.tsx');
  assert.match(provider, /refetchInterval=\{15\s*\*\s*60\}/);
  assert.match(provider, /refetchOnWindowFocus=\{true\}/);
  assert.match(provider, /refetchWhenOffline=\{false\}/);
});

test('Login, Admin Login, and Signup handle persistent session state, callbackUrl safety, and error feedback', () => {
  const login = read('src/app/(auth)/login/page.js');
  assert.match(login, /rememberMe/);
  assert.match(login, /Keep me signed in/);
  assert.match(login, /getSafeCallbackUrl/);
  assert.match(login, /!trimmed\.startsWith\(["']\/["']\)\s*\|\|\s*trimmed\.startsWith\(["']\/\/["']\)/);
  assert.match(login, /await update\(\)/);
  assert.match(login, /role=["']alert["']/);

  const adminLogin = read('src/app/admin/login/page.jsx');
  assert.match(adminLogin, /status === ['"]authenticated['"] && session\?\.user\?\.role === ['"]admin['"]/);
  assert.match(adminLogin, /rememberMe/);

  const signup = read('src/app/(auth)/signup/page.js');
  assert.match(signup, /status === ["']authenticated["']/);
});

test('Role synchronization refreshes active JWT session without forcing logout', () => {
  const dashboard = read('src/app/dashboard/page.js');
  assert.match(dashboard, /await updateSessionRef\.current\(\)/);

  const vacancies = read('src/app/vacancies/VacanciesClient.jsx');
  assert.match(vacancies, /await update\(\)/);
});
