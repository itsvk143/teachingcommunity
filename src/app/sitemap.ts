import type { MetadataRoute } from 'next';
import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import School from '@/model/School';
import Coaching from '@/model/Coaching';
import HomeTuition from '@/model/HomeTuition';
import Consultant from '@/model/Consultant';
import { getSiteUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

const SITEMAP_PER_COLLECTION_LIMIT = 200;

interface SitemapDoc {
  _id: unknown;
  updatedAt?: Date;
  createdAt?: Date;
}

function toEntries(
  docs: SitemapDoc[],
  baseUrl: string,
  prefix: string,
  changeFrequency: 'daily' | 'weekly',
  priority: number
): MetadataRoute.Sitemap {
  return docs.map((doc) => ({
    url: `${baseUrl}${prefix}/${String(doc._id)}`,
    lastModified: doc.updatedAt || doc.createdAt || new Date(),
    changeFrequency,
    priority,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  // Authenticated-only sections such as /discussion are intentionally excluded from public sitemap
  const publicRoutes = [
    '',
    '/teacherspublic',
    '/nonteacherspublic',
    '/coaching',
    '/schools',
    '/consultants',
    '/vacancies',
    '/hometuition',
    '/library',
    '/contact',
    '/terms',
    '/register',
  ];

  const staticEntries: MetadataRoute.Sitemap = publicRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' || route === '/vacancies' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.8,
  }));

  try {
    await dbConnect();

    const [vacancies, teachers, nonTeachers, schools, coachings, homeTuitions, consultants] =
      await Promise.all([
        Vacancy.find({ isApproved: { $ne: false } })
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        Teacher.find({})
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        NonTeacher.find({})
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        School.find({ is_approved: { $ne: false } })
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        Coaching.find({ is_approved: { $ne: false } })
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        HomeTuition.find({ isApproved: { $ne: false } })
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
        Consultant.find({ is_approved: { $ne: false } })
          .select('_id updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(SITEMAP_PER_COLLECTION_LIMIT)
          .lean() as Promise<SitemapDoc[]>,
      ]);

    return [
      ...staticEntries,
      ...toEntries(vacancies, baseUrl, '/vacancies', 'daily', 0.8),
      ...toEntries(teachers, baseUrl, '/teacherspublic', 'weekly', 0.7),
      ...toEntries(nonTeachers, baseUrl, '/nonteacherspublic', 'weekly', 0.6),
      ...toEntries(schools, baseUrl, '/schools', 'weekly', 0.7),
      ...toEntries(coachings, baseUrl, '/coaching', 'weekly', 0.7),
      ...toEntries(homeTuitions, baseUrl, '/hometuition', 'daily', 0.7),
      ...toEntries(consultants, baseUrl, '/consultants', 'weekly', 0.6),
    ];
  } catch (error) {
    console.error('Dynamic sitemap generation fallback to static entries:', error);
    return staticEntries;
  }
}
