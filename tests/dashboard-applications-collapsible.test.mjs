import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Dashboard renders My Applications inside the top Welcome card with no duplicate sidebar copy', () => {
  const page = read('src/app/dashboard/page.js');

  const headingMatches = page.match(/>My Applications</g) || [];
  assert.equal(headingMatches.length, 1, 'Expected exactly one My Applications heading element (no duplicate sidebar section)');
  assert.doesNotMatch(page, /RIGHT COLUMN 3: My Applications/);

  assert.match(page, /useState\(false\)/, 'My Applications must default to collapsed (false)');
  assert.match(page, /id="my-applications-toggle"/);
  assert.match(page, /aria-expanded=\{applicationsExpanded\}/);
  assert.match(page, /aria-controls="my-applications-panel"/);
  assert.match(page, /id="my-applications-panel"/);
  assert.match(page, /aria-hidden=\{!applicationsExpanded\}/);
  assert.match(page, /aria-label="Add application"/);
  assert.match(page, /transition-all duration-300/);
  assert.match(page, /grid-rows-\[1fr\] opacity-100 visible/);
  assert.match(page, /grid-rows-\[0fr\] opacity-0 invisible/);

  // Ensure no numerical application count or summary string is rendered
  assert.doesNotMatch(page, /userApplications\.length\s*\}\s*application/i);
  assert.doesNotMatch(page, /\{userApplications\.length\}/);
});
