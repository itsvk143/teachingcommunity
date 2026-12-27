import type { ParsedPersonalInfo } from '@/lib/resume/resumePersonalInfoParser';
import type { ParsedEducationInfo } from '@/lib/resume/resumeEducationParser';
import type { ParsedExperienceInfo } from '@/lib/resume/resumeExperienceParser';
import type { ParsedTeachingSubjectInfo } from '@/lib/resume/resumeSubjectParser';
import type { ParsedSkillsInfo } from '@/lib/resume/resumeSkillsParser';
import type { ParsedCertificationsAndAchievements } from '@/lib/resume/resumeCertificationParser';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface FieldConfidenceMeta {
  level: ConfidenceLevel;
  reason: string;
  requiresVerification: boolean;
}

export interface ConfidenceSignalsInput {
  extractionMethod: 'pdf_text' | 'docx_text' | 'doc_text' | 'pdf_ocr';
  personal: ParsedPersonalInfo;
  education: ParsedEducationInfo;
  experience: ParsedExperienceInfo;
  teaching: ParsedTeachingSubjectInfo;
  skills: ParsedSkillsInfo;
  extras: ParsedCertificationsAndAchievements;
}

function makeConfidence(level: ConfidenceLevel, reason: string, isOcr: boolean): FieldConfidenceMeta {
  const downgraded: ConfidenceLevel = isOcr && level === 'high' ? 'medium' : level;
  return {
    level: downgraded,
    reason: isOcr ? `${reason} (OCR extracted — please verify)` : reason,
    requiresVerification: downgraded === 'low',
  };
}

export function scoreExtractedResumeFields(input: ConfidenceSignalsInput): Record<string, FieldConfidenceMeta> {
  const isOcr = input.extractionMethod === 'pdf_ocr';
  const scores: Record<string, FieldConfidenceMeta> = {};

  if (input.personal.name.value) {
    scores.name = makeConfidence(
      input.personal.name.source === 'labeled' ? 'high' : 'medium',
      input.personal.name.source === 'labeled' ? 'Explicitly labeled Name field' : 'Inferred from top header line',
      isOcr
    );
  }

  if (input.personal.email.value) {
    scores.email = makeConfidence(
      input.personal.email.source === 'labeled' ? 'high' : 'high',
      'Validated email pattern match',
      isOcr
    );
  }

  if (input.personal.phone.value) {
    scores.phone = makeConfidence(
      input.personal.phone.source === 'labeled' ? 'high' : 'medium',
      input.personal.phone.source === 'labeled'
        ? 'Labeled phone number matched 10-digit format'
        : '10-digit phone pattern without label',
      isOcr
    );
  }

  if (input.personal.whatsapp.value) {
    scores.whatsapp = makeConfidence('high', 'Explicitly labeled WhatsApp number', isOcr);
  }

  if (input.personal.city.value) {
    scores.city = makeConfidence('high', 'Matched city directory entry', isOcr);
  }
  if (input.personal.state.value) {
    scores.state = makeConfidence(
      input.personal.state.matchedFrom === 'city_lookup' || input.personal.state.matchedFrom === 'dictionary'
        ? 'high'
        : 'medium',
      'Matched state directory entry',
      isOcr
    );
  }
  if (input.personal.country.value) {
    scores.country = makeConfidence(
      input.personal.country.matchedFrom === 'explicit' ? 'high' : 'medium',
      input.personal.country.matchedFrom === 'explicit' ? 'Explicit country mention' : 'Inferred from Indian state/city',
      isOcr
    );
  }

  if (input.personal.languages.value.length > 0) {
    scores.languages = makeConfidence(
      input.personal.languages.source === 'section' ? 'high' : 'medium',
      input.personal.languages.source === 'section' ? 'Matched inside Languages section' : 'Matched in document text',
      isOcr
    );
  }

  if (input.education.ug) {
    const hasYearAndCollege = Boolean(input.education.ug.year && input.education.ug.college);
    scores['qualifications.ug'] = makeConfidence(
      input.education.sectionPresent && hasYearAndCollege ? 'high' : input.education.sectionPresent ? 'medium' : 'low',
      hasYearAndCollege ? 'Degree, institution, and year detected' : 'Partial graduation details detected',
      isOcr
    );
  }

  if (input.education.pg) {
    scores['qualifications.pg'] = makeConfidence(
      input.education.sectionPresent && input.education.pg.college ? 'high' : 'medium',
      'Postgraduate qualification detected in education text',
      isOcr
    );
  }

  if (input.education.doctorate) {
    scores['qualifications.doctorate'] = makeConfidence('medium', 'Doctorate qualification detected', isOcr);
  }

  if (input.education.professional.length > 0) {
    scores['qualifications.professional'] = makeConfidence(
      input.education.sectionPresent ? 'high' : 'medium',
      'Professional teaching credential matched dictionary',
      isOcr
    );
  }

  if (input.experience.workHistory.length > 0) {
    const hasDates = input.experience.workHistory.every((w) => Boolean(w.startDate));
    scores.workHistory = makeConfidence(
      input.experience.sectionPresent && hasDates && !input.experience.inconsistencyFlag ? 'high' : hasDates ? 'medium' : 'low',
      input.experience.inconsistencyFlag
        ? input.experience.inconsistencyFlag
        : hasDates
          ? 'Dated employment entries extracted cleanly'
          : 'Employment dates incomplete',
      isOcr
    );
  }

  if (input.experience.experienceYears) {
    const level: ConfidenceLevel = input.experience.inconsistencyFlag
      ? 'low'
      : input.experience.statedYears !== null && input.experience.calculatedMonths > 0
        ? 'high'
        : input.experience.statedYears !== null
          ? 'medium'
          : 'low';
    scores.experience = makeConfidence(
      level,
      input.experience.inconsistencyFlag || 'Derived from stated/calculated teaching experience',
      isOcr
    );
  }

  if (input.experience.currentInstitute) {
    scores.currentInstitute = makeConfidence(
      input.experience.sectionPresent ? 'medium' : 'low',
      'Most recent organization from work history',
      isOcr
    );
  }

  if (input.teaching.subjects.length > 0) {
    scores.subject = makeConfidence(
      input.teaching.sectionPresent || input.teaching.subjects.length >= 1 ? 'high' : 'medium',
      'Matched canonical teaching subject dictionary',
      isOcr
    );
  }

  if (input.teaching.exams.length > 0) {
    scores.exams = makeConfidence('medium', 'Matched examination dictionary', isOcr);
  }

  if (input.teaching.boards.length > 0) {
    scores.boards = makeConfidence('high', 'Matched recognized education board', isOcr);
  }

  if (input.teaching.classLevels.length > 0) {
    scores.classLevels = makeConfidence('medium', 'Matched class/grade level patterns', isOcr);
  }

  if (input.teaching.suggestedCategory) {
    scores.category = makeConfidence(
      input.teaching.exams.length > 0 && input.teaching.classLevels.length > 0 ? 'medium' : 'low',
      'Suggested Teaching Category from subjects/exams — please confirm',
      isOcr
    );
  }

  if (input.skills.skills.length > 0) {
    scores.skills = makeConfidence(
      input.skills.sectionPresent ? 'high' : 'medium',
      input.skills.sectionPresent ? 'Extracted from Skills section' : 'Matched skill keywords in profile',
      isOcr
    );
  }

  if (input.extras.certifications.length > 0) {
    scores.certifications = makeConfidence(
      input.extras.certificationsSectionPresent ? 'high' : 'medium',
      'Extracted certifications and credentials',
      isOcr
    );
  }

  if (input.extras.achievements.length > 0) {
    scores.achievements = makeConfidence(
      input.extras.achievementsSectionPresent ? 'medium' : 'low',
      'Extracted achievement statements',
      isOcr
    );
  }

  return scores;
}
