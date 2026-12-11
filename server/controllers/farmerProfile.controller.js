import { FarmerProfile } from '../models/FarmerProfile.js';

const editableFields = ['personal', 'address', 'agricultural', 'landholding', 'bank'];

export async function getFarmerProfile(req, res) {
  const profile = await FarmerProfile.findOne({ user: req.user._id }).populate(
    'agricultural.primaryCrops',
    'name cropCode',
  );
  if (!profile) {
    return res.status(404).json({ status: 'error', message: 'Farmer profile not found' });
  }
  return res.json({ profile });
}

export async function updateFarmerProfile(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ status: 'error', message: 'Profile details must be an object' });
  }

  const fields = editableFields.filter((field) => Object.hasOwn(req.body, field));
  if (fields.length === 0) {
    return res.status(400).json({ status: 'error', message: 'No editable profile details were provided' });
  }

  const profile = await FarmerProfile.findOne({ user: req.user._id });
  if (!profile) {
    return res.status(404).json({ status: 'error', message: 'Farmer profile not found' });
  }
  for (const field of fields) {
    profile.set(field, req.body[field]);
  }

  try {
    await profile.save();
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        status: 'error',
        message: Object.values(error.errors).map((item) => item.message).join(', '),
      });
    }
    throw error;
  }

  return res.json({ message: 'Farmer profile updated', profile });
}
