import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import { parsePagination, requireAdmin } from '@/lib/security';

export async function GET(req: Request) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;

        await dbConnect();
        const { searchParams } = new URL(req.url);
        const { page, limit, skip } = parsePagination(searchParams);

        const [consultants, total] = await Promise.all([
            Consultant.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit),
            Consultant.countDocuments({})
        ]);

        return NextResponse.json({
            consultants,
            pagination: {
                total,
                page,
                pages: Math.ceil(total / limit)
            }
        });
    } catch {
        return NextResponse.json({ error: 'Failed to fetch consultants' }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;

        const { id, isApproved } = await req.json();
        if (!id || !isValidObjectId(id)) {
            return NextResponse.json({ error: 'Invalid consultant ID' }, { status: 400 });
        }
        await dbConnect();

        const updated = await Consultant.findByIdAndUpdate(
            id,
            { is_approved: Boolean(isApproved) },
            { new: true }
        );

        if (!updated) {
            return NextResponse.json({ error: 'Consultant not found' }, { status: 404 });
        }

        return NextResponse.json(updated);
    } catch {
        return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;

        const { id } = await req.json();
        if (!id || !isValidObjectId(id)) {
            return NextResponse.json({ error: 'Invalid consultant ID' }, { status: 400 });
        }
        await dbConnect();

        const deleted = await Consultant.findByIdAndDelete(id);
        if (!deleted) {
            return NextResponse.json({ error: 'Consultant not found' }, { status: 404 });
        }

        return NextResponse.json({ message: 'Deleted' });
    } catch {
        return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
    }
}
