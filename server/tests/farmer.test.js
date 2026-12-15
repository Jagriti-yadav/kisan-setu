import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { FarmerProfile } from '../models/FarmerProfile.js';
import { MarketPrice } from '../models/MarketPrice.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { User } from '../models/User.js';

const created = { users: [], profiles: [], centres: [], crops: [], rates: [], seasons: [], marketPrices: [] };
let server;
let baseUrl;
let farmer;
let farmerToken;
let operatorToken;
let adminToken;
let activeCrop;
let activeSeason;
let centre;
let rate;
let phoneSequence = 0;

function nextPhone() {
  phoneSequence += 1;
  return `9${String((Date.now() + phoneSequence) % 1_000_000_000).padStart(9, '0')}`;
}

async function createUser(role) {
  const user = await User.create({
    name: `Farmer module ${role}`,
    phone: nextPhone(),
    passwordHash: 'farmer-module-test-password',
    role,
  });
  created.users.push(user._id);
  return user;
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

describe('farmer module API', { concurrency: 1, timeout: 60000 }, () => {
  before(async () => {
    env.jwtSecret = 'farmer-module-test-secret-used-only-in-tests';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    await connectDatabase();

    farmer = await createUser('farmer');
    const operator = await createUser('operator');
    const admin = await createUser('super_admin');
    farmerToken = createAuthToken(farmer);
    operatorToken = createAuthToken(operator);
    adminToken = createAuthToken(admin);

    const profile = await FarmerProfile.create({ user: farmer._id });
    created.profiles.push(profile._id);

    activeCrop = await Crop.create({
      cropCode: `F${Date.now().toString(36)}`.slice(0, 12),
      name: 'Farmer Test Wheat',
      nameHi: 'किसान परीक्षण गेहूं',
      category: 'Cereal',
      description: 'Active test crop',
    });
    const inactiveCrop = await Crop.create({
      cropCode: `I${Date.now().toString(36)}`.slice(0, 12),
      name: 'Inactive Test Crop',
      category: 'Cereal',
      isActive: false,
    });
    created.crops.push(activeCrop._id, inactiveCrop._id);

    const now = new Date();
    activeSeason = await ProcurementSeason.create({
      name: `Farmer test season ${now.getTime()}`,
      startDate: new Date(now.getTime() - 86400000),
      endDate: new Date(now.getTime() + 86400000),
      isActive: true,
    });
    const inactiveSeason = await ProcurementSeason.create({
      name: `Inactive farmer test season ${now.getTime()}`,
      startDate: new Date(now.getTime() - 86400000),
      endDate: new Date(now.getTime() + 86400000),
      isActive: false,
    });
    const futureSeason = await ProcurementSeason.create({
      name: `Future farmer test season ${now.getTime()}`,
      startDate: new Date(now.getTime() + 5 * 86400000),
      endDate: new Date(now.getTime() + 20 * 86400000),
      isActive: true,
    });
    created.seasons.push(activeSeason._id, inactiveSeason._id, futureSeason._id);

    centre = await ProcurementCentre.create({
      centreCode: `F${Date.now().toString(36)}`.slice(0, 12),
      name: 'Farmer Test Centre',
      nameHi: 'किसान परीक्षण केंद्र',
      contactNumber: '9876543210',
      address: { line1: 'Farm Road', village: 'Test Village', pinCode: '226001' },
      district: 'Lucknow',
      state: 'Uttar Pradesh',
      location: { type: 'Point', coordinates: [80.9462, 26.8467] },
      operatingHours: { start: '09:00', end: '17:00' },
      isActive: true,
    });
    const inactiveCentre = await ProcurementCentre.create({
      centreCode: `X${Date.now().toString(36)}`.slice(0, 12),
      name: 'Inactive Farmer Test Centre',
      address: { line1: 'Old Road' },
      district: 'Kanpur',
      state: 'Uttar Pradesh',
      location: { type: 'Point', coordinates: [80.3, 26.4] },
      operatingHours: { start: '09:00', end: '17:00' },
      isActive: false,
    });
    created.centres.push(centre._id, inactiveCentre._id);

    const validFrom = new Date(now.getTime() - 3600000);
    const validTo = new Date(now.getTime() + 3600000);
    rate = await CropRate.create({
      crop: activeCrop._id,
      season: activeSeason._id,
      msp: '2500',
      procurementRate: '2450.50',
      effectiveFrom: validFrom,
      effectiveTo: validTo,
      officialSource: 'Test source',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    const expiredRate = await CropRate.create({
      crop: activeCrop._id,
      season: activeSeason._id,
      msp: '2500',
      procurementRate: '2000',
      effectiveFrom: new Date(now.getTime() - 7200000),
      effectiveTo: new Date(now.getTime() - 3600000),
      officialSource: 'Expired test source',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    const inactiveCropRate = await CropRate.create({
      crop: inactiveCrop._id,
      season: activeSeason._id,
      msp: '2500',
      procurementRate: '1900',
      effectiveFrom: validFrom,
      effectiveTo: validTo,
      officialSource: 'Inactive crop test source',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    const inactiveSeasonRate = await CropRate.create({
      crop: activeCrop._id,
      season: inactiveSeason._id,
      msp: '2500',
      procurementRate: '1800',
      effectiveFrom: validFrom,
      effectiveTo: validTo,
      officialSource: 'Inactive season test source',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    const futureRate = await CropRate.create({
      crop: activeCrop._id,
      season: futureSeason._id,
      msp: '2600',
      procurementRate: '2550',
      effectiveFrom: new Date(now.getTime() + 5 * 86400000),
      effectiveTo: new Date(now.getTime() + 20 * 86400000),
      officialSource: 'Future test source',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    const marketPrice = await MarketPrice.create({
      state: 'Uttar Pradesh',
      district: 'Lucknow',
      market: 'Farmer Test Mandi',
      commodity: activeCrop.name,
      arrivalDate: now,
      arrivalDateRaw: now.toISOString(),
      minPrice: '2400',
      maxPrice: '2600',
      modalPrice: '2500',
      sourceKey: `farmer-test-${now.getTime()}`,
    });
    created.marketPrices.push(marketPrice._id);
    created.rates.push(rate._id, expiredRate._id, inactiveCropRate._id, inactiveSeasonRate._id, futureRate._id);

    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }, { timeout: 60000 });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
    if (created.rates.length) await CropRate.deleteMany({ _id: { $in: created.rates } });
    if (created.marketPrices.length) await MarketPrice.deleteMany({ _id: { $in: created.marketPrices } });
    if (created.seasons.length) await ProcurementSeason.deleteMany({ _id: { $in: created.seasons } });
    if (created.profiles.length) await FarmerProfile.deleteMany({ _id: { $in: created.profiles } });
    if (created.centres.length) await ProcurementCentre.deleteMany({ _id: { $in: created.centres } });
    if (created.crops.length) await Crop.deleteMany({ _id: { $in: created.crops } });
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    await disconnectDatabase();
  });

  it('retrieves and updates only the authenticated farmer profile details', async () => {
    const initial = await request('/api/v1/farmer/profile', { token: farmerToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.data.user.name, farmer.name);
    assert.equal(initial.data.user.phone, farmer.phone);
    assert.equal(initial.data.completion.status, 'partial');

    const updated = await request('/api/v1/farmer/profile', {
      method: 'PATCH',
      token: farmerToken,
      body: {
        name: 'Updated Farmer Name',
        phone: '9876501234',
        personal: { fatherOrSpouseName: 'Updated Family Name' },
        address: {
          line1: 'New Farm Road',
          village: 'Updated Village',
          district: 'Lucknow',
          state: 'Uttar Pradesh',
          pinCode: '226002',
        },
        role: 'super_admin',
        isActive: false,
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.user.name, 'Updated Farmer Name');
    assert.equal(updated.data.user.phone, '9876501234');
    assert.equal(updated.data.profile.address.pinCode, '226002');
    assert.equal(updated.data.profile.completionStatus, 'complete');
    assert.equal(Object.hasOwn(updated.data.user, 'role'), false);

    const storedUser = await User.findById(farmer._id);
    const storedProfile = await FarmerProfile.findById(created.profiles[0]);
    assert.equal(storedUser.role, 'farmer');
    assert.equal(storedUser.isActive, true);
    assert.equal(storedProfile.personal.fatherOrSpouseName, 'Updated Family Name');
    assert.equal(storedProfile.address.village, 'Updated Village');

    const invalidPin = await request('/api/v1/farmer/profile', {
      method: 'PATCH',
      token: farmerToken,
      body: { address: { pinCode: '12345' } },
    });
    assert.equal(invalidPin.status, 400);
  });

  it('restricts profile and farmer read APIs to authenticated farmers', async () => {
    assert.equal((await request('/api/v1/farmer/profile')).status, 401);
    assert.equal((await request('/api/v1/farmer/centres')).status, 401);
    assert.equal((await request('/api/v1/farmer/centres', { token: operatorToken })).status, 403);
    assert.equal((await request('/api/v1/farmer/crops', { token: adminToken })).status, 403);
    assert.equal((await request('/api/v1/admin/crops', { token: farmerToken })).status, 403);
  });

  it('returns only active centres and limited public centre fields', async () => {
    const response = await request('/api/v1/farmer/centres', { token: farmerToken });
    assert.equal(response.status, 200);
    const testCentre = response.data.centres.find((item) => item._id === String(centre._id));
    assert.ok(testCentre);
    assert.equal(testCentre.nameHi, 'किसान परीक्षण केंद्र');
    assert.equal(testCentre.address.village, 'Test Village');
    assert.equal(Object.hasOwn(testCentre, 'location'), false);
    assert.equal(Object.hasOwn(testCentre, 'settings'), false);
  });

  it('returns active crops and approved rates for active current or upcoming seasons only', async () => {
    const cropsResponse = await request('/api/v1/farmer/crops', { token: farmerToken });
    assert.equal(cropsResponse.status, 200);
    const activeCropResult = cropsResponse.data.crops.find((item) => item._id === String(activeCrop._id));
    assert.ok(activeCropResult);
    assert.equal(activeCropResult.nameHi, 'किसान परीक्षण गेहूं');
    assert.equal(cropsResponse.data.crops.some((item) => item.name === 'Inactive Test Crop'), false);
    assert.equal(Object.hasOwn(activeCropResult, 'qualityParameters'), false);

    const ratesResponse = await request('/api/v1/farmer/crop-rates', { token: farmerToken });
    assert.equal(ratesResponse.status, 200);
    const activeCropRates = ratesResponse.data.cropRates.filter(
      (item) => item.crop?._id === String(activeCrop._id),
    );
    assert.equal(activeCropRates.length, 2);
    assert.equal(activeCropRates[0].crop.nameHi, 'किसान परीक्षण गेहूं');
    assert.ok(activeCropRates.some((item) => item._id === String(rate._id)));
    assert.equal(activeCropRates.some((item) => item.season.name.startsWith('Inactive')), false);
    assert.ok(activeCropRates.some((item) => item.season.name.startsWith('Future')));
    assert.equal(Object.hasOwn(activeCropRates[0], 'officialSource'), false);
    assert.equal(Object.hasOwn(activeCropRates[0], 'approval'), false);
  });
});
