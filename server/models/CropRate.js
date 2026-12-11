import mongoose from 'mongoose';
import { RATE_APPROVAL_STATUSES } from './constants.js';
import { decimal128, positiveDecimal } from './validators.js';

const { Schema } = mongoose;

const cropRateSchema = new Schema(
  {
    crop: { type: Schema.Types.ObjectId, ref: 'Crop', required: true },
    season: { type: Schema.Types.ObjectId, ref: 'ProcurementSeason', required: true },
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre' },
    msp: decimal128({
      required: true,
      validate: positiveDecimal('MSP must be greater than zero'),
    }),
    procurementRate: decimal128({
      required: true,
      validate: positiveDecimal('Procurement rate must be greater than zero'),
    }),
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
    officialSource: { type: String, required: true, trim: true, maxlength: 240 },
    approval: {
      status: { type: String, required: true, enum: RATE_APPROVAL_STATUSES, default: 'pending' },
      approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      approvedAt: { type: Date },
      referenceNumber: { type: String, trim: true, maxlength: 80 },
    },
    isActive: { type: Boolean, required: true, default: false },
  },
  {
    timestamps: true,
    collection: 'crop_rates',
  },
);

cropRateSchema.pre('validate', function checkEffectiveWindow() {
  if (this.effectiveFrom && this.effectiveTo && this.effectiveTo <= this.effectiveFrom) {
    this.invalidate('effectiveTo', 'Effective end must be after the effective start');
  }
});

cropRateSchema.index(
  { crop: 1, season: 1, centre: 1, isActive: 1, effectiveFrom: 1 },
  { name: 'crop_rates_lookup' },
);

export const CropRate = mongoose.model('CropRate', cropRateSchema);
