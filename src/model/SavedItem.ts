import mongoose from 'mongoose';

export const SAVED_ITEM_TYPES = ['vacancy', 'candidate', 'resource'] as const;
export type SavedItemType = (typeof SAVED_ITEM_TYPES)[number];

const SavedItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    itemType: {
      type: String,
      enum: SAVED_ITEM_TYPES,
      required: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    candidateKind: {
      type: String,
      enum: ['teacher', 'non-teacher', ''],
      default: '',
    },
    folderName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'General',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { timestamps: true }
);

// Prevent duplicate bookmarks per user and support efficient per-user folder queries on M0
SavedItemSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
SavedItemSchema.index({ userId: 1, itemType: 1, createdAt: -1 });

export default mongoose.models.SavedItem ||
  mongoose.model('SavedItem', SavedItemSchema);
