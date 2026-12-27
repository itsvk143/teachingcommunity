import { calculateNonOverlappingExperience, type WorkHistoryEntry } from '@/lib/teacherProfileUtils';
import { NON_TEACHING_ROLE_KEYWORDS, TEACHING_ROLE_KEYWORDS } from '@/lib/resume/resumeDictionaries';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedExperienceInfo {
  workHistory: WorkHistoryEntry[];
  currentInstitute: string;
  previousInstitutes: string;
  designation: string;
  experienceYears: string;
  statedYears: number | null;
  calculatedMonths: number;
  inconsistencyFlag: string | null;
  sectionPresent: boolean;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const DATE_TOKEN = '(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,.\\s]+\\d{4}|(?:0?[1-9]|1[0-2])[\\/\\-]\\d{4}|(?:19[8-9]\\d|20[0-3]\\d))';
const END_TOKEN = `(?:${DATE_TOKEN}|Present|Current|Till\\s*Date|Now|Ongoing)`;
const DATE_RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*(?:to|\\-|–|—|till|until)\\s*(${END_TOKEN})`, 'i');

function toYearMonth(token: string, defaultMonth = '01'): { ym: string; isCurrent: boolean } | null {
  const cleaned = token.trim();
  if (/^(?:present|current|till\s*date|now|ongoing)$/i.test(cleaned)) {
    return { ym: '', isCurrent: true };
  }
  const monthYear = cleaned.match(/^([A-Za-z]+)[,.\s]+(\d{4})$/);
  if (monthYear) {
    const mm = MONTH_MAP[monthYear[1].toLowerCase()];
    if (mm) return { ym: `${monthYear[2]}-${mm}`, isCurrent: false };
  }
  const slashMatch = cleaned.match(/^(0?[1-9]|1[0-2])[\/\-](\d{4})$/);
  if (slashMatch) {
    return { ym: `${slashMatch[2]}-${slashMatch[1].padStart(2, '0')}`, isCurrent: false };
  }
  const yearOnly = cleaned.match(/^(19[8-9]\d|20[0-3]\d)$/);
  if (yearOnly) {
    return { ym: `${yearOnly[1]}-${defaultMonth}`, isCurrent: false };
  }
  return null;
}

function mapCanonicalDesignation(rawText: string): string {
  const lower = rawText.toLowerCase();
  if (/\bcluster\s+head\b/.test(lower)) return 'CLUSTER HEAD';
  if (/\bstate\s+head\b/.test(lower)) return 'STATE HEAD';
  if (/\bcity\s+head\b|\bcenter\s+head\b|\bcentre\s+head\b/.test(lower)) return 'CITY HEAD';
  if (/\bbranch\s+head\b|\bprincipal\b/.test(lower)) return 'BRANCH HEAD';
  if (/\bhod\b|\bhead\s+of\s+department\b|\bdepartment\s+head\b/.test(lower)) return 'HOD';
  return 'LECTURER';
}

function isNonTeachingLine(text: string): boolean {
  const hasTeaching = TEACHING_ROLE_KEYWORDS.some((re) => re.test(text));
  if (hasTeaching) return false;
  return NON_TEACHING_ROLE_KEYWORDS.some((re) => re.test(text));
}

function extractRoleAndOrg(headerLine: string, fallbackNextLine = ''): { organization: string; designation: string } {
  const cleaned = headerLine.replace(DATE_RANGE_RE, '').replace(/^[\s•\-*]+/, '').replace(/[|,\-–—\s]+$/, '').trim();

  // Pattern: "Designation at/@ Organization" or "Designation - Organization" or "Organization | Designation"
  const atMatch = cleaned.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (atMatch) {
    return { designation: atMatch[1].trim(), organization: atMatch[2].trim() };
  }

  const parts = cleaned.split(/\s*[|–—]\s*|\s+\-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const firstIsRole = TEACHING_ROLE_KEYWORDS.some((re) => re.test(parts[0]));
    if (firstIsRole) {
      return { designation: parts[0], organization: parts.slice(1).join(' - ') };
    }
    const secondIsRole = TEACHING_ROLE_KEYWORDS.some((re) => re.test(parts[1]));
    if (secondIsRole) {
      return { organization: parts[0], designation: parts[1] };
    }
    return { organization: parts[0], designation: parts[1] };
  }

  if (TEACHING_ROLE_KEYWORDS.some((re) => re.test(cleaned)) && fallbackNextLine && !DATE_RANGE_RE.test(fallbackNextLine)) {
    return { designation: cleaned, organization: fallbackNextLine.replace(/^[\s•\-*]+/, '').trim() };
  }

  return { organization: cleaned, designation: '' };
}

export function parseExperienceInfo(sections: DetectedSections): ParsedExperienceInfo {
  const expText = sections.experience || sections.fullText;
  const lines = expText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Extract explicitly stated teaching experience years e.g. "8 years of teaching experience"
  const statedMatches = [
    sections.summary.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:teaching|academic|relevant|total|overall)?\s*experience/i),
    sections.fullText.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)(?:\s+of)?\s+teaching\s+experience/i),
    sections.fullText.match(/(?:total\s+experience|teaching\s+experience|experience)\s*[:\-]\s*(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/i),
  ];
  const rawStated = statedMatches.find((m) => m?.[1])?.[1];
  const statedYears = rawStated ? Number(rawStated) : null;

  const workHistory: WorkHistoryEntry[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const rangeMatch = line.match(DATE_RANGE_RE);
    if (!rangeMatch) continue;

    // Skip lines clearly belonging to education degree rows
    if (/\b(?:b\.?\s*sc|m\.?\s*sc|b\.?\s*tech|m\.?\s*tech|b\.?\s*ed|m\.?\s*ed|class\s*1[02]|university|graduation|matric)\b/i.test(line)) {
      continue;
    }

    const startParsed = toYearMonth(rangeMatch[1], '01');
    const endParsed = toYearMonth(rangeMatch[2], '12');
    if (!startParsed || !endParsed) continue;

    const prevLine = i > 0 ? lines[i - 1] : '';
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';

    // Header might be on the same line or the preceding line if the current line is mostly just the date range
    const strippedSameLine = line.replace(DATE_RANGE_RE, '').replace(/[\(\)\[\],\-–—\s]/g, '');
    const headerLine = strippedSameLine.length >= 4 ? line : prevLine || nextLine;
    const { organization, designation } = extractRoleAndOrg(headerLine, nextLine);

    if (!organization || organization.length < 2) continue;
    if (isNonTeachingLine(`${organization} ${designation}`)) continue;

    const dedupKey = `${organization.toLowerCase()}|${startParsed.ym}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    // Gather up to 2 bullet lines following this role as responsibilities
    const bullets: string[] = [];
    for (let j = i + 1; j < Math.min(lines.length, i + 4); j += 1) {
      const candidate = lines[j];
      if (DATE_RANGE_RE.test(candidate)) break;
      if (/^[•\-*]/.test(candidate)) {
        bullets.push(candidate.replace(/^[•\-*\s]+/, ''));
      }
    }

    workHistory.push({
      organization: organization.slice(0, 150),
      ...(designation ? { designation: designation.slice(0, 120) } : {}),
      ...(startParsed.ym ? { startDate: startParsed.ym } : {}),
      ...(!endParsed.isCurrent && endParsed.ym ? { endDate: endParsed.ym } : {}),
      isCurrent: endParsed.isCurrent,
      ...(bullets.length > 0 ? { responsibilities: bullets.join('; ').slice(0, 500) } : {}),
    });
  }

  const calc = calculateNonOverlappingExperience(workHistory);
  const calcYearsRounded = calc.totalMonths > 0 ? Math.max(1, Math.round(calc.totalMonths / 12)) : null;

  let experienceYears = '';
  if (statedYears !== null && Number.isFinite(statedYears)) {
    experienceYears = String(Math.round(statedYears));
  } else if (calcYearsRounded !== null) {
    experienceYears = String(calcYearsRounded);
  }

  let inconsistencyFlag: string | null = null;
  if (statedYears !== null && calc.totalMonths > 0) {
    const diffYears = Math.abs(statedYears - calc.totalMonths / 12);
    if (diffYears >= 1.5) {
      inconsistencyFlag = `Stated experience (${statedYears} yrs) differs from calculated work history (${calc.formattedYears}). Please verify before saving.`;
    }
  }

  const currentEntry = workHistory.find((w) => w.isCurrent) || workHistory[0];
  const previousList = workHistory
    .filter((w) => w !== currentEntry)
    .map((w) => w.organization);

  const canonicalDesignation = mapCanonicalDesignation(
    [currentEntry?.designation, sections.summary, sections.header].filter(Boolean).join(' ')
  );

  return {
    workHistory,
    currentInstitute: currentEntry?.organization || '',
    previousInstitutes: Array.from(new Set(previousList)).join(', '),
    designation: canonicalDesignation,
    experienceYears,
    statedYears,
    calculatedMonths: calc.totalMonths,
    inconsistencyFlag,
    sectionPresent: Boolean(sections.experience),
  };
}
