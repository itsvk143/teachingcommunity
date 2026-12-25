import {
  buildWorkTimeline,
  calculateNonOverlappingExperience,
  type WorkHistoryEntry,
} from '@/lib/teacherProfileUtils';

export type SummaryMode = 'auto' | 'manual' | 'hybrid';

export interface TeacherSummaryInput {
  name?: string;
  designation?: string;
  subject?: string[] | string;
  categories?: string[] | string;
  experience?: string | number;
  qualifications?: {
    ug?: { degree?: string; specialization?: string; college?: string; year?: string };
    pg?: { degree?: string; specialization?: string; college?: string; year?: string };
    doctorate?: { degree?: string; specialization?: string; college?: string; year?: string };
    professional?: Array<{ degree?: string; specialization?: string; college?: string; year?: string }>;
  };
  graduationQualification?: string;
  graduationCollege?: string;
  maxQualification?: string;
  maxQualificationCollege?: string;
  education?: string;
  currentInstitute?: string;
  currentlyWorkingIn?: string;
  previousInstitutes?: string;
  workHistory?: WorkHistoryEntry[];
  exams?: string[] | string;
  teachingMethodology?: string;
  examAchievements?: Array<{ exam?: string; year?: string; result?: string }>;
  skills?: string[];
  languages?: string[];
}

function cleanText(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || /^na$/i.test(trimmed) || /^n\/a$/i.test(trimmed) || trimmed === '-') {
    return '';
  }
  return trimmed;
}

function cleanStringList(input: unknown): string[] {
  const arr = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(',')
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const cleaned = cleanText(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function joinReadableList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function formatQualificationPhrase(q?: {
  degree?: string;
  specialization?: string;
  college?: string;
}): string {
  if (!q) return '';
  const degree = cleanText(q.degree);
  if (!degree) return '';
  const spec = cleanText(q.specialization);
  const college = cleanText(q.college);

  let phrase = degree;
  if (spec) phrase += ` in ${spec}`;
  if (college) phrase += ` from ${college}`;
  return phrase;
}

/**
 * Deterministic, template-based Hybrid Professional Summary generator (zero AI / zero external calls).
 * Uses ONLY verified non-empty profile fields and omits any missing section cleanly.
 */
export function generateTeacherSummaryDraft(profile: TeacherSummaryInput): string {
  if (!profile || typeof profile !== 'object') return '';

  const paragraphs: string[] = [];

  // 1. Role, Subjects & Experience statement
  const subjects = cleanStringList(profile.subject);
  const designation = cleanText(profile.designation);
  const exams = cleanStringList(profile.exams);

  const structuredExp = calculateNonOverlappingExperience(profile.workHistory);
  const rawExpNum = Number(profile.experience);
  const hasNumericExp = Number.isFinite(rawExpNum) && rawExpNum > 0;

  let experiencePhrase = '';
  if (hasNumericExp) {
    const yrLabel = rawExpNum === 1 ? '1 year' : `${rawExpNum} years`;
    experiencePhrase = `with ${yrLabel} of teaching experience`;
  } else if (structuredExp.formattedYears) {
    experiencePhrase = `with ${structuredExp.formattedYears} of documented teaching experience`;
  }

  const subjectText = subjects.length > 0 ? joinReadableList(subjects) : '';
  const roleLabel = subjectText
    ? `${subjectText} ${designation && designation.toLowerCase() !== 'lecturer' ? designation.toLowerCase() : 'educator'}`
    : (designation ? designation.toLowerCase() : 'educator');

  const needsAn = /^[aeiou]/i.test(roleLabel);
  const article = needsAn ? 'An' : 'A';
  const introDescriptor = experiencePhrase ? 'experienced ' : '';
  const introArticle = introDescriptor ? 'An' : article;

  let introSentence = `${introArticle} ${introDescriptor}${roleLabel}`;
  if (experiencePhrase) {
    introSentence += ` ${experiencePhrase}`;
  }
  if (exams.length > 0 && subjects.length > 0) {
    introSentence += ', specializing in structured curriculum delivery and examination preparation';
  } else if (exams.length > 0) {
    introSentence += ' focused on examination preparation';
  }
  introSentence += '.';
  paragraphs.push(introSentence);

  // 2. Academic Qualifications
  const qualPhrases: string[] = [];
  const docPhrase = formatQualificationPhrase(profile.qualifications?.doctorate);
  const pgPhrase = formatQualificationPhrase(profile.qualifications?.pg);
  const ugPhrase = formatQualificationPhrase(profile.qualifications?.ug);

  if (docPhrase) qualPhrases.push(docPhrase);
  if (pgPhrase) qualPhrases.push(pgPhrase);
  if (ugPhrase) qualPhrases.push(ugPhrase);

  if (qualPhrases.length === 0) {
    const legacyPg = cleanText(profile.maxQualification);
    const legacyPgCol = cleanText(profile.maxQualificationCollege);
    const legacyUg = cleanText(profile.graduationQualification);
    const legacyUgCol = cleanText(profile.graduationCollege);
    const legacyEdu = cleanText(profile.education);

    if (legacyPg) {
      qualPhrases.push(legacyPgCol ? `${legacyPg} from ${legacyPgCol}` : legacyPg);
    }
    if (legacyUg) {
      qualPhrases.push(legacyUgCol ? `${legacyUg} from ${legacyUgCol}` : legacyUg);
    }
    if (qualPhrases.length === 0 && legacyEdu) {
      qualPhrases.push(legacyEdu);
    }
  }

  if (Array.isArray(profile.qualifications?.professional)) {
    for (const prof of profile.qualifications.professional) {
      const p = formatQualificationPhrase(prof);
      if (p && !qualPhrases.some((q) => q.toLowerCase() === p.toLowerCase())) {
        qualPhrases.push(p);
      }
    }
  }

  if (qualPhrases.length > 0) {
    const first = qualPhrases[0];
    const leadArticle = /^[aeiou]/i.test(first) ? 'an' : 'a';
    if (qualPhrases.length === 1) {
      paragraphs.push(`Holds ${leadArticle} ${first}.`);
    } else {
      paragraphs.push(`Academic qualifications include ${joinReadableList(qualPhrases)}.`);
    }
  }

  // 3. Examination Expertise
  if (exams.length > 0) {
    paragraphs.push(`Guides students in preparing for ${joinReadableList(exams)}.`);
  }

  // 4. Employment & Organizations (chronological, deduplicated, zero fabricated dates)
  const timeline = buildWorkTimeline({
    workHistory: profile.workHistory,
    currentInstitute: profile.currentInstitute,
    currentlyWorkingIn: profile.currentlyWorkingIn,
    previousInstitutes: profile.previousInstitutes,
    designation: profile.designation,
  });

  const orgSeen = new Set<string>();
  const orgNames: string[] = [];
  for (const item of timeline) {
    const org = cleanText(item.organization);
    if (!org) continue;
    const key = org.toLowerCase();
    if (!orgSeen.has(key)) {
      orgSeen.add(key);
      orgNames.push(org);
    }
  }

  if (orgNames.length > 0) {
    paragraphs.push(`Professional experience includes working with ${joinReadableList(orgNames)}.`);
  }

  // 5. Methodology, Skills, Achievements & Languages (only if explicitly provided)
  const extraParts: string[] = [];
  const methodology = cleanText(profile.teachingMethodology);
  if (methodology) {
    extraParts.push(`Teaching approach focuses on ${methodology.replace(/\.+$/, '')}`);
  }

  const structuredAchievements = (profile.workHistory || [])
    .map((w) => cleanText(w.achievements))
    .filter(Boolean);
  const examAch = (profile.examAchievements || [])
    .map((a) => [cleanText(a.exam), cleanText(a.result), cleanText(a.year)].filter(Boolean).join(' '))
    .filter(Boolean);
  const allAchievements = [...structuredAchievements, ...examAch];

  if (allAchievements.length > 0) {
    extraParts.push(`Notable milestones include ${joinReadableList(allAchievements.slice(0, 3))}`);
  }

  const skills = cleanStringList(profile.skills);
  if (skills.length > 0) {
    extraParts.push(`Core competencies cover ${joinReadableList(skills)}`);
  }

  const languages = cleanStringList(profile.languages);
  if (languages.length > 0) {
    extraParts.push(`Fluent in ${joinReadableList(languages)}`);
  }

  if (extraParts.length > 0) {
    paragraphs.push(`${extraParts.join('. ')}.`);
  }

  return paragraphs.join('\n\n');
}

/**
 * Computes a lightweight deterministic fingerprint of profile fields that contribute to the summary draft,
 * allowing the UI to detect when profile details changed after the last draft/summary update.
 */
export function computeSummarySourceFingerprint(profile: TeacherSummaryInput): string {
  const normalized = {
    designation: cleanText(profile.designation),
    subject: cleanStringList(profile.subject),
    experience: cleanText(String(profile.experience ?? '')),
    qualifications: profile.qualifications || {},
    graduationQualification: cleanText(profile.graduationQualification),
    graduationCollege: cleanText(profile.graduationCollege),
    maxQualification: cleanText(profile.maxQualification),
    maxQualificationCollege: cleanText(profile.maxQualificationCollege),
    currentInstitute: cleanText(profile.currentInstitute),
    previousInstitutes: cleanText(profile.previousInstitutes),
    workHistory: Array.isArray(profile.workHistory) ? profile.workHistory : [],
    exams: cleanStringList(profile.exams),
    languages: cleanStringList(profile.languages),
  };
  return JSON.stringify(normalized);
}
