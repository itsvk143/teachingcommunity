import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/siteUrl';

export default function sitemap(): MetadataRoute.Sitemap {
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

  return publicRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' || route === '/vacancies' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.8,
  }));
}
