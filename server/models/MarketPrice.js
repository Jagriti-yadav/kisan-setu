import mongoose from 'mongoose';
import { compareDecimal } from '../utils/decimal.js';
import { isNonNegativeDecimal, decimal128, nonNegativeDecimal } from './validators.js';

const { Schema } = mongoose;

const marketPriceSchema = new Schema(
  {
    state: { type: String, required: true, trim: true, maxlength: 120 },
    district: { type: String, required: true, trim: true, maxlength: 120 },
    market: { type: String, required: true, trim: true, maxlength: 160 },
    commodity: { type: String, required: true, trim: true, maxlength: 120 },
    variety: { type: String, trim: true, maxlength: 160, default: '' },
    grade: { type: String, trim: true, maxlength: 80, default: '' },
    arrivalDate: { type: Date, required: true },
    arrivalDateRaw: { type: String, required: true, trim: true, maxlength: 40 },
    minPrice: decimal128({
      required: true,
      validate: nonNegativeDecimal('Minimum price must be non-negative'),
    }),
    maxPrice: decimal128({
      required: true,
      validate: nonNegativeDecimal('Maximum price must be non-negative'),
    }),
    modalPrice: decimal128({
      required: true,
      validate: nonNegativeDecimal('Modal price must be non-negative'),
    }),
    source: { type: String, required: true, trim: true, default: 'data.gov.in', maxlength: 120 },
    sourceKey: { type: String, required: true, unique: true, select: false },
    importedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true, collection: 'market_prices' },
);

marketPriceSchema.pre('validate', function validatePriceRange() {
  if ([this.minPrice, this.maxPrice, this.modalPrice].every(isNonNegativeDecimal)) {
    if (compareDecimal(this.minPrice, this.maxPrice) > 0) {
      this.invalidate('minPrice', 'Minimum price must not exceed maximum price');
    }
    if (
      compareDecimal(this.modalPrice, this.minPrice) < 0 ||
      compareDecimal(this.modalPrice, this.maxPrice) > 0
    ) this.invalidate('modalPrice', 'Modal price must be within the minimum and maximum range');
  }
});

marketPriceSchema.index({ commodity: 1, district: 1, state: 1, arrivalDate: -1 }, { name: 'market_prices_crop_location_date' });
marketPriceSchema.index({ district: 1, state: 1, arrivalDate: -1 }, { name: 'market_prices_district_date' });
marketPriceSchema.index({ state: 1, arrivalDate: -1 }, { name: 'market_prices_state_date' });
marketPriceSchema.index({ arrivalDate: -1 }, { name: 'market_prices_arrival_date' });
marketPriceSchema.index({ importedAt: -1 }, { name: 'market_prices_imported_at' });

export const MarketPrice = mongoose.model('MarketPrice', marketPriceSchema);
