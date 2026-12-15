import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { OperatorAssignment } from '../models/OperatorAssignment.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import {
  PROCESSING_STATUSES,
  buildPreArrivalEstimate,
  calculateQueueForBookings,
  getCentreDailyQueues,
  todayForCentre,
} from '../services/queue.js';

const waitingStatuses = ['in_queue'];

function isValidId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

function dateOnly(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function getBookingQueueStatus(req, res) {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ status: 'error', message: 'Booking ID is invalid' });
  }

  const booking = await Booking.findById(req.params.id)
    .populate('centre', 'name nameHi centreCode settings')
    .populate('crop', 'name nameHi')
    .populate('slot', 'date startTime endTime')
    .lean();
  if (!booking) return res.status(404).json({ status: 'error', message: 'Booking not found' });

  if (req.user.role === 'farmer' && String(booking.farmer) !== String(req.user._id)) {
    return res.status(404).json({ status: 'error', message: 'Booking not found' });
  }
  if (req.user.role === 'operator') {
    const assigned = await OperatorAssignment.exists({
      operator: req.user._id,
      centre: booking.centre?._id,
      status: 'active',
    });
    if (!assigned) return res.status(404).json({ status: 'error', message: 'Booking not found' });
  }
  if (!booking.centre || !booking.slot) {
    return res.status(404).json({ status: 'error', message: 'Booking queue is unavailable' });
  }

  const queueBookings = await Booking.find({
    centre: booking.centre._id,
    slot: booking.slot._id,
    procurementDate: booking.procurementDate,
  })
    .select('_id centre slot procurementDate token bookingDate status')
    .lean();
  const metrics = await calculateQueueForBookings(queueBookings, booking.centre._id);
  const queueRecord = metrics.queueRecords.find((record) => record.bookingId === String(booking._id));
  let queueState = 'finished';
  if (queueRecord) {
    queueState = queueRecord.status === 'in_queue' ? 'waiting' : 'processing';
  } else if (booking.status === 'booked') {
    queueState = 'not_arrived';
  }
  const message = queueState === 'not_arrived'
    ? 'Your queue position will appear after the operator marks you as Arrived.'
    : queueState === 'finished'
      ? 'This booking is not in the live queue.'
      : null;

  return res.json({
    booking: {
      _id: booking._id,
      token: booking.token,
      status: booking.status,
      procurementDate: booking.procurementDate,
      centre: booking.centre,
      crop: booking.crop,
      slot: booking.slot,
    },
    queue: {
      state: queueState,
      queuePosition: queueRecord?.queuePosition ?? null,
      farmersAhead: queueRecord?.farmersAhead ?? null,
      estimatedWaitingMinutes: queueRecord?.estimatedWaitingMinutes ?? null,
      estimateSource: queueRecord?.estimateSource ?? metrics.processingTime.source,
      estimated: booking.status === 'booked'
        ? buildPreArrivalEstimate(booking, queueBookings, metrics.processingTime)
        : null,
      processingTimeEstimate: metrics.processingTime,
      waitingCount: metrics.waitingCount,
      processingCount: metrics.processingCount,
      currentProcessingToken: metrics.currentProcessingToken,
      message,
    },
  });
}

export async function getOperatorQueue(req, res) {
  const assignments = await OperatorAssignment.find({ operator: req.user._id, status: 'active' })
    .populate({ path: 'centre', select: 'name nameHi centreCode settings' })
    .lean();
  const centres = assignments
    .map(({ centre }) => centre)
    .filter(Boolean);
  const queues = await Promise.all(centres.map((centre) => (
    getCentreDailyQueues(centre, todayForCentre(centre))
  )));
  return res.json({ queues });
}

export async function getAdminQueueOverview(req, res) {
  const centres = await ProcurementCentre.find()
    .select('name nameHi centreCode settings')
    .sort({ name: 1 })
    .lean();
  const dateFilters = centres.map((centre) => ({
    centre: centre._id,
    procurementDate: dateOnly(todayForCentre(centre)),
  }));
  const groupedBookings = dateFilters.length
    ? await Booking.aggregate([
      { $match: { $or: dateFilters } },
      { $group: { _id: { centre: '$centre', status: '$status' }, count: { $sum: 1 } } },
    ])
    : [];
  const countsByCentre = new Map();
  for (const row of groupedBookings) {
    const centreId = String(row._id.centre);
    if (!countsByCentre.has(centreId)) {
      countsByCentre.set(centreId, { waitingBookings: 0, processingBookings: 0, completedBookings: 0 });
    }
    const counts = countsByCentre.get(centreId);
    if (waitingStatuses.includes(row._id.status)) counts.waitingBookings += row.count;
    if (PROCESSING_STATUSES.includes(row._id.status)) counts.processingBookings += row.count;
    if (row._id.status === 'procured') counts.completedBookings += row.count;
  }

  const centreWorkload = centres.map((centre) => ({
    centreId: String(centre._id),
    centreName: centre.name,
    centreNameHi: centre.nameHi,
    centreCode: centre.centreCode,
    date: todayForCentre(centre),
    ...(countsByCentre.get(String(centre._id)) || {
      waitingBookings: 0,
      processingBookings: 0,
      completedBookings: 0,
    }),
  }));
  const totals = centreWorkload.reduce((summary, centre) => ({
    waitingBookings: summary.waitingBookings + centre.waitingBookings,
    processingBookings: summary.processingBookings + centre.processingBookings,
    completedBookingsToday: summary.completedBookingsToday + centre.completedBookings,
  }), { waitingBookings: 0, processingBookings: 0, completedBookingsToday: 0 });

  return res.json({ overview: { ...totals, centres: centreWorkload } });
}
