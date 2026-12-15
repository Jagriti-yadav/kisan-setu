import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { createAuthToken } from '../middleware/authenticate.js';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { MarketPrice } from '../models/MarketPrice.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { User } from '../models/User.js';
import { MARKET_PRICE_HEADERS, marketPriceTestHelpers } from '../controllers/marketPrice.controller.js';

const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
let server;
let baseUrl;
let admin;
let farmer;
let operator;
let adminToken;
let farmerToken;
let operatorToken;
let wheat;
let rice;
let commodityName;
let season;
let rate;

function csv(rows, headers = MARKET_PRICE_HEADERS) {
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [headers.join(','), ...rows.map((row) => headers.map((header) => quote(row[header])).join(','))].join('\r\n');
}

function priceRow(overrides = {}) {
  return {
    State: 'Uttar Pradesh',
    District: 'Meerut',
    Market: 'Meerut Mandi',
    Commodity: commodityName,
    Variety: 'Common',
    Grade: 'FAQ',
    Arrival_Date: '01/09/2026',
    Min_x0020_Price: '2400',
    Max_x0020_Price: '2600',
    Modal_x0020_Price: '2500',
    ...overrides,
  };
}

async function request(path, { method = 'GET', token, body, fileName } = {}) {
  const isFile = typeof body === 'string';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(isFile ? { 'Content-Type': 'text/csv', 'X-File-Name': encodeURIComponent(fileName || 'prices.csv') } : {}),
      ...(body && !isFile ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body,
  });
  return { status: response.status, data: await response.json() };
}

async function createUser(role, index) {
  const phone = `9${String(Number(Date.now().toString().slice(-8)) + index).padStart(9, '0')}`;
  return User.create({
    name: `Market Price ${role} ${stamp}`,
    phone,
    passwordHash: 'market-price-test-password-hash',
    role,
  });
}

describe('market price CSV and farmer API', { concurrency: 1, timeout: 90000 }, () => {
  before(async () => {
    env.jwtSecret = 'market-price-tests-secret';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    await connectDatabase();
    admin = await createUser('super_admin', 1);
    farmer = await createUser('farmer', 2);
    operator = await createUser('operator', 3);
    adminToken = createAuthToken(admin);
    farmerToken = createAuthToken(farmer);
    operatorToken = createAuthToken(operator);
    commodityName = `Wheat Test ${stamp}`;
    wheat = await Crop.create({ cropCode: `W${stamp}`.slice(0, 12), name: commodityName, nameHi: 'गेहूं परीक्षण', category: 'Cereal', unit: 'quintal' });
    rice = await Crop.create({ cropCode: `R${stamp}`.slice(0, 12), name: `Rice Test ${stamp}`, nameHi: 'चावल परीक्षण', category: 'Cereal', unit: 'quintal' });
    const now = new Date();
    season = await ProcurementSeason.create({
      name: `Market Price Season ${stamp}`,
      startDate: new Date(now.getTime() - 10 * 86400000),
      endDate: new Date(now.getTime() + 10 * 86400000),
      jurisdiction: 'Uttar Pradesh',
    });
    rate = await CropRate.create({
      crop: wheat._id,
      season: season._id,
      msp: '2450',
      procurementRate: '2400',
      effectiveFrom: new Date(now.getTime() - 10 * 86400000),
      effectiveTo: new Date(now.getTime() + 10 * 86400000),
      officialSource: 'Test approved rate',
      approval: { status: 'approved', approvedBy: admin._id, approvedAt: now },
      isActive: true,
    });
    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await MarketPrice.deleteMany({ commodity: commodityName });
    await CropRate.deleteMany({ _id: rate?._id });
    await ProcurementSeason.deleteMany({ _id: season?._id });
    await Crop.deleteMany({ _id: { $in: [wheat?._id, rice?._id] } });
    await User.deleteMany({ _id: { $in: [admin?._id, farmer?._id, operator?._id] } });
    await disconnectDatabase();
  });

  it('validates exact CSV headers and date/price ranges', async () => {
    assert.throws(() => marketPriceTestHelpers.validateCsv(Buffer.from('State,District\nUP,Meerut')), /headers do not match/);
    const zeroPrecisionOne = marketPriceTestHelpers.validateCsv(Buffer.from(csv([
      priceRow({ Min_x0020_Price: '0', Max_x0020_Price: '0', Modal_x0020_Price: '0' }),
    ])))[0].sourceKey;
    const zeroPrecisionFour = marketPriceTestHelpers.validateCsv(Buffer.from(csv([
      priceRow({ Min_x0020_Price: '0.0000', Max_x0020_Price: '0.0000', Modal_x0020_Price: '0.0000' }),
    ])))[0].sourceKey;
    assert.equal(zeroPrecisionOne, zeroPrecisionFour);
    const invalid = csv([
      priceRow({ Min_x0020_Price: 'abc' }),
      priceRow({ Min_x0020_Price: '2600', Max_x0020_Price: '2400' }),
      priceRow({ Modal_x0020_Price: '2800' }),
      priceRow({ Arrival_Date: '31/02/2026' }),
    ]);
    const preview = await request('/api/v1/admin/market-prices/import/preview', { method: 'POST', token: adminToken, body: invalid });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.summary.invalidRows, 4);
    assert.match(preview.data.rows[0].errors.join(' '), /non-negative number/);
    assert.match(preview.data.rows[1].errors.join(' '), /Minimum price must not exceed/);
    assert.match(preview.data.rows[2].errors.join(' '), /Modal price must be within/);
    assert.match(preview.data.rows[3].errors.join(' '), /valid date/);
  });

  it('restricts CSV upload/import to Super Admin and validates CSV file type', async () => {
    const body = csv([priceRow()]);
    assert.equal((await request('/api/v1/admin/market-prices/import/preview', { method: 'POST', token: farmerToken, body })).status, 403);
    assert.equal((await request('/api/v1/admin/market-prices/import', { method: 'POST', token: operatorToken, body })).status, 403);
    assert.equal((await request('/api/v1/admin/market-prices/import/preview', { method: 'POST', token: adminToken, body, fileName: 'prices.xlsx' })).status, 415);
  });

  it('previews, batch imports, and deduplicates exact source records', async () => {
    const input = csv([
      priceRow(),
      priceRow(),
      priceRow({ District: 'Ghaziabad', Market: 'Ghaziabad Mandi', Arrival_Date: '2026-09-02', Modal_x0020_Price: '2450' }),
      priceRow({ State: 'Gujarat', District: 'Meerut', Market: 'Other-state market' }),
      priceRow({ State: '', Market: 'Bad row' }),
    ]);
    const preview = await request('/api/v1/admin/market-prices/import/preview', { method: 'POST', token: adminToken, body: input });
    assert.equal(preview.data.summary.totalRows, 5);
    assert.equal(preview.data.summary.validRows, 3);
    assert.equal(preview.data.summary.duplicateRows, 1);
    assert.equal(preview.data.summary.invalidRows, 1);

    const imported = await request('/api/v1/admin/market-prices/import', { method: 'POST', token: adminToken, body: input });
    assert.equal(imported.status, 200);
    assert.equal(imported.data.summary.importedRows, 3);
    assert.equal(imported.data.summary.invalidRows, 1);
    const repeat = await request('/api/v1/admin/market-prices/import', { method: 'POST', token: adminToken, body: csv([priceRow()]) });
    assert.equal(repeat.data.summary.importedRows, 0);
    assert.equal(repeat.data.summary.duplicateRows, 1);
    const summary = await request('/api/v1/admin/market-prices/summary', { token: adminToken });
    assert.ok(summary.data.importedRecordCount >= 2);
    assert.ok(summary.data.latestArrivalDate);
    assert.ok(summary.data.latestImportDate);
  });

  it('filters farmer results by crop, Uttar Pradesh district group and arrival date', async () => {
    const now = new Date();
    const checkedSeason = await ProcurementSeason.findOne({
      _id: season._id,
      isActive: true,
      startDate: { $lte: now },
      endDate: { $gte: now },
      jurisdiction: /^Uttar Pradesh$/i,
    }).lean();
    assert.ok(checkedSeason, 'test season must be active in Uttar Pradesh');
    const checkedRate = await CropRate.findOne({
      crop: wheat._id,
      season: season._id,
      isActive: true,
      'approval.status': 'approved',
      effectiveFrom: { $lte: now },
      $and: [
        { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: now } }] },
        { $or: [{ centre: null }, { centre: { $exists: false } }] },
      ],
    }).lean();
    assert.ok(checkedRate, 'test rate must be applicable for the current season');
    const path = `/api/v1/farmer/market-prices?cropId=${wheat._id}&district=Meerut&arrivalDateFrom=2026-09-01&arrivalDateTo=2026-09-01`;
    const response = await request(path, { token: farmerToken });
    assert.equal(response.status, 200);
    assert.equal(response.data.records.length, 1);
    assert.equal(response.data.records[0].commodity, commodityName);
    assert.equal(response.data.records[0].district, 'Meerut');
    assert.equal(response.data.records[0].source, 'data.gov.in');
    assert.equal(response.data.records[0].arrivalDateRaw, '01/09/2026');
    assert.equal(response.data.crop.nameHi, 'गेहूं परीक्षण');
    assert.ok(response.data.governmentRate, JSON.stringify({ crop: response.data.crop, rate: rate.toObject(), season: season.toObject() }));
    assert.equal(response.data.governmentRate.amount.$numberDecimal, rate.procurementRate.toString());
    assert.equal(response.data.comparison.available, false);
    assert.equal(response.data.comparison.difference, null);
    assert.equal(response.data.mandiPriceUnit.verified, false);

    const nearby = await request(`/api/v1/farmer/market-prices?cropId=${wheat._id}&district=Meerut`, { token: farmerToken });
    assert.equal(nearby.data.records.length, 2);
    assert.ok(nearby.data.records.every((record) => record.state === 'Uttar Pradesh'));
    const sortedNearby = await request(`/api/v1/farmer/market-prices?cropId=${wheat._id}&district=Meerut&sort=asc`, { token: farmerToken });
    assert.equal(sortedNearby.data.records[0].modalPrice.$numberDecimal, '2450');
    const ownDistrict = await request(`/api/v1/farmer/market-prices?cropId=${wheat._id}&district=Meerut&includeNearby=false&sort=asc`, { token: farmerToken });
    assert.equal(ownDistrict.data.records.length, 1);
    assert.equal(ownDistrict.data.records[0].district, 'Meerut');
    const riceResults = await request(`/api/v1/farmer/market-prices?cropId=${rice._id}&district=Meerut`, { token: farmerToken });
    assert.deepEqual(riceResults.data.records, []);
    assert.equal(riceResults.data.recentRecordsAvailable, false);
  });

  it('rejects unauthorized farmer reads and returns imported records to admins', async () => {
    assert.equal((await request('/api/v1/farmer/market-prices', { token: operatorToken })).status, 403);
    assert.equal((await request('/api/v1/farmer/market-prices')).status, 401);
    const adminList = await request(`/api/v1/admin/market-prices?district=Meerut&state=Uttar%20Pradesh&commodity=${encodeURIComponent(commodityName)}`, { token: adminToken });
    assert.equal(adminList.status, 200);
    assert.equal(adminList.data.total, 1);
  });
});
