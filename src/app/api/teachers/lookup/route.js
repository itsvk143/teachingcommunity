import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import { escapeRegex } from '@/lib/security';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawId = searchParams.get('id');
    const id = typeof rawId === 'string' ? rawId.trim() : '';

    if (!id || id.length > 64) {
      return NextResponse.json(
        { error: 'Valid Teacher ID is required' },
        { status: 400 }
      );
    }

    await dbConnect();

    let teacher = null;

    // 1. Exact ObjectId match (24 hex chars)
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      teacher = await Teacher.findById(id)
        .select('name photoUrl subject experience totalExperience unique_id')
        .lean();
    }

    // 2. Indexed/escaped unique_id match (e.g., T12)
    if (!teacher) {
      const escapedId = escapeRegex(id, 64);
      teacher = await Teacher.findOne({
        unique_id: { $regex: new RegExp(`^${escapedId}$`, 'i') },
      })
        .select('name photoUrl subject experience totalExperience unique_id')
        .lean();
    }

    if (!teacher) {
      return NextResponse.json({ error: 'Teacher not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        name: teacher.name,
        photo_url: teacher.photoUrl,
        subject: Array.isArray(teacher.subject)
          ? teacher.subject.join(', ')
          : teacher.subject,
        experience: teacher.totalExperience || teacher.experience,
        _id: teacher._id.toString(),
        unique_id: teacher.unique_id,
      },
    });
  } catch (error) {
    console.error('Error in teacher lookup:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
