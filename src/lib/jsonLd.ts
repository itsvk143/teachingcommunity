import { normalizeImageUrl } from '@/lib/imageUtils';

function cleanText(value: unknown, maxLength = 300): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

function buildPublicAddress(record: Record<string, unknown>) {
  const city = cleanText(record.city, 100);
  const state = cleanText(record.state, 100);
  const country = cleanText(record.country, 100) || 'India';
  if (!city && !state) return undefined;

  return {
    '@type': 'PostalAddress',
    ...(city ? { addressLocality: city } : {}),
    ...(state ? { addressRegion: state } : {}),
    addressCountry: country,
  };
}

function mapEmploymentType(jobType: unknown): string | undefined {
  const val = cleanText(jobType, 50)?.toLowerCase();
  if (!val) return undefined;
  if (val.includes('full')) return 'FULL_TIME';
  if (val.includes('part')) return 'PART_TIME';
  if (val.includes('contract')) return 'CONTRACTOR';
  return 'OTHER';
}

export function buildJobPostingJsonLd(
  vacancy: Record<string, unknown>,
  siteUrl: string
): Record<string, unknown> {
  const id = vacancy?._id ? String(vacancy._id) : '';
  const url = id ? `${siteUrl}/vacancies/${id}` : `${siteUrl}/vacancies`;
  const address = buildPublicAddress(vacancy);
  const employmentType = mapEmploymentType(vacancy.jobType);
  const datePosted = vacancy.createdAt
    ? new Date(String(vacancy.createdAt)).toISOString()
    : undefined;

  // Never include contactEmail, contactPhone, or poster personal emails
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: cleanText(vacancy.jobTitle, 180) || 'Education Opportunity',
    description:
      cleanText(vacancy.description, 2000) ||
      'Teaching and academic career opportunity on TeachingCommunity.',
    url,
    ...(datePosted ? { datePosted } : {}),
    ...(employmentType ? { employmentType } : {}),
    hiringOrganization: {
      '@type': 'Organization',
      name: cleanText(vacancy.companyName, 150) || 'Education Institute',
    },
    ...(address
      ? {
          jobLocation: {
            '@type': 'Place',
            address,
          },
        }
      : {}),
  };
}

export function buildPersonJsonLd(
  person: Record<string, unknown>,
  options: { url: string; roleLabel?: string }
): Record<string, unknown> {
  const name = cleanText(person.name, 150) || 'Educator';
  const roleLabel =
    options.roleLabel ||
    cleanText(person.designation, 120) ||
    (Array.isArray(person.jobRole)
      ? cleanText(person.jobRole.filter(Boolean).join(', '), 120)
      : cleanText(person.jobRole, 120)) ||
    'Educator';

  const photo = normalizeImageUrl(person.photoUrl || person.logo_url);
  const institute = cleanText(person.currentInstitute || person.brand_name, 150);
  const address = buildPublicAddress(person);

  const knowsAboutRaw: string[] = [];
  if (Array.isArray(person.subject)) {
    for (const item of person.subject.slice(0, 12)) {
      const cleaned = cleanText(item, 80);
      if (cleaned) knowsAboutRaw.push(cleaned);
    }
  } else if (typeof person.subject === 'string') {
    const cleaned = cleanText(person.subject, 120);
    if (cleaned) knowsAboutRaw.push(cleaned);
  }
  if (Array.isArray(person.keySkills)) {
    for (const item of person.keySkills.slice(0, 8)) {
      const cleaned = cleanText(item, 80);
      if (cleaned) knowsAboutRaw.push(cleaned);
    }
  }

  // Strictly omit private fields: email, phone, whatsapp, dob/birthDate, streetAddress
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    jobTitle: roleLabel,
    url: options.url,
    ...(photo ? { image: photo } : {}),
    ...(institute
      ? {
          worksFor: {
            '@type': 'Organization',
            name: institute,
          },
        }
      : {}),
    ...(address ? { homeLocation: { '@type': 'Place', address } } : {}),
    ...(knowsAboutRaw.length > 0 ? { knowsAbout: knowsAboutRaw } : {}),
  };
}

export function buildEducationalOrganizationJsonLd(
  org: Record<string, unknown>,
  options: { url: string; fallbackDescription?: string }
): Record<string, unknown> {
  const name =
    cleanText(org.name || org.instituteName || org.brand_name, 180) ||
    'Educational Institution';
  const description =
    cleanText(org.description_short || org.description_long || org.description || org.tagline, 500) ||
    options.fallbackDescription ||
    'Verified educational institution on TeachingCommunity.';
  const logo = normalizeImageUrl(org.logo_url || org.logoUrl);
  const address = buildPublicAddress(org);
  const website = cleanText(org.website_url || org.website, 300);

  // Never include private email, phone, whatsapp, or street-level address
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name,
    description,
    url: options.url,
    ...(logo ? { logo } : {}),
    ...(website && /^https?:\/\//i.test(website) ? { sameAs: [website] } : {}),
    ...(address ? { address } : {}),
  };
}
