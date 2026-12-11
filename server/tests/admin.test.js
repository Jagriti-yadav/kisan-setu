import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { User } from '../models/User.js';

const created = { users: [], centres: [], crops: [], rates: [], seasons: [] };
const stamp = Date.now().toString(36).toUpperCase();
let server;
let baseUrl;
let adminToken;
let farmerToken;
let operatorToken;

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

async function roleToken(role) {
  const user = await User.create({
    name: `Admin API test ${role}`,
    phone: `9${String(Date.now() + created.users.length).slice(-9)}`,
    passwordHash: 'test-password-hash-long-enough',
    role,
  });
  created.users.push(user._id);
  return createAuthToken(user);
}

function centrePayload(code) {
  return {
    centreCode: code,
    name: 'Demo procurement centre',
    village: 'Demo Village',
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    pinCode: '226001',
    address: 'Main Road',
    contactNumber: '9876543210',
    longitude: '80.9462',
    latitude: '26.8467',
    openingTime: '09:00',
    closingTime: '17:00',
  };
}

describe('super admin management API', { concurrency: 1, timeout: 60000 }, () => {
  before(async () => {
    env.jwtSecret = 'admin-api-test-secret-that-is-only-used-here';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    await connectDatabase();
    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    farmerToken = await roleToken('farmer');
    operatorToken = await roleToken('operator');
    adminToken = await roleToken('super_admin');
  }, { timeout: 60000 });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
    if (created.rates.length) await CropRate.deleteMany({ _id: { $in: created.rates } });
    if (created.seasons.length) await ProcurementSeason.deleteMany({ _id: { $in: created.seasons } });
    if (created.crops.length) await Crop.deleteMany({ _id: { $in: created.crops } });
    if (created.centres.length) await ProcurementCentre.deleteMany({ _id: { $in: created.centres } });
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    await disconnectDatabase();
  });

  it('rejects unauthenticated users, farmers, and operators on admin APIs', async () => {
    assert.equal((await request('/api/v1/admin/dashboard')).status, 401);
    for (const token of [farmerToken, operatorToken]) {
      for (const path of ['/dashboard', '/centres', '/crops', '/crop-rates', '/seasons']) {
        assert.equal((await request(`/api/v1/admin${path}`, { token })).status, 403);
      }
      assert.equal((await request('/api/v1/admin/centres', {
        method: 'POST',
        token,
        body: centrePayload(`X${stamp}`.slice(0, 12)),
      })).status, 403);
    }
  });

  it('adds and updates procurement centres', async () => {
    const code = `C${stamp}`.slice(0, 12);
    const added = await request('/api/v1/admin/centres', {
      method: 'POST',
      token: adminToken,
      body: centrePayload(code),
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.centre.address.village, 'Demo Village');
    created.centres.push(added.data.centre._id);

    const updated = await request(`/api/v1/admin/centres/${added.data.centre._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...centrePayload(code), name: 'Updated demo centre', district: 'Kanpur' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.centre.name, 'Updated demo centre');
    assert.equal(updated.data.centre.district, 'Kanpur');

    const deactivated = await request(`/api/v1/admin/centres/${added.data.centre._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.centre.isActive, false);
  });

  it('adds and updates crops', async () => {
    const cropCode = `T${stamp}`.slice(0, 12);
    const added = await request('/api/v1/admin/crops', {
      method: 'POST',
      token: adminToken,
      body: { cropCode, name: 'Test Wheat', unit: 'quintal', description: 'Initial crop description' },
    });
    assert.equal(added.status, 201);
    created.crops.push(added.data.crop._id);

    const updated = await request(`/api/v1/admin/crops/${added.data.crop._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { cropCode, name: 'Updated Test Wheat', unit: 'kilogram', description: 'Updated description' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.crop.name, 'Updated Test Wheat');
    assert.equal(updated.data.crop.unit, 'kilogram');
    assert.equal(updated.data.crop.description, 'Updated description');

    const deactivated = await request(`/api/v1/admin/crops/${added.data.crop._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.crop.isActive, false);
  });

  it('adds and updates procurement rates', async () => {
    const cropCode = `R${stamp}`.slice(0, 12);
    const crop = await Crop.create({ cropCode, name: 'Rate Test Crop', category: 'Cereal' });
    created.crops.push(crop._id);
    const season = await ProcurementSeason.create({
      name: `Admin API test ${stamp}`,
      startDate: new Date('2026-04-01T00:00:00.000Z'),
      endDate: new Date('2027-03-31T00:00:00.000Z'),
    });
    created.seasons.push(season._id);
    const body = {
      crop: String(crop._id),
      season: String(season._id),
      procurementRate: '2450.50',
      msp: '2500',
      officialSource: 'Test government circular',
      effectiveFrom: '2026-04-01',
      effectiveTo: '2027-03-31',
    };
    const added = await request('/api/v1/admin/crop-rates', { method: 'POST', token: adminToken, body });
    assert.equal(added.status, 201);
    assert.equal(added.data.cropRate.isActive, true);
    assert.equal(
      added.data.cropRate.procurementRate?.$numberDecimal || added.data.cropRate.procurementRate,
      '2450.50',
    );
    created.rates.push(added.data.cropRate._id);

    const updated = await request(`/api/v1/admin/crop-rates/${added.data.cropRate._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...body, procurementRate: '2600.75' },
    });
    assert.equal(updated.status, 200);
    assert.equal(
      updated.data.cropRate.procurementRate?.$numberDecimal || updated.data.cropRate.procurementRate,
      '2600.75',
    );
  });
});
