import mongoose from 'mongoose';

export const LIBRARY_RESOURCE_TYPES = [
  'PDF Notes',
  'Video Lecture',
  'Previous Papers',
  'Syllabus',
  'Question Bank',
  'Study Guide',
  'Other',
] as const;

export type LibraryResourceType = (typeof LIBRARY_RESOURCE_TYPES)[number];

const LibraryResourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Resource title is required'],
      trim: true,
      maxlength: 180,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    subject: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    exam: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    classLevel: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    resourceType: {
      type: String,
      enum: LIBRARY_RESOURCE_TYPES,
      default: 'PDF Notes',
    },
    url: {
      type: String,
      required: [true, 'Resource URL is required'],
      trim: true,
      maxlength: 2048,
    },
    isApproved: {
      type: Boolean,
      default: true,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    submittedByName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'Educator',
    },
    upvotes: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    upvoteCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Compact M0 indexes for approved feed sorting and subject/type filtering
LibraryResourceSchema.index({ isApproved: 1, createdAt: -1 });
LibraryResourceSchema.index({ subject: 1, resourceType: 1 });

export default mongoose.models.LibraryResource ||
  mongoose.model('LibraryResource', LibraryResourceSchema);
