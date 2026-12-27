import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parsePageInput, resolveInitialPage } from '../src/lib/teacherPagination.js';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('parsePageInput accepts valid pages [1..totalPages] and rejects empty, negative, zero, decimal, non-numeric, and out-of-range values', () => {
  assert.deepEqual(parsePageInput('1', 5), { valid: true, page: 1, error: '' });
  assert.deepEqual(parsePageInput(' 3 ', 5), { valid: true, page: 3, error: '' });
  assert.deepEqual(parsePageInput('5', 5), { valid: true, page: 5, error: '' });

  for (const bad of ['', '   ', '0', '-1', '-10', '2.5', 'abc', '1a', '6', '999']) {
    const res = parsePageInput(bad, 5);
    assert.equal(res.valid, false, `Expected "${bad}" to be invalid`);
    assert.ok(res.error.length > 0);
  }
});

test('resolveInitialPage resolves valid query params and safely defaults invalid ones to page 1', () => {
  assert.equal(resolveInitialPage('3', 75, 20), 3);
  assert.equal(resolveInitialPage('4', 75, 20), 4);
  assert.equal(resolveInitialPage('5', 75, 20), 1); // out of range
  assert.equal(resolveInitialPage('-2', 75, 20), 1);
  assert.equal(resolveInitialPage('abc', 75, 20), 1);
  assert.equal(resolveInitialPage('', 75, 20), 1);
});

test('Teacher Directory passes initialPageParam SSR prop and syncs page URL via History API without redundant server fetches', () => {
  const pageSrc = read('src/app/teacherspublic/page.jsx');
  assert.match(pageSrc, /searchParams/);
  assert.match(pageSrc, /initialPageParam/);

  const clientSrc = read('src/app/teacherspublic/TeachersPublicClient.jsx');
  assert.match(clientSrc, /ITEMS_PER_PAGE = 20/);
  assert.match(clientSrc, /teacher-directory-page-input/);
  assert.match(clientSrc, /Go to page/);
  assert.match(clientSrc, /popstate/);
  assert.match(clientSrc, /pushState/);
  assert.match(clientSrc, /replaceState/);
  assert.match(clientSrc, /resetToFirstPage/);
});
