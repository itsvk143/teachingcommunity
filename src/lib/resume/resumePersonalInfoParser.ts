import { INDIAN_LOCATIONS, INTERNATIONAL_LOCATIONS, normalizeLanguagesInput } from '@/utils/locations';
import { KNOWN_LANGUAGES } from '@/lib/resume/resumeDictionaries';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedPersonalInfo {
  name: { value: string; source: 'labeled' | 'header_line' | 'none' };
  email: { value: string; source: 'labeled' | 'pattern' | 'none' };
  phone: { value: string; rawMatch: string; source: 'labeled' | 'pattern' | 'none' };
  whatsapp: { value: string; source: 'labeled' | 'none' };
  city: { value: string; matchedFrom: 'dictionary' | 'labeled' | 'none' };
  state: { value: string; matchedFrom: 'city_lookup' | 'dictionary' | 'labeled' | 'none' };
  country: { value: string; matchedFrom: 'explicit' | 'inferred_india' | 'none' };
  address: { value: string };
  languages: { value: string[]; source: 'section' | 'fulltext' | 'none' };
}

const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

function normalizeIndianTenDigit(digits: string): string | null {
  if (!digits) return null;
  // +91 XXXXXXXXXX or 91XXXXXXXXXX or 0XXXXXXXXXX
  let d = digits;
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /^[6-9]\d{9}$/.test(d)) {
    return d;
  }
  return null;
}

function extractPhones(text: string): Array<{ normalized: string; raw: string; labeled: boolean; isWhatsapp: boolean }> {
  const results: Array<{ normalized: string; raw: string; labeled: boolean; isWhatsapp: boolean }> = [];
  const lines = text.split('\n');

  const phoneRegex = /(?:(?:\+|00)?91[\s.\-]?)?(?:0)?[6-9]\d{2}[\s.\-]?\d{3}[\s.\-]?\d{4}\b|\b[6-9]\d{9}\b/g;

  for (const line of lines) {
    const isWhatsapp = /\bwhatsapp\b|\bwa\b/i.test(line);
    const labeled = /\b(?:phone|mobile|mob|contact|tel|telephone|whatsapp|call)\b/i.test(line);
    const matches = line.match(phoneRegex);
    if (!matches) continue;

    for (const raw of matches) {
      const digits = raw.replace(/\D/g, '');
      const normalized = normalizeIndianTenDigit(digits);
      if (normalized && !results.some((r) => r.normalized === normalized && r.isWhatsapp === isWhatsapp)) {
        results.push({ normalized, raw: raw.trim(), labeled, isWhatsapp });
      }
    }
  }

  return results;
}

function isLikelyNameLine(line: string): boolean {
  if (!line || line.length < 3 || line.length > 60) return false;
  if (/[@\d:/\\|]/.test(line)) return false;
  const lower = line.toLowerCase();
  const forbidden = [
    'curriculum vitae',
    'resume',
    'biodata',
    'bio-data',
    'profile',
    'summary',
    'objective',
    'teaching',
    'teacher',
    'educator',
    'faculty',
    'lecturer',
    'address',
    'phone',
    'mobile',
    'email',
    'experience',
    'education',
  ];
  if (forbidden.some((w) => lower === w || lower.startsWith(`${w} `) && lower.split(/\s+/).length <= 2)) {
    return false;
  }
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 4) return false;
  return words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parsePersonalInfo(sections: DetectedSections): ParsedPersonalInfo {
  const combinedPersonalText = [sections.header, sections.personal, sections.summary].filter(Boolean).join('\n');

  // 1. Name
  let nameValue = '';
  let nameSource: 'labeled' | 'header_line' | 'none' = 'none';
  const labeledNameMatch = sections.fullText.match(/^(?:full\s+name|name)\s*[:\-]\s*([A-Za-z][A-Za-z.\s'-]{2,60})$/im);
  if (labeledNameMatch?.[1]) {
    nameValue = labeledNameMatch[1].trim().replace(/\s{2,}/g, ' ');
    nameSource = 'labeled';
  } else {
    const topLines = sections.lines.slice(0, 8);
    for (const line of topLines) {
      const cleaned = line.replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.)\s+/i, '').trim();
      if (isLikelyNameLine(cleaned)) {
        nameValue = cleaned;
        nameSource = 'header_line';
        break;
      }
    }
  }

  // 2. Email
  let emailValue = '';
  let emailSource: 'labeled' | 'pattern' | 'none' = 'none';
  const labeledEmailMatch = sections.fullText.match(/(?:e-?mail|mail)\s*[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
  if (labeledEmailMatch?.[1]) {
    emailValue = labeledEmailMatch[1].trim().toLowerCase();
    emailSource = 'labeled';
  } else {
    const matches = combinedPersonalText.match(EMAIL_RE) || sections.fullText.match(EMAIL_RE);
    if (matches?.[0]) {
      emailValue = matches[0].trim().toLowerCase();
      emailSource = 'pattern';
    }
  }

  // 3. Phone & WhatsApp
  const phones = extractPhones([sections.header, sections.personal, sections.fullText].join('\n'));
  const whatsappCandidate = phones.find((p) => p.isWhatsapp);
  const primaryPhoneCandidate =
    phones.find((p) => p.labeled && !p.isWhatsapp) ||
    phones.find((p) => !p.isWhatsapp) ||
    whatsappCandidate;

  // 4. Address line (if explicitly labeled)
  const addressMatch = sections.fullText.match(/^(?:address|permanent\s+address|current\s+address|location)\s*[:\-]\s*(.{4,160})$/im);
  const addressValue = addressMatch?.[1]?.trim() || '';

  // 5. Location: Country, State, City against locations.js
  const searchRegion = [sections.header, sections.personal, addressValue, sections.fullText.slice(0, 1200)].filter(Boolean).join('\n');
  let detectedCountry = '';
  let countryFrom: 'explicit' | 'inferred_india' | 'none' = 'none';
  let detectedState = '';
  let stateFrom: 'city_lookup' | 'dictionary' | 'labeled' | 'none' = 'none';
  let detectedCity = '';
  let cityFrom: 'dictionary' | 'labeled' | 'none' = 'none';

  // First search Indian cities and states
  for (const [stateName, cities] of Object.entries(INDIAN_LOCATIONS as Record<string, string[]>)) {
    for (const cityName of cities) {
      if (new RegExp(`\\b${escapeRegExp(cityName)}\\b`, 'i').test(searchRegion)) {
        detectedCity = cityName;
        cityFrom = 'dictionary';
        detectedState = stateName;
        stateFrom = 'city_lookup';
        detectedCountry = 'India';
        countryFrom = 'inferred_india';
        break;
      }
    }
    if (detectedCity) break;
  }

  if (!detectedState) {
    for (const stateName of Object.keys(INDIAN_LOCATIONS as Record<string, string[]>)) {
      if (new RegExp(`\\b${escapeRegExp(stateName)}\\b`, 'i').test(searchRegion)) {
        detectedState = stateName;
        stateFrom = 'dictionary';
        detectedCountry = 'India';
        countryFrom = 'inferred_india';
        break;
      }
    }
  }

  // Also check international countries/states/cities if no Indian location matched
  if (!detectedCountry) {
    for (const [countryName, stateMap] of Object.entries(
      INTERNATIONAL_LOCATIONS as Record<string, Record<string, string[]>>
    )) {
      const countryMentioned = new RegExp(`\\b${escapeRegExp(countryName)}\\b`, 'i').test(searchRegion);
      for (const [st, cities] of Object.entries(stateMap)) {
        for (const c of cities) {
          if (new RegExp(`\\b${escapeRegExp(c)}\\b`, 'i').test(searchRegion)) {
            detectedCity = c;
            cityFrom = 'dictionary';
            detectedState = st;
            stateFrom = 'city_lookup';
            detectedCountry = countryName;
            countryFrom = countryMentioned ? 'explicit' : 'explicit';
            break;
          }
        }
        if (detectedCity) break;
      }
      if (!detectedCity && countryMentioned) {
        detectedCountry = countryName;
        countryFrom = 'explicit';
        break;
      }
    }
  }

  if (/\bindia\b/i.test(searchRegion)) {
    detectedCountry = 'India';
    countryFrom = 'explicit';
  }

  // 6. Languages known
  const langSearchText = sections.languages || sections.personal || sections.fullText;
  const foundLanguages: string[] = [];
  for (const lang of KNOWN_LANGUAGES) {
    if (new RegExp(`\\b${escapeRegExp(lang)}\\b`, 'i').test(langSearchText)) {
      foundLanguages.push(lang);
    }
  }
  const normalizedLanguages = normalizeLanguagesInput(foundLanguages);

  return {
    name: { value: nameValue, source: nameSource },
    email: { value: emailValue, source: emailSource },
    phone: {
      value: primaryPhoneCandidate?.normalized || '',
      rawMatch: primaryPhoneCandidate?.raw || '',
      source: primaryPhoneCandidate ? (primaryPhoneCandidate.labeled ? 'labeled' : 'pattern') : 'none',
    },
    whatsapp: {
      value: whatsappCandidate?.normalized || '',
      source: whatsappCandidate ? 'labeled' : 'none',
    },
    city: { value: detectedCity, matchedFrom: cityFrom },
    state: { value: detectedState, matchedFrom: stateFrom },
    country: { value: detectedCountry, matchedFrom: countryFrom },
    address: { value: addressValue },
    languages: {
      value: normalizedLanguages,
      source: normalizedLanguages.length > 0 ? (sections.languages ? 'section' : 'fulltext') : 'none',
    },
  };
}
