import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { BOOKING_STATUSES } from '../models/constants.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { OperatorAssignment } from '../models/OperatorAssignment.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';
import { allocateTokenSequence, buildBookingToken } from '../models/TokenSequence.js';
import { User } from '../models/User.js';
import { formatDateKey } from '../utils/dates.js';
import { isPositiveDecimal } from '../models/validators.js';
import { getPreArrivalEstimates, PROCESSING_STATUSES } from '../services/queue.js';

const statusTransitions = {
  booked: ['in_queue', 'cancelled'],
  in_queue: ['called', 'cancelled'],
  called: ['weighing', 'procured', 'cancelled'],
  weighing: ['quality_check', 'cancelled'],
  quality_check: ['procured', 'rejected', 'cancelled'],
};

const statusLabels = {
  booked: 'Confirmed',
  in_queue: 'Arrived',
  called: 'In Progress',
  procured: 'Completed',
  cancelled: 'Cancelled',
};

function requestError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function validId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw requestError('Procurement date must use YYYY-MM-DD');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw requestError('Procurement date is invalid');
  }
  return date;
}

function dateKeyInTimezone(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}${values.month}${values.day}`;
}

function timeInTimezone(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.hour}:${values.minute}`;
}

function centreTimeZone(centre) {
  return centre.settings?.timezone || env.defaultTimezone;
}

function slotHasPassed(slot, centre, now = new Date()) {
  const timeZone = centreTimeZone(centre);
  const slotDate = formatDateKey(slot.date);
  const today = dateKeyInTimezone(now, timeZone);
  return slotDate < today || (slotDate === today && slot.startTime <= timeInTimezone(now, timeZone));
}

function dateOnlyFromKey(key) {
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

function dateIsWithin(date, start, end) {
  const dateKey = formatDateKey(date);
  return dateKey >= formatDateKey(start) && dateKey <= formatDateKey(end);
}

function populateBooking(query) {
  return query
    .populate('farmer', 'name phone')
    .populate('centre', 'name nameHi centreCode district state')
    .populate('crop', 'name nameHi cropCode unit')
    .populate({
      path: 'slot',
      select: 'date startTime endTime season',
      populate: { path: 'season', select: 'name startDate endDate' },
    });
}

function bookingQuery(filter = {}) {
  return populateBooking(Booking.find(filter));
}

function handleWriteError(res, error) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ status: 'error', message: error.message });
  }
  const duplicateError = error.code === 11000
    ? error
    : error.cause?.code === 11000
      ? error.cause
      : null;
  if (duplicateError) {
    const keyPattern = duplicateError.keyPattern || {};
    const indexName = duplicateError.message?.match(/index:\s+([^\s]+)/)?.[1] || '';
    let message = 'A unique booking record already exists. Please review My Bookings or try again.';
    if (
      (keyPattern.farmer && keyPattern.crop && keyPattern.procurementDate) ||
      indexName.includes('uniq_active_farmer_crop_date')
    ) {
      message = 'An existing booking for this crop and procurement date prevents another booking. Choose a different date or review your existing booking.';
    } else if (keyPattern.token || keyPattern.bookingCode || /uniq_bookings_(token|code)/.test(indexName)) {
      message = 'The generated booking token was already used. Please try booking again.';
    }
    return res.status(409).json({
      status: 'error',
      message,
    });
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ status: 'error', message: error.message });
  }
  return null;
}

async function findApplicableRate({ cropId, seasonId, centreId, date, session }) {
  return CropRate.findOne({
    crop: cropId,
    season: seasonId,
    isActive: true,
    'approval.status': 'approved',
    effectiveFrom: { $lte: date },
    $and: [
      { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: date } }] },
      { $or: [{ centre: centreId }, { centre: null }] },
    ],
  }).session(session || null);
}

async function assignedCentreIds(operatorId, session) {
  const assignments = await OperatorAssignment.find({ operator: operatorId, status: 'active' })
    .select('centre')
    .session(session || null)
    .lean();
  return assignments.map((assignment) => assignment.centre);
}

export async function listAvailableSlots(req, res) {
  const { centreId, cropId, seasonId, date: requestedDate } = req.query;
  if (![centreId, cropId, seasonId].every(validId)) {
    return res.status(400).json({ status: 'error', message: 'Select a centre, crop and season' });
  }

  const [centre, crop, season] = await Promise.all([
    ProcurementCentre.findOne({ _id: centreId, isActive: true }),
    Crop.findOne({ _id: cropId, isActive: true }),
    ProcurementSeason.findOne({ _id: seasonId, isActive: true }),
  ]);
  if (!centre) return res.status(400).json({ status: 'error', message: 'Select an active centre' });
  if (!crop) return res.status(400).json({ status: 'error', message: 'Select an active crop' });
  if (!season) return res.status(400).json({ status: 'error', message: 'Select an active season' });

  const todayKey = dateKeyInTimezone(new Date(), centreTimeZone(centre));
  let dateFilter = { $gte: parseDateOnly(dateOnlyFromKey(todayKey)) };
  if (requestedDate) {
    const date = parseDateOnly(requestedDate);
    if (formatDateKey(date) < todayKey) {
      return res.status(400).json({ status: 'error', message: 'Past procurement dates are not available' });
    }
    dateFilter = date;
  }

  const slots = await ProcurementSlot.find({
    centre: centreId,
    crop: cropId,
    season: seasonId,
    date: dateFilter,
    status: { $in: ['open', 'full'] },
  })
    .sort({ date: 1, startTime: 1 })
    .limit(500)
    .lean();

  const eligibleSlots = slots.filter((slot) => dateIsWithin(slot.date, season.startDate, season.endDate));
  const firstDate = eligibleSlots[0]?.date;
  const lastDate = eligibleSlots.at(-1)?.date;
  const rates = firstDate && lastDate ? await CropRate.find({
    crop: cropId,
    season: seasonId,
    isActive: true,
    'approval.status': 'approved',
    effectiveFrom: { $lte: lastDate },
    $and: [
      { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: firstDate } }] },
      { $or: [{ centre: centreId }, { centre: null }] },
    ],
  }).select('effectiveFrom effectiveTo').lean() : [];

  const availableSlots = eligibleSlots
    .filter((slot) => rates.some((rate) => dateIsWithin(
      slot.date,
      rate.effectiveFrom,
      rate.effectiveTo || slot.date,
    )))
    .map((slot) => {
      const remainingCapacity = Math.max(0, slot.capacity - slot.bookedCount);
      const full = slot.status === 'full' || remainingCapacity === 0;
      const expired = slotHasPassed(slot, centre);
      const availability = full ? 'full' : expired ? 'expired' : 'available';
      return {
        _id: slot._id,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        capacity: slot.capacity,
        bookedCount: slot.bookedCount,
        remainingCapacity,
        availability,
        canBook: availability === 'available',
      };
    });
  const groupedSlots = new Map();
  for (const slot of availableSlots) {
    const key = formatDateKey(slot.date);
    if (!groupedSlots.has(key)) groupedSlots.set(key, []);
    groupedSlots.get(key).push(slot);
  }
  const availableDateKeys = [...groupedSlots.entries()]
    .filter(([, dateSlots]) => dateSlots.some((slot) => slot.canBook))
    .map(([key]) => key);
  const dates = [...groupedSlots.entries()].map(([key, dateSlots]) => {
    const availableCount = dateSlots.filter((slot) => slot.canBook).length;
    const fullyBookedCount = dateSlots.filter((slot) => slot.availability === 'full').length;
    const allExpired = dateSlots.every((slot) => slot.availability === 'expired');
    const nextAvailableKey = availableDateKeys.find((availableKey) => availableKey > key);
    return {
      date: dateOnlyFromKey(key),
      totalSlots: dateSlots.length,
      availableSlots: availableCount,
      fullyBookedSlots: fullyBookedCount,
      remainingCapacity: dateSlots.reduce(
        (total, slot) => total + (slot.canBook ? slot.remainingCapacity : 0),
        0,
      ),
      overallAvailability: availableCount ? 'available' : allExpired ? 'expired' : 'full',
      nextAvailableDate: nextAvailableKey ? dateOnlyFromKey(nextAvailableKey) : null,
    };
  });

  return res.json({ slots: availableSlots, dates });
}

export async function createBooking(req, res) {
  const { centreId, cropId, seasonId, slotId, procurementDate, estimatedQuantity } = req.body || {};
  if (![centreId, cropId, seasonId, slotId].every(validId)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid centre, crop, season and time slot' });
  }
  if (!isPositiveDecimal(estimatedQuantity) || typeof estimatedQuantity !== 'string') {
    return res.status(400).json({ status: 'error', message: 'Estimated quantity must be a positive decimal value' });
  }

  let requestedDate;
  try {
    requestedDate = parseDateOnly(procurementDate);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ status: 'error', message: error.message });
  }

  const session = await mongoose.startSession();
  let bookingId;
  try {
    await session.withTransaction(async () => {
      const centre = await ProcurementCentre.findOne({ _id: centreId, isActive: true }).session(session);
      if (!centre) throw requestError('Select an active procurement centre');
      const crop = await Crop.findOne({ _id: cropId, isActive: true }).session(session);
      if (!crop) throw requestError('Select an active crop');
      const season = await ProcurementSeason.findOne({ _id: seasonId, isActive: true }).session(session);
      if (!season) throw requestError('Select an active procurement season');
      const slot = await ProcurementSlot.findById(slotId).session(session);
      if (!slot) throw requestError('The selected time slot is unavailable', 409);

      const requestedDateKey = formatDateKey(requestedDate);
      if (
        String(slot.centre) !== centreId ||
        String(slot.crop) !== cropId ||
        String(slot.season) !== seasonId ||
        formatDateKey(slot.date) !== requestedDateKey
      ) {
        throw requestError('The selected time slot does not match the booking details');
      }
      if (requestedDateKey < dateKeyInTimezone(new Date(), centreTimeZone(centre))) {
        throw requestError('Past procurement dates cannot be booked');
      }
      if (slotHasPassed(slot, centre)) {
        throw requestError('This time slot has already passed', 409);
      }
      if (!dateIsWithin(requestedDate, season.startDate, season.endDate)) {
        throw requestError('The selected date is outside the season');
      }
      const rate = await findApplicableRate({ cropId, seasonId, centreId, date: requestedDate, session });
      if (!rate) {
        throw requestError('No active approved crop rate applies to this centre, crop, season and date');
      }
      if (slot.status !== 'open' || slot.bookedCount >= slot.capacity) {
        throw requestError('The selected time slot is full or unavailable', 409);
      }

      const reservedSlot = await ProcurementSlot.findOneAndUpdate(
        { _id: slot._id, status: 'open', bookedCount: slot.bookedCount },
        { $inc: { bookedCount: 1 } },
        { returnDocument: 'after', session },
      );
      if (!reservedSlot) throw requestError('Another farmer just took this slot. Please choose another one', 409);
      if (reservedSlot.bookedCount >= reservedSlot.capacity) {
        const markedFull = await ProcurementSlot.updateOne(
          { _id: reservedSlot._id, status: 'open', bookedCount: reservedSlot.bookedCount },
          { $set: { status: 'full' } },
          { session },
        );
        if (markedFull.modifiedCount !== 1) throw requestError('The selected time slot is no longer available', 409);
      }

      const sequence = await allocateTokenSequence({
        centreId: centre._id,
        centreCode: centre.centreCode,
        procurementDate: requestedDate,
        session,
      });
      const token = buildBookingToken({
        centreCode: centre.centreCode,
        procurementDateKey: sequence.procurementDateKey,
        seq: sequence.seq,
        prefix: 'KSN',
      });
      const booking = new Booking({
        bookingCode: token,
        token,
        farmer: req.user._id,
        centre: centre._id,
        crop: crop._id,
        season: season._id,
        slot: slot._id,
        cropRateSnapshot: {
          cropRate: rate._id,
          procurementRate: rate.procurementRate,
          msp: rate.msp,
          effectiveFrom: rate.effectiveFrom,
          effectiveTo: rate.effectiveTo,
          officialSource: rate.officialSource,
        },
        estimatedQuantity,
        bookingDate: new Date(),
        procurementDate: requestedDate,
        status: 'booked',
      });
      await booking.save({ session });
      await BookingStatusHistory.create([{
        booking: booking._id,
        newStatus: 'booked',
        actor: req.user._id,
        remarks: 'Booking confirmed',
      }], { session });
      bookingId = booking._id;
    });

    const booking = await populateBooking(Booking.findById(bookingId)).lean();
    return res.status(201).json({ message: 'Booking confirmed', booking });
  } catch (error) {
    const response = handleWriteError(res, error);
    if (response) return response;
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function listMyBookings(req, res) {
  const bookings = await bookingQuery({ farmer: req.user._id })
    .sort({ procurementDate: -1, createdAt: -1 })
    .lean();
  const estimates = await getPreArrivalEstimates(bookings);
  return res.json({
    bookings: bookings.map((booking) => ({
      ...booking,
      ...(estimates.has(String(booking._id))
        ? { estimatedQueue: estimates.get(String(booking._id)) }
        : {}),
    })),
  });
}

export async function listBookings(req, res) {
  const query = {};
  if (req.user.role === 'operator') {
    const centres = await assignedCentreIds(req.user._id);
    query.centre = { $in: centres };
  }
  if (req.query.status) {
    if (!BOOKING_STATUSES.includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Booking status filter is invalid' });
    }
    query.status = req.query.status;
  }
  if (req.query.date) {
    try {
      query.procurementDate = parseDateOnly(req.query.date);
    } catch (error) {
      return res.status(400).json({ status: 'error', message: error.message });
    }
  }
  if (req.query.centreId) {
    if (!validId(req.query.centreId)) {
      return res.status(400).json({ status: 'error', message: 'Centre filter is invalid' });
    }
    if (req.user.role === 'operator' && !query.centre.$in.some((id) => String(id) === req.query.centreId)) {
      return res.status(403).json({ status: 'error', message: 'You are not assigned to this centre' });
    }
    query.centre = req.query.centreId;
  }
  if (req.query.search?.trim()) {
    const escapedSearch = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = new RegExp(escapedSearch, 'i');
    const [farmers, centres] = await Promise.all([
      User.find({ role: 'farmer', $or: [{ name: searchRegex }, { phone: searchRegex }] }).select('_id').lean(),
      ProcurementCentre.find({ $or: [{ name: searchRegex }, { nameHi: searchRegex }, { centreCode: searchRegex }] }).select('_id').lean(),
    ]);
    query.$or = [
      { token: searchRegex },
      { bookingCode: searchRegex },
      { farmer: { $in: farmers.map(({ _id }) => _id) } },
      { centre: { $in: centres.map(({ _id }) => _id) } },
    ];
  }
  const bookings = await bookingQuery(query).sort({ procurementDate: -1, createdAt: -1 }).lean();
  return res.json({ bookings });
}

export async function getBookingDetails(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ status: 'error', message: 'Booking ID is invalid' });
  const booking = await populateBooking(Booking.findById(req.params.id)).lean();
  if (!booking) return res.status(404).json({ status: 'error', message: 'Booking not found' });
  if (req.user.role === 'farmer' && String(booking.farmer?._id) !== String(req.user._id)) {
    return res.status(404).json({ status: 'error', message: 'Booking not found' });
  }
  if (req.user.role === 'operator') {
    const centres = await assignedCentreIds(req.user._id);
    if (!centres.some((centreId) => String(centreId) === String(booking.centre?._id))) {
      return res.status(404).json({ status: 'error', message: 'Booking not found' });
    }
  }
  const history = await BookingStatusHistory.find({ booking: booking._id })
    .populate('actor', 'name role')
    .sort({ changedAt: 1 })
    .lean();
  return res.json({ booking, history });
}

export async function updateBookingStatus(req, res) {
  const nextStatus = req.body?.status;
  if (!BOOKING_STATUSES.includes(nextStatus) || !statusLabels[nextStatus]) {
    return res.status(400).json({ status: 'error', message: 'Select a supported booking status' });
  }
  if (!validId(req.params.id)) return res.status(400).json({ status: 'error', message: 'Booking ID is invalid' });

  const session = await mongoose.startSession();
  let updatedBookingId;
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) throw requestError('Booking not found', 404);
      if (req.user.role === 'operator') {
        const centres = await assignedCentreIds(req.user._id, session);
        if (!centres.some((centreId) => String(centreId) === String(booking.centre))) {
          throw requestError('Booking not found', 404);
        }
      }
      if (!statusTransitions[booking.status]?.includes(nextStatus)) {
        throw requestError(`Cannot change booking status from ${statusLabels[booking.status] || booking.status} to ${statusLabels[nextStatus]}`, 409);
      }
      if (nextStatus === 'called') {
        const currentlyProcessing = await Booking.findOne({
          slot: booking.slot,
          status: { $in: PROCESSING_STATUSES },
          _id: { $ne: booking._id },
        }).select('token').session(session);
        if (currentlyProcessing) {
          throw requestError(`Token ${currentlyProcessing.token} is already being processed`, 409);
        }
        const nextWaiting = await Booking.findOne({ slot: booking.slot, status: 'in_queue' })
          .sort({ bookingDate: 1, token: 1, _id: 1 })
          .select('_id')
          .session(session);
        if (nextWaiting && String(nextWaiting._id) !== String(booking._id)) {
          throw requestError('Process the next farmer in the queue first', 409);
        }
      }
      const previousStatus = booking.status;
      if (nextStatus === 'cancelled') {
        const slot = await ProcurementSlot.findById(booking.slot).session(session);
        if (!slot || slot.bookedCount < 1) throw requestError('Booking slot capacity could not be released', 409);
        const update = { $inc: { bookedCount: -1 } };
        if (slot.status === 'full') update.$set = { status: 'open' };
        const released = await ProcurementSlot.findOneAndUpdate(
          { _id: slot._id, bookedCount: slot.bookedCount },
          update,
          { returnDocument: 'after', session },
        );
        if (!released) throw requestError('Booking slot changed concurrently. Please retry', 409);
        booking.cancellation = { cancelledAt: new Date(), cancelledBy: req.user._id };
      }
      booking.status = nextStatus;
      await booking.save({ session });
      await BookingStatusHistory.create([{
        booking: booking._id,
        previousStatus,
        newStatus: nextStatus,
        actor: req.user._id,
      }], { session });
      updatedBookingId = booking._id;
    });
    const booking = await populateBooking(Booking.findById(updatedBookingId)).lean();
    return res.json({ message: `Booking status updated to ${statusLabels[nextStatus]}`, booking });
  } catch (error) {
    const response = handleWriteError(res, error);
    if (response) return response;
    throw error;
  } finally {
    await session.endSession();
  }
}
