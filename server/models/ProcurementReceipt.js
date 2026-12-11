import mongoose from 'mongoose';
import { multiplyDecimal } from '../utils/decimal.js';
import { decimal128, positiveDecimal } from './validators.js';

const { Schema } = mongoose;

const procurementReceiptSchema = new Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9-]{4,40}$/, 'Receipt number is invalid'],
    },
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre', required: true },
    crop: { type: Schema.Types.ObjectId, ref: 'Crop', required: true },
    cropRate: { type: Schema.Types.ObjectId, ref: 'CropRate' },
    acceptedQuantity: decimal128({
      required: true,
      validate: positiveDecimal('Accepted quantity must be greater than zero'),
    }),
    procurementRate: decimal128({
      required: true,
      validate: positiveDecimal('Procurement rate must be greater than zero'),
    }),
    rateSource: { type: String, required: true, trim: true, maxlength: 240 },
    payableAmount: decimal128({
      required: true,
      validate: positiveDecimal('Payable amount must be greater than zero'),
    }),
    issuedAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    timestamps: true,
    collection: 'procurement_receipts',
  },
);

procurementReceiptSchema.pre('validate', function calculatePayableAmount() {
  if (this.acceptedQuantity == null || this.procurementRate == null) {
    return;
  }
  try {
    this.payableAmount = multiplyDecimal(this.acceptedQuantity, this.procurementRate);
  } catch (error) {
    this.invalidate('payableAmount', error.message);
  }
});

procurementReceiptSchema.index({ receiptNumber: 1 }, { unique: true, name: 'uniq_receipts_number' });
procurementReceiptSchema.index({ booking: 1 }, { unique: true, name: 'uniq_receipts_booking' });
procurementReceiptSchema.index({ farmer: 1, issuedAt: -1 }, { name: 'receipts_farmer' });

export const ProcurementReceipt = mongoose.model('ProcurementReceipt', procurementReceiptSchema);
