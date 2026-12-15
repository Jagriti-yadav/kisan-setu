import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { CropRate } from '../models/CropRate.js';
import { OperatorAssignment } from '../models/OperatorAssignment.js';
import { Payment } from '../models/Payment.js';
import { QualityAssessment } from '../models/QualityAssessment.js';
import { WeighmentRecord } from '../models/WeighmentRecord.js';
import { addDecimal, decimalToString, divideDecimal, multiplyDecimal, subtractDecimal, compareDecimal } from '../utils/decimal.js';

function error(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function validId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

async function assignedCentreIds(operatorId, session) {
  const rows = await OperatorAssignment.find({ operator: operatorId, status: 'active' })
    .select('centre')
    .session(session || null)
    .lean();
  return rows.map((row) => row.centre);
}

async function authorizeBooking(req, booking, session) {
  if (req.user.role === 'operator') {
    const centreIds = await assignedCentreIds(req.user._id, session);
    if (!centreIds.some((id) => String(id) === String(booking.centre))) {
      throw error('Booking not found', 404);
    }
  }
  const farmerId = booking.farmer?._id || booking.farmer;
  if (req.user.role === 'farmer' && String(farmerId) !== String(req.user._id)) {
    throw error('Booking not found', 404);
  }
}

async function loadPaymentState(booking) {
  const [weighment, quality, payment] = await Promise.all([
    WeighmentRecord.findOne({ booking: booking._id }).sort({ weighedAt: -1 }).lean(),
    QualityAssessment.findOne({ booking: booking._id }).sort({ assessedAt: -1 }).lean(),
    Payment.findOne({ booking: booking._id }).lean(),
  ]);
  return { weighment, quality, payment };
}

export async function getProcurementJourney(req, res) {
  if (!validId(req.params.id)) throw error('Booking ID is invalid');
  const booking = await Booking.findById(req.params.id)
    .populate('farmer', 'name phone')
    .populate('centre', 'name nameHi centreCode district')
    .populate('crop', 'name nameHi cropCode unit');
  if (!booking) throw error('Booking not found', 404);
  await authorizeBooking(req, booking);
  const [history, { weighment, quality, payment }] = await Promise.all([
    BookingStatusHistory.find({ booking: booking._id }).sort({ changedAt: 1 }).lean(),
    loadPaymentState(booking),
  ]);

  const paid = payment ? decimalToString(payment.amount) : '0';
  const payable = payment ? decimalToString(payment.netPayableAmount) : '0';
  const remaining = subtractDecimal(payable || '0', paid || '0');
  const stages = [
    { key: 'slot', label: 'Slot Booked', completed: true, at: booking.bookingDate || booking.createdAt },
    { key: 'token', label: 'Token Generated', completed: Boolean(booking.token), at: booking.bookingDate || booking.createdAt },
    { key: 'arrived', label: 'Farmer Arrived', completed: ['in_queue', 'called', 'weighing', 'quality_check', 'procured'].includes(booking.status), at: history.find((item) => item.newStatus === 'in_queue')?.changedAt },
    { key: 'weighment', label: 'Weighment Completed', completed: Boolean(weighment), at: weighment?.weighedAt },
    { key: 'quality', label: 'Quality Assessment Completed', completed: Boolean(quality), at: quality?.assessedAt },
    { key: 'payment_pending', label: 'Payment Pending', completed: Boolean(quality && ['accepted', 'rejected'].includes(quality.assessmentStatus)), at: quality?.assessedAt },
    { key: 'payment_completed', label: 'Payment Completed', completed: Boolean(payment && compareDecimal(paid, payable) >= 0 && compareDecimal(payable, '0') > 0), at: payment?.paymentDate || payment?.confirmedAt },
  ];
  const currentIndex = stages.findIndex((stage) => !stage.completed);
  const journey = stages.map((stage, index) => ({ ...stage, current: index === currentIndex }));

  return res.json({
    booking,
    journey,
    weighment,
    quality,
    payment: payment ? {
      acceptedQuantity: payment.acceptedQuantity,
      applicableRate: payment.applicableRate,
      grossAmount: payment.grossAmount,
      deductions: payment.deductions,
      netPayableAmount: payment.netPayableAmount,
      amountPaid: paid,
      remainingAmount: remaining,
      status: payment.status,
      transactions: payment.transactions,
    } : null,
  });
}

export async function listArrivedBookings(req, res) {
  const filter = req.user.role === 'operator'
    ? { centre: { $in: await assignedCentreIds(req.user._id) }, status: { $in: ['in_queue', 'called', 'weighing', 'quality_check'] } }
    : { status: { $in: ['in_queue', 'called', 'weighing', 'quality_check'] } };
  const bookings = await Booking.find(filter)
    .populate('farmer', 'name phone')
    .populate('centre', 'name nameHi centreCode')
    .populate('crop', 'name nameHi cropCode unit')
    .populate('slot', 'date startTime endTime')
    .sort({ procurementDate: 1, createdAt: 1 })
    .lean();
  const ids = bookings.map((booking) => booking._id);
  const [weighments, assessments] = await Promise.all([
    WeighmentRecord.find({ booking: { $in: ids } }).sort({ weighedAt: -1 }).lean(),
    QualityAssessment.find({ booking: { $in: ids } }).sort({ assessedAt: -1 }).lean(),
  ]);
  return res.json({
    bookings: bookings.map((booking) => ({
      ...booking,
      weighment: weighments.find((row) => String(row.booking) === String(booking._id)) || null,
      quality: assessments.find((row) => String(row.booking) === String(booking._id)) || null,
    })),
  });
}

export async function recordWeighment(req, res) {
  if (!validId(req.params.id)) throw error('Booking ID is invalid');
  const grossWeight = req.body?.grossWeight;
  const tareWeight = req.body?.tareWeight ?? '0';
  if (typeof grossWeight !== 'string' || !/^(\d+(\.\d+)?)$/.test(grossWeight)) throw error('Gross weight must be a positive decimal string');
  if (typeof tareWeight !== 'string' || !/^(\d+(\.\d+)?)$/.test(tareWeight)) throw error('Tare weight must be a non-negative decimal string');
  if (compareDecimal(grossWeight, '0') <= 0) throw error('Gross weight must be greater than zero');
  if (compareDecimal(tareWeight, grossWeight) > 0) throw error('Tare weight cannot exceed gross weight');
  const netWeight = subtractDecimal(grossWeight, tareWeight);
  if (compareDecimal(netWeight, '0') <= 0) throw error('Net weight must be greater than zero');
  const netWeightQuintals = divideDecimal(netWeight, '100');

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) throw error('Booking not found', 404);
      await authorizeBooking(req, booking, session);
      if (!['called', 'weighing', 'quality_check'].includes(booking.status)) {
        throw error('The farmer must be in processing status before weighment', 409);
      }
      if (await WeighmentRecord.findOne({ booking: booking._id }).session(session)) {
        throw error('Weighment for this booking has already been recorded', 409);
      }
      await WeighmentRecord.create([{ booking: booking._id, grossWeight, tareWeight, netWeight, netWeightQuintals, unit: 'quintal', operator: req.user._id }], { session });
      const previousStatus = booking.status;
      booking.status = 'weighing';
      await booking.save({ session });
      await BookingStatusHistory.create([{ booking: booking._id, previousStatus, newStatus: 'weighing', actor: req.user._id, remarks: `Weighment completed: ${netWeight} kg (${netWeightQuintals} quintals)` }], { session });
    });
    return res.status(201).json({ message: 'Weighment recorded', netWeight, netWeightQuintals });
  } finally {
    await session.endSession();
  }
}

export async function recordQuality(req, res) {
  if (!validId(req.params.id)) throw error('Booking ID is invalid');
  const assessmentStatus = req.body?.assessmentStatus;
  const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';
  const acceptedQuantity = req.body?.acceptedQuantity;
  const rejectedQuantity = req.body?.rejectedQuantity ?? '0';
  const moisturePercentage = Number(req.body?.moisturePercentage);
  if (!['accepted', 'rejected'].includes(assessmentStatus)) throw error('Quality assessment must be accepted or rejected');
  if (typeof acceptedQuantity !== 'string' || !/^(\d+(\.\d+)?)$/.test(acceptedQuantity)) throw error('Accepted quantity must be a decimal string');
  if (typeof rejectedQuantity !== 'string' || !/^(\d+(\.\d+)?)$/.test(rejectedQuantity)) throw error('Rejected quantity must be a decimal string');
  if (!Number.isFinite(moisturePercentage) || moisturePercentage < 0 || moisturePercentage > 100) throw error('Moisture percentage must be between 0 and 100');
  if (compareDecimal(acceptedQuantity, '0') < 0 || compareDecimal(rejectedQuantity, '0') < 0) throw error('Quality quantities cannot be negative');
  if (assessmentStatus === 'rejected' && compareDecimal(rejectedQuantity, '0') <= 0) throw error('A rejected assessment must include rejected quantity');
  if (assessmentStatus === 'accepted' && compareDecimal(rejectedQuantity, '0') > 0) throw error('Accepted assessment cannot include rejected quantity');

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) throw error('Booking not found', 404);
      await authorizeBooking(req, booking, session);
      if (!['weighing', 'quality_check'].includes(booking.status)) throw error('Record weighment before quality assessment', 409);
      const weighment = await WeighmentRecord.findOne({ booking: booking._id }).session(session);
      if (!weighment) throw error('Record weighment before quality assessment', 409);
      const acceptedAndRejected = addDecimal(acceptedQuantity, rejectedQuantity);
      if (compareDecimal(acceptedAndRejected, decimalToString(weighment.netWeightQuintals)) > 0) {
        throw error('Accepted and rejected quantities cannot exceed net weighed quantity');
      }
      await QualityAssessment.findOneAndUpdate(
        { booking: booking._id },
        {
          booking: booking._id,
          moisturePercentage,
          qualityGrade: assessmentStatus === 'accepted' ? 'A' : 'rejected',
          acceptedQuantity,
          rejectedQuantity,
          rejectionReasons: assessmentStatus === 'rejected' && remarks ? [remarks] : [],
          assessmentStatus,
          remarks,
          operator: req.user._id,
          assessedAt: new Date(),
        },
        { upsert: true, returnDocument: 'after', session },
      );
      const previousStatus = booking.status;
      booking.status = assessmentStatus === 'accepted' ? 'quality_check' : 'rejected';
      await booking.save({ session });
      await BookingStatusHistory.create([{ booking: booking._id, previousStatus, newStatus: booking.status, actor: req.user._id, remarks: remarks || `Quality assessment ${assessmentStatus}` }], { session });
    });
    return res.json({ message: 'Quality assessment recorded' });
  } finally {
    await session.endSession();
  }
}

async function calculateApplicableRate(booking, session) {
  if (booking.cropRateSnapshot?.procurementRate) {
    return {
      cropRate: booking.cropRateSnapshot.cropRate,
      procurementRate: decimalToString(booking.cropRateSnapshot.procurementRate),
      source: booking.cropRateSnapshot.officialSource,
    };
  }
  const rate = await CropRate.findOne({
    crop: booking.crop,
    season: booking.season,
    isActive: true,
    'approval.status': 'approved',
    effectiveFrom: { $lte: booking.procurementDate },
    $and: [
      { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: booking.procurementDate } }] },
      { $or: [{ centre: booking.centre }, { centre: null }] },
    ],
  }).sort({ effectiveFrom: -1, centre: -1 }).session(session);
  if (!rate) throw error('No applicable historical procurement rate is available', 409);
  return { cropRate: rate._id, procurementRate: decimalToString(rate.procurementRate), source: rate.officialSource };
}

export async function listAcceptedBookings(req, res) {
  const filter = req.user.role === 'operator'
    ? { centre: { $in: await assignedCentreIds(req.user._id) }, status: 'quality_check' }
    : { status: 'quality_check' };
  const bookings = await Booking.find(filter)
    .populate('farmer', 'name phone')
    .populate('centre', 'name nameHi centreCode')
    .populate('crop', 'name nameHi cropCode unit')
    .populate('slot', 'date startTime endTime')
    .sort({ procurementDate: 1 })
    .lean();
  const rows = [];
  for (const booking of bookings) {
    const [quality, payment] = await Promise.all([
      QualityAssessment.findOne({ booking: booking._id, assessmentStatus: 'accepted' }).lean(),
      Payment.findOne({ booking: booking._id }).lean(),
    ]);
    if (!quality) continue;
    const applicable = await calculateApplicableRate(booking, null);
    const acceptedQuantity = decimalToString(quality.acceptedQuantity);
    const grossAmount = multiplyDecimal(acceptedQuantity, applicable.procurementRate);
    const deductions = payment ? decimalToString(payment.deductions) : '0';
    const netPayableAmount = subtractDecimal(grossAmount, deductions);
    const amountPaid = payment ? decimalToString(payment.amount) : '0';
    rows.push({
      ...booking,
      acceptedQuantity,
      applicableRate: applicable.procurementRate,
      grossAmount,
      deductions,
      netPayableAmount,
      amountPaid,
      remainingAmount: subtractDecimal(netPayableAmount, amountPaid),
      payment,
      quality,
    });
  }
  return res.json({ bookings: rows });
}

export async function recordPayment(req, res) {
  if (!validId(req.params.id)) throw error('Booking ID is invalid');
  const amount = req.body?.amount;
  const referenceNumber = typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim() : '';
  const paymentDateValue = req.body?.paymentDate;
  const deductions = req.body?.deductions ?? '0';
  if (typeof amount !== 'string' || !/^(\d+(\.\d+)?)$/.test(amount) || compareDecimal(amount, '0') <= 0) throw error('Payment amount must be a positive decimal string');
  if (!referenceNumber) throw error('Payment reference number is required');
  if (typeof deductions !== 'string' || !/^(\d+(\.\d+)?)$/.test(deductions) || compareDecimal(deductions, '0') < 0) throw error('Deductions must be a non-negative decimal string');
  const paymentDate = paymentDateValue ? new Date(paymentDateValue) : new Date();
  if (Number.isNaN(paymentDate.getTime())) throw error('Payment date is invalid');

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) throw error('Booking not found', 404);
      await authorizeBooking(req, booking, session);
      if (booking.status !== 'quality_check') throw error('Payment can only be recorded for accepted procurement bookings', 409);
      const quality = await QualityAssessment.findOne({ booking: booking._id, assessmentStatus: 'accepted' }).session(session);
      if (!quality) throw error('This booking has no accepted quality assessment', 409);
      const applicable = await calculateApplicableRate(booking, session);
      const acceptedQuantity = decimalToString(quality.acceptedQuantity);
      const grossAmount = multiplyDecimal(acceptedQuantity, applicable.procurementRate);
      const netPayableAmount = subtractDecimal(grossAmount, deductions);
      if (compareDecimal(netPayableAmount, '0') < 0) throw error('Deductions cannot exceed gross payable amount');

      let payment = await Payment.findOne({ booking: booking._id }).session(session);
      if (!payment) {
        payment = new Payment({
          booking: booking._id,
          amount: '0',
          status: 'pending',
          paymentMethod: 'offline',
          acceptedQuantity,
          applicableRate: applicable.procurementRate,
          grossAmount,
          deductions,
          netPayableAmount,
          transactions: [],
        });
      } else if (decimalToString(payment.acceptedQuantity) !== acceptedQuantity || decimalToString(payment.applicableRate) !== applicable.procurementRate) {
        throw error('The accepted quantity or applicable rate changed. Review the booking before payment', 409);
      }
      const amountPaid = decimalToString(payment.amount);
      if (payment.transactions.some((row) => row.referenceNumber.toUpperCase() === referenceNumber.toUpperCase())) {
        throw error('A payment transaction with this reference already exists', 409);
      }
      const remaining = subtractDecimal(decimalToString(payment.netPayableAmount || netPayableAmount), amountPaid);
      if (compareDecimal(amount, remaining) > 0) throw error(`Payment exceeds the remaining payable amount of ${remaining}`, 409);
      const newAmount = addDecimal(amountPaid, amount);
      payment.amount = newAmount;
      payment.acceptedQuantity = acceptedQuantity;
      payment.applicableRate = applicable.procurementRate;
      payment.grossAmount = grossAmount;
      payment.deductions = deductions;
      payment.netPayableAmount = netPayableAmount;
      payment.paymentDate = paymentDate;
      payment.status = compareDecimal(newAmount, netPayableAmount) >= 0 ? 'paid' : 'processing';
      payment.paymentMethod = 'offline';
      payment.transactionReference = referenceNumber;
      payment.confirmedBy = req.user._id;
      payment.confirmedAt = new Date();
      payment.transactions.push({
        amount,
        referenceNumber,
        paymentDate,
        recordedBy: req.user._id,
        recordedAt: new Date(),
        demo: true,
      });
      await payment.save({ session });
      if (payment.status === 'paid') {
        const previousStatus = booking.status;
        booking.status = 'procured';
        await booking.save({ session });
        await BookingStatusHistory.create([{ booking: booking._id, previousStatus, newStatus: 'procured', actor: req.user._id, remarks: 'Manual/demo payment completed' }], { session });
      }
    });
    return res.json({ message: 'Manual/demo payment recorded' });
  } finally {
    await session.endSession();
  }
}

export async function listMyPayments(req, res) {
  const bookings = await Booking.find({ farmer: req.user._id })
    .populate('centre', 'name nameHi centreCode district')
    .populate('crop', 'name nameHi cropCode unit')
    .sort({ procurementDate: -1 })
    .lean();
  const ids = bookings.map((booking) => booking._id);
  const payments = await Payment.find({ booking: { $in: ids } }).lean();
  const qualities = await QualityAssessment.find({ booking: { $in: ids } }).lean();
  return res.json({
    payments: bookings.map((booking) => {
      const payment = payments.find((row) => String(row.booking) === String(booking._id));
      const quality = qualities.find((row) => String(row.booking) === String(booking._id));
      if (!payment) return null;
      const paid = decimalToString(payment.amount);
      const remaining = subtractDecimal(decimalToString(payment.netPayableAmount), paid);
      return {
        booking,
        quality,
        acceptedQuantity: payment.acceptedQuantity,
        applicableRate: payment.applicableRate,
        grossAmount: payment.grossAmount,
        deductions: payment.deductions,
        netPayableAmount: payment.netPayableAmount,
        amountPaid: paid,
        remainingAmount: remaining,
        paymentStatus: payment.status,
        transactions: payment.transactions,
      };
    }).filter(Boolean),
  });
}

export async function getFinancialOverview(req, res) {
  const payments = await Payment.find({})
    .populate({ path: 'booking', populate: [{ path: 'centre', select: 'name nameHi centreCode' }] })
    .lean();
  let totalPayable = '0';
  let totalPaid = '0';
  for (const payment of payments) {
    totalPayable = addDecimal(totalPayable, decimalToString(payment.netPayableAmount));
    totalPaid = addDecimal(totalPaid, decimalToString(payment.amount));
  }
  const centreMap = new Map();
  for (const payment of payments) {
    const centre = payment.booking?.centre;
    if (!centre) continue;
    const key = String(centre._id);
    const current = centreMap.get(key) || { centre, payable: '0', paid: '0', quantity: '0' };
    current.payable = addDecimal(current.payable, decimalToString(payment.netPayableAmount));
    current.paid = addDecimal(current.paid, decimalToString(payment.amount));
    current.quantity = addDecimal(current.quantity, decimalToString(payment.acceptedQuantity));
    centreMap.set(key, current);
  }
  return res.json({
    totalProcurementQuantity: (await QualityAssessment.aggregate([
      { $group: { _id: null, quantity: { $sum: { $toDouble: '$acceptedQuantity' } } } },
    ]))[0]?.quantity || 0,
    totalPayableAmount: totalPayable,
    totalPaidAmount: totalPaid,
    totalPendingAmount: subtractDecimal(totalPayable, totalPaid),
    centreSummary: [...centreMap.values()].map((row) => ({
      centre: row.centre,
      acceptedQuantity: row.quantity,
      payableAmount: row.payable,
      paidAmount: row.paid,
      pendingAmount: subtractDecimal(row.payable, row.paid),
    })),
  });
}

