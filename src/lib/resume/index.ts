import { validateResumeBuffer } from '@/lib/resume/resumeFileValidator';
import { extractResumeText } from '@/lib/resume/resumeTextExtractor';
import { runPdfOcr } from '@/lib/resume/resumeOCRProcessor';
import { detectResumeSections } from '@/lib/resume/resumeSectionDetector';
import { parsePersonalInfo } from '@/lib/resume/resumePersonalInfoParser';
import { parseEducationInfo } from '@/lib/resume/resumeEducationParser';
import { parseExperienceInfo } from '@/lib/resume/resumeExperienceParser';
import { parseTeachingSubjectInfo } from '@/lib/resume/resumeSubjectParser';
import { parseSkillsInfo } from '@/lib/resume/resumeSkillsParser';
import { parseCertificationsAndAchievements } from '@/lib/resume/resumeCertificationParser';
import { scoreExtractedResumeFields } from '@/lib/resume/resumeConfidenceScorer';
import { mapParsedResumeToProfile, type ResumeParseResponsePayload } from '@/lib/resume/resumeProfileMapper';

export * from '@/lib/resume/resumeDictionaries';
export * from '@/lib/resume/resumeFileValidator';
export * from '@/lib/resume/resumeTextExtractor';
export * from '@/lib/resume/resumeOCRProcessor';
export * from '@/lib/resume/resumeSectionDetector';
export * from '@/lib/resume/resumePersonalInfoParser';
export * from '@/lib/resume/resumeEducationParser';
export * from '@/lib/resume/resumeExperienceParser';
export * from '@/lib/resume/resumeSubjectParser';
export * from '@/lib/resume/resumeSkillsParser';
export * from '@/lib/resume/resumeCertificationParser';
export * from '@/lib/resume/resumeConfidenceScorer';
export * from '@/lib/resume/resumeDuplicateDetector';
export * from '@/lib/resume/resumeProfileMapper';

export function parseResumeFromText(params: {
  text: string;
  extractionMethod: 'pdf_text' | 'docx_text' | 'doc_text' | 'pdf_ocr';
  pageCount: number;
  temporaryFingerprint: string;
  warnings?: string[];
}): ResumeParseResponsePayload {
  const sections = detectResumeSections(params.text);
  const personal = parsePersonalInfo(sections);
  const education = parseEducationInfo(sections);
  const experience = parseExperienceInfo(sections);
  const teaching = parseTeachingSubjectInfo(sections);
  const skills = parseSkillsInfo(sections);
  const extras = parseCertificationsAndAchievements(sections);

  const suggestions = mapParsedResumeToProfile({
    personal,
    education,
    experience,
    teaching,
    skills,
    extras,
  });

  const confidence = scoreExtractedResumeFields({
    extractionMethod: params.extractionMethod,
    personal,
    education,
    experience,
    teaching,
    skills,
    extras,
  });

  const warnings = [...(params.warnings || [])];
  if (experience.inconsistencyFlag) {
    warnings.push(experience.inconsistencyFlag);
  }

  return {
    suggestions,
    confidence,
    meta: {
      extractionMethod: params.extractionMethod,
      pageCount: params.pageCount,
      temporaryFingerprint: params.temporaryFingerprint,
      warnings,
      inconsistencyFlag: experience.inconsistencyFlag,
    },
  };
}

/**
 * In-memory, zero-storage resume processing pipeline.
 * Wipes the uploaded buffer and discards raw text before returning structured suggestions.
 */
export async function processUploadedResumeBuffer(
  buffer: Buffer,
  filename: string,
  declaredMimeType = ''
): Promise<
  | { ok: true; result: ResumeParseResponsePayload }
  | { ok: false; status: 400 | 413 | 415 | 422; error: string }
> {
  try {
    const validated = validateResumeBuffer(buffer, filename, declaredMimeType);
    if (!validated.ok) {
      return { ok: false, status: validated.status, error: validated.error };
    }

    const extracted = await extractResumeText(buffer, validated.file.extension);
    if (!extracted.ok) {
      return { ok: false, status: 422, error: extracted.error };
    }

    let workingText = extracted.text;
    let method = extracted.extractionMethod;
    const warnings = [...extracted.warnings];

    if (validated.file.extension === 'pdf' && extracted.needsOcr) {
      const ocr = await runPdfOcr(buffer);
      if (!ocr.ok) {
        if (!workingText.trim()) {
          return { ok: false, status: 422, error: ocr.error };
        }
        warnings.push(ocr.error);
      } else {
        workingText = ocr.text;
        method = 'pdf_ocr';
        warnings.push(...ocr.warnings);
      }
    }

    const parsed = parseResumeFromText({
      text: workingText,
      extractionMethod: method,
      pageCount: extracted.pageCount,
      temporaryFingerprint: validated.file.sha256Fingerprint,
      warnings,
    });

    // Discard working raw text reference immediately
    workingText = '';

    return { ok: true, result: parsed };
  } finally {
    // Guaranteed cleanup: zero out buffer contents in memory
    if (Buffer.isBuffer(buffer)) {
      buffer.fill(0);
    }
  }
}
