import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'application_received',
  'application_stage',
  'tuition_enquiry',
  'discussion_reply',
  'system',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days for Atlas M0 safety

const NotificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'system',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    body: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    href: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

// Auto-expire notifications after 90 days to protect MongoDB Atlas M0 quota
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NOTIFICATION_TTL_SECONDS });
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, isRead: 1 });

export default mongoose.models.Notification ||
  mongoose.model('Notification', NotificationSchema);
