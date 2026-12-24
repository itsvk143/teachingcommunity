import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/siteUrl';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const publicRoutes = [
    '',
    '/teacherspublic',
    '/nonteacherspublic',
    '/coaching',
    '/schools',
    '/consultants',
    '/vacancies',
    '/hometuition',
    '/discussion',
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
