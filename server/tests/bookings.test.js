import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { OperatorAssignment } from '../models/OperatorAssignment.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';
import { TokenSequence } from '../models/TokenSequence.js';
import { User } from '../models/User.js';

const created = { users: [], centres: [], crops: [], seasons: [], rates: [], slots: [], bookings: [] };
const stamp = Date.now().toString(36).toUpperCase();
let server;
let baseUrl;
let farmerOne;
let farmerTwo;
let farmerOneToken;
let farmerTwoToken;
let operatorToken;
let adminToken;
let centreOne;
let centreTwo;
let inactiveCentre;
let crop;
let inactiveCrop;
let season;
let inactiveSeason;
let mainSlot;
let duplicateSlot;
let nextDateSlot;
let otherCentreSlot;
let capacitySlot;
let closedSlot;
let fullSlot;
let pastSlot;
let inactiveCentreSlot;
let inactiveCropSlot;
let inactiveSeasonSlot;

function futureDate(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function dateString(date) {
  return new Date(date).toISOString().slice(0, 10);
}

async function createUser(role, index) {
  const user = await User.create({
    name: `Booking Test ${role} ${index}`,
    phone: `9${String(Date.now() + index).slice(-9)}`,
    passwordHash: 'booking-test-password-hash-long',
    role,
  });
  created.users.push(user._id);
  return user;
}

async function createCentre(suffix, isActive = true) {
  const centre = await ProcurementCentre.create({
    centreCode: `${suffix}${stamp}`.slice(0, 12),
    name: `Booking Test Centre ${suffix}`,
    nameHi: `बुकिंग परीक्षण केंद्र ${suffix}`,
    address: { line1: 'Test Road', village: 'Test Village', pinCode: '226001' },
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    location: { type: 'Point', coordinates: [80.9462, 26.8467] },
    operatingHours: { start: '09:00', end: '17:00' },
    isActive,
  });
  created.centres.push(centre._id);
  return centre;
}

async function createSlot(centre, selectedCrop, selectedSeason, date, options = {}) {
  const slot = await ProcurementSlot.create({
    centre: centre._id,
    crop: selectedCrop._id,
    season: selectedSeason._id,
    date,
    startTime: options.startTime || '10:00',
    endTime: options.endTime || '11:00',
    capacity: options.capacity || 2,
    bookedCount: options.bookedCount || 0,
    status: options.status || 'open',
  });
  created.slots.push(slot._id);
  return slot;
}

function request(path, { method = 'GET', body, token, params } = {}) {
  const url = new URL(`${baseUrl}${path}`);
  Object.entries(params || {}).forEach(([key, value]) => url.searchParams.set(key, value));
  return fetch(url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (response) => ({ status: response.status, data: await response.json() }));
}

function bookingPayload(slot, quantity = '12.5', overrides = {}) {
  return {
    centreId: String(slot.centre),
    cropId: String(slot.crop),
    seasonId: String(slot.season),
    slotId: String(slot._id),
    procurementDate: dateString(slot.date),
    estimatedQuantity: quantity,
    ...overrides,
  };
}

describe('slot booking API', { concurrency: 1, timeout: 90000 }, () => {
  before(async () => {
    env.jwtSecret = 'booking-api-test-secret-used-only-in-tests';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    await connectDatabase();

    farmerOne = await createUser('farmer', 1);
    farmerTwo = await createUser('farmer', 2);
    const operator = await createUser('operator', 3);
    const admin = await createUser('super_admin', 4);
    farmerOneToken = createAuthToken(farmerOne);
    farmerTwoToken = createAuthToken(farmerTwo);
    operatorToken = createAuthToken(operator);
    adminToken = createAuthToken(admin);

    centreOne = await createCentre('A');
    centreTwo = await createCentre('B');
    inactiveCentre = await createCentre('I', false);
    crop = await Crop.create({
      cropCode: `C${stamp}`.slice(0, 12),
      name: 'Booking Test Wheat',
      nameHi: 'बुकिंग परीक्षण गेहूं',
      category: 'Cereal',
    });
    inactiveCrop = await Crop.create({
      cropCode: `X${stamp}`.slice(0, 12),
      name: 'Inactive Booking Crop',
      category: 'Cereal',
      isActive: false,
    });
    created.crops.push(crop._id, inactiveCrop._id);

    const now = new Date();
    season = await ProcurementSeason.create({
      name: `Booking Test Season ${stamp}`,
      startDate: new Date(now.getTime() - 30 * 86400000),
      endDate: new Date(now.getTime() + 60 * 86400000),
    });
    inactiveSeason = await ProcurementSeason.create({
      name: `Inactive Booking Season ${stamp}`,
      startDate: new Date(now.getTime() - 30 * 86400000),
      endDate: new Date(now.getTime() + 60 * 86400000),
      isActive: false,
    });
    created.seasons.push(season._id, inactiveSeason._id);

    const adminUser = admin;
    const rate = await CropRate.create({
      crop: crop._id,
      season: season._id,
      msp: '2500',
      procurementRate: '2450',
      effectiveFrom: new Date(now.getTime() - 30 * 86400000),
      effectiveTo: new Date(now.getTime() + 60 * 86400000),
      officialSource: 'Booking integration test source',
      approval: { status: 'approved', approvedBy: adminUser._id, approvedAt: now },
      isActive: true,
    });
    created.rates.push(rate._id);

    mainSlot = await createSlot(centreOne, crop, season, futureDate(3), { capacity: 3 });
    duplicateSlot = await createSlot(centreOne, crop, season, futureDate(3), {
      capacity: 2,
      startTime: '11:00',
      endTime: '12:00',
    });
    nextDateSlot = await createSlot(centreOne, crop, season, futureDate(4), {
      startTime: '09:00',
      endTime: '10:00',
    });
    otherCentreSlot = await createSlot(centreTwo, crop, season, futureDate(4), { capacity: 2 });
    capacitySlot = await createSlot(centreOne, crop, season, futureDate(5), { capacity: 1 });
    closedSlot = await createSlot(centreOne, crop, season, futureDate(6), { status: 'closed' });
    fullSlot = await createSlot(centreOne, crop, season, futureDate(7), {
      capacity: 1,
      bookedCount: 1,
      status: 'full',
    });
    pastSlot = await createSlot(centreOne, crop, season, futureDate(-2));
    inactiveCentreSlot = await createSlot(inactiveCentre, crop, season, futureDate(7));
    inactiveCropSlot = await createSlot(centreOne, inactiveCrop, season, futureDate(8));
    inactiveSeasonSlot = await createSlot(centreOne, crop, inactiveSeason, futureDate(9));
    await OperatorAssignment.create({ operator: operator._id, centre: centreOne._id, status: 'active' });

    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }, { timeout: 90000 });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
    if (created.bookings.length) {
      await BookingStatusHistory.deleteMany({ booking: { $in: created.bookings } });
      await Booking.deleteMany({ _id: { $in: created.bookings } });
    }
    if (created.centres.length) {
      await TokenSequence.deleteMany({ centre: { $in: created.centres } });
      await OperatorAssignment.deleteMany({ centre: { $in: created.centres } });
    }
    if (created.slots.length) await ProcurementSlot.deleteMany({ _id: { $in: created.slots } });
    if (created.rates.length) await CropRate.deleteMany({ _id: { $in: created.rates } });
    if (created.seasons.length) await ProcurementSeason.deleteMany({ _id: { $in: created.seasons } });
    if (created.centres.length) await ProcurementCentre.deleteMany({ _id: { $in: created.centres } });
    if (created.crops.length) await Crop.deleteMany({ _id: { $in: created.crops } });
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    await disconnectDatabase();
  });

  it('summarizes available and full slots for an active centre, crop, season and rate', async () => {
    assert.equal((await request('/api/v1/bookings/available-slots')).status, 401);
    assert.equal((await request('/api/v1/bookings/mine')).status, 401);
    const response = await request('/api/v1/bookings/available-slots', {
      token: farmerOneToken,
      params: {
        centreId: String(centreOne._id),
        cropId: String(crop._id),
        seasonId: String(season._id),
      },
    });
    assert.equal(response.status, 200);
    assert.ok(response.data.slots.some((slot) => String(slot._id) === String(mainSlot._id)));
    assert.ok(!response.data.slots.some((slot) => String(slot._id) === String(closedSlot._id)));
    const listedFullSlot = response.data.slots.find((slot) => String(slot._id) === String(fullSlot._id));
    assert.equal(listedFullSlot.availability, 'full');
    assert.equal(listedFullSlot.canBook, false);
    assert.ok(!response.data.slots.some((slot) => String(slot._id) === String(pastSlot._id)));
    assert.equal(response.data.slots[0].remainingCapacity, 3);
    const mainDateAvailability = response.data.dates.find(
      (day) => dateString(day.date) === dateString(mainSlot.date),
    );
    assert.deepEqual({
      totalSlots: mainDateAvailability.totalSlots,
      availableSlots: mainDateAvailability.availableSlots,
      fullyBookedSlots: mainDateAvailability.fullyBookedSlots,
      remainingCapacity: mainDateAvailability.remainingCapacity,
      overallAvailability: mainDateAvailability.overallAvailability,
    }, {
      totalSlots: 2,
      availableSlots: 2,
      fullyBookedSlots: 0,
      remainingCapacity: 5,
      overallAvailability: 'available',
    });
    const fullDateAvailability = response.data.dates.find(
      (day) => dateString(day.date) === dateString(fullSlot.date),
    );
    assert.equal(fullDateAvailability.fullyBookedSlots, 1);
    assert.equal(fullDateAvailability.remainingCapacity, 0);
    assert.equal(fullDateAvailability.overallAvailability, 'full');
    const availableDateKeys = new Set(response.data.slots.map((slot) => dateString(slot.date)));
    assert.ok(availableDateKeys.size >= 2, 'multiple future dates should be returned');
    const sameDateTimes = response.data.slots
      .filter((slot) => dateString(slot.date) === dateString(mainSlot.date))
      .map((slot) => slot.startTime);
    assert.ok(sameDateTimes.includes('10:00'));
    assert.ok(sameDateTimes.includes('11:00'));
    const selectedDateResponse = await request('/api/v1/bookings/available-slots', {
      token: farmerOneToken,
      params: {
        centreId: String(centreOne._id),
        cropId: String(crop._id),
        seasonId: String(season._id),
        date: dateString(nextDateSlot.date),
      },
    });
    assert.deepEqual(selectedDateResponse.data.slots.map((slot) => dateString(slot.date)), [
      dateString(nextDateSlot.date),
    ]);
  });

  it('rejects invalid quantities, past dates, inactive references and unavailable slots', async () => {
    const invalidQuantity = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(mainSlot, '0'),
    });
    assert.equal(invalidQuantity.status, 400);
    const nonNumericQuantity = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(mainSlot, 'many'),
    });
    assert.equal(nonNumericQuantity.status, 400);

    const pastDate = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(pastSlot),
    });
    assert.equal(pastDate.status, 400, JSON.stringify(pastDate.data));

    const inactiveCentre = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(inactiveCentreSlot),
    });
    assert.equal(inactiveCentre.status, 400, JSON.stringify(inactiveCentre.data));

    const unavailable = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(closedSlot),
    });
    assert.equal(unavailable.status, 409);

    const inactiveCropBooking = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(inactiveCropSlot),
    });
    assert.equal(inactiveCropBooking.status, 400);

    const inactiveSeasonBooking = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(inactiveSeasonSlot),
    });
    assert.equal(inactiveSeasonBooking.status, 400);
  });

  it('creates bookings with backend-generated unique tokens and prevents duplicate farmer bookings', async () => {
    const first = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(mainSlot, '12.5', { token: 'FRONTEND-TOKEN', procurementRate: '1' }),
    });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    assert.match(first.data.booking.token, /^KSN-/);
    assert.notEqual(first.data.booking.token, 'FRONTEND-TOKEN');
    assert.equal(first.data.booking.status, 'booked');
    assert.equal(first.data.booking.centre.nameHi, 'बुकिंग परीक्षण केंद्र A');
    assert.equal(first.data.booking.crop.nameHi, 'बुकिंग परीक्षण गेहूं');
    assert.equal(first.data.booking.slot.season.name, season.name);
    created.bookings.push(first.data.booking._id);

    const second = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerTwoToken,
      body: bookingPayload(mainSlot, '8'),
    });
    assert.equal(second.status, 201);
    assert.notEqual(second.data.booking.token, first.data.booking.token);
    created.bookings.push(second.data.booking._id);

    const firstEstimate = await request(`/api/v1/bookings/${first.data.booking._id}/queue-status`, {
      token: farmerOneToken,
    });
    const secondEstimate = await request(`/api/v1/bookings/${second.data.booking._id}/queue-status`, {
      token: farmerTwoToken,
    });
    assert.equal(firstEstimate.data.queue.state, 'not_arrived');
    assert.equal(firstEstimate.data.queue.queuePosition, null);
    assert.equal(firstEstimate.data.queue.estimated.estimatedBookingsAhead, 0);
    assert.equal(firstEstimate.data.queue.estimated.estimatedServiceWindow, '10:00–10:30');
    assert.equal(secondEstimate.data.queue.estimated.estimatedBookingsAhead, 1);
    assert.equal(secondEstimate.data.queue.estimated.estimatedServiceWindow, '10:30–11:00');
    const farmerBookings = await request('/api/v1/bookings/mine', { token: farmerOneToken });
    assert.equal(farmerBookings.data.bookings[0].estimatedQueue.estimatedBookingsAhead, 0);
    const refreshedAvailability = await request('/api/v1/bookings/available-slots', {
      token: farmerOneToken,
      params: {
        centreId: String(centreOne._id),
        cropId: String(crop._id),
        seasonId: String(season._id),
      },
    });
    const refreshedMainSlot = refreshedAvailability.data.slots.find(
      (slot) => String(slot._id) === String(mainSlot._id),
    );
    assert.equal(refreshedMainSlot.remainingCapacity, 1);

    const duplicate = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerOneToken,
      body: bookingPayload(duplicateSlot),
    });
    assert.equal(duplicate.status, 409);
    assert.match(duplicate.data.message, /existing booking for this crop and procurement date/i);
    const storedSlot = await ProcurementSlot.findById(mainSlot._id);
    assert.equal(storedSlot.bookedCount, 2);
    const unmodifiedDuplicateSlot = await ProcurementSlot.findById(duplicateSlot._id);
    assert.equal(unmodifiedDuplicateSlot.bookedCount, 0, 'failed duplicate booking must release its reserved capacity');
  });

  it('serializes concurrent last-slot bookings and never exceeds capacity', async () => {
    const attempts = await Promise.all([
      request('/api/v1/bookings', {
        method: 'POST',
        token: farmerOneToken,
        body: bookingPayload(capacitySlot),
      }),
      request('/api/v1/bookings', {
        method: 'POST',
        token: farmerTwoToken,
        body: bookingPayload(capacitySlot),
      }),
    ]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
    const successful = attempts.find(({ status }) => status === 201);
    created.bookings.push(successful.data.booking._id);
    const storedSlot = await ProcurementSlot.findById(capacitySlot._id);
    assert.equal(storedSlot.bookedCount, 1);
    assert.equal(storedSlot.status, 'full');
  });

  it('scopes farmer, operator and admin access and records validated status changes', async () => {
    const otherCentreBooking = await request('/api/v1/bookings', {
      method: 'POST',
      token: farmerTwoToken,
      body: bookingPayload(otherCentreSlot),
    });
    assert.equal(otherCentreBooking.status, 201);
    created.bookings.push(otherCentreBooking.data.booking._id);

    const firstBooking = await Booking.findById(created.bookings[0]);
    const otherBookingId = otherCentreBooking.data.booking._id;
    const mine = await request('/api/v1/bookings/mine', { token: farmerOneToken });
    assert.equal(mine.status, 200);
    assert.ok(mine.data.bookings.every((booking) => String(booking.farmer._id) === String(farmerOne._id)));
    const ownDetails = await request(`/api/v1/bookings/${firstBooking._id}`, { token: farmerOneToken });
    assert.equal(ownDetails.status, 200);
    assert.equal(String(ownDetails.data.booking._id), String(firstBooking._id));
    const ownJourney = await request(`/api/v1/procurement/journey/${firstBooking._id}`, { token: farmerOneToken });
    assert.equal(ownJourney.status, 200, JSON.stringify(ownJourney.data));
    assert.equal(String(ownJourney.data.booking._id), String(firstBooking._id));
    assert.equal((await request(`/api/v1/bookings/${otherBookingId}`, { token: farmerOneToken })).status, 404);
    assert.equal((await request(`/api/v1/procurement/journey/${otherBookingId}`, { token: farmerOneToken })).status, 404);
    assert.equal((await request('/api/v1/bookings/not-an-object-id', { token: farmerOneToken })).status, 400);
    assert.equal((await request('/api/v1/bookings', { token: farmerOneToken })).status, 403);

    const adminList = await request('/api/v1/bookings', { token: adminToken });
    assert.equal(adminList.status, 200);
    assert.ok(adminList.data.bookings.some((booking) => booking.token === otherCentreBooking.data.booking.token));
    const tokenSearch = await request('/api/v1/bookings', {
      token: adminToken,
      params: { search: otherCentreBooking.data.booking.token },
    });
    assert.equal(tokenSearch.data.bookings.length, 1);
    const farmerSearch = await request('/api/v1/bookings', {
      token: adminToken,
      params: { search: farmerTwo.name },
    });
    assert.ok(farmerSearch.data.bookings.some((booking) => booking._id === otherCentreBooking.data.booking._id));
    const centreSearch = await request('/api/v1/bookings', {
      token: adminToken,
      params: { search: centreTwo.name },
    });
    assert.deepEqual(centreSearch.data.bookings.map((booking) => booking._id), [otherCentreBooking.data.booking._id]);
    const filtered = await request('/api/v1/bookings', {
      token: adminToken,
      params: { date: dateString(otherCentreSlot.date), status: 'booked' },
    });
    assert.ok(filtered.data.bookings.some((booking) => booking._id === otherCentreBooking.data.booking._id));

    const operatorList = await request('/api/v1/bookings', { token: operatorToken });
    assert.equal(operatorList.status, 200);
    assert.ok(operatorList.data.bookings.every((booking) => String(booking.centre._id) === String(centreOne._id)));
    const futureConfirmedBooking = operatorList.data.bookings.find(
      (booking) => String(booking._id) === String(created.bookings[1]),
    );
    assert.ok(futureConfirmedBooking, 'upcoming confirmed bookings at an assigned centre should be listed');
    assert.equal(futureConfirmedBooking.status, 'booked');
    assert.equal(dateString(futureConfirmedBooking.procurementDate), dateString(mainSlot.date));
    const filteredUpcoming = await request('/api/v1/bookings', {
      token: operatorToken,
      params: { date: dateString(mainSlot.date), status: 'booked' },
    });
    const expectedUpcomingIds = [firstBooking._id, created.bookings[1]].map(String).sort();
    assert.deepEqual(
      filteredUpcoming.data.bookings.map((booking) => String(booking._id)).sort(),
      expectedUpcomingIds,
      'date and status filters should combine without excluding upcoming confirmed bookings',
    );
    const invalidStatus = await request('/api/v1/bookings', {
      token: operatorToken,
      params: { status: 'unknown' },
    });
    assert.equal(invalidStatus.status, 400);
    const operatorQueue = await request('/api/v1/queue/operator', { token: operatorToken });
    assert.equal(operatorQueue.status, 200);
    const todayQueueTokens = operatorQueue.data.queues
      .flatMap((centreQueues) => centreQueues.queues)
      .flatMap((queue) => [
        ...queue.waitingBookings,
        ...queue.processingBookings,
        ...queue.completedBookings,
      ])
      .map((booking) => booking.token);
    assert.ok(!todayQueueTokens.includes(futureConfirmedBooking.token), 'future bookings must not appear in today’s queue');
    assert.equal((await request(`/api/v1/bookings/${otherBookingId}`, { token: operatorToken })).status, 404);
    assert.equal((await request(`/api/v1/bookings/${otherBookingId}/status`, {
      method: 'PATCH',
      token: operatorToken,
      body: { status: 'in_queue' },
    })).status, 404);

    const deniedStatus = await request(`/api/v1/bookings/${firstBooking._id}/status`, {
      method: 'PATCH',
      token: farmerOneToken,
      body: { status: 'in_queue' },
    });
    assert.equal(deniedStatus.status, 403);

    const invalidTransition = await request(`/api/v1/bookings/${otherBookingId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'procured' },
    });
    assert.equal(invalidTransition.status, 409);

    for (const status of ['in_queue', 'called', 'procured']) {
      const updated = await request(`/api/v1/bookings/${firstBooking._id}/status`, {
        method: 'PATCH',
        token: operatorToken,
        body: { status },
      });
      assert.equal(updated.status, 200);
    }
    const details = await request(`/api/v1/bookings/${firstBooking._id}`, { token: adminToken });
    assert.equal(details.data.booking.status, 'procured');
    assert.equal(details.data.history.length, 4);

    const cancelled = await request(`/api/v1/bookings/${otherBookingId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'cancelled' },
    });
    assert.equal(cancelled.status, 200);
    const releasedSlot = await ProcurementSlot.findById(otherCentreSlot._id);
    assert.equal(releasedSlot.bookedCount, 0);
    assert.equal(releasedSlot.status, 'open');
  });
});
