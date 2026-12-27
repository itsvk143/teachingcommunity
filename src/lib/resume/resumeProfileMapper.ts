import { EDUCATION_CONFIG } from '@/utils/educationConfig';
import { TEACHING_CATEGORIES } from '@/utils/teachingCategories';
import type { WorkHistoryEntry, CertificationEntry } from '@/lib/teacherProfileUtils';
import type { ParsedPersonalInfo } from '@/lib/resume/resumePersonalInfoParser';
import type { ParsedEducationInfo } from '@/lib/resume/resumeEducationParser';
import type { ParsedExperienceInfo } from '@/lib/resume/resumeExperienceParser';
import type { ParsedTeachingSubjectInfo } from '@/lib/resume/resumeSubjectParser';
import type { ParsedSkillsInfo } from '@/lib/resume/resumeSkillsParser';
import type { ParsedCertificationsAndAchievements } from '@/lib/resume/resumeCertificationParser';
import type { FieldConfidenceMeta } from '@/lib/resume/resumeConfidenceScorer';

export interface MappedTeacherSuggestions {
  name?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  country?: string;
  state?: string;
  city?: string;
  languages?: string[];
  qualifications?: {
    ug?: { degree: string; specialization: string; college: string; year: string };
    pg?: { degree: string; specialization: string; college: string; year: string };
    doctorate?: { degree: string; specialization: string; college: string; year: string };
    professional?: Array<{ degree: string; specialization: string; college: string; year: string }>;
  };
  class10?: { boardUniv: string; year: string; percentage: string; medium: string; schoolName: string };
  class12?: { boardUniv: string; year: string; percentage: string; medium: string; schoolName: string };
  maxQualification?: string;
  graduationQualification?: string;
  maxQualificationCollege?: string;
  graduationCollege?: string;
  category?: string;
  designation?: string;
  subject?: string[];
  exams?: string[];
  experience?: string;
  currentInstitute?: string;
  previousInstitutes?: string;
  workHistory?: WorkHistoryEntry[];
  boards?: string[];
  classLevels?: string[];
  skills?: string[];
  certifications?: CertificationEntry[];
  achievements?: string[];
}

export interface ResumeParseResponsePayload {
  suggestions: MappedTeacherSuggestions;
  confidence: Record<string, FieldConfidenceMeta>;
  meta: {
    extractionMethod: 'pdf_text' | 'docx_text' | 'doc_text' | 'pdf_ocr';
    pageCount: number;
    temporaryFingerprint: string;
    warnings: string[];
    inconsistencyFlag: string | null;
  };
}

function mapUgDegreeToConfig(degree: string): string {
  const allowed = (EDUCATION_CONFIG.UG.degrees as Array<{ degree: string }>).map((d) => d.degree);
  if (allowed.includes(degree)) return degree;
  return degree ? 'Other' : '';
}

function mapSubjectsForCategory(
  categoryKey: string,
  extractedSubjects: string[],
  extractedExams: string[]
): { exams: string[]; subjects: string[] } {
  const cat = (TEACHING_CATEGORIES as Record<
    string,
    { exams?: string[]; subjects?: string[]; exam_subject_map?: Array<{ exam_name: string; subjects: string[] }> }
  >)[categoryKey];

  if (!cat) {
    return { exams: extractedExams, subjects: extractedSubjects };
  }

  if (cat.exam_subject_map) {
    const validExamNames = cat.exam_subject_map.map((e) => e.exam_name);
    const matchedExams = extractedExams.filter((e) => validExamNames.includes(e));

    // Match subjects against selected exams (or all exams in category if none matched yet)
    const poolItems =
      matchedExams.length > 0
        ? cat.exam_subject_map.filter((item) => matchedExams.includes(item.exam_name))
        : cat.exam_subject_map;
    const poolSubjects = new Set<string>();
    for (const item of poolItems) {
      for (const s of item.subjects) poolSubjects.add(s);
    }

    const matchedSubjects: string[] = [];
    for (const candidate of extractedSubjects) {
      for (const allowedSub of poolSubjects) {
        if (
          allowedSub.toLowerCase() === candidate.toLowerCase() ||
          allowedSub.toLowerCase().includes(candidate.toLowerCase())
        ) {
          matchedSubjects.push(allowedSub);
        }
      }
    }

    return {
      exams: matchedExams,
      subjects: Array.from(new Set(matchedSubjects)),
    };
  }

  const allowedExams = cat.exams || [];
  const allowedSubjects = cat.subjects || [];
  return {
    exams: extractedExams.filter((e) => allowedExams.includes(e)),
    subjects: extractedSubjects.filter((s) =>
      allowedSubjects.some((a) => a.toLowerCase().includes(s.toLowerCase()))
    ),
  };
}

export function mapParsedResumeToProfile(params: {
  personal: ParsedPersonalInfo;
  education: ParsedEducationInfo;
  experience: ParsedExperienceInfo;
  teaching: ParsedTeachingSubjectInfo;
  skills: ParsedSkillsInfo;
  extras: ParsedCertificationsAndAchievements;
}): MappedTeacherSuggestions {
  const { personal, education, experience, teaching, skills, extras } = params;
  const suggestions: MappedTeacherSuggestions = {};

  if (personal.name.value) suggestions.name = personal.name.value;
  if (personal.email.value) suggestions.email = personal.email.value;
  if (personal.phone.value) suggestions.phone = personal.phone.value;
  if (personal.whatsapp.value) suggestions.whatsapp = personal.whatsapp.value;
  if (personal.country.value) suggestions.country = personal.country.value;
  if (personal.state.value) suggestions.state = personal.state.value;
  if (personal.city.value) suggestions.city = personal.city.value;
  if (personal.languages.value.length > 0) suggestions.languages = personal.languages.value;

  if (education.ug || education.pg || education.doctorate || education.professional.length > 0) {
    suggestions.qualifications = {};
    if (education.ug) {
      suggestions.qualifications.ug = {
        degree: mapUgDegreeToConfig(education.ug.degree),
        specialization: education.ug.specialization || '',
        college: education.ug.college || '',
        year: education.ug.year || '',
      };
    }
    if (education.pg) {
      suggestions.qualifications.pg = {
        degree: education.pg.degree,
        specialization: education.pg.specialization || '',
        college: education.pg.college || '',
        year: education.pg.year || '',
      };
    }
    if (education.doctorate) {
      suggestions.qualifications.doctorate = {
        degree: education.doctorate.degree,
        specialization: education.doctorate.specialization || '',
        college: education.doctorate.college || '',
        year: education.doctorate.year || '',
      };
    }
    if (education.professional.length > 0) {
      suggestions.qualifications.professional = education.professional.map((p) => ({
        degree: p.degree,
        specialization: p.specialization || '',
        college: p.college || '',
        year: p.year || '',
      }));
    }
  }

  if (education.class10) {
    suggestions.class10 = {
      boardUniv: education.class10.boardUniv,
      year: education.class10.year,
      percentage: education.class10.percentage,
      medium: '',
      schoolName: '',
    };
  }
  if (education.class12) {
    suggestions.class12 = {
      boardUniv: education.class12.boardUniv,
      year: education.class12.year,
      percentage: education.class12.percentage,
      medium: '',
      schoolName: '',
    };
  }

  if (education.maxQualification) suggestions.maxQualification = education.maxQualification;
  if (education.graduationQualification) suggestions.graduationQualification = education.graduationQualification;
  if (education.maxQualificationCollege) suggestions.maxQualificationCollege = education.maxQualificationCollege;
  if (education.graduationCollege) suggestions.graduationCollege = education.graduationCollege;

  if (teaching.suggestedCategory) {
    suggestions.category = teaching.suggestedCategory;
    const mappedCat = mapSubjectsForCategory(
      teaching.suggestedCategory,
      teaching.subjects,
      teaching.exams
    );
    if (mappedCat.exams.length > 0) suggestions.exams = mappedCat.exams;
    if (mappedCat.subjects.length > 0) suggestions.subject = mappedCat.subjects;
    else if (teaching.subjects.length > 0) suggestions.subject = teaching.subjects;
  } else {
    if (teaching.exams.length > 0) suggestions.exams = teaching.exams;
    if (teaching.subjects.length > 0) suggestions.subject = teaching.subjects;
  }

  if (experience.designation) suggestions.designation = experience.designation;
  if (experience.experienceYears) suggestions.experience = experience.experienceYears;
  if (experience.currentInstitute) suggestions.currentInstitute = experience.currentInstitute;
  if (experience.previousInstitutes) suggestions.previousInstitutes = experience.previousInstitutes;
  if (experience.workHistory.length > 0) suggestions.workHistory = experience.workHistory;

  if (teaching.boards.length > 0) suggestions.boards = teaching.boards;
  if (teaching.classLevels.length > 0) suggestions.classLevels = teaching.classLevels;
  if (skills.skills.length > 0) suggestions.skills = skills.skills;
  if (extras.certifications.length > 0) suggestions.certifications = extras.certifications;
  if (extras.achievements.length > 0) suggestions.achievements = extras.achievements;

  return suggestions;
}
