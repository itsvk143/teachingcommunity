import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Message from '@/model/Message';
import { requireAdmin } from '@/lib/security';

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;

        const unwrappedParams = await params;
        const { id } = unwrappedParams;
        if (!isValidObjectId(id)) {
            return NextResponse.json({ error: 'Invalid message ID' }, { status: 400 });
        }

        await dbConnect();

        const deletedMessage = await Message.findByIdAndDelete(id);

        if (!deletedMessage) {
            return NextResponse.json(
                { error: 'Message not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true, message: 'Message deleted successfully' });
    } catch (error) {
        console.error("Admin Delete Message Error:", error);
        return NextResponse.json(
            { error: 'Failed to delete message' },
            { status: 500 }
        );
    }
}
