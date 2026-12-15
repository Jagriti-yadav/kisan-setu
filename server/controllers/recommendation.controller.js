import mongoose from 'mongoose';
import { Crop } from '../models/Crop.js';
import { FarmerProfile } from '../models/FarmerProfile.js';
import { validCoordinates } from '../models/validators.js';
import {
  addQueueInformation,
  buildRecommendationReasons,
  calculateDistanceKm,
  findRecommendationCandidates,
  rankRecommendations,
  RECOMMENDATION_WEIGHTS,
} from '../services/recommendations.js';

const noRecommendationsMessages = {
  NO_APPROVED_RATES: 'No currently valid approved procurement rate is available for this crop.',
  NO_AVAILABLE_SLOTS: 'No eligible centre has an available future slot for this crop and an applicable approved rate.',
  MISSING_CENTRE_COORDINATES: 'Matching centres have rates and available slots, but their coordinates are missing. Use the centre listing while the centre location data is updated.',
  NO_ELIGIBLE_CENTRES: 'No active centre is configured to accept this crop with a current approved rate.',
};

function isValidCoordinates(latitude, longitude) {
  return validCoordinates([longitude, latitude]);
}

export async function recommendCentres(req, res) {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
  const { cropId, quantity, latitude, longitude } = body;

  if (typeof cropId !== 'string' || !mongoose.isValidObjectId(cropId)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid active crop' });
  }
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0) {
    return res.status(400).json({ status: 'error', message: 'Estimated quantity must be greater than zero quintals' });
  }

  const hasSubmittedCoordinates = latitude != null || longitude != null;
  if (
    hasSubmittedCoordinates &&
    (typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !isValidCoordinates(latitude, longitude))
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Enter valid latitude and longitude coordinates, or use your saved location',
    });
  }

  const [crop, profile] = await Promise.all([
    Crop.findOne({ _id: cropId, isActive: true }).select('name nameHi unit').lean(),
    FarmerProfile.findOne({ user: req.user._id }).select('location').lean(),
  ]);
  if (!crop) {
    return res.status(404).json({ status: 'error', message: 'The selected crop is not active or no longer exists' });
  }

  const savedCoordinates = profile?.location?.coordinates;
  const location = hasSubmittedCoordinates
    ? { latitude, longitude }
    : validCoordinates(savedCoordinates)
      ? { longitude: savedCoordinates[0], latitude: savedCoordinates[1] }
      : null;
  if (!location || !isValidCoordinates(location.latitude, location.longitude)) {
    return res.status(400).json({
      status: 'error',
      message: 'Distance-based recommendations need your location. Detect or enter coordinates, save them in My Profile, or browse the centre listing.',
    });
  }

  const { candidates, reasonCode, diagnostics } = await findRecommendationCandidates(cropId);
  if (!candidates.length) {
    return res.json({
      crop: { _id: cropId, name: crop.name, nameHi: crop.nameHi, unit: crop.unit },
      recommendations: [],
      message: noRecommendationsMessages[reasonCode] || 'No eligible procurement centres are available right now.',
      reasonCode,
    });
  }

  const queuedCandidates = await addQueueInformation(candidates);
  const withDistances = queuedCandidates.map((candidate) => ({
    ...candidate,
    distanceKm: calculateDistanceKm(location, candidate.centre.location),
    cropAvailable: true,
  }));
  const ranked = rankRecommendations(withDistances);

  return res.json({
    crop: { _id: cropId, name: crop.name, nameHi: crop.nameHi, unit: crop.unit },
    quantity,
    recommendations: ranked.map((recommendation) => ({
      centre: {
        _id: recommendation.centre._id,
        name: recommendation.centre.name,
        nameHi: recommendation.centre.nameHi,
        centreCode: recommendation.centre.centreCode,
        address: recommendation.centre.address,
        district: recommendation.centre.district,
        state: recommendation.centre.state,
      },
      distanceKm: Math.round(recommendation.distanceKm * 10) / 10,
      queue: recommendation.queue,
      slot: {
        _id: recommendation.slot._id,
        date: recommendation.slot.date,
        startTime: recommendation.slot.startTime,
        endTime: recommendation.slot.endTime,
        remainingBookingPlaces: recommendation.availableBookingPlaces,
        season: {
          _id: recommendation.season._id,
          name: recommendation.season.name,
        },
      },
      cropAvailable: recommendation.cropAvailable,
      applicableCropRate: recommendation.applicableRate?.$numberDecimal || recommendation.applicableRate || null,
      score: recommendation.score,
      scoreBreakdown: recommendation.scoreBreakdown,
      reasons: buildRecommendationReasons(recommendation, ranked),
    })),
    weights: RECOMMENDATION_WEIGHTS,
    capacityNote: 'Slot capacity represents remaining booking places, not a quintal limit. Confirm that the centre can handle your requested quantity.',
    warnings: diagnostics.centresMissingCoordinates
      ? [`${diagnostics.centresMissingCoordinates} otherwise eligible centre(s) were excluded because their coordinates are missing.`]
      : [],
  });
}
