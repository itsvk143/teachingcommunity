import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Manual registration remains default, isolated from parsing, and never stores extracted resume text in browser storage', () => {
  const newPage = read('src/app/teachersadmin/new/page.jsx');
  assert.match(newPage, /useState\('manual'\)/);
  assert.match(newPage, /Default method/);
  assert.match(newPage, /Optional method/);
  assert.match(newPage, /registrationMethod === 'resume' && \(/);
  assert.match(newPage, /dirtyFields/);
  assert.doesNotMatch(newPage, /localStorage|sessionStorage|indexedDB|document\.cookie/);

  const panel = read('src/components/TeacherResumeAutofillPanel.jsx');
  assert.match(
    panel,
    /Your resume is processed temporarily to extract your professional information\. We do not permanently store your uploaded resume\. You can review and edit all extracted details before saving your profile\./
  );
  assert.match(panel, /URL\.revokeObjectURL/);
  assert.match(panel, /Accept All High-Confidence Fields/);
  assert.match(panel, /Clear Extracted Suggestions/);
  assert.match(panel, /Continue Registration/);
  assert.match(panel, /Keep Manual/);
  assert.match(panel, /Use Resume Suggestion/);
  assert.doesNotMatch(panel, /localStorage|sessionStorage|indexedDB|document\.cookie/);
});

test('Parse and Validate APIs enforce auth, suspension, rate limit, memory cleanup, and zero permanent storage', () => {
  const parseRoute = read('src/app/api/teacher/resume/parse/route.ts');
  assert.match(parseRoute, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(parseRoute, /checkSharedRateLimitWithMeta\(`resume_parse:/);
  assert.match(parseRoute, /fileBuffer\.fill\(0\)/);
  assert.match(parseRoute, /Cache-Control': 'no-store/);
  assert.doesNotMatch(parseRoute, /writeFile|createWriteStream|cloudinary|s3|gridfs|vercel\/blob/i);

  const validateRoute = read('src/app/api/teacher/resume/validate/route.ts');
  assert.match(validateRoute, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(validateRoute, /checkEndpointRateLimit\(`resume_validate:/);
  assert.match(validateRoute, /checkDuplicateTeacherProfile/);

  const model = read('src/model/Teacher.ts');
  assert.doesNotMatch(model, /rawResumeText|resumeBuffer|resumeFile|confidenceScore/i);

  const privacy = read('src/lib/privacy.ts');
  assert.doesNotMatch(privacy, /rawResumeText|temporaryFingerprint|confidenceMap/i);
});

test('Rule-based parsers and file validator modules exist and expose required modular components', () => {
  const requiredModules = [
    'src/lib/resume/resumeDictionaries.ts',
    'src/lib/resume/resumeFileValidator.ts',
    'src/lib/resume/resumeTextExtractor.ts',
    'src/lib/resume/resumeOCRProcessor.ts',
    'src/lib/resume/resumeSectionDetector.ts',
    'src/lib/resume/resumePersonalInfoParser.ts',
    'src/lib/resume/resumeEducationParser.ts',
    'src/lib/resume/resumeExperienceParser.ts',
    'src/lib/resume/resumeSubjectParser.ts',
    'src/lib/resume/resumeSkillsParser.ts',
    'src/lib/resume/resumeCertificationParser.ts',
    'src/lib/resume/resumeConfidenceScorer.ts',
    'src/lib/resume/resumeDuplicateDetector.ts',
    'src/lib/resume/resumeProfileMapper.ts',
    'src/lib/resume/index.ts',
  ];

  for (const mod of requiredModules) {
    assert.equal(fs.existsSync(path.join(ROOT, mod)), true, `Missing required module: ${mod}`);
  }

  const validatorSrc = read('src/lib/resume/resumeFileValidator.ts');
  assert.match(validatorSrc, /%PDF-/);
  assert.match(validatorSrc, /0x50.*0x4b.*0x03.*0x04/);
  assert.match(validatorSrc, /0xd0,\s*0xcf,\s*0x11,\s*0xe0/);
  assert.match(validatorSrc, /vbaProject\.bin/);
  assert.match(validatorSrc, /sha256/);

  const ocrSrc = read('src/lib/resume/resumeOCRProcessor.ts');
  assert.match(ocrSrc, /MAX_OCR_PAGES/);
  assert.match(ocrSrc, /OCR_TIMEOUT_MS/);
  assert.match(ocrSrc, /worker\.terminate/);
  assert.match(ocrSrc, /imageBuffer\.fill\(0\)/);
  assert.match(ocrSrc, /@tesseract\.js-data[\s\S]*eng/);

  const dupSrc = read('src/lib/resume/resumeDuplicateDetector.ts');
  assert.match(dupSrc, /Teacher\.exists/);
  assert.doesNotMatch(dupSrc, /(?:findOne|find)\([\s\S]*?\)\.select\([^)]*(?:phone|email|name)/);
});
