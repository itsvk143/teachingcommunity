export const dynamic = 'force-dynamic';

import DiscussionClient from "./DiscussionClient";
import dbConnect from "@/lib/dbConnect";
import Discussion from "@/model/Discussion";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAllowedDiscussionCategories } from "@/lib/discussionCategories";
import { checkUserSuspension } from "@/lib/security";
import {
    DISCUSSION_LIMITS,
    buildDiscussionViewer,
    serializeDiscussionSummary,
} from "@/lib/discussionPrivacy";

export default async function DiscussionPage() {
    const session = await getServerSession(authOptions);
    const userRole = session?.user?.role;
    const isUnregistered = !session?.user || !userRole || userRole === "user";

    const emptyPagination = {
        page: 1,
        limit: DISCUSSION_LIMITS.DEFAULT_PAGE_SIZE,
        total: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
    };

    if (isUnregistered) {
        return (
            <DiscussionClient
                initialDiscussions={[]}
                initialPagination={emptyPagination}
                allowedCategories={[]}
                isUnregistered={true}
                accessState="unregistered"
            />
        );
    }

    await dbConnect();
    const suspension = await checkUserSuspension(session.user.id, session.user.email);
    if (suspension.suspended) {
        return (
            <DiscussionClient
                initialDiscussions={[]}
                initialPagination={emptyPagination}
                allowedCategories={[]}
                isUnregistered={true}
                accessState="suspended"
                suspensionMessage={suspension.message || "Your account is currently suspended from participating in discussions."}
            />
        );
    }

    const allowedCategories = ["All", ...getAllowedDiscussionCategories(userRole)];

    const query = {};
    if (userRole !== 'admin') {
        const fetchCategories = allowedCategories.filter(c => c !== "All");
        query.category = { $in: fetchCategories };
    }

    const limit = DISCUSSION_LIMITS.DEFAULT_PAGE_SIZE;
    const [discussions, total] = await Promise.all([
        Discussion.find(query)
            .select('title content category authorId authorName authorRole upvotes downvotes isEdited editedAt createdAt updatedAt replies._id')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean(),
        Discussion.countDocuments(query),
    ]);

    const viewer = buildDiscussionViewer(session.user, false);
    const initialDiscussions = discussions.map((d) => serializeDiscussionSummary(d, viewer));
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return (
        <DiscussionClient
            initialDiscussions={initialDiscussions}
            initialPagination={{
                page: 1,
                limit,
                total,
                totalPages,
                hasNextPage: totalPages > 1,
                hasPreviousPage: false,
            }}
            allowedCategories={allowedCategories}
            isUnregistered={false}
            accessState="active"
        />
    );
}
