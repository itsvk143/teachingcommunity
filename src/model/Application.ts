import mongoose from 'mongoose';

export const APPLICATION_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview',
  'Rejected',
  'Hired',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

const StatusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    changedByRole: {
      type: String,
      trim: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const ApplicationSchema = new mongoose.Schema(
  {
    vacancyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vacancy',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'Applied',
      index: true,
    },
    employerNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    statusHistory: {
      type: [StatusHistoryEntrySchema],
      default: [],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Prevent duplicate applications and speed up per-vacancy stage sorting
ApplicationSchema.index({ vacancyId: 1, userId: 1 }, { unique: true });

export default mongoose.models.Application ||
  mongoose.model('Application', ApplicationSchema);
