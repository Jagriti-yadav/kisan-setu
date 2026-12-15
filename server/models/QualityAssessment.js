import mongoose from 'mongoose';
import { QUALITY_GRADES } from './constants.js';
import { compareDecimal } from '../utils/decimal.js';
import { decimal128, nonNegativeDecimal } from './validators.js';

const { Schema } = mongoose;

const qualityAssessmentSchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    moisturePercentage: { type: Number, required: true, min: 0, max: 100 },
    qualityGrade: { type: String, required: true, enum: QUALITY_GRADES },
    acceptedQuantity: decimal128({
      required: true,
      validate: nonNegativeDecimal('Accepted quantity cannot be negative'),
    }),
    rejectedQuantity: decimal128({
      required: true,
      validate: nonNegativeDecimal('Rejected quantity cannot be negative'),
    }),
    rejectionReasons: { type: [String], default: [] },
    assessmentStatus: { type: String, enum: ['accepted', 'rejected'], required: true, default: 'accepted' },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    operator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assessedAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    timestamps: true,
    collection: 'quality_assessments',
  },
);

qualityAssessmentSchema.pre('validate', function checkRejectionReasons() {
  if (this.rejectedQuantity == null) {
    return;
  }
  try {
    if (compareDecimal(this.rejectedQuantity, '0') > 0 && (!this.rejectionReasons || this.rejectionReasons.length === 0)) {
      this.invalidate('rejectionReasons', 'Rejection reasons are required when quantity is rejected');
    }
  } catch (error) {
    this.invalidate('rejectedQuantity', error.message);
  }
});

qualityAssessmentSchema.index({ booking: 1, assessedAt: 1 }, { name: 'quality_booking' });

export const QualityAssessment = mongoose.model('QualityAssessment', qualityAssessmentSchema);
