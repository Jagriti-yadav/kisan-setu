import mongoose from 'mongoose';
import { ACTIVE_BOOKING_STATUSES, BOOKING_STATUSES, CODE_PATTERN } from './constants.js';
import { toUtcDateOnly } from '../utils/dates.js';
import { decimal128, positiveDecimal } from './validators.js';

const { Schema } = mongoose;

const bookingSchema = new Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [CODE_PATTERN, 'Booking code is invalid'],
    },
    token: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [CODE_PATTERN, 'Booking token is invalid'],
    },
    farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre', required: true },
    crop: { type: Schema.Types.ObjectId, ref: 'Crop', required: true },
    season: { type: Schema.Types.ObjectId, ref: 'ProcurementSeason' },
    slot: { type: Schema.Types.ObjectId, ref: 'ProcurementSlot', required: true },
    cropRateSnapshot: {
      cropRate: { type: Schema.Types.ObjectId, ref: 'CropRate' },
      procurementRate: decimal128(),
      msp: decimal128(),
      effectiveFrom: { type: Date },
      effectiveTo: { type: Date },
      officialSource: { type: String, trim: true, maxlength: 240 },
    },
    estimatedQuantity: decimal128({
      required: true,
      validate: positiveDecimal('Estimated quantity must be greater than zero'),
    }),
    bookingDate: { type: Date, required: true },
    procurementDate: { type: Date, required: true },
    status: { type: String, required: true, enum: BOOKING_STATUSES, default: 'booked' },
    cancellation: {
      cancelledAt: { type: Date },
      cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String, trim: true, maxlength: 500 },
    },
  },
  {
    timestamps: true,
    collection: 'bookings',
  },
);

bookingSchema.pre('validate', function normalizeBooking() {
  if (this.procurementDate) {
    this.procurementDate = toUtcDateOnly(this.procurementDate);
  }
  if (this.status === 'cancelled' && !this.cancellation?.cancelledAt) {
    this.invalidate('cancellation.cancelledAt', 'Cancellation time is required when a booking is cancelled');
  }
});

bookingSchema.index({ bookingCode: 1 }, { unique: true, name: 'uniq_bookings_code' });
bookingSchema.index({ token: 1 }, { unique: true, name: 'uniq_bookings_token' });
bookingSchema.index(
  { farmer: 1, crop: 1, procurementDate: 1 },
  {
    unique: true,
    name: 'uniq_active_farmer_crop_date',
    partialFilterExpression: { status: { $in: ACTIVE_BOOKING_STATUSES } },
  },
);
bookingSchema.index(
  { centre: 1, procurementDate: 1, status: 1 },
  { name: 'bookings_centre_date_status' },
);
bookingSchema.index({ farmer: 1, status: 1 }, { name: 'bookings_farmer_status' });
bookingSchema.index({ slot: 1 }, { name: 'bookings_slot' });

export const Booking = mongoose.model('Booking', bookingSchema);
