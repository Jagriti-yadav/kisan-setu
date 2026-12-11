import mongoose from 'mongoose';
import { BOOKING_STATUSES } from './constants.js';

const { Schema } = mongoose;

const bookingStatusHistorySchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    previousStatus: { type: String, enum: BOOKING_STATUSES },
    newStatus: { type: String, required: true, enum: BOOKING_STATUSES },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, required: true, default: () => new Date() },
    remarks: { type: String, trim: true, maxlength: 500 },
  },
  {
    timestamps: true,
    collection: 'booking_status_history',
  },
);

bookingStatusHistorySchema.index({ booking: 1, changedAt: 1 }, { name: 'status_history_booking' });

export const BookingStatusHistory = mongoose.model('BookingStatusHistory', bookingStatusHistorySchema);
