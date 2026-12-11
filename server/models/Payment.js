import mongoose from 'mongoose';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from './constants.js';
import { decimal128, positiveDecimal } from './validators.js';

const { Schema } = mongoose;

const paymentSchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    amount: decimal128({
      required: true,
      validate: positiveDecimal('Payment amount must be greater than zero'),
    }),
    status: { type: String, required: true, enum: PAYMENT_STATUSES, default: 'pending' },
    paymentMethod: { type: String, required: true, enum: PAYMENT_METHODS },
    transactionReference: { type: String, trim: true, maxlength: 120 },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    confirmedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'payments',
  },
);

paymentSchema.pre('validate', function checkConfirmation() {
  if (this.status === 'paid' || this.status === 'reconciled') {
    if (!this.confirmedBy) {
      this.invalidate('confirmedBy', 'A confirmed payment needs the person who reconciled it');
    }
    if (!this.confirmedAt) {
      this.invalidate('confirmedAt', 'A confirmed payment needs a confirmation time');
    }
  }
});

paymentSchema.index({ booking: 1 }, { unique: true, name: 'uniq_payments_booking' });
paymentSchema.index({ status: 1, createdAt: 1 }, { name: 'payments_status' });
paymentSchema.index(
  { transactionReference: 1 },
  { sparse: true, name: 'payments_transaction_reference' },
);

export const Payment = mongoose.model('Payment', paymentSchema);
