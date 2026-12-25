import React from 'react';
import Link from 'next/link';
import SchoolProfileView from '@/components/SchoolProfileView';
import dbConnect from '@/lib/dbConnect';
import School from '@/model/School';
import { getViewerAccess, isRecordOwner, sanitizeSchoolRecord } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

async function getSchool(id, viewer) {
    await dbConnect();
    try {
        let school = null;
        if (/^[0-9a-fA-F]{24}$/.test(id)) {
            school = await School.findById(id).lean();
        }
        if (!school) {
            school = await School.findOne({
                $or: [{ slug: id }, { unique_id: id }],
            }).lean();
        }
        if (!school) return null;

        if (
            school.is_approved === false &&
            !viewer.isAdmin &&
            !isRecordOwner(viewer, school.email, school.owner_user_id)
        ) {
            return null;
        }

        return sanitizeSchoolRecord(school, viewer);
    } catch (error) {
        console.error("Error fetching school:", error);
        return null;
    }
}

export default async function SchoolProfilePage(props) {
    const params = await props.params;
    const viewer = await getViewerAccess();
    const school = await getSchool(params.id, viewer);

    if (!school) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
                <h1 className="text-6xl font-bold text-gray-200">404</h1>
                <p className="text-gray-500 mt-2">School profile not found</p>
                <Link href="/" className="mt-6 text-blue-600 hover:underline">
                    Back to Home
                </Link>
            </div>
        );
    }

    const canEdit = Boolean(viewer.isAdmin || isRecordOwner(viewer, school.email, school.owner_user_id));

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center py-8">
            <div className="w-full max-w-7xl mx-auto px-4">
                <SchoolProfileView school={school} canEdit={canEdit} />
            </div>
        </div>
    );
}
