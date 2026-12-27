export interface WorkHistoryEntry {
  _id?: string;
  organization: string;
  designation?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  responsibilities?: string;
  achievements?: string;
}

export interface TimelineItem {
  id: string;
  organization: string;
  designation?: string;
  periodLabel: string;
  isCurrent: boolean;
  responsibilities?: string;
  achievements?: string;
  subtitle?: string;
}

export interface ExamGroup {
  category: string;
  exams: string[];
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * Parses a YYYY-MM (or YYYY-MM-DD) date string into { year, monthIndex (0-11), totalMonths }.
 */
export function parseYearMonth(input?: string | null): {
  year: number;
  month: number;
  totalMonths: number;
} | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const ymMatch = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]) - 1;
    if (year < 1950 || year > 2100) return null;
    return { year, month, totalMonths: year * 12 + month };
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getUTCFullYear();
    const month = parsed.getUTCMonth();
    if (year < 1950 || year > 2100) return null;
    return { year, month, totalMonths: year * 12 + month };
  }

  return null;
}

export function formatMonthYear(input?: string | null): string {
  const parsed = parseYearMonth(input);
  if (!parsed) return '';
  return `${MONTH_NAMES[parsed.month]} ${parsed.year}`;
}

/**
 * Validates structured workHistory entries for required organization and chronological dates.
 */
export function validateWorkHistory(
  entries: unknown,
  referenceNow: Date = new Date()
): { ok: true; entries: WorkHistoryEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(entries)) {
    return { ok: false, error: 'workHistory must be an array' };
  }
  if (entries.length > 30) {
    return { ok: false, error: 'Maximum 30 work history entries are allowed' };
  }

  const currentYm = referenceNow.getUTCFullYear() * 12 + referenceNow.getUTCMonth();
  const sanitized: WorkHistoryEntry[] = [];

  for (let i = 0; i < entries.length; i++) {
    const raw = entries[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: `Invalid work history entry at position ${i + 1}` };
    }

    const organization = typeof raw.organization === 'string' ? raw.organization.trim().slice(0, 150) : '';
    if (!organization) {
      return { ok: false, error: `Organization name is required for employment entry #${i + 1}` };
    }

    const designation = typeof raw.designation === 'string' ? raw.designation.trim().slice(0, 120) : '';
    const isCurrent = Boolean(raw.isCurrent);
    const startRaw = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';
    const endRaw = isCurrent ? '' : (typeof raw.endDate === 'string' ? raw.endDate.trim() : '');

    let parsedStart: ReturnType<typeof parseYearMonth> = null;
    if (startRaw) {
      if (!YEAR_MONTH_RE.test(startRaw)) {
        return { ok: false, error: `Start date for ${organization} must use YYYY-MM format` };
      }
      parsedStart = parseYearMonth(startRaw);
      if (!parsedStart) {
        return { ok: false, error: `Invalid start date for ${organization}` };
      }
      if (parsedStart.totalMonths > currentYm) {
        return { ok: false, error: `Start date for ${organization} cannot be in the future` };
      }
    }

    let parsedEnd: ReturnType<typeof parseYearMonth> = null;
    if (endRaw) {
      if (!YEAR_MONTH_RE.test(endRaw)) {
        return { ok: false, error: `End date for ${organization} must use YYYY-MM format` };
      }
      parsedEnd = parseYearMonth(endRaw);
      if (!parsedEnd) {
        return { ok: false, error: `Invalid end date for ${organization}` };
      }
      if (parsedEnd.totalMonths > currentYm) {
        return { ok: false, error: `End date for ${organization} cannot be in the future` };
      }
      if (parsedStart && parsedEnd.totalMonths < parsedStart.totalMonths) {
        return { ok: false, error: `End date cannot precede start date for ${organization}` };
      }
    }

    const responsibilities =
      typeof raw.responsibilities === 'string' ? raw.responsibilities.trim().slice(0, 1000) : '';
    const achievements =
      typeof raw.achievements === 'string' ? raw.achievements.trim().slice(0, 1000) : '';

    sanitized.push({
      organization,
      ...(designation ? { designation } : {}),
      ...(startRaw ? { startDate: startRaw } : {}),
      ...(endRaw ? { endDate: endRaw } : {}),
      isCurrent,
      ...(responsibilities ? { responsibilities } : {}),
      ...(achievements ? { achievements } : {}),
    });
  }

  return { ok: true, entries: sanitized };
}

/**
 * Merges overlapping employment intervals and calculates total non-double-counted experience in months & years.
 */
export function calculateNonOverlappingExperience(
  entries: WorkHistoryEntry[] = [],
  referenceNow: Date = new Date()
): { totalMonths: number; formattedYears: string } {
  const currentTotalMonths = referenceNow.getUTCFullYear() * 12 + referenceNow.getUTCMonth();
  const intervals: Array<[number, number]> = [];

  for (const item of entries) {
    const start = parseYearMonth(item.startDate);
    if (!start) continue;

    let endTotal: number;
    if (item.isCurrent || !item.endDate) {
      endTotal = currentTotalMonths;
    } else {
      const end = parseYearMonth(item.endDate);
      if (!end || end.totalMonths < start.totalMonths) continue;
      endTotal = end.totalMonths;
    }

    // Inclusive month span: e.g. Jan 2022 – Dec 2022 = 12 months
    intervals.push([start.totalMonths, endTotal + 1]);
  }

  if (intervals.length === 0) {
    return { totalMonths: 0, formattedYears: '' };
  }

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged: Array<[number, number]> = [intervals[0]];
  for (let i = 1; i < intervals.length; i++) {
    const [s, e] = intervals[i];
    const last = merged[merged.length - 1];
    if (s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const totalMonths = merged.reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0);
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  if (totalMonths === 0) return { totalMonths: 0, formattedYears: '' };
  if (years === 0) return { totalMonths, formattedYears: `${months} mo${months > 1 ? 's' : ''}` };
  if (months === 0) return { totalMonths, formattedYears: `${years} yr${years > 1 ? 's' : ''}` };
  return { totalMonths, formattedYears: `${years} yr${years > 1 ? 's' : ''} ${months} mo${months > 1 ? 's' : ''}` };
}

/**
 * Builds chronological work timeline items from structured workHistory, falling back safely
 * to existing legacy fields without fabricating dates.
 */
export function buildWorkTimeline(teacher: {
  workHistory?: WorkHistoryEntry[];
  currentInstitute?: string;
  currentlyWorkingIn?: string;
  previousInstitutes?: string;
  designation?: string;
}): TimelineItem[] {
  const structured = Array.isArray(teacher.workHistory) ? teacher.workHistory.filter((w) => w?.organization?.trim()) : [];

  if (structured.length > 0) {
    const sorted = [...structured].sort((a, b) => {
      if (Boolean(a.isCurrent) !== Boolean(b.isCurrent)) {
        return a.isCurrent ? -1 : 1;
      }
      const endA = a.isCurrent ? Number.MAX_SAFE_INTEGER : (parseYearMonth(a.endDate)?.totalMonths ?? 0);
      const endB = b.isCurrent ? Number.MAX_SAFE_INTEGER : (parseYearMonth(b.endDate)?.totalMonths ?? 0);
      if (endB !== endA) return endB - endA;
      const startA = parseYearMonth(a.startDate)?.totalMonths ?? 0;
      const startB = parseYearMonth(b.startDate)?.totalMonths ?? 0;
      return startB - startA;
    });

    return sorted.map((entry, idx) => {
      const startFmt = formatMonthYear(entry.startDate);
      const endFmt = entry.isCurrent ? 'Present' : formatMonthYear(entry.endDate);
      let periodLabel = '';
      if (startFmt && endFmt) {
        periodLabel = `${startFmt} – ${endFmt}`;
      } else if (startFmt) {
        periodLabel = entry.isCurrent ? `${startFmt} – Present` : `From ${startFmt}`;
      } else if (endFmt) {
        periodLabel = entry.isCurrent ? 'Current' : `Until ${endFmt}`;
      }

      return {
        id: entry._id ? String(entry._id) : `wh-${idx}`,
        organization: entry.organization.trim(),
        designation: entry.designation?.trim() || undefined,
        periodLabel,
        isCurrent: Boolean(entry.isCurrent),
        responsibilities: entry.responsibilities?.trim() || undefined,
        achievements: entry.achievements?.trim() || undefined,
      };
    });
  }

  // Backward-compatible legacy presentation (no fabricated dates)
  const legacyItems: TimelineItem[] = [];
  const currentOrg = (teacher.currentInstitute || '').trim();
  const workSetting = (teacher.currentlyWorkingIn || '').trim();

  if (currentOrg || workSetting) {
    legacyItems.push({
      id: 'legacy-current',
      organization: currentOrg || workSetting,
      designation: teacher.designation?.trim() || undefined,
      periodLabel: '',
      isCurrent: true,
      subtitle: currentOrg && workSetting && currentOrg.toLowerCase() !== workSetting.toLowerCase()
        ? `Current Organization (${workSetting})`
        : 'Current Organization',
    });
  }

  if (typeof teacher.previousInstitutes === 'string' && teacher.previousInstitutes.trim()) {
    const prevList = teacher.previousInstitutes
      .split(/\n|;|,(?=\s*[A-Za-z0-9])/)
      .map((s) => s.trim())
      .filter(Boolean);

    prevList.forEach((org, idx) => {
      legacyItems.push({
        id: `legacy-prev-${idx}`,
        organization: org,
        periodLabel: '',
        isCurrent: false,
        subtitle: 'Previous Experience',
      });
    });
  }

  return legacyItems;
}

const EXAM_GROUP_ORDER = [
  'JEE',
  'Medical',
  'School Boards',
  'State CET',
  'Competitive & Foundation',
  'Other Entrance Examinations',
] as const;

function classifyExamCategory(rawExam: string): string {
  const lower = rawExam.toLowerCase();

  if (/\bjee\b|iit-?jee/.test(lower)) return 'JEE';
  if (/\bneet\b|aiims|nursing|medical/.test(lower)) return 'Medical';
  if (/cbse|icse|isc|state board|class\s*1|class\s*11|board|kindergarten|pre-primary/.test(lower)) {
    return 'School Boards';
  }
  if (/cet|wbjee|mht-cet|kcet|gujcet|comedk|keam|eamcet/.test(lower)) return 'State CET';
  if (/cuet|bitsat|viteee|srmjeee|iat|iiser|nest|niser|icar|ipmat|jipmat|clat|nda|ca |cs |cma /.test(lower)) {
    return 'Other Entrance Examinations';
  }
  if (/olympiad|ntse|nstse|kvpy|foundation|jnvst|sainik|ssc|banking|upsc|psu|gate/.test(lower)) {
    return 'Competitive & Foundation';
  }
  return 'Other Entrance Examinations';
}

/**
 * Deduplicates and groups only the examinations saved on the teacher profile.
 */
export function groupExamsByCategory(rawExams: unknown): ExamGroup[] {
  const list = Array.isArray(rawExams)
    ? rawExams
    : typeof rawExams === 'string'
      ? rawExams.split(',')
      : [];

  const seenExams = new Set<string>();
  const buckets = new Map<string, string[]>();

  for (const item of list) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim();
    if (!cleaned) continue;
    const dedupKey = cleaned.toLowerCase();
    if (seenExams.has(dedupKey)) continue;
    seenExams.add(dedupKey);

    const groupName = classifyExamCategory(cleaned);
    if (!buckets.has(groupName)) {
      buckets.set(groupName, []);
    }
    buckets.get(groupName)!.push(cleaned);
  }

  const ordered: ExamGroup[] = [];
  for (const groupName of EXAM_GROUP_ORDER) {
    const exams = buckets.get(groupName);
    if (exams && exams.length > 0) {
      ordered.push({ category: groupName, exams });
      buckets.delete(groupName);
    }
  }
  for (const [category, exams] of buckets.entries()) {
    if (exams.length > 0) {
      ordered.push({ category, exams });
    }
  }

  return ordered;
}

export interface CertificationEntry {
  name: string;
  issuer?: string;
  year?: string;
}

/**
 * Validates and normalizes optional structured arrays (boards, classLevels, skills, achievements, certifications).
 */
export function validateTeacherSupplementalFields(
  payload: Record<string, unknown>
): { ok: true } | { ok: false; error: string } {
  for (const listKey of ['boards', 'classLevels', 'skills', 'achievements'] as const) {
    if (payload[listKey] !== undefined) {
      if (!Array.isArray(payload[listKey])) {
        return { ok: false, error: `${listKey} must be an array` };
      }
      payload[listKey] = Array.from(
        new Set(
          (payload[listKey] as unknown[])
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim().slice(0, 120))
            .filter(Boolean)
        )
      ).slice(0, 40);
    }
  }

  if (payload.certifications !== undefined) {
    if (!Array.isArray(payload.certifications)) {
      return { ok: false, error: 'certifications must be an array' };
    }
    const sanitized: CertificationEntry[] = [];
    for (const rawItem of payload.certifications) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 160) : '';
      if (!name) continue;
      const issuer = typeof item.issuer === 'string' ? item.issuer.trim().slice(0, 160) : '';
      const year = typeof item.year === 'string' ? item.year.trim().slice(0, 10) : '';
      sanitized.push({
        name,
        ...(issuer ? { issuer } : {}),
        ...(year ? { year } : {}),
      });
      if (sanitized.length >= 30) break;
    }
    payload.certifications = sanitized;
  }

  return { ok: true };
}
