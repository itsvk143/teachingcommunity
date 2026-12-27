import { EDUCATION_CONFIG } from '@/utils/educationConfig';
import { QUALIFICATION_RULES } from '@/lib/resume/resumeDictionaries';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedDegreeEntry {
  degree: string;
  specialization: string;
  college: string;
  year: string;
  level: 'ug' | 'pg' | 'doctorate' | 'professional';
  sourceText: string;
}

export interface ParsedSchoolBoardEntry {
  boardUniv: string;
  year: string;
  percentage: string;
}

export interface ParsedEducationInfo {
  ug: ParsedDegreeEntry | null;
  pg: ParsedDegreeEntry | null;
  doctorate: ParsedDegreeEntry | null;
  professional: ParsedDegreeEntry[];
  class10: ParsedSchoolBoardEntry | null;
  class12: ParsedSchoolBoardEntry | null;
  maxQualification: string;
  graduationQualification: string;
  maxQualificationCollege: string;
  graduationCollege: string;
  allMatchedDegrees: string[];
  sectionPresent: boolean;
}

const YEAR_RE = /\b(19[7-9]\d|20[0-3]\d)\b/;
const PERCENT_RE = /\b(\d{2}(?:\.\d{1,2})?)\s*%/;

function extractSpecialization(line: string, canonicalDegree: string): string {
  const knownSpecs: string[] = [];
  for (const grp of Object.values(EDUCATION_CONFIG) as Array<{
    degrees: Array<{ degree: string; specializations?: string[] }>;
  }>) {
    for (const d of grp.degrees) {
      if (d.degree === canonicalDegree && Array.isArray(d.specializations)) {
        knownSpecs.push(...d.specializations);
      }
    }
  }

  for (const spec of knownSpecs) {
    if (spec === 'Other' || spec === 'General') continue;
    const escaped = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(line)) {
      return spec;
    }
  }

  // Fallback pattern like "B.Sc (Physics)" or "M.Sc in Chemistry"
  const parenMatch = line.match(/\(([^()]{2,45})\)/);
  if (parenMatch?.[1] && !/^\d{4}$/.test(parenMatch[1].trim())) {
    return parenMatch[1].trim();
  }
  const inMatch = line.match(/\bin\s+([A-Za-z][A-Za-z\s&]{2,40})(?:,|from|\-|$)/i);
  if (inMatch?.[1]) {
    return inMatch[1].trim();
  }
  return '';
}

function extractInstitution(line: string): string {
  const instMatch = line.match(
    /(?:from|at|,|\-)\s*([A-Z][A-Za-z0-9.,&\s'-]{2,80}?(?:University|Institute|College|IIT|NIT|IIIT|School|Academy|Vidyalaya|Parishad|Board))/i
  );
  if (instMatch?.[1]) {
    return instMatch[1].trim().replace(/^[,.\-\s]+/, '');
  }
  const directMatch = line.match(
    /([A-Z][A-Za-z0-9.,&\s'-]{2,70}?(?:University|College|Institute\s+of\s+[A-Za-z\s]+|IIT\s+[A-Za-z]+|NIT\s+[A-Za-z]+))/
  );
  if (directMatch?.[1]) {
    return directMatch[1].trim();
  }
  return '';
}

function parseSchoolRow(line: string): ParsedSchoolBoardEntry | null {
  const yearMatch = line.match(YEAR_RE);
  const pctMatch = line.match(PERCENT_RE);
  let boardUniv = '';
  if (/\bcbse\b/i.test(line)) boardUniv = 'CBSE';
  else if (/\bicse\b/i.test(line)) boardUniv = 'ICSE';
  else if (/\bisc\b/i.test(line)) boardUniv = 'ISC';
  else if (/\bstate\s+board\b/i.test(line)) boardUniv = 'State Board';

  if (!yearMatch && !pctMatch && !boardUniv) return null;
  return {
    boardUniv,
    year: yearMatch?.[1] || '',
    percentage: pctMatch?.[1] ? `${pctMatch[1]}%` : '',
  };
}

export function parseEducationInfo(sections: DetectedSections): ParsedEducationInfo {
  const sectionText = [sections.education, sections.certifications].filter(Boolean).join('\n');
  const searchLines = (sectionText || sections.fullText)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Also scan header/summary lines in case degrees appear beside the name
  const extraHeaderLines = sections.header.split('\n').map((l) => l.trim()).filter(Boolean);
  const allCandidateLines = Array.from(new Set([...searchLines, ...extraHeaderLines]));

  let ug: ParsedDegreeEntry | null = null;
  let pg: ParsedDegreeEntry | null = null;
  let doctorate: ParsedDegreeEntry | null = null;
  const professional: ParsedDegreeEntry[] = [];
  let class10: ParsedSchoolBoardEntry | null = null;
  let class12: ParsedSchoolBoardEntry | null = null;

  for (const line of allCandidateLines) {
    if (!class10 && /\b(?:class\s*10|10th|ssc|matric|secondary\s*\(10th\)|high\s+school)\b/i.test(line)) {
      class10 = parseSchoolRow(line);
    }
    if (!class12 && /\b(?:class\s*12|12th|hsc|senior\s+secondary\s*\(12th\)|intermediate|\+2)\b/i.test(line)) {
      class12 = parseSchoolRow(line);
    }

    for (const rule of QUALIFICATION_RULES) {
      if (!rule.pattern.test(line)) continue;
      const year = line.match(YEAR_RE)?.[1] || '';
      const specialization = extractSpecialization(line, rule.canonicalDegree);
      const college = extractInstitution(line);

      const entry: ParsedDegreeEntry = {
        degree: rule.canonicalDegree,
        specialization,
        college,
        year,
        level: rule.level,
        sourceText: line.slice(0, 140),
      };

      if (rule.level === 'doctorate' && !doctorate) {
        doctorate = entry;
      } else if (rule.level === 'pg' && !pg) {
        pg = entry;
      } else if (rule.level === 'ug' && !ug) {
        ug = entry;
      } else if (rule.level === 'professional') {
        if (!professional.some((p) => p.degree === entry.degree)) {
          professional.push(entry);
        }
      }
    }
  }

  const maxEntry = doctorate || pg || professional.find((p) => p.degree === 'B.Ed') || ug;
  const allMatchedDegrees = [
    ...(doctorate ? [doctorate.degree] : []),
    ...(pg ? [pg.degree] : []),
    ...(ug ? [ug.degree] : []),
    ...professional.map((p) => p.degree),
  ];

  return {
    ug,
    pg,
    doctorate,
    professional,
    class10,
    class12,
    maxQualification: maxEntry?.degree || '',
    graduationQualification: ug?.degree || '',
    maxQualificationCollege: maxEntry?.college || '',
    graduationCollege: ug?.college || '',
    allMatchedDegrees: Array.from(new Set(allMatchedDegrees)),
    sectionPresent: Boolean(sections.education),
  };
}
