import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Booking } from '../models/Booking.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { FarmerProfile } from '../models/FarmerProfile.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';
import { User } from '../models/User.js';
import {
  calculateDistanceKm,
  centreSupportsCrop,
  filterEligibleCentres,
  isApprovedRateCurrentlyValid,
  rankRecommendations,
  slotHasCapacity,
} from '../services/recommendations.js';

const created = {
  users: [],
  profiles: [],
  centres: [],
  crops: [],
  seasons: [],
  rates: [],
  slots: [],
  bookings: [],
};
const stamp = Date.now().toString(36).toUpperCase();
let phoneSequence = 0;
let server;
let baseUrl;
let farmer;
let farmerToken;
let otherFarmer;
let operatorToken;
let adminToken;
let activeCrop;
let inactiveCrop;
let pendingRateCrop;
let otherCrop;
let activeSeason;
let centreNear;
let centreFar;
let fullCentre;
let unsupportedCentre;
let inactiveCentre;
let slotNear;
let slotFar;

function nextPhone() {
  phoneSequence += 1;
  return `9${String((Date.now() + phoneSequence) % 1_000_000_000).padStart(9, '0')}`;
}

async function createUser(role, name) {
  const user = await User.create({
    name,
    phone: nextPhone(),
    passwordHash: 'recommendation-test-password-hash',
    role,
  });
  created.users.push(user._id);
  return user;
}

async function createCentre(name, suffix, { isActive = true, location, supportedCrops = [], nameHi } = {}) {
  const centre = await ProcurementCentre.create({
    centreCode: `${suffix}${stamp}`.slice(0, 12),
    name,
    nameHi,
    address: { line1: `${name} Road`, village: 'Test Village', pinCode: '226001' },
    district: 'Test District',
    state: 'Uttar Pradesh',
    location: { type: 'Point', coordinates: location },
    supportedCrops,
    operatingHours: { start: '08:00', end: '18:00' },
    isActive,
  });
  created.centres.push(centre._id);
  return centre;
}

async function createRate({ crop, centre, approval = 'approved', effectiveTo }) {
  const rate = await CropRate.create({
    crop: crop._id,
    season: activeSeason._id,
    ...(centre ? { centre: centre._id } : {}),
    msp: '2500',
    procurementRate: '2400',
    effectiveFrom: new Date(Date.now() - 86400000),
    effectiveTo: effectiveTo || new Date(Date.now() + 20 * 86400000),
    officialSource: 'Recommendation test source',
    approval: { status: approval },
    isActive: true,
  });
  created.rates.push(rate._id);
  return rate;
}

async function createSlot(
  centre,
  suffix,
  {
    capacity = 5,
    bookedCount = 1,
    crop = activeCrop,
    startTime = '09:00',
    dayOffset = 2,
  } = {},
) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + dayOffset);
  const slot = await ProcurementSlot.create({
    centre: centre._id,
    crop: crop._id,
    season: activeSeason._id,
    date,
    startTime,
    endTime: startTime === '09:00' ? '10:00' : '11:00',
    capacity,
    bookedCount,
    status: 'open',
  });
  created.slots.push(slot._id);
  return slot;
}

async function createQueueBooking({ farmerUser, centre, slot, suffix }) {
  const booking = await Booking.create({
    bookingCode: `RC-${stamp}-${suffix}`,
    token: `TK-${stamp}-${suffix}`,
    farmer: farmerUser._id,
    centre: centre._id,
    crop: activeCrop._id,
    slot: slot._id,
    estimatedQuantity: '10',
    bookingDate: new Date(Date.now() - 60000),
    procurementDate: slot.date,
    status: 'in_queue',
  });
  created.bookings.push(booking._id);
  return booking;
}

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}

describe('recommendation calculations', () => {
  it('calculates great-circle distance in kilometres', () => {
    const distance = calculateDistanceKm(
      { latitude: 0, longitude: 0 },
      { coordinates: [0, 1] },
    );
    assert.ok(Math.abs(distance - 111.195) < 0.1);
    assert.equal(calculateDistanceKm({ latitude: 100, longitude: 0 }, { coordinates: [0, 0] }), null);
  });

  it('ranks centres by the configured weighted scores and keeps scores bounded', () => {
    const ranked = rankRecommendations([
      {
        centre: { name: 'Near but busy' },
        distanceKm: 1,
        queue: { available: true, waitingCount: 6, processingCount: 1 },
        availableBookingPlaces: 1,
        cropAvailable: true,
      },
      {
        centre: { name: 'Far but available' },
        distanceKm: 11,
        queue: { available: true, waitingCount: 0, processingCount: 0 },
        availableBookingPlaces: 5,
        cropAvailable: true,
      },
    ]);

    assert.equal(ranked[0].centre.name, 'Far but available');
    assert.ok(ranked.every(({ score }) => score >= 0 && score <= 100));
    assert.equal(ranked[0].score, 70);
    assert.equal(ranked[1].score, 45);
    assert.equal(ranked[0].scoreBreakdown.distance, 0);
    assert.equal(ranked[0].scoreBreakdown.queueWorkload, 100);
  });

  it('does not turn a missing queue estimate into a zero workload', () => {
    const [recommendation] = rankRecommendations([{
      centre: { name: 'Queue unavailable' },
      distanceKm: 2,
      queue: { available: false },
      availableBookingPlaces: 2,
      cropAvailable: true,
    }]);
    assert.equal(recommendation.scoreBreakdown.queueWorkload, null);
    assert.equal(recommendation.score, 100);
  });

  it('requires an active centre, supported crop, current approved rate and remaining slot capacity', () => {
    const now = new Date();
    const cropId = 'crop-1';
    const season = {
      _id: 'season-1',
      isActive: true,
      startDate: new Date(now.getTime() - 86400000),
      endDate: new Date(now.getTime() + 10 * 86400000),
    };
    const centre = {
      _id: 'centre-1',
      isActive: true,
      supportedCrops: [cropId],
      location: { coordinates: [80, 26] },
    };
    const rate = {
      crop: cropId,
      centre: 'centre-1',
      season: 'season-1',
      effectiveFrom: new Date(now.getTime() - 86400000),
      effectiveTo: new Date(now.getTime() + 5 * 86400000),
      approval: { status: 'approved' },
      isActive: true,
    };
    const slot = {
      _id: 'slot-1',
      centre: centre._id,
      crop: cropId,
      season: season._id,
      date: new Date(now.getTime() + 2 * 86400000),
      startTime: '09:00',
      status: 'open',
      capacity: 3,
      bookedCount: 2,
    };
    const centreWithoutCoordinates = {
      ...centre,
      _id: 'missing-coordinates-centre',
      location: { coordinates: [] },
    };
    const rateWithoutCoordinates = { ...rate, centre: centreWithoutCoordinates._id };
    const slotWithoutCoordinates = { ...slot, _id: 'slot-without-coordinates', centre: centreWithoutCoordinates._id };

    assert.equal(centreSupportsCrop(centre, cropId), true);
    assert.equal(centreSupportsCrop(centre, 'another-crop'), false);
    assert.equal(isApprovedRateCurrentlyValid(rate, cropId, now), true);
    assert.equal(isApprovedRateCurrentlyValid({ ...rate, approval: { status: 'pending' } }, cropId, now), false);
    assert.equal(isApprovedRateCurrentlyValid({ ...rate, effectiveTo: new Date(now.getTime() - 1) }, cropId, now), false);
    assert.equal(slotHasCapacity(slot), true);
    assert.equal(slotHasCapacity({ ...slot, bookedCount: 3 }), false);
    assert.equal(slotHasCapacity({ ...slot, capacity: undefined }), false);

    const result = filterEligibleCentres({
      centres: [
        centre,
        { ...centre, _id: 'inactive-centre', isActive: false },
        { ...centre, _id: 'unsupported-centre', supportedCrops: ['another-crop'] },
        centreWithoutCoordinates,
      ],
      cropId,
      rates: [rate, rateWithoutCoordinates],
      seasons: [season],
      slots: [slot, slotWithoutCoordinates],
      now,
    });
    assert.equal(result.candidates.length, 1);
    assert.equal(String(result.candidates[0].centre._id), 'centre-1');
    assert.equal(result.diagnostics.centresMissingCoordinates, 1);
  });
});

describe('farmer recommendation API', { concurrency: 1, timeout: 90000 }, () => {
  before(async () => {
    env.jwtSecret = 'recommendation-test-secret-used-only-in-tests';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    env.queueDefaultProcessingMinutes = 30;
    await connectDatabase();

    farmer = await createUser('farmer', 'Recommendation Farmer');
    otherFarmer = await createUser('farmer', 'Other Recommendation Farmer');
    const operator = await createUser('operator', 'Recommendation Operator');
    const admin = await createUser('super_admin', 'Recommendation Admin');
    farmerToken = createAuthToken(farmer);
    operatorToken = createAuthToken(operator);
    adminToken = createAuthToken(admin);

    const profile = await FarmerProfile.create({ user: farmer._id });
    created.profiles.push(profile._id);

    const cropStamp = Date.now().toString(36).toUpperCase();
    activeCrop = await Crop.create({
      cropCode: `R${cropStamp}`.slice(0, 12),
      name: 'Recommendation Wheat',
      nameHi: 'सिफारिश परीक्षण गेहूं',
      category: 'Cereal',
    });
    inactiveCrop = await Crop.create({
      cropCode: `I${cropStamp}`.slice(0, 12),
      name: 'Inactive Recommendation Crop',
      category: 'Cereal',
      isActive: false,
    });
    pendingRateCrop = await Crop.create({
      cropCode: `P${cropStamp}`.slice(0, 12),
      name: 'Pending Rate Crop',
      category: 'Cereal',
    });
    otherCrop = await Crop.create({
      cropCode: `O${cropStamp}`.slice(0, 12),
      name: 'Other Crop',
      category: 'Cereal',
    });
    created.crops.push(activeCrop._id, inactiveCrop._id, pendingRateCrop._id, otherCrop._id);

    const now = new Date();
    const seasonStart = new Date(now.getTime() - 10 * 86400000);
    const seasonEnd = new Date(now.getTime() + 30 * 86400000);
    activeSeason = await ProcurementSeason.create({
      name: `Recommendation season ${now.getTime()}`,
      startDate: seasonStart,
      endDate: seasonEnd,
      jurisdiction: 'Uttar Pradesh',
      isActive: true,
    });
    created.seasons.push(activeSeason._id);

    centreNear = await createCentre('Near Recommendation Centre', 'N', {
      location: [80.9462, 26.8467],
      nameHi: 'पास का सिफारिश केंद्र',
    });
    centreFar = await createCentre('Far Recommendation Centre', 'F', {
      location: [81.9462, 26.8467],
      nameHi: 'दूर का सिफारिश केंद्र',
    });
    fullCentre = await createCentre('Full Slot Centre', 'L', {
      location: [80.5, 26.5],
    });
    unsupportedCentre = await createCentre('Unsupported Crop Centre', 'U', {
      location: [80.6, 26.6],
      supportedCrops: [otherCrop._id],
    });
    inactiveCentre = await createCentre('Inactive Centre', 'X', {
      location: [80.7, 26.7],
      isActive: false,
    });

    await Promise.all([
      createRate({ crop: activeCrop, centre: centreNear }),
      createRate({ crop: activeCrop, centre: centreFar }),
      createRate({ crop: activeCrop, centre: fullCentre }),
      createRate({ crop: activeCrop, centre: unsupportedCentre }),
      createRate({ crop: activeCrop, centre: inactiveCentre }),
      createRate({ crop: pendingRateCrop, centre: centreNear, approval: 'pending' }),
    ]);

    slotNear = await createSlot(centreNear, 'near', { capacity: 2, bookedCount: 1 });
    slotFar = await createSlot(centreFar, 'far', { capacity: 6, bookedCount: 1 });
    await createSlot(fullCentre, 'full', { capacity: 1, bookedCount: 1 });
    await createSlot(unsupportedCentre, 'unsupported');
    await createSlot(inactiveCentre, 'inactive');

    const unrelatedSlot = await createSlot(centreNear, 'other', { startTime: '10:00' });
    const laterDateSlot = await createSlot(centreNear, 'later', { dayOffset: 3 });
    await Promise.all([
      createQueueBooking({ farmerUser: otherFarmer, centre: centreNear, slot: slotNear, suffix: 'near' }),
      createQueueBooking({ farmerUser: farmer, centre: centreNear, slot: unrelatedSlot, suffix: 'other' }),
      createQueueBooking({ farmerUser: otherFarmer, centre: centreNear, slot: laterDateSlot, suffix: 'later' }),
    ]);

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
    if (created.bookings.length) await Booking.deleteMany({ _id: { $in: created.bookings } });
    if (created.slots.length) await ProcurementSlot.deleteMany({ _id: { $in: created.slots } });
    if (created.rates.length) await CropRate.deleteMany({ _id: { $in: created.rates } });
    if (created.seasons.length) await ProcurementSeason.deleteMany({ _id: { $in: created.seasons } });
    if (created.profiles.length) await FarmerProfile.deleteMany({ _id: { $in: created.profiles } });
    if (created.centres.length) await ProcurementCentre.deleteMany({ _id: { $in: created.centres } });
    if (created.crops.length) await Crop.deleteMany({ _id: { $in: created.crops } });
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    await disconnectDatabase();
  });

  it('restricts recommendations to authenticated farmers', async () => {
    const body = { cropId: String(activeCrop._id), quantity: 5, latitude: 26.8, longitude: 80.9 };
    assert.equal((await request('/api/v1/farmer/recommend-centres', { method: 'POST', body })).status, 401);
    assert.equal((await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      body,
      token: operatorToken,
    })).status, 403);
    assert.equal((await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      body,
      token: adminToken,
    })).status, 403);
  });

  it('validates active crops and positive quantities', async () => {
    const inactive = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: { cropId: String(inactiveCrop._id), quantity: 5, latitude: 26.8, longitude: 80.9 },
    });
    assert.equal(inactive.status, 404);
    const invalidQuantity = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: { cropId: String(activeCrop._id), quantity: 0, latitude: 26.8, longitude: 80.9 },
    });
    assert.equal(invalidQuantity.status, 400);
    const invalidCoordinates = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: { cropId: String(activeCrop._id), quantity: 5, latitude: 91, longitude: 80.9 },
    });
    assert.equal(invalidCoordinates.status, 400);
  });

  it('explains that a location is required when none is saved or supplied', async () => {
    const response = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: { cropId: String(activeCrop._id), quantity: 5 },
    });
    assert.equal(response.status, 400);
    assert.match(response.data.message, /location/i);
  });

  it('ranks eligible centres and scopes queue counts to each selected slot', async () => {
    const response = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: {
        cropId: String(activeCrop._id),
        quantity: 50,
        latitude: 26.8467,
        longitude: 80.9462,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.crop.nameHi, 'सिफारिश परीक्षण गेहूं');
    const { recommendations } = response.data;
    assert.deepEqual(recommendations.map(({ centre }) => centre._id), [
      String(centreFar._id),
      String(centreNear._id),
    ]);
    assert.equal(recommendations[1].centre.nameHi, 'पास का सिफारिश केंद्र');
    assert.equal(recommendations[1].queue.waitingCount, 1);
    assert.equal(recommendations[1].queue.estimatedWaitingMinutes, 30);
    assert.equal(recommendations[0].queue.waitingCount, 0);
    assert.equal(recommendations[1].slot.remainingBookingPlaces, 1);
    assert.equal(recommendations.some(({ centre }) => centre._id === String(fullCentre._id)), false);
    assert.equal(recommendations.some(({ centre }) => centre._id === String(unsupportedCentre._id)), false);
    assert.equal(recommendations.some(({ centre }) => centre._id === String(inactiveCentre._id)), false);
    assert.ok(recommendations[0].score >= 0 && recommendations[0].score <= 100);
    assert.match(response.data.capacityNote, /not a quintal limit/i);
    assert.equal(Object.hasOwn(recommendations[0], 'farmer'), false);
  });

  it('uses and persists saved farmer coordinates when request coordinates are omitted', async () => {
    const updated = await request('/api/v1/farmer/profile', {
      method: 'PATCH',
      token: farmerToken,
      body: { location: { type: 'Point', coordinates: [80.9462, 26.8467] } },
    });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.data.profile.location.coordinates, [80.9462, 26.8467]);

    const response = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: { cropId: String(activeCrop._id), quantity: 50 },
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.recommendations.length, 2);
  });

  it('reports when there is no currently approved crop rate', async () => {
    const response = await request('/api/v1/farmer/recommend-centres', {
      method: 'POST',
      token: farmerToken,
      body: {
        cropId: String(pendingRateCrop._id),
        quantity: 5,
        latitude: 26.8467,
        longitude: 80.9462,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.reasonCode, 'NO_APPROVED_RATES');
    assert.equal(response.data.recommendations.length, 0);
  });
});
