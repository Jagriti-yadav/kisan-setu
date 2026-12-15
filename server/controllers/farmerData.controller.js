import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';

export async function listAvailableCentres(req, res) {
  const centres = await ProcurementCentre.find({ isActive: true })
    .select('name nameHi centreCode address.line1 address.village address.pinCode district state contactNumber')
    .sort({ name: 1 })
    .lean();
  return res.json({ centres });
}

export async function listAvailableCrops(req, res) {
  const crops = await Crop.find({ isActive: true })
    .select('name nameHi cropCode category unit description')
    .sort({ name: 1 })
    .lean();
  return res.json({ crops });
}

export async function listCurrentCropRates(req, res) {
  const now = new Date();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const cropRates = await CropRate.find({
    isActive: true,
    'approval.status': 'approved',
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: today } }],
  })
    .select('crop season centre procurementRate msp effectiveFrom effectiveTo')
    .populate({ path: 'crop', select: 'name nameHi cropCode category', match: { isActive: true } })
    .populate({ path: 'centre', select: 'name nameHi' })
    .populate({
      path: 'season',
      select: 'name startDate endDate',
      match: { isActive: true, endDate: { $gte: today } },
    })
    .sort({ effectiveFrom: -1 })
    .lean();

  return res.json({
    cropRates: cropRates.filter((rate) => (
      rate.crop &&
      rate.season &&
      rate.effectiveFrom <= rate.season.endDate &&
      (!rate.effectiveTo || rate.effectiveTo >= (rate.season.startDate > now ? rate.season.startDate : now))
    )),
  });
}
