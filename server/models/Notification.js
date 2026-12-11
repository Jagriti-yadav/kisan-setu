import mongoose from 'mongoose';
import { DELIVERY_STATUSES, IN_APP_STATUSES, NOTIFICATION_TYPES } from './constants.js';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, enum: NOTIFICATION_TYPES },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    inAppStatus: { type: String, required: true, enum: IN_APP_STATUSES, default: 'unread' },
    emailDeliveryStatus: { type: String, required: true, enum: DELIVERY_STATUSES, default: 'skipped' },
    smsDeliveryStatus: { type: String, required: true, enum: DELIVERY_STATUSES, default: 'skipped' },
  },
  {
    timestamps: true,
    collection: 'notifications',
  },
);

notificationSchema.index(
  { user: 1, inAppStatus: 1, createdAt: -1 },
  { name: 'notifications_user_inbox' },
);

export const Notification = mongoose.model('Notification', notificationSchema);
