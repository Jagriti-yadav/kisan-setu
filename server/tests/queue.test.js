import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Crop } from '../models/Crop.js';
import { OperatorAssignment } from '../models/OperatorAssignment.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';
import { User } from '../models/User.js';
import { todayForCentre } from '../services/queue.js';

const created = { users: [], centres: [], crops: [], seasons: [], slots: [], bookings: [] };
const stamp = Date.now().toString(36).toUpperCase();
let server;
let baseUrl;
let admin;
let operator;
let operatorToken;
let adminToken;
let farmerTokens;
let centreOne;
let centreTwo;
let slotOne;
let slotTwo;
let processingBooking;
let firstWaitingBooking;
let secondWaitingBooking;
let otherCentreBooking;
let cancelledBooking;
let rejectedBooking;

async function createUser(role, index) {
  const user = await User.create({
    name: `Queue Test ${role} ${index}`,
    phone: `9${String(Date.now() + index).slice(-9)}`,
    passwordHash: 'queue-test-password-hash-long',
    role,
  });
  created.users.push(user._id);
  return user;
}

async function createCentre(suffix) {
  const centre = await ProcurementCentre.create({
    centreCode: `${suffix}${stamp}`.slice(0, 12),
    name: `Queue Test Centre ${suffix}`,
    nameHi: `कतार परीक्षण केंद्र ${suffix}`,
    address: { line1: 'Queue Test Road', village: 'Test Village', pinCode: '226001' },
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    location: { type: 'Point', coordinates: [80.9462, 26.8467] },
    operatingHours: { start: '09:00', end: '17:00' },
    isActive: true,
  });
  created.centres.push(centre._id);
  return centre;
}

async function createBooking({ farmer, centre, slot, date, index, status, bookingMinutesAgo = index }) {
  const booking = await Booking.create({
    bookingCode: `Q-${stamp}-${index}`,
    token: `KSN-Q-${stamp}-${index}`,
    farmer: farmer._id,
    centre: centre._id,
    crop: slot.crop,
    slot: slot._id,
    estimatedQuantity: '5',
    bookingDate: new Date(Date.now() - bookingMinutesAgo * 60000),
    procurementDate: new Date(`${date}T00:00:00.000Z`),
    status,
    ...(status === 'cancelled'
      ? { cancellation: { cancelledAt: new Date(), cancelledBy: admin._id } }
      : {}),
  });
  created.bookings.push(booking._id);
  return booking;
}

async function addHistory(booking, newStatus, changedAt, previousStatus) {
  return BookingStatusHistory.create({
    booking: booking._id,
    previousStatus,
    newStatus,
    actor: admin._id,
    changedAt,
  });
}

function request(path, { method = 'GET', body, token } = {}) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (response) => ({ status: response.status, data: await response.json() }));
}

describe('queue API', { concurrency: 1, timeout: 90000 }, () => {
  before(async () => {
    env.jwtSecret = 'queue-api-test-secret-used-only-in-tests';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    env.queueDefaultProcessingMinutes = 30;
    await connectDatabase();

    admin = await createUser('super_admin', 1);
    operator = await createUser('operator', 2);
    const farmers = [];
    for (let index = 3; index <= 13; index += 1) {
      farmers.push(await createUser('farmer', index));
    }
    farmerTokens = farmers.map((farmer) => createAuthToken(farmer));
    operatorToken = createAuthToken(operator);
    adminToken = createAuthToken(admin);

    centreOne = await createCentre('A');
    centreTwo = await createCentre('B');
    const crop = await Crop.create({
      cropCode: `Q${stamp}`.slice(0, 12),
      name: 'Queue Test Wheat',
      nameHi: 'कतार परीक्षण गेहूं',
      category: 'Cereal',
    });
    created.crops.push(crop._id);
    const today = todayForCentre(centreOne);
    const season = await ProcurementSeason.create({
      name: `Queue Test Season ${stamp}`,
      startDate: new Date('2020-01-01T00:00:00.000Z'),
      endDate: new Date('2035-12-31T00:00:00.000Z'),
    });
    created.seasons.push(season._id);
    slotOne = await ProcurementSlot.create({
      centre: centreOne._id,
      crop: crop._id,
      season: season._id,
      date: new Date(`${today}T00:00:00.000Z`),
      startTime: '10:00',
      endTime: '11:00',
      capacity: 20,
      bookedCount: 7,
    });
    slotTwo = await ProcurementSlot.create({
      centre: centreTwo._id,
      crop: crop._id,
      season: season._id,
      date: new Date(`${today}T00:00:00.000Z`),
      startTime: '10:00',
      endTime: '11:00',
      capacity: 20,
      bookedCount: 1,
    });
    created.slots.push(slotOne._id, slotTwo._id);
    await OperatorAssignment.create({ operator: operator._id, centre: centreOne._id, status: 'active' });

    processingBooking = await createBooking({
      farmer: farmers[0], centre: centreOne, slot: slotOne, date: today, index: 1, status: 'called', bookingMinutesAgo: 60,
    });
    firstWaitingBooking = await createBooking({
      farmer: farmers[1], centre: centreOne, slot: slotOne, date: today, index: 2, status: 'in_queue', bookingMinutesAgo: 50,
    });
    secondWaitingBooking = await createBooking({
      farmer: farmers[2], centre: centreOne, slot: slotOne, date: today, index: 3, status: 'in_queue', bookingMinutesAgo: 40,
    });
    await createBooking({
      farmer: farmers[3], centre: centreOne, slot: slotOne, date: today, index: 4, status: 'procured',
    });
    cancelledBooking = await createBooking({
      farmer: farmers[4], centre: centreOne, slot: slotOne, date: today, index: 5, status: 'cancelled',
    });
    rejectedBooking = await createBooking({
      farmer: farmers[5], centre: centreOne, slot: slotOne, date: today, index: 6, status: 'rejected',
    });
    await createBooking({
      farmer: farmers[6], centre: centreOne, slot: slotOne, date: today, index: 7, status: 'booked',
    });
    otherCentreBooking = await createBooking({
      farmer: farmers[7], centre: centreTwo, slot: slotTwo, date: today, index: 8, status: 'in_queue',
    });

    const processingStarted = new Date(Date.now() - 5 * 60000);
    await addHistory(processingBooking, 'called', processingStarted);
    await addHistory(firstWaitingBooking, 'in_queue', new Date(Date.now() - 50 * 60000));
    await addHistory(secondWaitingBooking, 'in_queue', new Date(Date.now() - 40 * 60000));

    for (let index = 0; index < 3; index += 1) {
      const historicalDate = new Date(`${today}T00:00:00.000Z`);
      historicalDate.setUTCDate(historicalDate.getUTCDate() - index - 2);
      const date = historicalDate.toISOString().slice(0, 10);
      const completed = await createBooking({
        farmer: farmers[index + 8],
        centre: centreOne,
        slot: slotOne,
        date,
        index: index + 9,
        status: 'procured',
      });
      const start = new Date(Date.now() - (index + 2) * 86400000);
      await addHistory(completed, 'called', start);
      await addHistory(completed, 'procured', new Date(start.getTime() + 20 * 60000), 'called');
    }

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
      await OperatorAssignment.deleteMany({ centre: { $in: created.centres } });
      await ProcurementSlot.deleteMany({ _id: { $in: created.slots } });
      await ProcurementCentre.deleteMany({ _id: { $in: created.centres } });
    }
    if (created.seasons.length) await ProcurementSeason.deleteMany({ _id: { $in: created.seasons } });
    if (created.crops.length) await Crop.deleteMany({ _id: { $in: created.crops } });
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    await disconnectDatabase();
  });

  it('calculates scoped queue positions, ahead counts, and historical wait estimates', async () => {
    const unauthenticated = await request(`/api/v1/bookings/${firstWaitingBooking._id}/queue-status`);
    assert.equal(unauthenticated.status, 401);

    const first = await request(`/api/v1/bookings/${firstWaitingBooking._id}/queue-status`, {
      token: farmerTokens[1],
    });
    assert.equal(first.status, 200);
    assert.equal(first.data.booking.centre.nameHi, 'कतार परीक्षण केंद्र A');
    assert.equal(first.data.booking.crop.nameHi, 'कतार परीक्षण गेहूं');
    assert.equal(first.data.queue.state, 'waiting');
    assert.equal(first.data.queue.queuePosition, 2);
    assert.equal(first.data.queue.farmersAhead, 1);
    assert.equal(first.data.queue.waitingCount, 2);
    assert.equal(first.data.queue.processingCount, 1);
    assert.equal(first.data.queue.currentProcessingToken, processingBooking.token);
    assert.equal(first.data.queue.processingTimeEstimate.source, 'historical');
    assert.equal(first.data.queue.processingTimeEstimate.minutes, 20);
    assert.ok(first.data.queue.estimatedWaitingMinutes >= 14);
    assert.ok(first.data.queue.estimatedWaitingMinutes <= 15);

    const second = await request(`/api/v1/bookings/${secondWaitingBooking._id}/queue-status`, {
      token: farmerTokens[2],
    });
    assert.equal(second.data.queue.queuePosition, 3);
    assert.equal(second.data.queue.farmersAhead, 2);
    assert.ok(Math.abs(
      second.data.queue.estimatedWaitingMinutes - first.data.queue.estimatedWaitingMinutes - 20,
    ) <= 1);
    assert.equal(JSON.stringify(first.data).includes('Queue Test farmer 5'), false);
    assert.equal((await request(`/api/v1/bookings/${firstWaitingBooking._id}/queue-status`, {
      token: adminToken,
    })).status, 200);

    const notArrived = await request(`/api/v1/bookings/${(await Booking.findOne({ status: 'booked', centre: centreOne._id }))._id}/queue-status`, {
      token: farmerTokens[6],
    });
    assert.equal(notArrived.data.queue.state, 'not_arrived');
    assert.equal(notArrived.data.queue.queuePosition, null);
    assert.match(notArrived.data.queue.message, /after the operator marks you as Arrived/);
    assert.equal(notArrived.data.queue.estimated.estimatedBookingsAhead, 3);
    assert.equal(notArrived.data.queue.estimated.estimatedServiceWindow, '11:00–11:20');
  });

  it('uses the configurable default and enforces farmer and operator centre scope', async () => {
    const defaultEstimate = await request(`/api/v1/bookings/${otherCentreBooking._id}/queue-status`, {
      token: farmerTokens[7],
    });
    assert.equal(defaultEstimate.status, 200);
    assert.equal(defaultEstimate.data.queue.estimateSource, 'default');
    assert.equal(defaultEstimate.data.queue.processingTimeEstimate.minutes, 30);

    const anotherFarmer = await request(`/api/v1/bookings/${firstWaitingBooking._id}/queue-status`, {
      token: farmerTokens[3],
    });
    assert.equal(anotherFarmer.status, 404);
    const unassignedOperator = await request(`/api/v1/bookings/${otherCentreBooking._id}/queue-status`, {
      token: operatorToken,
    });
    assert.equal(unassignedOperator.status, 404);
    assert.equal((await request(`/api/v1/bookings/${firstWaitingBooking._id}/queue-status`, {
      token: operatorToken,
    })).status, 200);

    const operatorQueue = await request('/api/v1/queue/operator', { token: operatorToken });
    assert.equal(operatorQueue.status, 200);
    assert.equal(operatorQueue.data.queues.length, 1);
    const slotQueue = operatorQueue.data.queues[0].queues[0];
    assert.equal(slotQueue.currentProcessingToken, processingBooking.token);
    assert.equal(slotQueue.waitingBookings.length, 2);
    assert.equal(slotQueue.processingBookings.length, 1);
    assert.equal(slotQueue.completedBookings.length, 1);
    assert.equal(slotQueue.confirmedNotArrivedCount, 1);
    assert.equal(slotQueue.waitingBookings[0].queuePosition, 2);
    const positions = [
      ...slotQueue.processingBookings,
      ...slotQueue.waitingBookings,
    ].map(({ queuePosition }) => queuePosition);
    assert.equal(new Set(positions).size, positions.length);
    const listedBookingIds = [
      ...slotQueue.processingBookings,
      ...slotQueue.waitingBookings,
      ...slotQueue.completedBookings,
    ].map(({ _id }) => _id);
    assert.equal(listedBookingIds.includes(String(cancelledBooking._id)), false);
    assert.equal(listedBookingIds.includes(String(rejectedBooking._id)), false);
    assert.equal((await request('/api/v1/queue/operator', { token: farmerTokens[0] })).status, 403);
  });

  it('shows centre workload to Super Admin and preserves the ordered call workflow', async () => {
    const overview = await request('/api/v1/queue/admin-overview', { token: adminToken });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.overview.waitingBookings >= 3);
    assert.ok(overview.data.overview.processingBookings >= 1);
    assert.ok(overview.data.overview.completedBookingsToday >= 1);
    const centreOverview = overview.data.overview.centres.find((item) => item.centreId === String(centreOne._id));
    assert.equal(centreOverview.waitingBookings, 2);
    assert.equal(centreOverview.processingBookings, 1);
    assert.equal(centreOverview.completedBookings, 1);
    assert.equal((await request('/api/v1/queue/admin-overview', { token: operatorToken })).status, 403);
    assert.equal((await request('/api/v1/queue/admin-overview', { token: farmerTokens[0] })).status, 403);

    const skipAhead = await request(`/api/v1/bookings/${secondWaitingBooking._id}/status`, {
      method: 'PATCH',
      token: operatorToken,
      body: { status: 'called' },
    });
    assert.equal(skipAhead.status, 409);

    const finishCurrent = await request(`/api/v1/bookings/${processingBooking._id}/status`, {
      method: 'PATCH',
      token: operatorToken,
      body: { status: 'procured' },
    });
    assert.equal(finishCurrent.status, 200);
    const callNext = await request(`/api/v1/bookings/${firstWaitingBooking._id}/status`, {
      method: 'PATCH',
      token: operatorToken,
      body: { status: 'called' },
    });
    assert.equal(callNext.status, 200);
    const secondCurrent = await request(`/api/v1/bookings/${secondWaitingBooking._id}/status`, {
      method: 'PATCH',
      token: operatorToken,
      body: { status: 'called' },
    });
    assert.equal(secondCurrent.status, 409);
  });
});
