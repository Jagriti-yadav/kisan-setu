import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { SYSTEM_CONFIG_DEFAULTS, ensureSystemConfig } from '../config/systemConfig.js';
import { ACTIVE_BOOKING_STATUSES, BOOKING_STATUSES, PAYMENT_STATUSES, USER_ROLES } from '../models/constants.js';
import {
  Booking,
  BookingStatusHistory,
  Crop,
  FarmerProfile,
  Payment,
  ProcurementCentre,
  ProcurementReceipt,
  ProcurementSeason,
  ProcurementSlot,
  SystemConfig,
  TokenSequence,
  User,
  WeighmentRecord,
} from '../models/index.js';
import { allocateTokenSequence, buildBookingToken, tokenSequenceId } from '../models/TokenSequence.js';
import { compareDecimal, multiplyDecimal, subtractDecimal } from '../utils/decimal.js';
import { formatDateKey } from '../utils/dates.js';

const HASH = 'phase1-test-hash-value-0001';
const stamp = Date.now().toString(36).toUpperCase().slice(-6);
let phoneCounter = 0;
const ids = {
  users: [],
  profiles: [],
  centres: [],
  crops: [],
  seasons: [],
  slots: [],
  bookings: [],
  history: [],
  weighments: [],
  receipts: [],
  payments: [],
};

function nextPhone() {
  phoneCounter += 1;
  const suffix = String((Date.now() + phoneCounter) % 1_000_000_000).padStart(9, '0');
  return `9${suffix}`;
}

function isDuplicate(error) {
  return error?.code === 11000 || error?.cause?.code === 11000;
}

async function createUser(role) {
  const user = await User.create({
    name: `phase1-test ${stamp} ${role} ${phoneCounter + 1}`,
    phone: nextPhone(),
    passwordHash: HASH,
    role,
  });
  ids.users.push(user._id);
  return user;
}

async function createCentre(suffix) {
  const centre = await ProcurementCentre.create({
    centreCode: `T${stamp}${suffix}`.slice(0, 12),
    name: `phase1-test centre ${suffix}`,
    address: { line1: 'Test road', pinCode: '226001' },
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    location: { type: 'Point', coordinates: [80.9462, 26.8467] },
    operatingHours: { start: '09:00', end: '17:00' },
    settings: { timezone: 'Asia/Kolkata', allowWalkIn: false },
  });
  ids.centres.push(centre._id);
  return centre;
}

async function createCrop(suffix, name) {
  const crop = await Crop.create({
    cropCode: `${suffix}${stamp}`.slice(0, 12),
    name,
    category: 'cereal',
  });
  ids.crops.push(crop._id);
  return crop;
}

describe('decimal amounts', () => {
  it('multiplies and subtracts without binary floating point', () => {
    assert.equal(multiplyDecimal('12.5', '2300.5'), '28756.25');
    assert.equal(subtractDecimal('10.5', '0.25'), '10.25');
    assert.equal(compareDecimal(multiplyDecimal('1.0001', '2.0001'), '2.0003'), 0);
  });

  it('rejects JavaScript numbers and extra precision', () => {
    assert.throws(() => multiplyDecimal(12.5, '2'), /decimal string/);
    assert.throws(() => subtractDecimal('1.00001', '0'), /decimal places/);
  });

  it('builds the locked token format', () => {
    assert.equal(
      buildBookingToken({ centreCode: 'lko01', procurementDateKey: '20261211', seq: 7, prefix: '' }),
      'LKO01-20261211-0007',
    );
    assert.equal(
      buildBookingToken({ centreCode: 'LKO01', procurementDateKey: '20261211', seq: 7, prefix: 'ks' }),
      'KS-LKO01-20261211-0007',
    );
  });
});

describe('database models', { concurrency: 1, timeout: 60000 }, () => {
  /** @type {{ centre: import('mongoose').Document, wheat: import('mongoose').Document, paddy: import('mongoose').Document, slot: import('mongoose').Document }} */
  let fx;

  before(async () => {
    await connectDatabase();
    const centre = await createCentre('A');
    const wheat = await createCrop('W', 'Wheat');
    const paddy = await createCrop('P', 'Paddy');
    const season = await ProcurementSeason.create({
      name: `phase1-test season ${stamp}`,
      startDate: new Date('2026-04-01T00:00:00.000Z'),
      endDate: new Date('2026-06-30T00:00:00.000Z'),
    });
    ids.seasons.push(season._id);
    const slot = await ProcurementSlot.create({
      centre: centre._id,
      crop: wheat._id,
      season: season._id,
      date: new Date('2026-12-11T15:00:00.000Z'),
      startTime: '09:00',
      endTime: '10:00',
      capacity: 40,
    });
    ids.slots.push(slot._id);
    fx = { centre, wheat, paddy, slot };
  }, { timeout: 60000 });

  after(async () => {
    if (mongoose.connection.readyState !== 1) {
      return;
    }
    await BookingStatusHistory.deleteMany({ _id: { $in: ids.history } });
    await WeighmentRecord.deleteMany({ _id: { $in: ids.weighments } });
    await ProcurementReceipt.deleteMany({ _id: { $in: ids.receipts } });
    await Payment.deleteMany({ _id: { $in: ids.payments } });
    await Booking.deleteMany({ _id: { $in: ids.bookings } });
    await ProcurementSlot.deleteMany({ _id: { $in: ids.slots } });
    await TokenSequence.deleteMany({ centre: { $in: ids.centres } });
    await ProcurementSeason.deleteMany({ _id: { $in: ids.seasons } });
    await Crop.deleteMany({ _id: { $in: ids.crops } });
    await FarmerProfile.deleteMany({ _id: { $in: ids.profiles } });
    await ProcurementCentre.deleteMany({ _id: { $in: ids.centres } });
    await User.deleteMany({ _id: { $in: ids.users } });
    await disconnectDatabase();
  });

  it('keeps the Phase 0 deployment record unchanged', async () => {
    const meta = await mongoose.connection.db.collection('app_meta').findOne({ _id: 'deployment' });
    assert.equal(meta.phase, 0);
    assert.equal(meta.timestampPolicy, 'utc');
    assert.equal(meta.application, 'kisansetu');
    assert.equal(fx.slot.date.toISOString(), '2026-12-11T00:00:00.000Z');
    assert.equal(fx.wheat.unit, 'quintal');
  });

  it('connects to the configured writable replica set and database', async () => {
    assert.equal(mongoose.connection.readyState, 1);
    assert.equal(mongoose.connection.name, env.mongoDbName);
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    assert.equal(hello.setName, env.replicaSetName);
    assert.equal(hello.isWritablePrimary, true);
  });

  it('requires core user, centre, and booking fields', async () => {
    await assert.rejects(
      () => User.create({ name: 'phase1-test missing', role: 'farmer', passwordHash: HASH }),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.phone),
    );
    await assert.rejects(
      () =>
        ProcurementCentre.create({
          name: 'phase1-test missing centre',
          address: { line1: 'Road' },
          district: 'Lucknow',
          state: 'Uttar Pradesh',
          location: { coordinates: [80.9, 26.8] },
          operatingHours: { start: '09:00', end: '17:00' },
        }),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.centreCode),
    );
    const farmer = await createUser('farmer');
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}REQ`,
          token: `P1${stamp}TK1`,
          farmer: farmer._id,
          centre: fx.centre._id,
          crop: fx.wheat._id,
          slot: fx.slot._id,
          bookingDate: new Date(),
          procurementDate: fx.slot.date,
          status: 'booked',
        }),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.estimatedQuantity),
    );
  });

  it('stores a normalized unique phone and rejects duplicates', async () => {
    const phone = nextPhone();
    const first = await User.create({
      name: `phase1-test ${stamp} phone`,
      phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`,
      passwordHash: HASH,
      role: 'farmer',
    });
    ids.users.push(first._id);
    assert.equal(first.phone, phone);
    await assert.rejects(
      () =>
        User.create({
          name: `phase1-test ${stamp} phone duplicate`,
          phone,
          passwordHash: HASH,
          role: 'operator',
        }),
      isDuplicate,
    );
  });

  it('accepts only the locked roles', async () => {
    for (const role of USER_ROLES) {
      const user = await createUser(role);
      assert.equal(user.role, role);
      assert.equal(user.isActive, true);
      assert.ok(user.createdAt instanceof Date);
    }
    await assert.rejects(
      () => User.create({ name: 'phase1-test bad role', phone: nextPhone(), passwordHash: HASH, role: 'admin' }),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.role),
    );
  });

  it('rejects a duplicate centre code', async () => {
    const centre = await createCentre('B');
    await assert.rejects(
      () =>
        ProcurementCentre.create({
          centreCode: centre.centreCode.toLowerCase(),
          name: 'phase1-test duplicate centre',
          address: { line1: 'Other road' },
          district: 'Lucknow',
          state: 'Uttar Pradesh',
          location: { coordinates: [80.95, 26.85] },
          operatingHours: { start: '09:00', end: '17:00' },
        }),
      isDuplicate,
    );
  });

  it('accepts only controlled booking and payment statuses', async () => {
    assert.deepEqual(BOOKING_STATUSES, [
      'booked',
      'in_queue',
      'called',
      'weighing',
      'quality_check',
      'procured',
      'rejected',
      'cancelled',
    ]);
    const farmer = await createUser('farmer');
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}BAD`,
          token: `P1${stamp}BAD`,
          farmer: farmer._id,
          centre: fx.centre._id,
          crop: fx.wheat._id,
          slot: fx.slot._id,
          estimatedQuantity: '10',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-11T00:00:00.000Z'),
          status: 'Booked',
        }),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.status),
    );

    const booking = new Booking({
      bookingCode: `P1${stamp}PAY`,
      token: `P1${stamp}PAY`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      slot: fx.slot._id,
      estimatedQuantity: '10',
      bookingDate: new Date(),
      procurementDate: new Date('2026-12-12T00:00:00.000Z'),
      status: 'booked',
    });
    await booking.validate();
    assert.equal(Booking.schema.path('paymentStatus'), undefined);
    assert.equal(Booking.schema.path('status').enumValues.includes('paid'), false);

    const pending = new Payment({
      booking: new mongoose.Types.ObjectId(),
      amount: '100.50',
      status: 'pending',
      paymentMethod: 'offline',
    });
    await pending.validate();
    for (const status of PAYMENT_STATUSES) {
      assert.equal(Payment.schema.path('status').enumValues.includes(status), true);
    }
    const titled = new Payment({
      booking: new mongoose.Types.ObjectId(),
      amount: '100.50',
      status: 'Paid',
      paymentMethod: 'offline',
    });
    await assert.rejects(() => titled.validate(), (error) => error.name === 'ValidationError');
    const paid = new Payment({
      booking: new mongoose.Types.ObjectId(),
      amount: '100.50',
      status: 'paid',
      paymentMethod: 'offline',
    });
    await assert.rejects(
      () => paid.validate(),
      (error) => error.name === 'ValidationError' && Boolean(error.errors.confirmedBy),
    );
  });

  it('rejects duplicate booking codes and tokens', async () => {
    const farmer = await createUser('farmer');
    const other = await createUser('farmer');
    const first = await Booking.create({
      bookingCode: `P1${stamp}CODE`,
      token: `P1${stamp}TOK`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.paddy._id,
      slot: fx.slot._id,
      estimatedQuantity: '8.5',
      bookingDate: new Date(),
      procurementDate: new Date('2026-12-20T00:00:00.000Z'),
      status: 'booked',
    });
    ids.bookings.push(first._id);
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}CODE`,
          token: `P1${stamp}OTK`,
          farmer: other._id,
          centre: fx.centre._id,
          crop: fx.paddy._id,
          slot: fx.slot._id,
          estimatedQuantity: '4',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-21T00:00:00.000Z'),
          status: 'booked',
        }),
      isDuplicate,
    );
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}OTC`,
          token: `P1${stamp}TOK`,
          farmer: other._id,
          centre: fx.centre._id,
          crop: fx.paddy._id,
          slot: fx.slot._id,
          estimatedQuantity: '4',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-21T00:00:00.000Z'),
          status: 'booked',
        }),
      isDuplicate,
    );
  });

  it('blocks a second active booking for the same farmer, crop, and date', async () => {
    const farmer = await createUser('farmer');
    const other = await createUser('farmer');
    const procurementDate = new Date('2026-12-11T08:30:00.000Z');
    const first = await Booking.create({
      bookingCode: `P1${stamp}ACT1`,
      token: `P1${stamp}AC1`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      slot: fx.slot._id,
      estimatedQuantity: '12',
      bookingDate: new Date(),
      procurementDate,
      status: 'booked',
    });
    ids.bookings.push(first._id);
    assert.equal(first.procurementDate.toISOString(), '2026-12-11T00:00:00.000Z');

    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}ACT2`,
          token: `P1${stamp}AC2`,
          farmer: farmer._id,
          centre: fx.centre._id,
          crop: fx.wheat._id,
          slot: fx.slot._id,
          estimatedQuantity: '5',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-11T00:00:00.000Z'),
          status: 'in_queue',
        }),
      isDuplicate,
    );

    const otherCrop = await Booking.create({
      bookingCode: `P1${stamp}ACT3`,
      token: `P1${stamp}AC3`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.paddy._id,
      slot: fx.slot._id,
      estimatedQuantity: '6',
      bookingDate: new Date(),
      procurementDate,
      status: 'booked',
    });
    ids.bookings.push(otherCrop._id);

    const otherFarmer = await Booking.create({
      bookingCode: `P1${stamp}ACT4`,
      token: `P1${stamp}AC4`,
      farmer: other._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      slot: fx.slot._id,
      estimatedQuantity: '6',
      bookingDate: new Date(),
      procurementDate,
      status: 'booked',
    });
    ids.bookings.push(otherFarmer._id);

    first.status = 'cancelled';
    first.cancellation = { cancelledAt: new Date(), reason: 'Farmer requested' };
    await first.save();

    const replacement = await Booking.create({
      bookingCode: `P1${stamp}ACT5`,
      token: `P1${stamp}AC5`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      slot: fx.slot._id,
      estimatedQuantity: '7',
      bookingDate: new Date(),
      procurementDate,
      status: 'booked',
    });
    ids.bookings.push(replacement._id);

    first.set('paymentStatus', 'paid');
    await first.save();
    const stored = await Booking.findById(first._id).lean();
    assert.equal(Object.hasOwn(stored, 'paymentStatus'), false);
    assert.equal(stored.status, 'cancelled');
  });

  it('rejects zero or negative procurement quantities and calculates net and payable amounts', async () => {
    const farmer = await createUser('farmer');
    const operator = await createUser('operator');
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}QTY`,
          token: `P1${stamp}QTY`,
          farmer: farmer._id,
          centre: fx.centre._id,
          crop: fx.wheat._id,
          slot: fx.slot._id,
          estimatedQuantity: '0',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-22T00:00:00.000Z'),
          status: 'booked',
        }),
      (error) => error.name === 'ValidationError',
    );
    await assert.rejects(
      () =>
        Booking.create({
          bookingCode: `P1${stamp}NEG`,
          token: `P1${stamp}NEG`,
          farmer: farmer._id,
          centre: fx.centre._id,
          crop: fx.wheat._id,
          slot: fx.slot._id,
          estimatedQuantity: '-2',
          bookingDate: new Date(),
          procurementDate: new Date('2026-12-22T00:00:00.000Z'),
          status: 'booked',
        }),
      (error) => error.name === 'ValidationError',
    );

    const booking = await Booking.create({
      bookingCode: `P1${stamp}WGT`,
      token: `P1${stamp}WGT`,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      slot: fx.slot._id,
      estimatedQuantity: '15.2500',
      bookingDate: new Date(),
      procurementDate: new Date('2026-12-22T00:00:00.000Z'),
      status: 'weighing',
    });
    ids.bookings.push(booking._id);

    await assert.rejects(
      () =>
        WeighmentRecord.create({
          booking: booking._id,
          grossWeight: 10.5,
          tareWeight: '0.25',
          netWeight: '1',
          operator: operator._id,
        }),
      (error) => error.name === 'ValidationError' || error.name === 'CastError' || /decimal string/.test(error.message),
    );

    const weighment = await WeighmentRecord.create({
      booking: booking._id,
      grossWeight: '10.5',
      tareWeight: '0.25',
      netWeight: '1',
      operator: operator._id,
    });
    ids.weighments.push(weighment._id);
    assert.equal(compareDecimal(weighment.netWeight, '10.25'), 0);
    assert.equal(weighment.unit, 'quintal');

    const receipt = await ProcurementReceipt.create({
      receiptNumber: `P1${stamp}RCT`,
      booking: booking._id,
      farmer: farmer._id,
      centre: fx.centre._id,
      crop: fx.wheat._id,
      acceptedQuantity: '12.5',
      procurementRate: '2300.5',
      rateSource: 'approved procurement rate',
      payableAmount: '1',
    });
    ids.receipts.push(receipt._id);
    assert.equal(compareDecimal(receipt.payableAmount, '28756.25'), 0);
    assert.equal(ProcurementReceipt.schema.path('qualityDeduction'), undefined);
    assert.equal(ProcurementReceipt.schema.path('moisturePercentage'), undefined);
  });

  it('stores masked bank details and does not define Aadhaar or full account fields', async () => {
    const farmer = await createUser('farmer');
    assert.equal(FarmerProfile.schema.path('aadhaarNumber'), undefined);
    assert.equal(FarmerProfile.schema.path('personal.aadhaar'), undefined);
    assert.equal(FarmerProfile.schema.path('bank.accountNumber'), undefined);
    await assert.rejects(
      () =>
        FarmerProfile.create({
          user: farmer._id,
          bank: { maskedAccountNumber: '123456789012', ifsc: 'SBIN0001234' },
        }),
      (error) => error.name === 'ValidationError',
    );
    const profile = await FarmerProfile.create({
      user: farmer._id,
      personal: { fatherOrSpouseName: 'Test Parent' },
      address: { village: 'Testpur', district: 'Lucknow', state: 'Uttar Pradesh', pinCode: '226001' },
      bank: {
        accountHolderName: 'phase1-test farmer',
        bankName: 'State Bank',
        ifsc: 'sbin0001234',
        maskedAccountNumber: '******9012',
      },
      completionStatus: 'partial',
    });
    ids.profiles.push(profile._id);
    assert.equal(profile.bank.ifsc, 'SBIN0001234');
    assert.equal(profile.bank.maskedAccountNumber, '******9012');
  });

  it('initializes default system configuration once and does not overwrite it', async () => {
    const keys = SYSTEM_CONFIG_DEFAULTS.map((item) => item.key);
    await ensureSystemConfig();
    const docs = await SystemConfig.find({ key: { $in: keys } }).lean();
    assert.equal(docs.length, keys.length);
    const byKey = new Map(docs.map((doc) => [doc.key, doc.value]));
    assert.equal(byKey.get('cancellation_window_hours'), 12);
    assert.equal(byKey.get('jurisdiction'), 'Uttar Pradesh');
    assert.equal(byKey.get('token_prefix'), '');
    assert.equal(byKey.get('default_slot_duration_minutes'), 60);
    assert.equal(byKey.get('max_active_bookings_per_farmer_per_crop_per_day'), 1);
    assert.equal(byKey.get('quality_deduction_enabled'), false);
    assert.equal(byKey.get('default_language'), 'en');
    assert.deepEqual(byKey.get('supported_languages'), ['en', 'hi']);
    assert.equal(byKey.get('default_centre_timezone'), env.defaultTimezone);
    assert.equal(byKey.get('walk_in_bookings_enabled'), false);

    const beforeCount = await SystemConfig.countDocuments({ key: { $in: keys } });
    await ensureSystemConfig();
    const afterCount = await SystemConfig.countDocuments({ key: { $in: keys } });
    assert.equal(afterCount, beforeCount);

    await SystemConfig.updateOne({ key: 'cancellation_window_hours' }, { $set: { value: 99 } });
    try {
      await ensureSystemConfig();
      const changed = await SystemConfig.findOne({ key: 'cancellation_window_hours' }).lean();
      assert.equal(changed.value, 99);
    } finally {
      await SystemConfig.updateOne({ key: 'cancellation_window_hours' }, { $set: { value: 12 } });
    }
  });

  it('allocates a unique token sequence for each centre and date', async () => {
    const centre = await createCentre('C');
    const procurementDate = new Date('2026-12-18T18:00:00.000Z');
    const dateKey = formatDateKey(procurementDate);
    const first = await TokenSequence.create({
      _id: tokenSequenceId(centre.centreCode, dateKey),
      centre: centre._id,
      centreCode: centre.centreCode,
      procurementDate,
      procurementDateKey: dateKey,
      seq: 1,
    });
    await assert.rejects(
      () =>
        TokenSequence.create({
          _id: `manual-${centre.centreCode}-${dateKey}`,
          centre: centre._id,
          centreCode: centre.centreCode,
          procurementDate,
          procurementDateKey: dateKey,
          seq: 2,
        }),
      isDuplicate,
    );
    await TokenSequence.deleteOne({ _id: first._id });

    const allocated = await Promise.all(
      Array.from({ length: 20 }, () =>
        allocateTokenSequence({
          centreId: centre._id,
          centreCode: centre.centreCode,
          procurementDate,
        }),
      ),
    );
    const sequences = allocated.map((doc) => doc.seq).sort((left, right) => left - right);
    assert.deepEqual(sequences, Array.from({ length: 20 }, (_, index) => index + 1));
    const stored = await TokenSequence.find({ centre: centre._id, procurementDateKey: dateKey });
    assert.equal(stored.length, 1);
    assert.equal(stored[0]._id, tokenSequenceId(centre.centreCode, dateKey));

    const otherDay = await allocateTokenSequence({
      centreId: centre._id,
      centreCode: centre.centreCode,
      procurementDate: new Date('2026-12-19T00:00:00.000Z'),
    });
    assert.equal(otherDay.seq, 1);

    const rollbackCentre = await createCentre('D');
    const session = await mongoose.startSession();
    try {
      await assert.rejects(
        () =>
          session.withTransaction(async () => {
            await allocateTokenSequence({
              centreId: rollbackCentre._id,
              centreCode: rollbackCentre.centreCode,
              procurementDate,
              session,
            });
            throw new Error('rollback-test');
          }),
        /rollback-test/,
      );
    } finally {
      await session.endSession();
    }
    const rolledBack = await TokenSequence.findOne({ centre: rollbackCentre._id });
    assert.equal(rolledBack, null);
  });

  it('creates the expected MongoDB indexes', async () => {
    const expected = {
      users: ['uniq_users_phone', 'uniq_users_email', 'users_role_active'],
      farmer_profiles: ['uniq_farmer_profiles_user', 'farmer_profiles_district'],
      procurement_centres: ['uniq_centres_code', 'centres_district_state', 'centres_location'],
      operator_assignments: ['uniq_operator_centre', 'uniq_operator_primary_active', 'operator_assignments_centre'],
      crops: ['uniq_crops_code', 'crops_active_category'],
      procurement_seasons: ['seasons_active_window', 'seasons_jurisdiction'],
      crop_rates: ['crop_rates_lookup'],
      procurement_slots: ['uniq_slots_centre_crop_season_date_start', 'slots_centre_date'],
      bookings: [
        'uniq_bookings_code',
        'uniq_bookings_token',
        'uniq_active_farmer_crop_date',
        'bookings_centre_date_status',
        'bookings_farmer_status',
        'bookings_slot',
      ],
      booking_status_history: ['status_history_booking'],
      weighment_records: ['weighments_booking'],
      quality_assessments: ['quality_booking'],
      procurement_receipts: ['uniq_receipts_number', 'uniq_receipts_booking', 'receipts_farmer'],
      payments: ['uniq_payments_booking', 'payments_status', 'payments_transaction_reference'],
      notifications: ['notifications_user_inbox'],
      complaints: ['uniq_complaints_ticket', 'complaints_farmer_status', 'complaints_booking'],
      audit_logs: ['audit_entity', 'audit_actor'],
      system_config: ['uniq_system_config_key'],
      refresh_tokens: ['uniq_refresh_token_hash', 'refresh_tokens_user'],
      sequences: ['uniq_token_sequence_centre_date'],
    };

    for (const [collectionName, names] of Object.entries(expected)) {
      const indexes = await mongoose.connection.db.collection(collectionName).indexes();
      const found = new Map(indexes.map((index) => [index.name, index]));
      for (const name of names) {
        assert.ok(found.has(name), `${collectionName} is missing index ${name}`);
      }
    }

    const bookings = await mongoose.connection.db.collection('bookings').indexes();
    const active = bookings.find((index) => index.name === 'uniq_active_farmer_crop_date');
    assert.equal(active.unique, true);
    assert.deepEqual([...active.partialFilterExpression.status.$in].sort(), [...ACTIVE_BOOKING_STATUSES].sort());

    const phone = (await mongoose.connection.db.collection('users').indexes()).find((index) => index.name === 'uniq_users_phone');
    assert.equal(phone.unique, true);
    const centre = (await mongoose.connection.db.collection('procurement_centres').indexes()).find(
      (index) => index.name === 'uniq_centres_code',
    );
    assert.equal(centre.unique, true);
    const sequence = (await mongoose.connection.db.collection('sequences').indexes()).find(
      (index) => index.name === 'uniq_token_sequence_centre_date',
    );
    assert.equal(sequence.unique, true);
    const location = (await mongoose.connection.db.collection('procurement_centres').indexes()).find(
      (index) => index.name === 'centres_location',
    );
    assert.equal(location.key.location, '2dsphere');
  });
});
