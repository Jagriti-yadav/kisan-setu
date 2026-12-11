import mongoose from 'mongoose';
import { formatDateKey, toUtcDateOnly } from '../utils/dates.js';

const { Schema } = mongoose;

const tokenSequenceSchema = new Schema(
  {
    _id: { type: String },
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre', required: true },
    centreCode: { type: String, required: true, trim: true, uppercase: true },
    procurementDate: { type: Date, required: true },
    procurementDateKey: { type: String, required: true, match: [/^\d{8}$/, 'Procurement date key must be YYYYMMDD'] },
    seq: { type: Number, required: true, min: 0 },
  },
  {
    timestamps: true,
    collection: 'sequences',
  },
);

tokenSequenceSchema.index(
  { centre: 1, procurementDateKey: 1 },
  { unique: true, name: 'uniq_token_sequence_centre_date' },
);

export const TokenSequence = mongoose.model('TokenSequence', tokenSequenceSchema);

export function tokenSequenceId(centreCode, procurementDateKey) {
  return `bookingToken:${String(centreCode).trim().toUpperCase()}:${procurementDateKey}`;
}

export function buildBookingToken({ centreCode, procurementDateKey, seq, prefix = '' }) {
  const code = String(centreCode).trim().toUpperCase();
  const padded = String(seq).padStart(4, '0');
  const body = `${code}-${procurementDateKey}-${padded}`;
  const trimmedPrefix = String(prefix || '').trim().toUpperCase();
  return trimmedPrefix ? `${trimmedPrefix}-${body}` : body;
}

export async function allocateTokenSequence({ centreId, centreCode, procurementDate, session }) {
  const code = String(centreCode).trim().toUpperCase();
  const procurementDateKey = formatDateKey(procurementDate);
  const id = tokenSequenceId(code, procurementDateKey);
  const options = { upsert: true, returnDocument: 'after' };
  if (session) {
    options.session = session;
  }

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await TokenSequence.findOneAndUpdate(
        { _id: id },
        {
          $inc: { seq: 1 },
          $setOnInsert: {
            centre: centreId,
            centreCode: code,
            procurementDate: toUtcDateOnly(procurementDate),
            procurementDateKey,
          },
        },
        options,
      );
    } catch (error) {
      const duplicate = error?.code === 11000;
      const inTransaction = Boolean(session?.inTransaction?.());
      if (!duplicate || inTransaction || attempt === maxAttempts) {
        throw error;
      }
    }
  }

  throw new Error('Token sequence allocation failed');
}
