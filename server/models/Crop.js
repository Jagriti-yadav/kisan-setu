import mongoose from 'mongoose';
import { CROP_UNITS } from './constants.js';

const { Schema } = mongoose;

const qualityParameterSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    minimum: { type: Number },
    maximum: { type: Number },
  },
  { _id: false },
);

const cropSchema = new Schema(
  {
    cropCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9]{2,12}$/, 'Crop code must be 2 to 12 letters or digits'],
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameHi: { type: String, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 80, default: 'General' },
    unit: { type: String, required: true, enum: CROP_UNITS, default: 'quintal' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    qualityParameters: { type: [qualityParameterSchema], default: [] },
    isActive: { type: Boolean, required: true, default: true },
  },
  {
    timestamps: true,
    collection: 'crops',
  },
);

cropSchema.index({ cropCode: 1 }, { unique: true, name: 'uniq_crops_code' });
cropSchema.index({ isActive: 1, category: 1 }, { name: 'crops_active_category' });

export const Crop = mongoose.model('Crop', cropSchema);
