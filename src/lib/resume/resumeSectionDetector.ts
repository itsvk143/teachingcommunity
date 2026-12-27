import { SECTION_HEADER_ALIASES } from '@/lib/resume/resumeDictionaries';

export type ResumeSectionName =
  | 'header'
  | 'summary'
  | 'personal'
  | 'education'
  | 'experience'
  | 'subjects'
  | 'skills'
  | 'certifications'
  | 'achievements'
  | 'languages';

export interface DetectedSections {
  header: string;
  summary: string;
  personal: string;
  education: string;
  experience: string;
  subjects: string;
  skills: string;
  certifications: string;
  achievements: string;
  languages: string;
  fullText: string;
  lines: string[];
  sectionLineCounts: Record<ResumeSectionName, number>;
}

function matchSectionHeader(line: string): ResumeSectionName | null {
  const cleaned = line
    .replace(/^[\s•\-*#|>]+/, '')
    .replace(/[:\-–—\s]+$/, '')
    .trim();

  if (!cleaned || cleaned.length > 55) return null;

  for (const [section, regex] of Object.entries(SECTION_HEADER_ALIASES)) {
    if (regex.test(cleaned)) {
      return section as ResumeSectionName;
    }
  }
  return null;
}

export function detectResumeSections(normalizedText: string): DetectedSections {
  const lines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const buckets: Record<ResumeSectionName, string[]> = {
    header: [],
    summary: [],
    personal: [],
    education: [],
    experience: [],
    subjects: [],
    skills: [],
    certifications: [],
    achievements: [],
    languages: [],
  };

  let activeSection: ResumeSectionName = 'header';
  let lineIndex = 0;

  for (const line of lines) {
    const matched = matchSectionHeader(line);
    if (matched) {
      activeSection = matched;
      lineIndex += 1;
      continue;
    }

    // Inline "Languages Known: English, Hindi" or "Skills: ..." detection outside section header
    const colonIdx = line.indexOf(':');
    if (colonIdx > 2 && colonIdx < 32) {
      const prefix = line.slice(0, colonIdx).trim();
      const rest = line.slice(colonIdx + 1).trim();
      const inlineSection = matchSectionHeader(prefix);
      if (inlineSection && rest) {
        buckets[inlineSection].push(line);
        lineIndex += 1;
        continue;
      }
    }

    if (activeSection === 'header' && lineIndex > 10) {
      buckets.summary.push(line);
    } else {
      buckets[activeSection].push(line);
    }
    lineIndex += 1;
  }

  const sectionLineCounts = Object.fromEntries(
    Object.entries(buckets).map(([k, arr]) => [k, arr.length])
  ) as Record<ResumeSectionName, number>;

  return {
    header: buckets.header.join('\n'),
    summary: buckets.summary.join('\n'),
    personal: buckets.personal.join('\n'),
    education: buckets.education.join('\n'),
    experience: buckets.experience.join('\n'),
    subjects: buckets.subjects.join('\n'),
    skills: buckets.skills.join('\n'),
    certifications: buckets.certifications.join('\n'),
    achievements: buckets.achievements.join('\n'),
    languages: buckets.languages.join('\n'),
    fullText: normalizedText,
    lines,
    sectionLineCounts,
  };
}
