import mongoose from 'mongoose';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { User } from '../models/User.js';
import { CROP_UNITS } from '../models/constants.js';

function validationMessage(error) {
  if (error?.code === 11000) {
    return 'A record with this code already exists';
  }
  if (error?.name === 'ValidationError') {
    return Object.values(error.errors).map((item) => item.message).join(', ');
  }
  return null;
}

function text(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw Object.assign(new Error(`${label} is required and must be at most ${maxLength} characters`), {
      statusCode: 400,
    });
  }
  return value.trim();
}

function optionalText(value, label, maxLength) {
  if (value == null) return undefined;
  if (typeof value !== 'string') {
    throw Object.assign(new Error(`${label} must be at most ${maxLength} characters`), { statusCode: 400 });
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLength) {
    throw Object.assign(new Error(`${label} must be at most ${maxLength} characters`), { statusCode: 400 });
  }
  return trimmed;
}

function validId(value, label) {
  if (!mongoose.isValidObjectId(value)) {
    throw Object.assign(new Error(`${label} is invalid`), { statusCode: 400 });
  }
  return value;
}

function centreFields(body, { requireNameHi = true } = {}) {
  if (
    body.longitude == null ||
    body.latitude == null ||
    (typeof body.longitude === 'string' && !body.longitude.trim()) ||
    (typeof body.latitude === 'string' && !body.latitude.trim())
  ) {
    throw Object.assign(new Error('Enter valid longitude and latitude coordinates'), { statusCode: 400 });
  }
  const longitude = Number(body.longitude);
  const latitude = Number(body.latitude);
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw Object.assign(new Error('Enter valid longitude and latitude coordinates'), { statusCode: 400 });
  }
  const openingTime = text(body.openingTime, 'Opening time', 5);
  const closingTime = text(body.closingTime, 'Closing time', 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(openingTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(closingTime) ||
      closingTime <= openingTime) {
    throw Object.assign(new Error('Enter valid centre hours; closing time must be after opening time'), {
      statusCode: 400,
    });
  }
  const contactNumber = text(body.contactNumber, 'Contact number', 10);
  if (!/^[6-9]\d{9}$/.test(contactNumber)) {
    throw Object.assign(new Error('Contact number must be a 10-digit Indian mobile number'), {
      statusCode: 400,
    });
  }

  return {
    centreCode: text(body.centreCode, 'Centre code', 12).toUpperCase(),
    name: text(body.name, 'Centre name', 160),
    nameHi: requireNameHi
      ? text(body.nameHi, 'Centre name (Hindi)', 160)
      : optionalText(body.nameHi, 'Centre name (Hindi)', 160),
    contactNumber,
    address: {
      line1: text(body.address, 'Address', 200),
      village: text(body.village, 'Village', 120),
      pinCode: text(body.pinCode, 'PIN code', 6),
    },
    district: text(body.district, 'District', 120),
    state: text(body.state, 'State', 120),
    location: { type: 'Point', coordinates: [longitude, latitude] },
    operatingHours: { start: openingTime, end: closingTime },
  };
}

function cropFields(body, category = 'General', { requireNameHi = true } = {}) {
  const unit = text(body.unit, 'Default unit', 20);
  if (!CROP_UNITS.includes(unit)) {
    throw Object.assign(new Error('Default unit must be quintal or kilogram'), { statusCode: 400 });
  }
  if (body.description != null &&
      (typeof body.description !== 'string' || body.description.trim().length > 500)) {
    throw Object.assign(new Error('Description must be at most 500 characters'), { statusCode: 400 });
  }
  return {
    cropCode: text(body.cropCode, 'Crop code', 12).toUpperCase(),
    name: text(body.name, 'Crop name', 120),
    nameHi: requireNameHi
      ? text(body.nameHi, 'Crop name (Hindi)', 120)
      : optionalText(body.nameHi, 'Crop name (Hindi)', 120),
    unit,
    description: body.description?.trim() || '',
    category,
  };
}

function rateFields(body) {
  const procurementRate = text(String(body.procurementRate ?? ''), 'Rate per quintal', 30);
  const msp = text(String(body.msp ?? ''), 'MSP per quintal', 30);
  if (!/^\d+(\.\d{1,4})?$/.test(procurementRate) || Number(procurementRate) <= 0 ||
      !/^\d+(\.\d{1,4})?$/.test(msp) || Number(msp) <= 0) {
    throw Object.assign(new Error('Enter positive rates with up to 4 decimal places'), { statusCode: 400 });
  }
  const effectiveFrom = new Date(body.effectiveFrom);
  const effectiveTo = body.effectiveTo ? new Date(body.effectiveTo) : undefined;
  if (!body.effectiveFrom || Number.isNaN(effectiveFrom.getTime()) ||
      (body.effectiveTo && (Number.isNaN(effectiveTo?.getTime()) || effectiveTo <= effectiveFrom))) {
    throw Object.assign(new Error('Enter valid rate validity dates'), { statusCode: 400 });
  }
  return {
    crop: validId(body.crop, 'Crop'),
    season: validId(body.season, 'Season'),
    procurementRate,
    msp,
    effectiveFrom,
    effectiveTo,
    officialSource: text(body.officialSource, 'Rate source', 240),
  };
}

function sendWriteError(res, error) {
  const message = validationMessage(error);
  if (message) {
    return res.status(error.code === 11000 ? 409 : 400).json({ status: 'error', message });
  }
  throw error;
}

export async function getDashboardSummary(req, res) {
  const [totalFarmers, totalCentres, totalCrops, activeCropRates] = await Promise.all([
    User.countDocuments({ role: 'farmer' }),
    ProcurementCentre.countDocuments(),
    Crop.countDocuments(),
    CropRate.countDocuments({ isActive: true, 'approval.status': 'approved' }),
  ]);
  return res.json({ summary: { totalFarmers, totalCentres, totalCrops, activeCropRates } });
}

export async function listSeasons(req, res) {
  const seasons = await ProcurementSeason.find({ isActive: true })
    .sort({ startDate: -1 })
    .select('name startDate endDate');
  return res.json({ seasons });
}

export async function listCentres(req, res) {
  const centres = await ProcurementCentre.find().sort({ name: 1 });
  return res.json({ centres });
}

export async function createCentre(req, res) {
  try {
    const centre = await ProcurementCentre.create(centreFields(req.body || {}));
    return res.status(201).json({ message: 'Procurement centre added', centre });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function updateCentre(req, res) {
  validId(req.params.id, 'Centre');
  const centre = await ProcurementCentre.findById(req.params.id);
  if (!centre) return res.status(404).json({ status: 'error', message: 'Centre not found' });
  try {
    const fields = centreFields(req.body || {}, { requireNameHi: false });
    if (req.body?.nameHi == null) fields.nameHi = centre.nameHi;
    fields.address.line2 = centre.address?.line2;
    centre.set(fields);
    if (typeof req.body?.isActive === 'boolean') centre.isActive = req.body.isActive;
    await centre.save();
    return res.json({ message: 'Procurement centre updated', centre });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function deactivateCentre(req, res) {
  validId(req.params.id, 'Centre');
  const centre = await ProcurementCentre.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!centre) return res.status(404).json({ status: 'error', message: 'Centre not found' });
  return res.json({ message: 'Procurement centre deactivated', centre });
}

export async function listCrops(req, res) {
  const crops = await Crop.find().sort({ name: 1 });
  return res.json({ crops });
}

export async function createCrop(req, res) {
  try {
    const crop = await Crop.create(cropFields(req.body || {}));
    return res.status(201).json({ message: 'Crop added', crop });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function updateCrop(req, res) {
  validId(req.params.id, 'Crop');
  const crop = await Crop.findById(req.params.id);
  if (!crop) return res.status(404).json({ status: 'error', message: 'Crop not found' });
  try {
    const fields = cropFields(req.body || {}, crop.category, { requireNameHi: false });
    if (req.body?.nameHi == null) fields.nameHi = crop.nameHi;
    crop.set(fields);
    if (typeof req.body?.isActive === 'boolean') crop.isActive = req.body.isActive;
    await crop.save();
    return res.json({ message: 'Crop updated', crop });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function deactivateCrop(req, res) {
  validId(req.params.id, 'Crop');
  const crop = await Crop.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!crop) return res.status(404).json({ status: 'error', message: 'Crop not found' });
  return res.json({ message: 'Crop deactivated', crop });
}

export async function listCropRates(req, res) {
  const cropRates = await CropRate.find()
    .populate('crop', 'name nameHi cropCode unit')
    .populate('season', 'name startDate endDate')
    .sort({ effectiveFrom: -1 });
  return res.json({ cropRates });
}

export async function createCropRate(req, res) {
  const fields = rateFields(req.body || {});
  const [crop, season] = await Promise.all([
    Crop.findOne({ _id: fields.crop, isActive: true }),
    ProcurementSeason.findOne({ _id: fields.season, isActive: true }),
  ]);
  if (!crop) return res.status(400).json({ status: 'error', message: 'Select an active crop' });
  if (!season) return res.status(400).json({ status: 'error', message: 'Select an active procurement season' });
  try {
    const cropRate = await CropRate.create({
      ...fields,
      approval: { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() },
      isActive: true,
    });
    await cropRate.populate(['crop', 'season']);
    return res.status(201).json({ message: 'Crop rate added', cropRate });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function updateCropRate(req, res) {
  validId(req.params.id, 'Crop rate');
  const cropRate = await CropRate.findById(req.params.id);
  if (!cropRate) return res.status(404).json({ status: 'error', message: 'Crop rate not found' });
  const fields = rateFields(req.body || {});
  const [crop, season] = await Promise.all([
    Crop.findOne({ _id: fields.crop, isActive: true }),
    ProcurementSeason.findOne({ _id: fields.season, isActive: true }),
  ]);
  if (!crop) return res.status(400).json({ status: 'error', message: 'Select an active crop' });
  if (!season) return res.status(400).json({ status: 'error', message: 'Select an active procurement season' });
  try {
    cropRate.set(fields);
    await cropRate.save();
    await cropRate.populate(['crop', 'season']);
    return res.json({ message: 'Crop rate updated', cropRate });
  } catch (error) {
    return sendWriteError(res, error);
  }
}

export async function deactivateCropRate(req, res) {
  validId(req.params.id, 'Crop rate');
  const cropRate = await CropRate.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false } },
    { returnDocument: 'after', runValidators: true },
  ).populate(['crop', 'season']);
  if (!cropRate) return res.status(404).json({ status: 'error', message: 'Crop rate not found' });
  return res.json({ message: 'Crop rate deactivated', cropRate });
}
