import mongoose, { Document, Schema, Model, Types } from "mongoose";
import { DISCUSSION_CATEGORIES } from "@/lib/discussionCategories";

export const DISCUSSION_REPORT_REASONS = [
    "spam",
    "harassment",
    "misinformation",
    "off_topic",
    "pii_exposure",
    "other",
] as const;

export const MAX_REPORTS_PER_TARGET = 25;
export const MAX_REPLIES_PER_THREAD = 500;

export const DISCUSSION_REPORT_STATUSES = [
    "pending",
    "reviewed",
    "dismissed",
] as const;

export type DiscussionReportStatus = (typeof DISCUSSION_REPORT_STATUSES)[number];

export interface IDiscussionReport {
    reporterId: string;
    reason: (typeof DISCUSSION_REPORT_REASONS)[number];
    details?: string;
    status?: DiscussionReportStatus;
    moderatedAt?: Date | null;
    createdAt: Date;
}

export interface IReply extends Document {
    _id: Types.ObjectId;
    content: string;
    authorId: string;
    authorName?: string;
    authorRole?: string;
    authorEmail: string;
    upvotes: string[];
    downvotes: string[];
    isEdited?: boolean;
    editedAt?: Date | null;
    reports?: IDiscussionReport[];
    createdAt: Date;
    updatedAt?: Date;
}

export interface IDiscussion extends Document {
    title: string;
    content: string;
    category: string;
    authorId: string;
    authorEmail: string;
    authorName?: string;
    authorRole?: string;
    replies: Types.DocumentArray<IReply>;
    upvotes: string[];
    downvotes: string[];
    isEdited?: boolean;
    editedAt?: Date | null;
    reports?: IDiscussionReport[];
    createdAt: Date;
    updatedAt: Date;
}

const ReportSchema = new Schema<IDiscussionReport>(
    {
        reporterId: { type: String, required: true },
        reason: {
            type: String,
            enum: DISCUSSION_REPORT_REASONS,
            required: true,
        },
        details: { type: String, trim: true, maxlength: 300, default: "" },
        status: {
            type: String,
            enum: DISCUSSION_REPORT_STATUSES,
            default: "pending",
        },
        moderatedAt: { type: Date, default: null },
        createdAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const ReplySchema: Schema<IReply> = new Schema(
    {
        content: { type: String, required: true },
        authorId: { type: String, required: true },
        authorEmail: { type: String, required: true },
        authorName: { type: String, default: "Anonymous" },
        authorRole: { type: String, default: "user" },
        upvotes: { type: [String], default: [] },
        downvotes: { type: [String], default: [] },
        isEdited: { type: Boolean, default: false },
        editedAt: { type: Date, default: null },
        reports: { type: [ReportSchema], default: undefined },
    },
    { timestamps: true }
);

const DiscussionSchema: Schema<IDiscussion> = new Schema(
    {
        title: { type: String, required: true, trim: true },
        content: { type: String, required: true },
        category: {
            type: String,
            required: true,
            enum: DISCUSSION_CATEGORIES,
            default: "General",
        },
        authorId: { type: String, required: true },
        authorEmail: { type: String, required: true },
        authorName: { type: String, default: "Anonymous" },
        authorRole: { type: String, default: "user" },
        upvotes: { type: [String], default: [] },
        downvotes: { type: [String], default: [] },
        isEdited: { type: Boolean, default: false },
        editedAt: { type: Date, default: null },
        reports: { type: [ReportSchema], default: undefined },
        replies: { type: [ReplySchema], default: [] },
    },
    { timestamps: true, autoIndex: false }
);

// Declared with autoIndex: false so production Atlas M0 indexes are NEVER auto-created without approval.
// Evaluated individually in staging via explain('executionStats').
DiscussionSchema.index({ category: 1, createdAt: -1, _id: -1 });
DiscussionSchema.index({ createdAt: -1, _id: -1 });

const Discussion: Model<IDiscussion> =
    mongoose.models.Discussion || mongoose.model<IDiscussion>("Discussion", DiscussionSchema);

export default Discussion;
