import mongoose from 'mongoose';

const { Schema } = mongoose;

const systemConfigSchema = new Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 120 },
    value: { type: Schema.Types.Mixed, required: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
  },
  {
    timestamps: true,
    collection: 'system_config',
  },
);

systemConfigSchema.index({ key: 1 }, { unique: true, name: 'uniq_system_config_key' });

export const SystemConfig = mongoose.model('SystemConfig', systemConfigSchema);
