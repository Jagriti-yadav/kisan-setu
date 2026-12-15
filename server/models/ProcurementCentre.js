import mongoose from 'mongoose';
import { TIME_OF_DAY } from './constants.js';
import { isValidTimeZone } from '../utils/dates.js';
import { validCoordinates } from './validators.js';

const { Schema } = mongoose;

const procurementCentreSchema = new Schema(
  {
    centreCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9]{3,12}$/, 'Centre code must be 3 to 12 letters or digits'],
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    nameHi: { type: String, trim: true, maxlength: 160 },
    contactNumber: {
      type: String,
      trim: true,
      validate: {
        validator(value) {
          return value == null || value === '' || /^[6-9]\d{9}$/.test(value);
        },
        message: 'Contact number must be a 10-digit Indian mobile number',
      },
    },
    address: {
      line1: { type: String, required: true, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200 },
      village: { type: String, trim: true, maxlength: 120 },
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
    district: { type: String, required: true, trim: true, maxlength: 120 },
    state: { type: String, required: true, trim: true, maxlength: 120 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: validCoordinates,
          message: 'Coordinates must be [longitude, latitude]',
        },
      },
    },
    operatingHours: {
      start: { type: String, required: true, match: [TIME_OF_DAY, 'Opening time must be HH:mm'] },
      end: { type: String, required: true, match: [TIME_OF_DAY, 'Closing time must be HH:mm'] },
    },
    supportedCrops: [{ type: Schema.Types.ObjectId, ref: 'Crop' }],
    isActive: { type: Boolean, required: true, default: true },
    settings: {
      timezone: {
        type: String,
        trim: true,
        validate: {
          validator(value) {
            return value == null || value === '' || isValidTimeZone(value);
          },
          message: 'Centre timezone must be a valid IANA timezone',
        },
      },
      slotDurationMinutes: { type: Number, min: 15, max: 240 },
      allowWalkIn: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
    collection: 'procurement_centres',
  },
);

procurementCentreSchema.pre('validate', function checkOperatingHours() {
  const start = this.operatingHours?.start;
  const end = this.operatingHours?.end;
  if (start && end && end <= start) {
    this.invalidate('operatingHours.end', 'Closing time must be after opening time');
  }
});

procurementCentreSchema.index({ centreCode: 1 }, { unique: true, name: 'uniq_centres_code' });
procurementCentreSchema.index(
  { district: 1, state: 1, isActive: 1 },
  { name: 'centres_district_state' },
);
procurementCentreSchema.index({ location: '2dsphere' }, { name: 'centres_location' });

export const ProcurementCentre = mongoose.model('ProcurementCentre', procurementCentreSchema);
