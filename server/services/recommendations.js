import { env } from '../config/env.js';
import { CropRate } from '../models/CropRate.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { formatDateKey, toUtcDateOnly } from '../utils/dates.js';
import { validCoordinates } from '../models/validators.js';
import { getSlotQueueMetrics, todayForCentre } from './queue.js';

export const RECOMMENDATION_WEIGHTS = Object.freeze({
  distance: 30,
  queueWorkload: 30,
  slotCapacity: 25,
  cropAvailability: 15,
});

const EARLIEST_SLOT_LOOKBACK_DAYS = 1;

function idOf(value) {
  return String(value?._id ?? value ?? '');
}

function isValidDate(value) {
  return value != null && Number.isFinite(new Date(value).getTime());
}

export function isApprovedRateCurrentlyValid(rate, cropId, now = new Date()) {
  return (
    rate.isActive === true &&
    rate.approval?.status === 'approved' &&
    idOf(rate.crop) === idOf(cropId) &&
    isValidDate(rate.effectiveFrom) &&
    new Date(rate.effectiveFrom) <= now &&
    (!rate.effectiveTo || (isValidDate(rate.effectiveTo) && new Date(rate.effectiveTo) >= now))
  );
}

export function centreSupportsCrop(centre, cropId) {
  const supportedCrops = centre.supportedCrops || [];
  return supportedCrops.length === 0 || supportedCrops.some((crop) => idOf(crop) === idOf(cropId));
}

function rateAppliesToCentre(rate, centreId) {
  return !rate.centre || idOf(rate.centre) === idOf(centreId);
}

function rateCoversSlot(rate, centre, slot, season, cropId, now) {
  const slotDate = formatDateKey(slot.date);
  return (
    isApprovedRateCurrentlyValid(rate, cropId, now) &&
    idOf(rate.season) === idOf(season) &&
    rateAppliesToCentre(rate, centre._id) &&
    slotDate >= formatDateKey(rate.effectiveFrom) &&
    (!rate.effectiveTo || slotDate <= formatDateKey(rate.effectiveTo))
  );
}

function slotIsInFuture(slot, centre, now) {
  const slotDate = formatDateKey(slot.date);
  const localToday = todayForCentre(centre, now).replaceAll('-', '');
  if (slotDate !== localToday) return slotDate > localToday;

  const timeZone = centre.settings?.timezone || env.defaultTimezone;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return slot.startTime > `${values.hour}:${values.minute}`;
}

export function slotHasCapacity(slot) {
  return (
    Number.isInteger(slot.capacity) &&
    slot.capacity > 0 &&
    Number.isInteger(slot.bookedCount) &&
    slot.bookedCount >= 0 &&
    slot.capacity > slot.bookedCount
  );
}

function seasonIsAvailable(season, slot, now) {
  return (
    season?.isActive === true &&
    isValidDate(season.startDate) &&
    isValidDate(season.endDate) &&
    formatDateKey(season.endDate) >= formatDateKey(now) &&
    formatDateKey(slot.date) >= formatDateKey(season.startDate) &&
    formatDateKey(slot.date) <= formatDateKey(season.endDate)
  );
}

export function filterEligibleCentres({ centres, cropId, rates, seasons, slots, now = new Date() }) {
  const seasonsById = new Map(seasons.map((season) => [idOf(season), season]));
  const diagnostics = {
    activeCentres: centres.filter((centre) => centre.isActive === true).length,
    rateEligibleCentres: 0,
    matchingSlots: 0,
    centresMissingCoordinates: 0,
  };
  const candidates = [];

  for (const centre of centres) {
    if (centre.isActive !== true || !centreSupportsCrop(centre, cropId)) continue;
    const centreRates = rates.filter((rate) => (
      isApprovedRateCurrentlyValid(rate, cropId, now) && rateAppliesToCentre(rate, centre._id)
    ));
    if (!centreRates.length) continue;
    diagnostics.rateEligibleCentres += 1;

    const availableSlots = slots
      .filter((slot) => (
        idOf(slot.centre) === idOf(centre) &&
        idOf(slot.crop) === idOf(cropId) &&
        slot.status === 'open' &&
        slotHasCapacity(slot) &&
        slotIsInFuture(slot, centre, now)
      ))
      .filter((slot) => {
        const season = seasonsById.get(idOf(slot.season));
        return seasonIsAvailable(season, slot, now) &&
          centreRates.some((rate) => rateCoversSlot(rate, centre, slot, season, cropId, now));
      })
      .sort((left, right) => (
        formatDateKey(left.date).localeCompare(formatDateKey(right.date)) ||
        left.startTime.localeCompare(right.startTime)
      ));

    if (!availableSlots.length) continue;
    diagnostics.matchingSlots += availableSlots.length;
    if (!validCoordinates(centre.location?.coordinates)) {
      diagnostics.centresMissingCoordinates += 1;
      continue;
    }

    const slot = availableSlots[0];
    const applicableRate = centreRates.find((rate) => rateCoversSlot(rate, centre, slot, seasonsById.get(idOf(slot.season)), cropId, now));
    candidates.push({
      centre,
      slot,
      season: seasonsById.get(idOf(slot.season)),
      availableBookingPlaces: slot.capacity - slot.bookedCount,
      applicableRate: applicableRate?.procurementRate ? String(applicableRate.procurementRate) : null,
    });
  }

  return { candidates, diagnostics };
}

export function calculateDistanceKm(origin, destination) {
  const originCoordinates = [origin?.longitude, origin?.latitude];
  const destinationCoordinates = destination?.coordinates;
  if (!validCoordinates(originCoordinates) || !validCoordinates(destinationCoordinates)) {
    return null;
  }

  const radians = (degrees) => degrees * Math.PI / 180;
  const [originLongitude, originLatitude] = originCoordinates.map(radians);
  const [destinationLongitude, destinationLatitude] = destinationCoordinates.map(radians);
  const latitudeDifference = destinationLatitude - originLatitude;
  const longitudeDifference = destinationLongitude - originLongitude;
  const haversine = Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(originLatitude) * Math.cos(destinationLatitude) *
    Math.sin(longitudeDifference / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function normalizedScores(candidates, valueFor, higherIsBetter) {
  const values = candidates.map(valueFor);
  const available = values.filter(Number.isFinite);
  if (!available.length) return values.map(() => null);
  const minimum = Math.min(...available);
  const maximum = Math.max(...available);
  if (minimum === maximum) {
    return values.map((value) => (Number.isFinite(value) ? 100 : null));
  }
  return values.map((value) => {
    if (!Number.isFinite(value)) return null;
    const score = higherIsBetter
      ? (value - minimum) / (maximum - minimum) * 100
      : (maximum - value) / (maximum - minimum) * 100;
    return Math.max(0, Math.min(100, score));
  });
}

function rounded(value) {
  return Math.round(value * 10) / 10;
}

export function rankRecommendations(candidates) {
  const distanceScores = normalizedScores(candidates, ({ distanceKm }) => distanceKm, false);
  const queueScores = normalizedScores(candidates, ({ queue }) => (
    queue?.available === true ? queue.waitingCount + queue.processingCount : null
  ), false);
  const capacityScores = normalizedScores(
    candidates,
    ({ availableBookingPlaces }) => availableBookingPlaces,
    true,
  );

  return candidates.map((candidate, index) => {
    const componentScores = {
      distance: distanceScores[index],
      queueWorkload: queueScores[index],
      slotCapacity: capacityScores[index],
      cropAvailability: candidate.cropAvailable === false ? null : 100,
    };
    const activeWeights = Object.entries(componentScores)
      .filter(([, score]) => score != null)
      .reduce((total, [key]) => total + RECOMMENDATION_WEIGHTS[key], 0);
    const weightedScore = Object.entries(componentScores)
      .filter(([, score]) => score != null)
      .reduce((total, [key, score]) => total + score * RECOMMENDATION_WEIGHTS[key], 0);

    return {
      ...candidate,
      score: activeWeights ? rounded(weightedScore / activeWeights) : null,
      scoreBreakdown: Object.fromEntries(
        Object.entries(componentScores).map(([key, score]) => [key, score == null ? null : rounded(score)]),
      ),
    };
  })
    .sort((left, right) => (
      right.score - left.score ||
      left.distanceKm - right.distanceKm ||
      left.centre.name.localeCompare(right.centre.name)
    ));
}

export function buildRecommendationReasons(recommendation, ranked) {
  const reasons = ['A current approved crop rate and an open slot are confirmed.'];
  if (ranked.length > 1) {
    const minDistance = Math.min(...ranked.map(({ distanceKm }) => distanceKm));
    if (recommendation.distanceKm === minDistance) {
      reasons.push('This is the closest eligible centre to your location.');
    }
    const queueCandidates = ranked.filter(({ queue }) => queue?.available === true);
    if (recommendation.queue?.available === true && queueCandidates.length) {
      const minimumWorkload = Math.min(...queueCandidates.map(
        ({ queue }) => queue.waitingCount + queue.processingCount,
      ));
      if (recommendation.queue.waitingCount + recommendation.queue.processingCount === minimumWorkload) {
        reasons.push('Its selected slot currently has the smallest known waiting and processing queue.');
      }
    }
    const maxCapacity = Math.max(...ranked.map(({ availableBookingPlaces }) => availableBookingPlaces));
    if (recommendation.availableBookingPlaces === maxCapacity) {
      reasons.push('Its selected slot has the most available booking places.');
    }
  }
  return reasons;
}

export async function findRecommendationCandidates(cropId, now = new Date()) {
  const rates = await CropRate.find({
    crop: cropId,
    isActive: true,
    'approval.status': 'approved',
    effectiveFrom: { $lte: now },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: now } }],
  }).select('crop season centre effectiveFrom effectiveTo approval isActive procurementRate').lean();
  if (!rates.length) {
    return { candidates: [], diagnostics: { rateCount: 0, activeCentres: 0, rateEligibleCentres: 0, matchingSlots: 0, centresMissingCoordinates: 0 }, reasonCode: 'NO_APPROVED_RATES' };
  }

  const seasonIds = [...new Set(rates.map((rate) => idOf(rate.season)))];
  const seasons = await ProcurementSeason.find({
    _id: { $in: seasonIds },
    isActive: true,
    endDate: { $gte: toUtcDateOnly(now) },
  }).select('name startDate endDate isActive').lean();
  const activeSeasonIds = new Set(seasons.map(idOf));
  const activeRates = rates.filter((rate) => activeSeasonIds.has(idOf(rate.season)));
  if (!activeRates.length) {
    return { candidates: [], diagnostics: { rateCount: rates.length, activeCentres: 0, rateEligibleCentres: 0, matchingSlots: 0, centresMissingCoordinates: 0 }, reasonCode: 'NO_APPROVED_RATES' };
  }

  const centres = await ProcurementCentre.find({ isActive: true })
    .select('name nameHi centreCode address district state location supportedCrops isActive settings')
    .lean();
  const possibleCentres = centres.filter((centre) => (
    centreSupportsCrop(centre, cropId) &&
    activeRates.some((rate) => rateAppliesToCentre(rate, centre._id))
  ));
  if (!possibleCentres.length) {
    return {
      candidates: [],
      diagnostics: { rateCount: activeRates.length, activeCentres: centres.length, rateEligibleCentres: 0, matchingSlots: 0, centresMissingCoordinates: 0 },
      reasonCode: 'NO_ELIGIBLE_CENTRES',
    };
  }

  const queryFromDate = toUtcDateOnly(now);
  queryFromDate.setUTCDate(queryFromDate.getUTCDate() - EARLIEST_SLOT_LOOKBACK_DAYS);
  const slots = await ProcurementSlot.find({
    centre: { $in: possibleCentres.map(({ _id }) => _id) },
    crop: cropId,
    season: { $in: seasons.map(({ _id }) => _id) },
    date: { $gte: queryFromDate },
    status: 'open',
  })
    .sort({ date: 1, startTime: 1 })
    .lean();
  const eligibility = filterEligibleCentres({
    centres,
    cropId,
    rates: activeRates,
    seasons,
    slots,
    now,
  });

  let reasonCode = 'NO_AVAILABLE_SLOTS';
  if (eligibility.candidates.length === 0 && eligibility.diagnostics.matchingSlots > 0) {
    reasonCode = 'MISSING_CENTRE_COORDINATES';
  }
  return {
    ...eligibility,
    diagnostics: { ...eligibility.diagnostics, rateCount: activeRates.length },
    reasonCode,
  };
}

export async function addQueueInformation(candidates, now = new Date()) {
  return Promise.all(candidates.map(async (candidate) => {
    const metrics = await getSlotQueueMetrics(
      candidate.centre._id,
      candidate.slot._id,
      candidate.slot.date,
      now,
    );
    if (
      !metrics ||
      !Number.isInteger(metrics.waitingCount) ||
      !Number.isInteger(metrics.processingCount) ||
      !Number.isFinite(metrics.processingTime?.minutes)
    ) {
      return { ...candidate, queue: { available: false } };
    }
    const currentProcessingWait = metrics.processingCount === 0
      ? 0
      : metrics.currentProcessingStartKnown
        ? metrics.currentRemainingMinutes
        : metrics.processingTime.minutes;
    const estimatedWaitingMinutes = currentProcessingWait +
      Math.max(0, metrics.processingCount - 1) * metrics.processingTime.minutes +
      metrics.waitingCount * metrics.processingTime.minutes;
    return {
      ...candidate,
      queue: {
        available: true,
        waitingCount: metrics.waitingCount,
        processingCount: metrics.processingCount,
        estimatedWaitingMinutes: Math.round(estimatedWaitingMinutes),
        estimateSource: metrics.processingTime.source,
      },
    };
  }));
}
