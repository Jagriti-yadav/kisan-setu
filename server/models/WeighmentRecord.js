import mongoose from 'mongoose';
import { CROP_UNITS } from './constants.js';
import { compareDecimal, divideDecimal, subtractDecimal } from '../utils/decimal.js';
import { decimal128, nonNegativeDecimal, positiveDecimal } from './validators.js';

const { Schema } = mongoose;

const weighmentRecordSchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    grossWeight: decimal128({
      required: true,
      validate: positiveDecimal('Gross weight must be greater than zero'),
    }),
    tareWeight: decimal128({
      required: true,
      validate: nonNegativeDecimal('Tare weight cannot be negative'),
    }),
    netWeight: decimal128({
      required: true,
      validate: positiveDecimal('Net weight must be greater than zero'),
    }),
    netWeightQuintals: decimal128({
      validate: positiveDecimal('Net weight in quintals must be greater than zero'),
    }),
    unit: { type: String, required: true, enum: CROP_UNITS, default: 'quintal' },
    operator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    weighedAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    timestamps: true,
    collection: 'weighment_records',
  },
);

weighmentRecordSchema.pre('validate', function calculateNetWeight() {
  if (this.grossWeight == null || this.tareWeight == null) {
    return;
  }
  let net;
  try {
    net = subtractDecimal(this.grossWeight, this.tareWeight);
  } catch (error) {
    this.invalidate('grossWeight', error.message);
    return;
  }
  if (compareDecimal(net, '0') <= 0) {
    this.invalidate('tareWeight', 'Tare weight must be less than gross weight');
    return;
  }
  this.netWeight = net;
  try {
    this.netWeightQuintals = divideDecimal(net, '100');
  } catch (error) {
    this.invalidate('netWeight', error.message);
  }
});

weighmentRecordSchema.index({ booking: 1, weighedAt: 1 }, { name: 'weighments_booking' });

export const WeighmentRecord = mongoose.model('WeighmentRecord', weighmentRecordSchema);
