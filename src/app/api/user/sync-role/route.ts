import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import Consultant from '@/model/Consultant';
import Coaching from '@/model/Coaching';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import School from '@/model/School';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import { requireAuth, upgradeUserRoleSafely } from '@/lib/security';

export async function POST() {
  try {
    const { user: sessionUser, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    const userId = sessionUser.id;
    const userEmail = sessionUser.email?.trim().toLowerCase() || '';

    const user = await User.findById(userId);
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Never downgrade admins, HR, or existing specialized roles
    if (user.role !== 'user') {
      return NextResponse.json({
        message: 'Sync not required',
        role: user.role,
        synced: false,
      });
    }

    let newRole = 'user';

    const isEmailVerified = user.emailVerified !== false && sessionUser.emailVerified !== false;

    const orgFilter =
      userEmail && isEmailVerified
        ? { $or: [{ owner_user_id: userId }, { email: userEmail }] }
        : { owner_user_id: userId };

    if (await Consultant.findOne(orgFilter).select('_id').lean()) {
      newRole = 'consultant';
    } else if (await Coaching.findOne(orgFilter).select('_id').lean()) {
      newRole = 'coaching';
    } else if (await School.findOne(orgFilter).select('_id').lean()) {
      newRole = 'school';
    } else if (isEmailVerified && userEmail && (await Teacher.findOne({ email: userEmail }).select('_id').lean())) {
      newRole = 'teacher';
    } else if (isEmailVerified && userEmail && (await NonTeacher.findOne({ email: userEmail }).select('_id').lean())) {
      newRole = 'non-teacher';
    } else if (isEmailVerified && userEmail && (await ParentProfile.findOne({ userEmail }).select('_id').lean())) {
      newRole = 'parent';
    } else if (isEmailVerified && userEmail && (await StudentProfile.findOne({ userEmail }).select('_id').lean())) {
      newRole = 'student';
    }

    if (newRole !== 'user') {
      await upgradeUserRoleSafely(userId, newRole);
      return NextResponse.json({
        message: `Role synchronized to ${newRole}`,
        role: newRole,
        synced: true,
      });
    }

    return NextResponse.json({
      message: 'No specialized profile found',
      role: 'user',
      synced: false,
    });
  } catch (err) {
    console.error('Error synchronizing role:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
