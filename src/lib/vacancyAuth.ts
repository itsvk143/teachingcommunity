import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';

export interface VacancyOwnershipTarget {
  postedBy?: unknown;
  contactEmail?: unknown;
}

export interface AuthUserMinimal {
  id: string;
  email?: string | null;
  role?: string | null;
  emailVerified?: boolean;
}

/**
 * Authorizes an admin, HR user, direct vacancy poster, or verified owner of the
 * posting Coaching/School/Consultant organization to manage its applications.
 */
export async function isAuthorizedForVacancy(
  user: AuthUserMinimal,
  vacancy: VacancyOwnershipTarget
): Promise<boolean> {
  const userEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  const isAdminOrHr = user.role === 'admin' || user.role === 'hr';
  if (isAdminOrHr) return true;

  const isDirectOwner = Boolean(
    user.id && vacancy.postedBy && String(vacancy.postedBy) === String(user.id)
  );
  if (isDirectOwner) return true;

  if (!vacancy.postedBy) return false;

  const contactEmail =
    typeof vacancy.contactEmail === 'string' ? vacancy.contactEmail.trim().toLowerCase() : '';

  const ownerQuery = {
    $and: [
      {
        $or: [
          { owner_user_id: user.id },
          ...(userEmail && user.emailVerified !== false ? [{ email: userEmail }] : []),
        ],
      },
      { is_approved: { $ne: false } },
      {
        $or: [
          { owner_user_id: String(vacancy.postedBy) },
          ...(contactEmail ? [{ email: contactEmail }] : []),
        ],
      },
    ],
  };

  const [ownsCoaching, ownsSchool, ownsConsultant] = await Promise.all([
    Coaching.exists(ownerQuery),
    School.exists(ownerQuery),
    Consultant.exists(ownerQuery),
  ]);

  return Boolean(ownsCoaching || ownsSchool || ownsConsultant);
}
