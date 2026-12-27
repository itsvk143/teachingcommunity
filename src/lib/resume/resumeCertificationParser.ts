import type { CertificationEntry } from '@/lib/teacherProfileUtils';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedCertificationsAndAchievements {
  certifications: CertificationEntry[];
  achievements: string[];
  certificationsSectionPresent: boolean;
  achievementsSectionPresent: boolean;
}

const YEAR_RE = /\b(19[8-9]\d|20[0-3]\d)\b/;

export function parseCertificationsAndAchievements(
  sections: DetectedSections
): ParsedCertificationsAndAchievements {
  const certifications: CertificationEntry[] = [];
  const seenCerts = new Set<string>();

  const certLines = sections.certifications
    .split('\n')
    .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
    .filter((l) => l.length >= 3 && l.length <= 180);

  for (const line of certLines) {
    const year = line.match(YEAR_RE)?.[1] || '';
    const withoutYear = line.replace(YEAR_RE, '').replace(/[\(\)\-–,\s]+$/, '').trim();
    const byMatch = withoutYear.match(/^(.+?)\s+(?:by|from|\-|–|\|)\s+(.+)$/i);
    const name = (byMatch ? byMatch[1] : withoutYear).trim().slice(0, 140);
    const issuer = byMatch ? byMatch[2].trim().slice(0, 120) : '';

    if (!name || seenCerts.has(name.toLowerCase())) continue;
    seenCerts.add(name.toLowerCase());
    certifications.push({
      name,
      ...(issuer ? { issuer } : {}),
      ...(year ? { year } : {}),
    });
    if (certifications.length >= 15) break;
  }

  // Also capture well-known teaching certifications mentioned elsewhere if none in dedicated section
  const knownCertPatterns: Array<{ name: string; issuer: string; re: RegExp }> = [
    { name: 'CTET Qualified', issuer: 'CBSE', re: /\bctet\b/i },
    { name: 'UGC NET / CSIR NET', issuer: 'NTA / UGC / CSIR', re: /\b(?:ugc|csir|nta)[\s\-]?net\b/i },
    { name: 'State TET Qualified', issuer: 'State Education Board', re: /\b(?:stet|uptet|htet|rtet|otet|state\s+tet)\b/i },
  ];

  for (const item of knownCertPatterns) {
    if (item.re.test(sections.fullText) && !seenCerts.has(item.name.toLowerCase())) {
      seenCerts.add(item.name.toLowerCase());
      certifications.push({ name: item.name, issuer: item.issuer });
    }
  }

  const achievements = sections.achievements
    .split('\n')
    .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
    .filter((l) => l.length >= 5 && l.length <= 220)
    .slice(0, 12);

  return {
    certifications,
    achievements,
    certificationsSectionPresent: Boolean(sections.certifications),
    achievementsSectionPresent: Boolean(sections.achievements),
  };
}
