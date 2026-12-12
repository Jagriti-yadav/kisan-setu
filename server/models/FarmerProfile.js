import mongoose from 'mongoose';
import { PROFILE_COMPLETION_STATUSES } from './constants.js';
import {
  decimal128,
  isIfsc,
  isMaskedAccountNumber,
  nonNegativeDecimal,
  validCoordinates,
} from './validators.js';

const { Schema } = mongoose;

const farmerProfileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    personal: {
      fatherOrSpouseName: { type: String, trim: true, maxlength: 120 },
      dateOfBirth: {
        type: Date,
        validate: {
          validator(value) {
            return value == null || value < new Date();
          },
          message: 'Date of birth must be in the past',
        },
      },
      gender: { type: String, enum: ['female', 'male', 'other', 'prefer_not_to_say'] },
    },
    address: {
      line1: { type: String, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200 },
      village: { type: String, trim: true, maxlength: 120 },
      tehsil: { type: String, trim: true, maxlength: 120 },
      district: { type: String, trim: true, maxlength: 120 },
      state: { type: String, trim: true, maxlength: 120 },
      pinCode: {
        type: String,
        trim: true,
        validate: {
          validator(value) {
            return value == null || value === '' || /^\d{6}$/.test(value);
          },
          message: 'PIN code must be 6 digits',
        },
      },
    },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: {
        type: [Number],
        validate: {
          validator(value) {
            return !value?.length || validCoordinates(value);
          },
          message: 'Coordinates must be [longitude, latitude]',
        },
      },
    },
    agricultural: {
      primaryCrops: [{ type: Schema.Types.ObjectId, ref: 'Crop' }],
      experienceYears: { type: Number, min: 0, max: 80 },
      irrigationSource: { type: String, trim: true, maxlength: 80 },
    },
    landholding: {
      area: decimal128({ validate: nonNegativeDecimal('Landholding area cannot be negative') }),
      unit: { type: String, enum: ['acre', 'hectare'] },
      ownership: { type: String, enum: ['owned', 'leased', 'shared'] },
    },
    bank: {
      accountHolderName: { type: String, trim: true, maxlength: 120 },
      bankName: { type: String, trim: true, maxlength: 120 },
      ifsc: {
        type: String,
        trim: true,
        uppercase: true,
        validate: {
          validator: isIfsc,
          message: 'IFSC is invalid',
        },
      },
      maskedAccountNumber: {
        type: String,
        trim: true,
        validate: {
          validator: isMaskedAccountNumber,
          message: 'Store only a masked account number with the last four digits visible',
        },
      },
    },
    completionStatus: {
      type: String,
      required: true,
      enum: PROFILE_COMPLETION_STATUSES,
      default: 'incomplete',
    },
  },
  {
    timestamps: true,
    collection: 'farmer_profiles',
  },
);

farmerProfileSchema.index({ user: 1 }, { unique: true, name: 'uniq_farmer_profiles_user' });
farmerProfileSchema.index({ 'address.district': 1, 'address.state': 1 }, { name: 'farmer_profiles_district' });

export const FarmerProfile = mongoose.model('FarmerProfile', farmerProfileSchema);
