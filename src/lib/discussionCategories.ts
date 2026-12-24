/**
 * Canonical discussion categories reconciled across DiscussionSchema, API routes, and UI.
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

export function isValidDiscussionCategory(category: unknown): category is DiscussionCategory {
  return (
    typeof category === 'string' &&
    (DISCUSSION_CATEGORIES as readonly string[]).includes(category)
  );
}

export function getAllowedDiscussionCategories(role?: string): string[] {
  if (role === 'admin') {
    return [...DISCUSSION_CATEGORIES];
  }

  const allowed = ['General'];
  switch (role) {
    case 'teacher':
      allowed.push('Teacher', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING', 'Home Tuition');
      break;
    case 'non-teacher':
      allowed.push('Non-Teacher');
      break;
    case 'school':
      allowed.push('School');
      break;
    case 'coaching':
      allowed.push('Coaching', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING');
      break;
    case 'parent':
      allowed.push('Parents', 'Home Tuition');
      break;
    case 'student':
      allowed.push('Student', 'BOARD', 'NEET', 'JEE', 'SSC', 'PSC', 'BANKING', 'OTHER', 'Other', 'Home Tuition');
      break;
    case 'consultant':
      allowed.push('Consultant');
      break;
    case 'hr':
      allowed.push('Teacher', 'Non-Teacher', 'Coaching', 'School', 'Consultant');
      break;
  }
  return allowed;
}

export function canRoleAccessDiscussionCategory(role: string | undefined, category: string | undefined): boolean {
  if (!role || role === 'user') return false;
  if (role === 'admin') return true;
  if (!category) return false;
  return getAllowedDiscussionCategories(role).includes(category);
}
