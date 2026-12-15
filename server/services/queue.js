import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';

export const PROCESSING_STATUSES = ['called', 'weighing', 'quality_check'];
export const QUEUE_STATUSES = ['in_queue', ...PROCESSING_STATUSES];

const PRE_ARRIVAL_ELIGIBLE_STATUSES = ['booked', ...QUEUE_STATUSES];
const HISTORICAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_HISTORICAL_BOOKINGS = 100;
const MIN_HISTORICAL_SAMPLES = 3;

function idOf(value) {
  return String(value?._id || value || '');
}

function compareBookingOrder(left, right) {
  const leftTime = new Date(left.bookingDate || left.createdAt || 0).getTime();
  const rightTime = new Date(right.bookingDate || right.createdAt || 0).getTime();
  return leftTime - rightTime ||
    String(left.token).localeCompare(String(right.token)) ||
    idOf(left).localeCompare(idOf(right));
}

function formatEstimatedTime(minutes) {
  const dayOffset = Math.floor(minutes / (24 * 60));
  const minutesInDay = minutes % (24 * 60);
  const hours = String(Math.floor(minutesInDay / 60)).padStart(2, '0');
  const remainder = String(minutesInDay % 60).padStart(2, '0');
  return `${hours}:${remainder}${dayOffset ? ` (+${dayOffset}d)` : ''}`;
}

function estimatedServiceWindow(startTime, waitingMinutes, serviceMinutes) {
  if (!startTime) return null;
  const [hours, minutes] = startTime.split(':').map(Number);
  const start = hours * 60 + minutes + waitingMinutes;
  return `${formatEstimatedTime(start)}–${formatEstimatedTime(start + serviceMinutes)}`;
}

export function buildPreArrivalEstimate(booking, eligibleBookings, processingTime) {
  const bookingId = idOf(booking);
  const centreId = idOf(booking.centre);
  const slotId = idOf(booking.slot);
  const procurementDate = dateKeyInTimezone(
    new Date(booking.procurementDate),
    'UTC',
  );
  const orderedBookings = eligibleBookings
    .filter((candidate) => (
      PRE_ARRIVAL_ELIGIBLE_STATUSES.includes(candidate.status) &&
      idOf(candidate.centre) === centreId &&
      idOf(candidate.slot) === slotId &&
      dateKeyInTimezone(new Date(candidate.procurementDate), 'UTC') === procurementDate
    ))
    .sort(compareBookingOrder);
  const bookingIndex = orderedBookings.findIndex((candidate) => idOf(candidate) === bookingId);
  if (bookingIndex < 0) return null;

  const estimatedWaitingMinutes = bookingIndex * processingTime.minutes;
  return {
    estimatedBookingsAhead: bookingIndex,
    estimatedWaitingMinutes,
    estimatedServiceWindow: estimatedServiceWindow(
      booking.slot?.startTime,
      estimatedWaitingMinutes,
      processingTime.minutes,
    ),
    processingTimeEstimate: processingTime,
  };
}

export async function getPreArrivalEstimates(bookings, now = new Date()) {
  const confirmedBookings = bookings.filter((booking) => booking.status === 'booked' && booking.slot);
  if (!confirmedBookings.length) return new Map();

  const slotIds = [...new Set(confirmedBookings.map((booking) => idOf(booking.slot)))];
  const eligibleBookings = await Booking.find({
    slot: { $in: slotIds },
    status: { $in: PRE_ARRIVAL_ELIGIBLE_STATUSES },
  })
    .select('_id centre slot procurementDate token bookingDate status')
    .lean();
  const centreIds = [...new Set(confirmedBookings.map((booking) => idOf(booking.centre)))];
  const processingTimes = new Map(await Promise.all(
    centreIds.map(async (centreId) => [
      centreId,
      await getProcessingTimeEstimate(centreId, now),
    ]),
  ));
  const estimates = new Map();

  for (const booking of confirmedBookings) {
    const estimate = buildPreArrivalEstimate(
      booking,
      eligibleBookings,
      processingTimes.get(idOf(booking.centre)),
    );
    if (estimate) estimates.set(idOf(booking), estimate);
  }
  return estimates;
}

function dateKeyInTimezone(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function todayForCentre(centre, now = new Date()) {
  return dateKeyInTimezone(now, centre.settings?.timezone || env.defaultTimezone);
}

export async function getProcessingTimeEstimate(centreId, now = new Date()) {
  const recentCompleted = await Booking.find({
    centre: centreId,
    status: 'procured',
    updatedAt: { $gte: new Date(now.getTime() - HISTORICAL_WINDOW_MS) },
  })
    .sort({ updatedAt: -1 })
    .limit(MAX_HISTORICAL_BOOKINGS)
    .select('_id')
    .lean();

  if (recentCompleted.length < MIN_HISTORICAL_SAMPLES) {
    return {
      minutes: env.queueDefaultProcessingMinutes,
      source: 'default',
      samples: recentCompleted.length,
      requiredSamples: MIN_HISTORICAL_SAMPLES,
    };
  }

  const histories = await BookingStatusHistory.find({
    booking: { $in: recentCompleted.map(({ _id }) => _id) },
    newStatus: { $in: [...PROCESSING_STATUSES, 'procured'] },
  })
    .sort({ changedAt: 1 })
    .select('booking newStatus changedAt')
    .lean();

  const startedAt = new Map();
  const durations = [];
  for (const history of histories) {
    const bookingId = idOf(history.booking);
    if (PROCESSING_STATUSES.includes(history.newStatus)) {
      if (!startedAt.has(bookingId)) startedAt.set(bookingId, history.changedAt);
      continue;
    }

    const start = startedAt.get(bookingId);
    if (!start) continue;
    const duration = (new Date(history.changedAt).getTime() - new Date(start).getTime()) / 60000;
    if (duration > 0 && duration <= 24 * 60) durations.push(duration);
    startedAt.delete(bookingId);
  }

  if (durations.length < MIN_HISTORICAL_SAMPLES) {
    return {
      minutes: env.queueDefaultProcessingMinutes,
      source: 'default',
      samples: durations.length,
      requiredSamples: MIN_HISTORICAL_SAMPLES,
    };
  }

  return {
    minutes: Math.max(1, Math.round(durations.reduce((total, duration) => total + duration, 0) / durations.length)),
    source: 'historical',
    samples: durations.length,
    requiredSamples: MIN_HISTORICAL_SAMPLES,
  };
}

async function processingStartTimes(bookings) {
  const processingBookings = bookings.filter((booking) => PROCESSING_STATUSES.includes(booking.status));
  if (!processingBookings.length) return new Map();

  const histories = await BookingStatusHistory.find({
    booking: { $in: processingBookings.map(({ _id }) => _id) },
    newStatus: { $in: PROCESSING_STATUSES },
  })
    .sort({ changedAt: 1 })
    .select('booking changedAt')
    .lean();

  const startTimes = new Map();
  for (const history of histories) {
    const bookingId = idOf(history.booking);
    if (!startTimes.has(bookingId)) startTimes.set(bookingId, history.changedAt);
  }
  return startTimes;
}

export function buildQueueMetrics(bookings, processingTime, startTimes = new Map(), now = new Date()) {
  const processing = bookings
    .filter((booking) => PROCESSING_STATUSES.includes(booking.status))
    .sort((left, right) => {
      const leftStart = startTimes.get(idOf(left));
      const rightStart = startTimes.get(idOf(right));
      return (leftStart ? new Date(leftStart).getTime() : Number.MAX_SAFE_INTEGER) -
        (rightStart ? new Date(rightStart).getTime() : Number.MAX_SAFE_INTEGER) ||
        compareBookingOrder(left, right);
    });
  const waiting = bookings
    .filter((booking) => booking.status === 'in_queue')
    .sort(compareBookingOrder);
  const currentProcessing = processing[0] || null;
  const currentStart = currentProcessing && startTimes.get(idOf(currentProcessing));
  const elapsedMinutes = currentStart
    ? Math.max(0, (now.getTime() - new Date(currentStart).getTime()) / 60000)
    : 0;
  const currentRemainingMinutes = currentProcessing
    ? Math.max(0, Math.ceil(processingTime.minutes - elapsedMinutes))
    : 0;
  const queueRecords = [];

  processing.forEach((booking, index) => {
    const estimatedWaitingMinutes = index === 0
      ? currentRemainingMinutes
      : currentRemainingMinutes + index * processingTime.minutes;
    queueRecords.push({
      bookingId: idOf(booking),
      token: booking.token,
      status: booking.status,
      queuePosition: index + 1,
      farmersAhead: index,
      estimatedWaitingMinutes,
      estimateSource: processingTime.source,
    });
  });

  waiting.forEach((booking, index) => {
    const precedingProcessing = Math.max(0, processing.length - 1);
    queueRecords.push({
      bookingId: idOf(booking),
      token: booking.token,
      status: booking.status,
      queuePosition: processing.length + index + 1,
      farmersAhead: processing.length + index,
      estimatedWaitingMinutes: currentRemainingMinutes +
        precedingProcessing * processingTime.minutes +
        index * processingTime.minutes,
      estimateSource: processingTime.source,
    });
  });

  return {
    queueRecords,
    waitingCount: waiting.length,
    processingCount: processing.length,
    currentProcessingToken: currentProcessing?.token || null,
    currentProcessingBookingId: currentProcessing ? idOf(currentProcessing) : null,
    processingTime,
    currentRemainingMinutes,
    currentProcessingStartKnown: Boolean(currentStart),
  };
}

export async function calculateQueueForBookings(bookings, centreId, now = new Date()) {
  const [processingTime, startTimes] = await Promise.all([
    getProcessingTimeEstimate(centreId, now),
    processingStartTimes(bookings),
  ]);
  return buildQueueMetrics(bookings, processingTime, startTimes, now);
}

export async function getSlotQueueMetrics(centreId, slotId, procurementDate, now = new Date()) {
  const bookings = await Booking.find({
    centre: centreId,
    slot: slotId,
    procurementDate,
    status: { $in: QUEUE_STATUSES },
  })
    .select('_id token bookingDate status')
    .lean();
  return calculateQueueForBookings(bookings, centreId, now);
}

function operatorBookingSummary(booking, queueRecord) {
  return {
    _id: idOf(booking),
    token: booking.token,
    status: booking.status,
    farmerName: booking.farmer?.name || 'Farmer',
    cropName: booking.crop?.name || 'Crop',
    cropNameHi: booking.crop?.nameHi || '',
    queuePosition: queueRecord?.queuePosition ?? null,
    farmersAhead: queueRecord?.farmersAhead ?? null,
    estimatedWaitingMinutes: queueRecord?.estimatedWaitingMinutes ?? null,
  };
}

export async function getCentreDailyQueues(centre, date) {
  const procurementDate = new Date(`${date}T00:00:00.000Z`);
  const bookings = await Booking.find({ centre: centre._id, procurementDate })
    .populate('farmer', 'name')
    .populate('crop', 'name nameHi')
    .populate('slot', 'date startTime endTime')
    .sort({ bookingDate: 1, token: 1, _id: 1 })
    .lean();

  const groups = new Map();
  for (const booking of bookings) {
    if (!booking.slot) continue;
    const slotId = idOf(booking.slot);
    if (!groups.has(slotId)) groups.set(slotId, []);
    groups.get(slotId).push(booking);
  }

  const processingTime = await getProcessingTimeEstimate(centre._id);
  const allQueueBookings = bookings.filter((booking) => QUEUE_STATUSES.includes(booking.status));
  const startTimes = await processingStartTimes(allQueueBookings);

  const queues = [];
  for (const [slotId, slotBookings] of groups) {
    const slot = slotBookings[0].slot;
    const metrics = buildQueueMetrics(slotBookings, processingTime, startTimes);
    const bookingsById = new Map(slotBookings.map((booking) => [idOf(booking), booking]));
    const completedBookings = slotBookings
      .filter((booking) => booking.status === 'procured')
      .sort(compareBookingOrder)
      .map((booking) => operatorBookingSummary(booking));
    const waitingBookings = metrics.queueRecords
      .filter((record) => record.status === 'in_queue')
      .map((record) => operatorBookingSummary(
        bookingsById.get(record.bookingId),
        record,
      ));
    const processingBookings = metrics.queueRecords
      .filter((record) => PROCESSING_STATUSES.includes(record.status))
      .map((record) => operatorBookingSummary(
        bookingsById.get(record.bookingId),
        record,
      ));

    queues.push({
      slotId,
      date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      cropName: slotBookings[0].crop?.name || 'Crop',
      cropNameHi: slotBookings[0].crop?.nameHi || '',
      currentProcessingToken: metrics.currentProcessingToken,
      waitingBookings,
      processingBookings,
      completedBookings,
      confirmedNotArrivedCount: slotBookings.filter((booking) => booking.status === 'booked').length,
      totalBookings: slotBookings.length,
      processingTimeEstimate: metrics.processingTime,
    });
  }

  queues.sort((left, right) => left.startTime.localeCompare(right.startTime) || left.cropName.localeCompare(right.cropName));
  return {
    centre: { _id: idOf(centre), name: centre.name, nameHi: centre.nameHi, centreCode: centre.centreCode },
    date,
    queues,
  };
}
