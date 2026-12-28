import { escapeRegex } from '@/lib/security';
import { TEACHING_CATEGORIES } from '@/utils/teachingCategories';

function getFirstParam(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string
): string {
  if (params instanceof URLSearchParams) {
    return (params.get(key) || '').trim();
  }
  const raw = params?.[key];
  if (Array.isArray(raw)) {
    return typeof raw[0] === 'string' ? raw[0].trim() : '';
  }
  return typeof raw === 'string' ? raw.trim() : '';
}

function combineAnd(clauses: Record<string, unknown>[]): Record<string, unknown> {
  if (clauses.length === 0) return {};
  if (clauses.length === 1) return clauses[0];
  return { $and: clauses };
}

export function buildTeacherDirectoryQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>
): { query: Record<string, unknown>; filters: Record<string, string> } {
  const search = getFirstParam(params, 'search');
  const category = getFirstParam(params, 'category');
  const subject = getFirstParam(params, 'subject');
  const experience = getFirstParam(params, 'experience');
  const state = getFirstParam(params, 'state');
  const city = getFirstParam(params, 'city');
  const exam = getFirstParam(params, 'exam');

  const clauses: Record<string, unknown>[] = [];

  if (search) {
    const searchRe = new RegExp(escapeRegex(search, 100), 'i');
    clauses.push({
      $or: [{ name: searchRe }, { city: searchRe }, { subject: searchRe }],
    });
  }

  if (category) {
    const exactCatRe = new RegExp(`^${escapeRegex(category, 100)}$`, 'i');
    clauses.push({
      $or: [{ categories: exactCatRe }, { category: exactCatRe }],
    });
  }

  if (subject) {
    clauses.push({ subject: new RegExp(escapeRegex(subject, 100), 'i') });
  }

  if (experience) {
    clauses.push({ experience: new RegExp(escapeRegex(experience, 30), 'i') });
  }

  if (state) {
    clauses.push({ state: new RegExp(escapeRegex(state, 100), 'i') });
  }

  if (city) {
    clauses.push({ city: new RegExp(escapeRegex(city, 100), 'i') });
  }

  if (exam) {
    clauses.push({ exams: new RegExp(escapeRegex(exam, 100), 'i') });
  }

  return {
    query: combineAnd(clauses),
    filters: { search, category, subject, experience, state, city, exam },
  };
}

export function buildNonTeacherDirectoryQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>
): { query: Record<string, unknown>; filters: Record<string, string> } {
  const search = getFirstParam(params, 'search');
  const jobRole = getFirstParam(params, 'jobRole');
  const experience = getFirstParam(params, 'experience');
  const state = getFirstParam(params, 'state');
  const city = getFirstParam(params, 'city');

  const clauses: Record<string, unknown>[] = [];

  if (search) {
    const searchRe = new RegExp(escapeRegex(search, 100), 'i');
    clauses.push({
      $or: [{ name: searchRe }, { city: searchRe }, { jobRole: searchRe }],
    });
  }

  if (jobRole) {
    clauses.push({ jobRole: new RegExp(escapeRegex(jobRole, 100), 'i') });
  }

  if (experience) {
    clauses.push({ experience: new RegExp(escapeRegex(experience, 30), 'i') });
  }

  if (state) {
    clauses.push({ state: new RegExp(escapeRegex(state, 100), 'i') });
  }

  if (city) {
    clauses.push({ city: new RegExp(escapeRegex(city, 100), 'i') });
  }

  return {
    query: combineAnd(clauses),
    filters: { search, jobRole, experience, state, city },
  };
}

export function buildCoachingDirectoryQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
  includeUnapproved = false
): { query: Record<string, unknown>; filters: Record<string, string> } {
  const search = getFirstParam(params, 'search') || getFirstParam(params, 'name');
  const state = getFirstParam(params, 'state');
  const city = getFirstParam(params, 'city');
  const exam = getFirstParam(params, 'exam');
  const course = getFirstParam(params, 'course');

  const clauses: Record<string, unknown>[] = [];

  if (!includeUnapproved) {
    clauses.push({ is_approved: { $ne: false } });
  }

  if (search) {
    const searchRe = new RegExp(escapeRegex(search, 100), 'i');
    clauses.push({
      $or: [{ name: searchRe }, { instituteName: searchRe }, { brand_name: searchRe }],
    });
  }

  if (state) {
    clauses.push({ state: new RegExp(`^${escapeRegex(state, 100)}$`, 'i') });
  }

  if (city) {
    const exactCityRe = new RegExp(`^${escapeRegex(city, 100)}$`, 'i');
    const partialCityRe = new RegExp(escapeRegex(city, 100), 'i');
    clauses.push({ $or: [{ city: exactCityRe }, { location: partialCityRe }] });
  }

  if (exam) {
    clauses.push({ exam_types: new RegExp(`^${escapeRegex(exam, 100)}$`, 'i') });
  }

  if (course) {
    clauses.push({ courses_offered: new RegExp(`^${escapeRegex(course, 100)}$`, 'i') });
  }

  return {
    query: combineAnd(clauses),
    filters: { name: search, state, city, exam, course },
  };
}

export function buildSchoolDirectoryQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
  includeUnapproved = false
): { query: Record<string, unknown>; filters: Record<string, string> } {
  const search = getFirstParam(params, 'search') || getFirstParam(params, 'name');
  const state = getFirstParam(params, 'state');
  const city = getFirstParam(params, 'city');
  const board = getFirstParam(params, 'board');
  const medium = getFirstParam(params, 'medium');

  const clauses: Record<string, unknown>[] = [];

  if (!includeUnapproved) {
    clauses.push({ is_approved: { $ne: false } });
  }

  if (search) {
    const searchRe = new RegExp(escapeRegex(search, 100), 'i');
    clauses.push({ $or: [{ name: searchRe }, { school_code: searchRe }] });
  }

  if (state) {
    clauses.push({ state: new RegExp(`^${escapeRegex(state, 100)}$`, 'i') });
  }

  if (city) {
    const exactCityRe = new RegExp(`^${escapeRegex(city, 100)}$`, 'i');
    const partialCityRe = new RegExp(escapeRegex(city, 100), 'i');
    clauses.push({ $or: [{ city: exactCityRe }, { address_line1: partialCityRe }] });
  }

  if (board) {
    clauses.push({ board: new RegExp(`^${escapeRegex(board, 100)}$`, 'i') });
  }

  if (medium) {
    clauses.push({ medium: new RegExp(`^${escapeRegex(medium, 100)}$`, 'i') });
  }

  return {
    query: combineAnd(clauses),
    filters: { name: search, state, city, board, medium },
  };
}

export function buildVacancyDirectoryQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
  includeUnapproved = false
): {
  query: Record<string, unknown>;
  filters: {
    search: string;
    category: string;
    state: string;
    city: string;
    company: string;
    subject: string;
    experience: string;
    salary: string;
    exam: string;
  };
} {
  const search = getFirstParam(params, 'search');
  const rawCategory = getFirstParam(params, 'category') || getFirstParam(params, 'vacancyCategory');
  const category = rawCategory === 'Non-Teaching' ? 'Non-Teaching' : rawCategory === 'Teaching' ? 'Teaching' : '';
  const state = getFirstParam(params, 'state');
  const city = getFirstParam(params, 'city');
  const company = getFirstParam(params, 'company');
  const subject = getFirstParam(params, 'subject');
  const experience = getFirstParam(params, 'experience');
  const salary = getFirstParam(params, 'salary');
  const exam = getFirstParam(params, 'exam');

  const clauses: Record<string, unknown>[] = [];

  if (!includeUnapproved) {
    clauses.push({ isApproved: { $ne: false } });
  }

  if (category === 'Non-Teaching') {
    clauses.push({ vacancyCategory: 'Non-Teaching' });
  } else if (category === 'Teaching') {
    clauses.push({
      $or: [
        { vacancyCategory: 'Teaching' },
        { vacancyCategory: { $exists: false } },
        { vacancyCategory: null },
        { vacancyCategory: '' },
      ],
    });
  }

  if (search) {
    const searchRe = new RegExp(escapeRegex(search, 100), 'i');
    clauses.push({
      $or: [
        { jobTitle: searchRe },
        { companyName: searchRe },
        { location: searchRe },
        { city: searchRe },
        { state: searchRe },
      ],
    });
  }

  if (state) {
    clauses.push({ state: new RegExp(`^${escapeRegex(state, 100)}$`, 'i') });
  }

  if (city) {
    clauses.push({ city: new RegExp(escapeRegex(city, 100), 'i') });
  }

  if (company) {
    clauses.push({ companyName: new RegExp(escapeRegex(company, 100), 'i') });
  }

  if (subject) {
    clauses.push({ subject: new RegExp(escapeRegex(subject, 100), 'i') });
  }

  if (experience) {
    clauses.push({ experience: new RegExp(`^${escapeRegex(experience, 50)}$`, 'i') });
  }

  if (salary) {
    clauses.push({ salary: new RegExp(`^${escapeRegex(salary, 50)}$`, 'i') });
  }

  if (exam) {
    const allowedSubjects: string[] = [];
    Object.values(TEACHING_CATEGORIES as Record<string, { exam_subject_map?: Array<{ exam_name: string; subjects: string[] }> }>).forEach((cat) => {
      const found = cat.exam_subject_map?.find((e) => e.exam_name === exam);
      if (found && Array.isArray(found.subjects)) {
        allowedSubjects.push(...found.subjects);
      }
    });
    const examOr: Record<string, unknown>[] = [
      { exam: new RegExp(`^${escapeRegex(exam, 120)}$`, 'i') },
    ];
    for (const sub of allowedSubjects.slice(0, 20)) {
      examOr.push({ subject: new RegExp(escapeRegex(sub, 80), 'i') });
    }
    clauses.push({ $or: examOr });
  }

  return {
    query: combineAnd(clauses),
    filters: {
      search,
      category: category || 'Teaching',
      state,
      city,
      company,
      subject,
      experience,
      salary,
      exam,
    },
  };
}
