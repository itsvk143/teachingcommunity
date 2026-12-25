import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(
    (id) => {
      if (id in mocks) return mocks[id];
      if (id.startsWith('@/')) {
        const mapped = path.join('src', id.slice(2));
        if (fs.existsSync(path.join(ROOT, `${mapped}.ts`))) {
          return loadTsModule(`${mapped}.ts`, mocks);
        }
      }
      return require(id);
    },
    mod,
    mod.exports
  );
  return mod.exports;
}

const utilsMod = loadTsModule('src/lib/teacherProfileUtils.ts');
const summaryMod = loadTsModule('src/lib/teacherSummary.ts');

const {
  validateWorkHistory,
  calculateNonOverlappingExperience,
  buildWorkTimeline,
  groupExamsByCategory,
} = utilsMod;

const { generateTeacherSummaryDraft, computeSummarySourceFingerprint } = summaryMod;

test('Hybrid Summary generator uses only verified fields and omits missing ones without fabrication', () => {
  // Complete Chemistry educator
  const fullDraft = generateTeacherSummaryDraft({
    name: 'VIKASH KUMAR',
    designation: 'LECTURER',
    subject: ['Chemistry'],
    experience: '10',
    qualifications: {
      ug: { degree: 'B.Tech', specialization: 'Chemical Engineering', college: 'NIT Rourkela', year: '2016' },
    },
    exams: ['JEE Mains', 'JEE Advanced', 'NEET UG'],
    workHistory: [
      { organization: 'Aakash Institute, Bhubaneswar', designation: 'Senior Chemistry Lecturer', startDate: '2022-06', isCurrent: true },
      { organization: 'Narayana Institute', designation: 'Senior Chemistry Lecturer', startDate: '2021-05', endDate: '2022-05', isCurrent: false },
    ],
  });

  assert.match(fullDraft, /Chemistry educator with 10 years of teaching experience/);
  assert.match(fullDraft, /B\.Tech in Chemical Engineering from NIT Rourkela/);
  assert.match(fullDraft, /JEE Mains, JEE Advanced and NEET UG/);
  assert.match(fullDraft, /Aakash Institute, Bhubaneswar and Narayana Institute/);
  assert.doesNotMatch(fullDraft, /prestigious|reputed|leading/i);

  // Missing qualifications, no employment history, no experience specified
  const minimalDraft = generateTeacherSummaryDraft({
    name: 'Priya Sen',
    subject: ['Mathematics'],
    exams: ['CBSE (Class 1-10)', 'NTSE'],
  });
  assert.match(minimalDraft, /Mathematics educator focused on examination preparation|Mathematics educator, specializing/);
  assert.doesNotMatch(minimalDraft, /Holds|Academic qualifications|Professional experience|0 years/);
});

test('Work Experience validates dates, sorts chronologically, prevents double-counting overlaps, and supports legacy profiles', () => {
  const refNow = new Date('2026-12-01T00:00:00Z');

  // Overlapping ranges: [2020-01..2022-12] (36m) + [2021-06..2023-06] (25m) -> Union [2020-01..2023-06] = 42m = 3 yrs 6 mos
  const exp = calculateNonOverlappingExperience(
    [
      { organization: 'Inst A', startDate: '2020-01', endDate: '2022-12', isCurrent: false },
      { organization: 'Inst B', startDate: '2021-06', endDate: '2023-06', isCurrent: false },
    ],
    refNow
  );
  assert.equal(exp.totalMonths, 42);
  assert.equal(exp.formattedYears, '3 yrs 6 mos');

  // Chronological order (Current first, then descending)
  const timeline = buildWorkTimeline({
    workHistory: [
      { organization: 'Resonance Edv', designation: 'Chemistry Lecturer', startDate: '2016-06', endDate: '2019-01', isCurrent: false },
      { organization: 'Aakash Institute, Bhubaneswar', designation: 'Senior Chemistry Lecturer', startDate: '2022-06', isCurrent: true },
      { organization: 'Narayana Institute', designation: 'Senior Chemistry Lecturer', startDate: '2021-05', endDate: '2022-05', isCurrent: false },
    ],
  });
  assert.deepEqual(
    timeline.map((t) => t.organization),
    ['Aakash Institute, Bhubaneswar', 'Narayana Institute', 'Resonance Edv']
  );
  assert.equal(timeline[0].periodLabel, 'Jun 2022 – Present');
  assert.equal(timeline[1].periodLabel, 'May 2021 – May 2022');
  assert.equal(timeline[2].periodLabel, 'Jun 2016 – Jan 2019');

  // Legacy fallback without fabricating dates
  const legacyTimeline = buildWorkTimeline({
    currentInstitute: 'AAKASH INSTITUTE',
    currentlyWorkingIn: 'Offline Coaching',
    previousInstitutes: 'NARAYANA INSTITUTE',
    designation: 'LECTURER',
  });
  assert.equal(legacyTimeline.length, 2);
  assert.equal(legacyTimeline[0].periodLabel, '');
  assert.equal(legacyTimeline[0].isCurrent, true);

  // Validation catches endDate < startDate and future dates
  assert.equal(
    validateWorkHistory([{ organization: 'Test', startDate: '2022-05', endDate: '2021-01' }], refNow).ok,
    false
  );
  assert.equal(
    validateWorkHistory([{ organization: 'Future', startDate: '2028-01', isCurrent: true }], refNow).ok,
    false
  );
  assert.equal(validateWorkHistory([{ organization: '  ' }], refNow).ok, false);
});

test('Exams Taught grouping classifies saved exams cleanly without duplication or invented exams', () => {
  const groups = groupExamsByCategory([
    'JEE Mains',
    'JEE Advanced',
    'jee mains', // duplicate case
    'NEET UG',
    'CBSE / ISC Class 11-12 (Science)',
    'State CETs (MHT-CET, KCET, WBJEE, GUJCET, etc.)',
    'BITSAT / VITEEE / SRMJEEE',
    'CUET UG (Science Domain)',
  ]);

  assert.deepEqual(
    groups.map((g) => g.category),
    ['JEE', 'Medical', 'School Boards', 'State CET', 'Other Entrance Examinations']
  );
  assert.deepEqual(groups[0].exams, ['JEE Mains', 'JEE Advanced']);
  assert.deepEqual(groups[1].exams, ['NEET UG']);
  assert.deepEqual(groups[4].exams, ['BITSAT / VITEEE / SRMJEEE', 'CUET UG (Science Domain)']);
});

test('Privacy, authorization, and preservation contracts hold across Teacher Summary API & UI', () => {
  const summaryRoute = read('src/app/api/teachers/[id]/summary/route.ts');
  assert.match(summaryRoute, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(summaryRoute, /isOwnerOrAdmin/);
  assert.match(summaryRoute, /isValidObjectId\(id\)/);
  assert.match(summaryRoute, /checkEndpointRateLimit/);
  // generate_draft must not write `about:`
  const generateBlock = summaryRoute.split("action === 'generate_draft'")[1].split("action === 'save_summary'")[0];
  assert.doesNotMatch(generateBlock, /\babout:\s/);

  const privacy = read('src/lib/privacy.ts');
  assert.match(privacy, /result\.aboutDraft\s*=\s*raw\.aboutDraft/);
  // aboutDraft must only be set inside `if (owner || viewer.isAdmin)`
  const ownerSection = privacy.split('if (owner || viewer.isAdmin)')[1];
  assert.match(ownerSection, /result\.aboutDraft/);

  const view = read('src/components/TeacherProfileView.jsx');
  assert.doesNotMatch(view, /teacher\.aboutDraft.*publishedAbout|publishedAbout\s*=\s*.*aboutDraft/);
  assert.match(view, /buildWorkTimeline/);
  assert.match(view, /groupExamsByCategory/);

  assert.ok(computeSummarySourceFingerprint({ subject: ['Chemistry'] }).length > 0);
});
