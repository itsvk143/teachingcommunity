import {
  BOARD_DICTIONARY,
  CLASS_LEVEL_RULES,
  EXAM_DICTIONARY,
  SUBJECT_DICTIONARY,
} from '@/lib/resume/resumeDictionaries';
import type { DetectedSections } from '@/lib/resume/resumeSectionDetector';

export interface ParsedTeachingSubjectInfo {
  subjects: string[];
  classLevels: string[];
  boards: string[];
  exams: string[];
  suggestedCategory: string;
  sectionPresent: boolean;
}

export function parseTeachingSubjectInfo(sections: DetectedSections): ParsedTeachingSubjectInfo {
  const targetedText = [
    sections.subjects,
    sections.experience,
    sections.summary,
    sections.skills,
  ]
    .filter(Boolean)
    .join('\n');
  const full = sections.fullText;

  const subjects: string[] = [];
  for (const item of SUBJECT_DICTIONARY) {
    if (item.patterns.some((re) => re.test(targetedText) || re.test(full))) {
      subjects.push(item.canonical);
    }
  }

  const classLevels: string[] = [];
  for (const rule of CLASS_LEVEL_RULES) {
    if (rule.pattern.test(full)) {
      classLevels.push(rule.label);
    }
  }

  // Also detect specific Class/Grade N mentions (Class 1-12)
  const classNums = new Set<number>();
  const numMatches = full.matchAll(/\b(?:classes?|grades?|std\.?)\s*(\d{1,2})\b/gi);
  for (const m of numMatches) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) classNums.add(n);
  }
  if (classNums.size > 0) {
    const sorted = Array.from(classNums).sort((a, b) => a - b);
    classLevels.push(`Classes ${sorted.join(', ')}`);
  }

  const boards: string[] = [];
  for (const item of BOARD_DICTIONARY) {
    if (item.patterns.some((re) => re.test(full))) {
      boards.push(item.canonical);
    }
  }

  const exams: string[] = [];
  const categoryVotes: Record<string, number> = {};
  for (const item of EXAM_DICTIONARY) {
    if (item.patterns.some((re) => re.test(full))) {
      exams.push(item.canonical);
      categoryVotes[item.categoryKey] = (categoryVotes[item.categoryKey] || 0) + 2;
    }
  }

  // Infer category from class levels & subjects if no explicit exam matched
  const scienceSubjects = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Botany', 'Zoology', 'Computer Science'];
  const commerceSubjects = ['Accountancy', 'Business Studies', 'Economics'];
  const artsSubjects = ['History', 'Geography', 'Political Science', 'Sociology', 'Psychology'];

  if (subjects.some((s) => scienceSubjects.includes(s))) {
    if (classLevels.some((c) => /11-12|Senior Secondary|Higher Secondary/i.test(c)) || exams.some((e) => /JEE|NEET/i.test(e))) {
      categoryVotes.Science = (categoryVotes.Science || 0) + 3;
    } else if (classLevels.some((c) => /Primary|Middle|Classes 1-5|Classes 6-8|9-10/i.test(c))) {
      categoryVotes.School_Foundation = (categoryVotes.School_Foundation || 0) + 3;
    } else {
      categoryVotes.Science = (categoryVotes.Science || 0) + 1;
    }
  }
  if (subjects.some((s) => commerceSubjects.includes(s))) {
    categoryVotes.Commerce = (categoryVotes.Commerce || 0) + 2;
  }
  if (subjects.some((s) => artsSubjects.includes(s))) {
    categoryVotes.Arts_Humanities = (categoryVotes.Arts_Humanities || 0) + 2;
  }

  const sortedCategories = Object.entries(categoryVotes).sort((a, b) => b[1] - a[1]);
  const suggestedCategory = sortedCategories[0]?.[0] || '';

  return {
    subjects: Array.from(new Set(subjects)),
    classLevels: Array.from(new Set(classLevels)),
    boards: Array.from(new Set(boards)),
    exams: Array.from(new Set(exams)),
    suggestedCategory,
    sectionPresent: Boolean(sections.subjects),
  };
}
