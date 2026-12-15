import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { zipSync } from 'fflate';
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
const importHeaders = [
  'Centre Name', 'Centre Name (Hindi)', 'Centre Code', 'Village', 'District', 'State', 'PIN Code', 'Address',
  'Contact Number', 'Latitude', 'Longitude', 'Status', 'Operating Hours Start', 'Operating Hours End',
];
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

async function requestFile(path, { fileName, body, token, contentType } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType || (fileName.endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv'),
      'X-File-Name': encodeURIComponent(fileName),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body,
  });
  return { status: response.status, data: await response.json() };
}

function centreRow(code, overrides = {}) {
  return {
    'Centre Name': 'Bulk test centre',
    'Centre Name (Hindi)': 'थोक परीक्षण केंद्र',
    'Centre Code': code,
    Village: 'Demo Village',
    District: 'Lucknow',
    State: 'Uttar Pradesh',
    'PIN Code': '226001',
    Address: 'Main Road',
    'Contact Number': '9876543210',
    Latitude: '26.8467',
    Longitude: '80.9462',
    Status: 'Active',
    'Operating Hours Start': '09:00',
    'Operating Hours End': '17:00',
    ...overrides,
  };
}

function csvBuffer(rows) {
  return Buffer.from([
    importHeaders.join(','),
    ...rows.map((row) => importHeaders.map((header) => {
      const value = String(row[header] ?? '');
      return `"${value.replaceAll('"', '""')}"`;
    }).join(',')),
  ].join('\r\n'), 'utf8');
}

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]);
}

function xlsxBuffer(rows) {
  const columnName = (index) => {
    let value = '';
    for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) {
      value = String.fromCharCode(65 + ((number - 1) % 26)) + value;
    }
    return value;
  };
  const sheetRows = [importHeaders, ...rows].map((row, rowIndex) => {
    const cells = importHeaders.map((header, columnIndex) => {
      const value = rowIndex === 0 ? header : row[header] ?? '';
      const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
      return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
    }).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Centres" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  const zipFiles = Object.fromEntries(
    Object.entries(files).map(([name, content]) => [name, Buffer.from(content)]),
  );
  return Buffer.from(zipSync(zipFiles));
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
    nameHi: 'डेमो खरीद केंद्र',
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
    const missingHindi = await request('/api/v1/admin/centres', {
      method: 'POST',
      token: adminToken,
      body: { ...centrePayload(`H${stamp}`.slice(0, 12)), nameHi: undefined },
    });
    assert.equal(missingHindi.status, 400);

    const code = `C${stamp}`.slice(0, 12);
    const added = await request('/api/v1/admin/centres', {
      method: 'POST',
      token: adminToken,
      body: centrePayload(code),
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.centre.nameHi, 'डेमो खरीद केंद्र');
    assert.equal(added.data.centre.address.village, 'Demo Village');
    created.centres.push(added.data.centre._id);

    const updated = await request(`/api/v1/admin/centres/${added.data.centre._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...centrePayload(code), name: 'Updated demo centre', nameHi: 'अपडेटेड केंद्र', district: 'Kanpur' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.centre.name, 'Updated demo centre');
    assert.equal(updated.data.centre.nameHi, 'अपडेटेड केंद्र');
    assert.equal(updated.data.centre.district, 'Kanpur');

    const deactivated = await request(`/api/v1/admin/centres/${added.data.centre._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.centre.isActive, false);
  });

  it('previews and imports CSV centres without changing existing centres', async () => {
    const existingCode = `M${stamp}`.slice(0, 12);
    const existing = await ProcurementCentre.create({
      centreCode: existingCode,
      name: 'Manually entered centre',
      nameHi: 'मैन्युअल केंद्र',
      address: { line1: 'Original road', village: 'Original village', pinCode: '226001' },
      district: 'Lucknow',
      state: 'Uttar Pradesh',
      contactNumber: '9876543210',
      location: { type: 'Point', coordinates: [80.9462, 26.8467] },
      operatingHours: { start: '09:00', end: '17:00' },
    });
    created.centres.push(existing._id);

    const newCode = `N${stamp}`.slice(0, 12);
    const csv = csvBuffer([
      centreRow(existingCode, { 'Centre Name': 'Do not replace existing' }),
      centreRow(newCode),
      centreRow(newCode, { 'Centre Name': 'Repeated row' }),
      centreRow(`P${stamp}`.slice(0, 12), { 'PIN Code': '12345' }),
      centreRow(`Q${stamp}`.slice(0, 12), { Latitude: '91' }),
      centreRow(`R${stamp}`.slice(0, 12), { 'Centre Name': '' }),
      centreRow(`S${stamp}`.slice(0, 12), { 'Contact Number': '12345' }),
      centreRow(`T${stamp}`.slice(0, 12), { Status: 'Paused' }),
      centreRow(`V${stamp}`.slice(0, 12), { Longitude: '181' }),
    ]);

    const preview = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'centres.csv', body: csv, token: adminToken,
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.summary.totalRecords, 9);
    assert.equal(preview.data.summary.readyToImport, 1);
    assert.equal(preview.data.summary.duplicateRecordsSkipped, 2);
    assert.equal(preview.data.summary.invalidRecords, 6);
    assert.equal(preview.data.rows[0].rowNumber, 2);
    assert.equal(preview.data.rows[0].centreNameHi, 'थोक परीक्षण केंद्र');
    assert.match(preview.data.rows[0].reason, /already exists/);
    assert.match(preview.data.rows[3].reason, /PIN code must be 6 digits/);
    assert.match(preview.data.rows[4].reason, /latitude and longitude/i);
    assert.match(preview.data.rows[6].reason, /contact number/i);
    assert.match(preview.data.rows[7].reason, /Status must be Active or Inactive/);

    const imported = await requestFile('/api/v1/admin/centres/import', {
      fileName: 'centres.csv', body: csv, token: adminToken,
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.data.summary.successfullyImported, 1);
    assert.equal(imported.data.summary.duplicateRecordsSkipped, 2);
    const inserted = await ProcurementCentre.findOne({ centreCode: newCode });
    assert.ok(inserted);
    assert.equal(inserted.nameHi, 'थोक परीक्षण केंद्र');
    created.centres.push(inserted._id);
    const unchanged = await ProcurementCentre.findById(existing._id);
    assert.equal(unchanged.name, 'Manually entered centre');
    assert.equal(unchanged.address.line1, 'Original road');
  });

  it('imports XLSX centre files', async () => {
    const code = `X${stamp}`.slice(0, 12);
    const response = await requestFile('/api/v1/admin/centres/import', {
      fileName: 'centres.xlsx',
      body: xlsxBuffer([centreRow(code, { Status: 'Inactive' })]),
      token: adminToken,
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.summary.successfullyImported, 1);
    const inserted = await ProcurementCentre.findOne({ centreCode: code });
    assert.ok(inserted);
    assert.equal(inserted.isActive, false);
    created.centres.push(inserted._id);
  });

  it('rejects empty and unsupported files and protects import routes by role', async () => {
    const empty = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'empty.csv', body: Buffer.alloc(0), token: adminToken,
    });
    assert.equal(empty.status, 400);

    const unsupported = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'centres.xls', body: Buffer.from('data'), token: adminToken,
    });
    assert.equal(unsupported.status, 415);

    const missingHeader = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'missing-header.csv',
      body: Buffer.from('Centre Name,Centre Code\nCentre,ABC1'),
      token: adminToken,
    });
    assert.equal(missingHeader.status, 400);
    assert.match(missingHeader.data.message, /Missing required columns/);

    const tooManyRecords = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'too-many.csv',
      body: csvBuffer(Array.from({ length: 501 }, (_, index) => centreRow(`B${String(index).padStart(4, '0')}`))),
      token: adminToken,
    });
    assert.equal(tooManyRecords.status, 413);
    assert.match(tooManyRecords.data.message, /maximum of 500 records/);

    const tooLarge = await requestFile('/api/v1/admin/centres/import/preview', {
      fileName: 'too-large.csv',
      body: Buffer.alloc(2 * 1024 * 1024 + 1),
      token: adminToken,
    });
    assert.equal(tooLarge.status, 413);

    for (const token of [farmerToken, operatorToken]) {
      const denied = await requestFile('/api/v1/admin/centres/import', {
        fileName: 'centres.csv', body: csvBuffer([centreRow(`Z${stamp}`.slice(0, 12))]), token,
      });
      assert.equal(denied.status, 403);
    }
  });

  it('adds and updates crops', async () => {
    const missingHindi = await request('/api/v1/admin/crops', {
      method: 'POST',
      token: adminToken,
      body: { cropCode: `M${stamp}`.slice(0, 12), name: 'Missing Hindi', unit: 'quintal', nameHi: undefined },
    });
    assert.equal(missingHindi.status, 400);

    const cropCode = `T${stamp}`.slice(0, 12);
    const added = await request('/api/v1/admin/crops', {
      method: 'POST',
      token: adminToken,
      body: { cropCode, name: 'Test Wheat', nameHi: 'परीक्षण गेहूं', unit: 'quintal', description: 'Initial crop description' },
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.crop.nameHi, 'परीक्षण गेहूं');
    created.crops.push(added.data.crop._id);

    const updated = await request(`/api/v1/admin/crops/${added.data.crop._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { cropCode, name: 'Updated Test Wheat', nameHi: 'अपडेटेड गेहूं', unit: 'kilogram', description: 'Updated description' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.crop.name, 'Updated Test Wheat');
    assert.equal(updated.data.crop.nameHi, 'अपडेटेड गेहूं');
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
    const inactiveSeason = await ProcurementSeason.create({
      name: `Inactive admin test ${stamp}`,
      startDate: new Date('2025-04-01T00:00:00.000Z'),
      endDate: new Date('2025-09-30T00:00:00.000Z'),
      isActive: false,
    });
    created.seasons.push(inactiveSeason._id);
    const availableSeasons = await request('/api/v1/admin/seasons', { token: adminToken });
    assert.ok(availableSeasons.data.seasons.some((item) => item._id === String(season._id)));
    assert.ok(!availableSeasons.data.seasons.some((item) => item._id === String(inactiveSeason._id)));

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
