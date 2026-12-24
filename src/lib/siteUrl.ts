/**
 * Canonical site base URL resolver for metadata, sitemap.xml, and robots.txt.
 * Uses local URL in development and production URL in production if NEXTAUTH_URL is missing/localhost.
 */

const PRODUCTION_FALLBACK_URL = 'https://teachingcommunity.vercel.app';

export function getSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXTAUTH_URL,
  ];

  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim()) {
      const cleaned = raw.trim().replace(/\/$/, '');
      if (process.env.NODE_ENV === 'production' && /localhost|127\.0\.0\.1/i.test(cleaned)) {
        continue;
      }
      return cleaned;
    }
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/\/$/, '')}`;
  }

  if (process.env.NODE_ENV === 'production') {
    return PRODUCTION_FALLBACK_URL;
  }

  return 'http://localhost:3000';
}
