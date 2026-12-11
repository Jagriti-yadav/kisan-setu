import mongoose from 'mongoose';
import { SLOT_STATUSES, TIME_OF_DAY } from './constants.js';
import { toUtcDateOnly } from '../utils/dates.js';

const { Schema } = mongoose;

const procurementSlotSchema = new Schema(
  {
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre', required: true },
    crop: { type: Schema.Types.ObjectId, ref: 'Crop', required: true },
    season: { type: Schema.Types.ObjectId, ref: 'ProcurementSeason', required: true },
    date: { type: Date, required: true },
    startTime: { type: String, required: true, match: [TIME_OF_DAY, 'Start time must be HH:mm'] },
    endTime: { type: String, required: true, match: [TIME_OF_DAY, 'End time must be HH:mm'] },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Capacity must be a whole number',
      },
    },
    bookedCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Booked count must be a whole number',
      },
    },
    status: { type: String, required: true, enum: SLOT_STATUSES, default: 'open' },
  },
  {
    timestamps: true,
    collection: 'procurement_slots',
  },
);

procurementSlotSchema.pre('validate', function normalizeSlot() {
  if (this.date) {
    this.date = toUtcDateOnly(this.date);
  }
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'Slot end time must be after the start time');
  }
  if (this.bookedCount != null && this.capacity != null && this.bookedCount > this.capacity) {
    this.invalidate('bookedCount', 'Booked count cannot exceed capacity');
  }
});

procurementSlotSchema.index(
  { centre: 1, crop: 1, season: 1, date: 1, startTime: 1 },
  { unique: true, name: 'uniq_slots_centre_crop_season_date_start' },
);
procurementSlotSchema.index({ centre: 1, date: 1, status: 1 }, { name: 'slots_centre_date' });

export const ProcurementSlot = mongoose.model('ProcurementSlot', procurementSlotSchema);
