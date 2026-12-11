import mongoose from 'mongoose';
import { USER_ROLES } from './constants.js';
import { isIndianMobile, normalizeIndianMobile } from './validators.js';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: {
      type: String,
      required: true,
      set: normalizeIndianMobile,
      validate: {
        validator: isIndianMobile,
        message: 'Phone must be a 10-digit Indian mobile number',
      },
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      set(value) {
        if (value == null) {
          return undefined;
        }
        const trimmed = String(value).trim().toLowerCase();
        return trimmed || undefined;
      },
      validate: {
        validator(value) {
          return value == null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        },
        message: 'Email is invalid',
      },
    },
    passwordHash: {
      type: String,
      required: true,
      minlength: 20,
      select: false,
    },
    role: { type: String, required: true, enum: USER_ROLES },
    isActive: { type: Boolean, required: true, default: true },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'users',
  },
);

userSchema.index({ phone: 1 }, { unique: true, name: 'uniq_users_phone' });
userSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'uniq_users_email' });
userSchema.index({ role: 1, isActive: 1 }, { name: 'users_role_active' });

export const User = mongoose.model('User', userSchema);
