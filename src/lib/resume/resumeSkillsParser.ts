import { SKILL_DICTIONARY } from '@/lib/resume/resumeDictionaries';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedSkillsInfo {
  skills: string[];
  sectionPresent: boolean;
}

export function parseSkillsInfo(sections: DetectedSections): ParsedSkillsInfo {
  const skillsSet = new Set<string>();
  const primaryText = [sections.skills, sections.summary, sections.experience].filter(Boolean).join('\n');

  for (const rule of SKILL_DICTIONARY) {
    if (rule.patterns.some((re) => re.test(primaryText) || re.test(sections.fullText))) {
      skillsSet.add(rule.canonical);
    }
  }

  if (sections.skills) {
    const tokens = sections.skills
      .replace(/^skills?\s*[:\-]/i, '')
      .split(/[,•|;\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 45);

    for (const token of tokens) {
      // Avoid polluting skills with long full sentences or email/phone strings
      if (/@|\d{6}/.test(token) || token.split(/\s+/).length > 5) continue;
      const alreadyExists = Array.from(skillsSet).some((s) => s.toLowerCase() === token.toLowerCase());
      if (!alreadyExists) {
        skillsSet.add(token);
      }
      if (skillsSet.size >= 15) break;
    }
  }

  return {
    skills: Array.from(skillsSet),
    sectionPresent: Boolean(sections.skills),
  };
}
