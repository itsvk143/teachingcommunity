import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  COUNTRY_OPTIONS,
  INDIAN_LOCATIONS,
  STATES,
  TEACHER_LANGUAGE_OPTIONS,
  getCitiesForState,
  getStatesForCountry,
  normalizeLanguagesInput,
} from '../src/utils/locations.js';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Location data supports India default, all Indian states/UTs, and international locations', () => {
  assert.equal(COUNTRY_OPTIONS[0], 'India');
  assert.equal(COUNTRY_OPTIONS.includes('United States'), true);
  assert.equal(COUNTRY_OPTIONS.includes('United Kingdom'), true);
  assert.equal(COUNTRY_OPTIONS.includes('United Arab Emirates'), true);
  assert.equal(COUNTRY_OPTIONS.includes('Other'), true);

  // Supports all 28 Indian states + 8 union territories (36 entries)
  assert.equal(STATES.length, 36);
  for (const ut of [
    'Andaman & Nicobar Islands',
    'Chandigarh',
    'Dadra & Nagar Haveli and Daman & Diu',
    'Delhi',
    'Jammu & Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry',
  ]) {
    assert.equal(STATES.includes(ut), true, `Missing Union Territory: ${ut}`);
    assert.ok(INDIAN_LOCATIONS[ut].length > 0, `Missing cities for UT: ${ut}`);
  }

  assert.deepEqual(getStatesForCountry('India'), STATES);
  assert.ok(getStatesForCountry('United States').includes('California'));
  assert.ok(getCitiesForState('United States', 'California').includes('Los Angeles'));
  assert.ok(getCitiesForState('India', 'Maharashtra').includes('Pune'));
  assert.deepEqual(getStatesForCountry('Other'), []);
});

test('Languages Known options and normalization cover all required languages and custom Other entries', () => {
  const expectedLanguages = [
    'English',
    'Hindi',
    'Bengali',
    'Assamese',
    'Odia',
    'Tamil',
    'Telugu',
    'Kannada',
    'Malayalam',
    'Marathi',
    'Gujarati',
    'Punjabi',
    'Urdu',
    'Sanskrit',
    'Other',
  ];
  assert.deepEqual(TEACHER_LANGUAGE_OPTIONS, expectedLanguages);

  assert.deepEqual(
    normalizeLanguagesInput(['English', 'Hindi', 'Other'], 'French, German, english'),
    ['English', 'Hindi', 'French', 'German']
  );
  assert.deepEqual(normalizeLanguagesInput(['Other'], '   '), []);
});

test('Teacher model, privacy sanitizer, API routes, and form include Country, State, City, and Languages', () => {
  const modelSrc = read('src/model/Teacher.ts');
  assert.match(modelSrc, /country:\s*\{[^}]*default:\s*['"]India['"]/);
  assert.match(modelSrc, /languages:\s*\{[^}]*type:\s*\[String\]/);

  const privacySrc = read('src/lib/privacy.ts');
  assert.match(privacySrc, /country:\s*raw\.country/);
  assert.match(privacySrc, /languages:\s*Array\.isArray\(raw\.languages\)/);

  const postRoute = read('src/app/api/teachers/route.ts');
  assert.match(postRoute, /'country'/);
  assert.match(postRoute, /'languages'/);
  assert.match(postRoute, /Country, State, and City are required/);
  assert.match(postRoute, /At least one language known is required/);

  const putRoute = read('src/app/api/teachers/[id]/route.ts');
  assert.match(putRoute, /'country'/);
  assert.match(putRoute, /'languages'/);

  const formSrc = read('src/app/teachersadmin/new/page.jsx');
  assert.match(formSrc, /SearchableComboSelect/);
  assert.match(formSrc, /SearchableMultiSelect/);
  assert.match(formSrc, /label="Languages Known"/);
  assert.match(formSrc, /country:\s*'India'/);
  assert.match(formSrc, /handleCountryChange/);
  assert.match(formSrc, /handleStateChange/);
});
