import mongoose from 'mongoose';
import { ASSIGNMENT_STATUSES } from './constants.js';

const { Schema } = mongoose;

const operatorAssignmentSchema = new Schema(
  {
    operator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    centre: { type: Schema.Types.ObjectId, ref: 'ProcurementCentre', required: true },
    isPrimary: { type: Boolean, required: true, default: false },
    status: { type: String, required: true, enum: ASSIGNMENT_STATUSES, default: 'active' },
  },
  {
    timestamps: true,
    collection: 'operator_assignments',
  },
);

operatorAssignmentSchema.index(
  { operator: 1, centre: 1 },
  { unique: true, name: 'uniq_operator_centre' },
);
operatorAssignmentSchema.index(
  { operator: 1 },
  {
    unique: true,
    name: 'uniq_operator_primary_active',
    partialFilterExpression: { isPrimary: true, status: 'active' },
  },
);
operatorAssignmentSchema.index({ centre: 1, status: 1 }, { name: 'operator_assignments_centre' });

export const OperatorAssignment = mongoose.model('OperatorAssignment', operatorAssignmentSchema);
