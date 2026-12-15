import { FarmerProfile } from '../models/FarmerProfile.js';
import { isIndianMobile, normalizeIndianMobile, validCoordinates } from '../models/validators.js';

const editableFields = ['personal', 'address', 'agricultural', 'landholding', 'bank', 'location'];

function profileCompletion(user, profile) {
  const values = [
    user.name,
    user.phone,
    profile.address?.village,
    profile.address?.district,
    profile.address?.state,
    profile.address?.pinCode,
  ];
  const completedFields = values.filter((value) => typeof value === 'string' && value.trim()).length;
  const status = completedFields === 0
    ? 'incomplete'
    : completedFields === values.length
      ? 'complete'
      : 'partial';
  return {
    status,
    percent: Math.round((completedFields / values.length) * 100),
    completedFields,
    totalFields: values.length,
  };
}

function publicFarmer(user) {
  return { id: user.id, name: user.name, phone: user.phone };
}

export async function getFarmerProfile(req, res) {
  const profile = await FarmerProfile.findOne({ user: req.user._id }).populate(
    'agricultural.primaryCrops',
    'name nameHi cropCode',
  );
  if (!profile) {
    return res.status(404).json({ status: 'error', message: 'Farmer profile not found' });
  }
  const completion = profileCompletion(req.user, profile);
  profile.completionStatus = completion.status;
  return res.json({ profile, user: publicFarmer(req.user), completion });
}

export async function updateFarmerProfile(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ status: 'error', message: 'Profile details must be an object' });
  }

  const fields = editableFields.filter((field) => Object.hasOwn(req.body, field));
  const updatesUser = Object.hasOwn(req.body, 'name') || Object.hasOwn(req.body, 'phone');
  if (fields.length === 0 && !updatesUser) {
    return res.status(400).json({ status: 'error', message: 'No editable profile details were provided' });
  }

  if (Object.hasOwn(req.body, 'name') &&
      (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 120)) {
    return res.status(400).json({ status: 'error', message: 'Full name is required and must be at most 120 characters' });
  }
  if (Object.hasOwn(req.body, 'phone') &&
      (typeof req.body.phone !== 'string' || !isIndianMobile(normalizeIndianMobile(req.body.phone)))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid 10-digit Indian mobile number' });
  }
  if (
    req.body.address &&
    Object.hasOwn(req.body.address, 'pinCode') &&
    (typeof req.body.address.pinCode !== 'string' || !/^\d{6}$/.test(req.body.address.pinCode.trim()))
  ) {
    return res.status(400).json({ status: 'error', message: 'PIN code must be 6 digits' });
  }
  if (
    Object.hasOwn(req.body, 'location') &&
    (!req.body.location ||
      req.body.location.type !== 'Point' ||
      !validCoordinates(req.body.location.coordinates))
  ) {
    return res.status(400).json({ status: 'error', message: 'Enter valid latitude and longitude coordinates' });
  }

  const profile = await FarmerProfile.findOne({ user: req.user._id });
  if (!profile) {
    return res.status(404).json({ status: 'error', message: 'Farmer profile not found' });
  }
  for (const field of fields) {
    profile.set(field, req.body[field]);
  }
  if (Object.hasOwn(req.body, 'name')) req.user.name = req.body.name.trim();
  if (Object.hasOwn(req.body, 'phone')) req.user.phone = normalizeIndianMobile(req.body.phone);
  const completion = profileCompletion(req.user, profile);
  profile.completionStatus = completion.status;

  try {
    await profile.validate();
    if (updatesUser) await req.user.validate();
    if (updatesUser) await req.user.save();
    await profile.save();
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'This phone number is already registered' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        status: 'error',
        message: Object.values(error.errors).map((item) => item.message).join(', '),
      });
    }
    throw error;
  }

  return res.json({
    message: 'Farmer profile updated',
    profile,
    user: publicFarmer(req.user),
    completion,
  });
}
