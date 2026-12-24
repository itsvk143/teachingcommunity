import test from 'node:test';
import assert from 'node:assert/strict';

// Pure logic extracted/mirrored from src/lib/security.ts to verify runtime behavior
// without requiring Next.js/Mongoose dependencies in an offline environment.
function escapeRegex(input, maxLength = 100) {
  const trimmed = input.trim().slice(0, maxLength);
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickAllowedFields(body, allowedFields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const result = {};
  for (const key of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
      result[key] = body[key];
    }
  }
  return result;
}

function isOwnerOrAdmin(user, ownership) {
  if (user.role === 'admin') return true;
  if (ownership.ownerId && user.id && String(ownership.ownerId) === String(user.id)) return true;
  if (
    ownership.ownerEmail &&
    user.email &&
    ownership.ownerEmail.trim().toLowerCase() === user.email.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

test('escapeRegex neutralizes ReDoS and regex metacharacters', () => {
  const malicious = '^(a+)+$|[.*+?{}()]\\';
  const escaped = escapeRegex(malicious);
  assert.doesNotThrow(() => new RegExp(`^${escaped}$`, 'i'));
  const re = new RegExp(`^${escaped}$`, 'i');
  assert.equal(re.test(malicious), true);
  assert.equal(re.test('anything else'), false);

  const oversized = 'a'.repeat(500);
  assert.equal(escapeRegex(oversized, 100).length, 100);
});

test('escapeHtml neutralizes script and HTML injection in email templates', () => {
  const xss = '<script>alert("xss")</script> & <img src=x onerror=\'alert(1)\'>';
  const out = escapeHtml(xss);
  assert.equal(out.includes('<'), false);
  assert.equal(out.includes('>'), false);
  assert.match(out, /&lt;script&gt;/);
  assert.match(out, /&amp;/);
  assert.match(out, /&#39;/);
  assert.match(out, /&quot;/);
});

test('pickAllowedFields strips mass-assignment privileged keys', () => {
  const payload = {
    name: 'Test Teacher',
    city: 'Delhi',
    isVerified: true,
    is_verified: true,
    is_approved: true,
    isApproved: true,
    role: 'admin',
    email: 'hijack@example.com',
    owner_user_id: '000000000000000000000001',
    __proto__: { polluted: true },
  };
  const filtered = pickAllowedFields(payload, ['name', 'city']);
  assert.deepEqual(filtered, { name: 'Test Teacher', city: 'Delhi' });
  assert.equal('isVerified' in filtered, false);
  assert.equal('role' in filtered, false);
  assert.equal('email' in filtered, false);
});

test('isOwnerOrAdmin enforces strict ownership and admin override', () => {
  const owner = { id: 'user-1', email: 'User@Example.com', role: 'teacher' };
  const other = { id: 'user-2', email: 'other@example.com', role: 'teacher' };
  const admin = { id: 'admin-1', email: 'admin@example.com', role: 'admin' };

  assert.equal(isOwnerOrAdmin(owner, { ownerEmail: 'user@example.com' }), true);
  assert.equal(isOwnerOrAdmin(owner, { ownerId: 'user-1' }), true);
  assert.equal(isOwnerOrAdmin(other, { ownerEmail: 'user@example.com', ownerId: 'user-1' }), false);
  assert.equal(isOwnerOrAdmin(admin, { ownerEmail: 'user@example.com', ownerId: 'user-1' }), true);
});
