import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import Vacancy from '@/model/Vacancy';
import HomeTuition from '@/model/HomeTuition';

export interface PublicStatsResult {
  verified: boolean;
  teachers: number;
  nonTeachers: number;
  coachings: number;
  schools: number;
  institutes: number;
  consultants: number;
  vacancies: number;
  homeTuitions: number;
  citiesCovered: number;
  categoryCounts: {
    jee: number;
    neet: number;
    board: number;
    foundation: number;
    upsc: number;
    gate: number;
  };
}

const STATS_CACHE_TTL_MS = 30_000;
let cachedStats: { value: PublicStatsResult; expiresAt: number } | null = null;
let inFlightStats: Promise<PublicStatsResult> | null = null;

async function fetchPublicStatsFromDb(): Promise<PublicStatsResult> {
  try {
    await dbConnect();

    const [
      teachers,
      nonTeachers,
      coachings,
      schools,
      consultants,
      vacancies,
      homeTuitions,
      teacherCities,
      coachingCities,
      schoolCities,
      jee,
      neet,
      board,
      foundation,
      upsc,
      gate,
    ] = await Promise.all([
      Teacher.countDocuments({}),
      NonTeacher.countDocuments({}),
      Coaching.countDocuments({ is_approved: { $ne: false } }),
      School.countDocuments({ is_approved: { $ne: false } }),
      Consultant.countDocuments({ is_approved: { $ne: false } }),
      Vacancy.countDocuments({ isApproved: { $ne: false } }),
      HomeTuition.countDocuments({ isApproved: { $ne: false } }),
      Teacher.distinct('city', { city: { $nin: ['', null] } }),
      Coaching.distinct('city', { is_approved: { $ne: false }, city: { $nin: ['', null] } }),
      School.distinct('city', { is_approved: { $ne: false }, city: { $nin: ['', null] } }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /JEE/i }, { stream: /JEE/i }, { jobTitle: /JEE/i }] }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /NEET/i }, { stream: /NEET/i }, { jobTitle: /NEET/i }] }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /CBSE|Board/i }, { stream: /Board/i }, { jobTitle: /CBSE|Board/i }] }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /Foundation/i }, { stream: /Foundation/i }, { jobTitle: /Foundation/i }] }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /UPSC|Civil/i }, { stream: /UPSC/i }, { jobTitle: /UPSC/i }] }),
      Vacancy.countDocuments({ isApproved: { $ne: false }, $or: [{ exam: /GATE|Engineering/i }, { stream: /Engineering/i }, { jobTitle: /GATE/i }] }),
    ]);

    const normalizedCities = new Set<string>();
    for (const c of [...teacherCities, ...coachingCities, ...schoolCities]) {
      if (typeof c === 'string' && c.trim()) {
        normalizedCities.add(c.trim().toLowerCase());
      }
    }

    const result: PublicStatsResult = {
      verified: true,
      teachers,
      nonTeachers,
      coachings,
      schools,
      institutes: coachings + schools,
      consultants,
      vacancies,
      homeTuitions,
      citiesCovered: normalizedCities.size,
      categoryCounts: { jee, neet, board, foundation, upsc, gate },
    };

    cachedStats = { value: result, expiresAt: Date.now() + STATS_CACHE_TTL_MS };
    return result;
  } catch (err) {
    console.warn('Public stats fallback (database unavailable):', err instanceof Error ? err.message : 'error');
    return {
      verified: false,
      teachers: 0,
      nonTeachers: 0,
      coachings: 0,
      schools: 0,
      institutes: 0,
      consultants: 0,
      vacancies: 0,
      homeTuitions: 0,
      citiesCovered: 0,
      categoryCounts: { jee: 0, neet: 0, board: 0, foundation: 0, upsc: 0, gate: 0 },
    };
  }
}

export async function getPublicStats(): Promise<PublicStatsResult> {
  if (cachedStats && Date.now() < cachedStats.expiresAt) {
    return cachedStats.value;
  }
  if (!inFlightStats) {
    inFlightStats = fetchPublicStatsFromDb().finally(() => {
      inFlightStats = null;
    });
  }
  return inFlightStats;
}
