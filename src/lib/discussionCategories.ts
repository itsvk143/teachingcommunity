/**
 * Canonical discussion categories reconciled across DiscussionSchema, API routes, and UI.
 * Shared academic categories allow teachers, students, coaching institutes, schools, and parents
 * to collaborate without cross-role silos while keeping legacy stored category values intact.
 */

export const DISCUSSION_CATEGORIES = [
  'General',
  'Teacher',
  'Non-Teacher',
  'Coaching',
  'School',
  'Home Tuition',
  'Consultant',
  'Parents',
  'Student',
  'BOARD',
  'NEET',
  'JEE',
  'SSC',
  'PSC',
  'BANKING',
  'NEET/JEE',
  'FOUNDATION',
  'OTHER',
  'Other',
] as const;

export type DiscussionCategory = (typeof DISCUSSION_CATEGORIES)[number];

export const SHARED_ACADEMIC_CATEGORIES: readonly DiscussionCategory[] = [
  'General',
  'BOARD',
  'NEET',
  'JEE',
  'NEET/JEE',
  'FOUNDATION',
  'SSC',
  'PSC',
  'BANKING',
  'OTHER',
  'Other',
] as const;

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  BOARD: 'Board Exams',
  FOUNDATION: 'Foundation',
  OTHER: 'Other Academics',
  Other: 'General Other',
};

export function getCategoryDisplayLabel(category: string): string {
  return CATEGORY_DISPLAY_LABELS[category] || category;
}

export function isValidDiscussionCategory(category: unknown): category is DiscussionCategory {
  return (
    typeof category === 'string' &&
    (DISCUSSION_CATEGORIES as readonly string[]).includes(category)
  );
}

export function getAllowedDiscussionCategories(role?: string): string[] {
  if (!role || role === 'user') {
    return [];
  }
  if (role === 'admin') {
    return [...DISCUSSION_CATEGORIES];
  }

  const allowed = new Set<string>(SHARED_ACADEMIC_CATEGORIES);

  switch (role) {
    case 'teacher':
      allowed.add('Teacher');
      allowed.add('Home Tuition');
      break;
    case 'non-teacher':
      allowed.add('Non-Teacher');
      allowed.add('School');
      allowed.add('Coaching');
      break;
    case 'school':
      allowed.add('School');
      break;
    case 'coaching':
      allowed.add('Coaching');
      allowed.add('Home Tuition');
      break;
    case 'parent':
      allowed.add('Parents');
      allowed.add('Home Tuition');
      break;
    case 'student':
      allowed.add('Student');
      allowed.add('Home Tuition');
      break;
    case 'consultant':
      allowed.add('Consultant');
      allowed.add('Teacher');
      allowed.add('Non-Teacher');
      allowed.add('Coaching');
      allowed.add('School');
      break;
    case 'hr':
      allowed.add('Teacher');
      allowed.add('Non-Teacher');
      allowed.add('Coaching');
      allowed.add('School');
      allowed.add('Consultant');
      break;
    default:
      return ['General'];
  }

  return Array.from(allowed);
}

export function canRoleAccessDiscussionCategory(role: string | undefined, category: string | undefined): boolean {
  if (!role || role === 'user') return false;
  if (role === 'admin') return true;
  if (!category || !isValidDiscussionCategory(category)) return false;
  return getAllowedDiscussionCategories(role).includes(category);
}
