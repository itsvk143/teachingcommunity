import { after, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import { sendVacancyNotificationEmail } from '@/lib/email';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import User from '@/model/User';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import {
  escapeRegex,
  getSessionUser,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  validateExternalUrlFields,
} from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { buildVacancyDirectoryQuery } from '@/lib/directoryQueries';

const VACANCY_CREATE_ALLOWED_FIELDS = [
  'jobTitle',
  'companyName',
  'location',
  'jobType',
  'numberOfOpenings',
  'requirements',
  'selectionProcess',
  'experience',
  'stream',
  'exam',
  'salaryMin',
  'salaryMax',
  'salary',
  'description',
  'contactEmail',
  'contactPhone',
  'googleFormLink',
  'country',
  'state',
  'city',
  'subject',
  'vacancyCategory',
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();

    const { searchParams } = new URL(req.url);
    const postedBy = searchParams.get('postedBy');
    const isPaginated = searchParams.get('paginated') === '1';

    let query: Record<string, unknown>;
    if (postedBy) {
      query = {
        isApproved: { $ne: false },
        postedBy,
      };
      const sessionUser = await getSessionUser();
      const canViewUnapproved =
        sessionUser &&
        (sessionUser.role === 'admin' || String(sessionUser.id) === String(postedBy));
      if (canViewUnapproved) {
        delete query.isApproved;
      }
    } else if (isPaginated) {
      query = buildVacancyDirectoryQuery(searchParams, false).query;
    } else {
      query = { isApproved: { $ne: false } };
    }

    const { page, limit, skip } = parsePagination(
      searchParams,
      isPaginated ? 9 : 200,
      200
    );

    const [vacancies, total] = await Promise.all([
      Vacancy.find(query)
        .populate({ path: 'postedBy', model: User, select: 'name' })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      isPaginated ? Vacancy.countDocuments(query) : Promise.resolve(0),
    ]);

    if (isPaginated) {
      const pages = Math.max(1, Math.ceil(total / limit));
      return NextResponse.json({
        vacancies,
        pagination: { total, page, limit, pages },
      });
    }

    return NextResponse.json(vacancies);
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch vacancies' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(
      `vacancy-post:${user.id}:${clientIp}`,
      20,
      60 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many vacancy submissions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    await dbConnect();

    const body = await req.json();

    const allowedRoles = ['coaching', 'school', 'consultant', 'admin', 'hr'];
    let isAuthorized = allowedRoles.includes(user.role || '');
    let actualSenderRole = user.role || 'user';

    if (!isAuthorized && user.email) {
      const normalizedEmail = user.email.trim().toLowerCase();
      const [hasCoaching, hasSchool, hasConsultant] = await Promise.all([
        Coaching.exists({ email: normalizedEmail }),
        School.exists({ email: normalizedEmail }),
        Consultant.exists({ email: normalizedEmail }),
      ]);

      if (hasCoaching) actualSenderRole = 'coaching';
      else if (hasSchool) actualSenderRole = 'school';
      else if (hasConsultant) actualSenderRole = 'consultant';

      isAuthorized = !!(hasCoaching || hasSchool || hasConsultant);
    }

    if (!isAuthorized) {
      return NextResponse.json(
        {
          error:
            'Unauthorized: Only Coaching Owners, School Owners, Consultants, and internal staff can post jobs.',
        },
        { status: 403 }
      );
    }

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      VACANCY_CREATE_ALLOWED_FIELDS
    );

    const urlValidation = validateExternalUrlFields(safeData, ['googleFormLink']);
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    if (safeData.country === 'India' && (!safeData.city || !safeData.state)) {
      return NextResponse.json(
        { error: 'City and State are required for vacancies in India' },
        { status: 400 }
      );
    }

    if (
      typeof safeData.city === 'string' &&
      typeof safeData.state === 'string' &&
      safeData.city &&
      safeData.state
    ) {
      const area = typeof safeData.location === 'string' ? safeData.location : '';
      if (area && !area.toLowerCase().includes(safeData.city.toLowerCase())) {
        safeData.location = `${area}, ${safeData.city}, ${safeData.state}`;
      } else if (!area) {
        safeData.location = `${safeData.city}, ${safeData.state}`;
      }
    }

    const isApproved = true;
    const vacancyDoc = await Vacancy.create({
      ...safeData,
      isApproved,
      postedBy: user.id,
      posterRole: actualSenderRole,
    });

    if (isApproved) {
      after(async () => {
        try {
          if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
            return;
          }
          const teacherEmails: string[] = [];
          const nonTeacherEmails: string[] = [];
          const locOr: Record<string, unknown>[] = [];

          const cleanCity = typeof safeData.city === 'string' ? escapeRegex(safeData.city) : '';
          const cleanState = typeof safeData.state === 'string' ? escapeRegex(safeData.state) : '';

          if (cleanCity) {
            locOr.push({ city: { $regex: new RegExp(`^${cleanCity}$`, 'i') } });
          }
          if (cleanState) {
            locOr.push({ state: { $regex: new RegExp(`^${cleanState}$`, 'i') } });
            locOr.push({ nativeState: { $regex: new RegExp(`^${cleanState}$`, 'i') } });
            locOr.push({
              preferedState: { $elemMatch: { $regex: new RegExp(`^${cleanState}$`, 'i') } },
            });
          }
          locOr.push({ preferedState: { $elemMatch: { $regex: /Pan India/i } } });

          if (locOr.length === 1) {
            locOr.push({ _id: { $exists: true } });
          }

          if (safeData.vacancyCategory !== 'Non-Teaching') {
            const tQuery: Record<string, unknown> = {
              email: { $exists: true, $ne: null },
              $or: locOr,
            };

            const vacancySubjects: string[] = [];
            if (typeof safeData.subject === 'string' && safeData.subject.trim()) {
              vacancySubjects.push(safeData.subject);
            }
            if (Array.isArray(safeData.requirements)) {
              safeData.requirements.forEach((item: { subject?: string }) => {
                if (typeof item?.subject === 'string' && item.subject.trim()) {
                  vacancySubjects.push(item.subject);
                }
              });
            }
            if (vacancySubjects.length > 0) {
              tQuery.subject = {
                $in: vacancySubjects
                  .slice(0, 20)
                  .map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i')),
              };
            }

            if (Array.isArray(safeData.exam) && safeData.exam.length > 0) {
              tQuery.exams = {
                $in: safeData.exam
                  .filter((e): e is string => typeof e === 'string' && !!e.trim())
                  .slice(0, 20)
                  .map((e) => new RegExp(`^${escapeRegex(e)}$`, 'i')),
              };
            }

            const teachers = (await Teacher.find(tQuery, 'email')
              .limit(500)
              .lean()) as { email?: string }[];
            teachers.forEach((t) => {
              if (t.email) teacherEmails.push(t.email);
            });
          }

          if (safeData.vacancyCategory !== 'Teaching') {
            const ntQuery: Record<string, unknown> = {
              email: { $exists: true, $ne: null },
              $or: locOr,
            };

            if (typeof safeData.jobTitle === 'string' && safeData.jobTitle.trim()) {
              const firstWord = escapeRegex(safeData.jobTitle.trim().split(/\s+/)[0] || '');
              if (firstWord) {
                ntQuery.jobRole = { $elemMatch: { $regex: new RegExp(firstWord, 'i') } };
              }
            }

            const nonTeachers = (await NonTeacher.find(ntQuery, 'email')
              .limit(500)
              .lean()) as {
              email?: string;
            }[];
            nonTeachers.forEach((nt) => {
              if (nt.email) nonTeacherEmails.push(nt.email);
            });
          }

          const uniqueEmails = Array.from(new Set([...teacherEmails, ...nonTeacherEmails])).slice(0, 500);
          if (uniqueEmails.length > 0) {
            await sendVacancyNotificationEmail(vacancyDoc, uniqueEmails);
          }
        } catch (emailErr) {
          console.error('Failed to send vacancy notification emails:', emailErr);
        }
      });
    }

    return NextResponse.json(
      { message: 'Vacancy posted successfully!' },
      { status: 201 }
    );
  } catch (err) {
    console.error('VACANCY_POST_ERROR:', err);
    return NextResponse.json(
      { error: 'Failed to post vacancy' },
      { status: 500 }
    );
  }
}
