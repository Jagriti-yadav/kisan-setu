import mongoose from 'mongoose';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from './constants.js';

const { Schema } = mongoose;

const complaintSchema = new Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9-]{4,40}$/, 'Ticket number is invalid'],
    },
    farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    booking: { type: Schema.Types.ObjectId, ref: 'Booking' },
    category: { type: String, required: true, enum: COMPLAINT_CATEGORIES },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    status: { type: String, required: true, enum: COMPLAINT_STATUSES, default: 'open' },
    adminResponse: {
      message: { type: String, trim: true, maxlength: 4000 },
      respondedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      respondedAt: { type: Date },
    },
  },
  {
    timestamps: true,
    collection: 'complaints',
  },
);

complaintSchema.index({ ticketNumber: 1 }, { unique: true, name: 'uniq_complaints_ticket' });
complaintSchema.index({ farmer: 1, status: 1 }, { name: 'complaints_farmer_status' });
complaintSchema.index({ booking: 1 }, { sparse: true, name: 'complaints_booking' });

export const Complaint = mongoose.model('Complaint', complaintSchema);
