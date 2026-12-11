import mongoose from 'mongoose';

const { Schema } = mongoose;

const procurementSeasonSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    jurisdiction: { type: String, required: true, trim: true, default: 'Uttar Pradesh', maxlength: 120 },
    isActive: { type: Boolean, required: true, default: true },
  },
  {
    timestamps: true,
    collection: 'procurement_seasons',
  },
);

procurementSeasonSchema.pre('validate', function checkSeasonWindow() {
  if (this.startDate && this.endDate && this.endDate <= this.startDate) {
    this.invalidate('endDate', 'Season end date must be after the start date');
  }
});

procurementSeasonSchema.index(
  { isActive: 1, startDate: 1, endDate: 1 },
  { name: 'seasons_active_window' },
);
procurementSeasonSchema.index({ jurisdiction: 1, isActive: 1 }, { name: 'seasons_jurisdiction' });

export const ProcurementSeason = mongoose.model('ProcurementSeason', procurementSeasonSchema);
