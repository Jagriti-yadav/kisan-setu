import mongoose from 'mongoose';

const { Schema } = mongoose;

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    entityType: { type: String, required: true, trim: true, maxlength: 80 },
    entityId: { type: Schema.Types.Mixed, required: true },
    occurredAt: { type: Date, required: true, default: () => new Date() },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: true,
    collection: 'audit_logs',
  },
);

auditLogSchema.index(
  { entityType: 1, entityId: 1, occurredAt: -1 },
  { name: 'audit_entity' },
);
auditLogSchema.index({ actor: 1, occurredAt: -1 }, { name: 'audit_actor' });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
