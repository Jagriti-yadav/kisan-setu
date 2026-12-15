import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Crop } from '../models/Crop.js';
import { CropRate } from '../models/CropRate.js';
import { MarketPrice } from '../models/MarketPrice.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { compareDecimal } from '../utils/decimal.js';

export const MARKET_PRICE_HEADERS = [
  'State',
  'District',
  'Market',
  'Commodity',
  'Variety',
  'Grade',
  'Arrival_Date',
  'Min_x0020_Price',
  'Max_x0020_Price',
  'Modal_x0020_Price',
];

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 50000;
const ALLOWED_DISTRICTS = ['Meerut', 'Muzaffarnagar', 'Baghpat', 'Ghaziabad', 'Hapur'];
const MARKET_PRICE_SOURCE = 'data.gov.in';

function requestError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function parseCsv(input) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const text = input.replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\n' || character === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      cell += character;
    }
  }
  if (quoted) throw requestError('CSV has an unclosed quoted field');
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parseArrivalDate(value) {
  const raw = value.trim();
  let year;
  let month;
  let day;
  let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [, year, month, day] = match;
  } else {
    match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (!match) return null;
    [, day, month, year] = match;
  }
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) return null;
  return date;
}

function canonicalPrice(value) {
  const [whole, fraction = ''] = value.split('.');
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '') || '0';
  const normalizedFraction = fraction.replace(/0+$/, '');
  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole;
}

function sourceKey(record) {
  const canonical = [
    record.state, record.district, record.market, record.commodity,
    record.variety, record.grade, record.arrivalDate.toISOString().slice(0, 10),
    canonicalPrice(record.minPrice), canonicalPrice(record.maxPrice), canonicalPrice(record.modalPrice),
  ].map((value) => String(value).trim().toLocaleLowerCase('en-IN')).join('\u001f');
  return createHash('sha256').update(canonical).digest('hex');
}

function isBlankRow(values) {
  return values.every((value) => String(value ?? '').trim() === '');
}

function validateCsv(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw requestError('The CSV file is empty');
  if (buffer.length > MAX_FILE_BYTES) throw requestError('CSV file size must not exceed 8 MB', 413);
  const rows = parseCsv(buffer.toString('utf8'));
  if (!rows.length) throw requestError('CSV has no header row');

  const headers = rows[0].map((value) => String(value ?? '').trim());
  const duplicates = headers.filter((value, index) => value && headers.indexOf(value) !== index);
  if (duplicates.length) throw requestError('CSV contains duplicate column headers');
  const missing = MARKET_PRICE_HEADERS.filter((header) => !headers.includes(header));
  const unexpected = headers.filter((header) => !MARKET_PRICE_HEADERS.includes(header));
  if (missing.length || unexpected.length || headers.length !== MARKET_PRICE_HEADERS.length) {
    const details = [];
    if (missing.length) details.push(`Missing: ${missing.join(', ')}`);
    if (unexpected.length) details.push(`Unexpected: ${unexpected.join(', ')}`);
    throw requestError(`CSV headers do not match the data.gov.in dataset. ${details.join('. ')}`);
  }

  const positions = new Map(headers.map((header, index) => [header, index]));
  const records = [];
  for (let index = 1; index < rows.length; index += 1) {
    const values = rows[index] || [];
    if (isBlankRow(values)) continue;
    if (records.length >= MAX_ROWS) throw requestError(`A maximum of ${MAX_ROWS} rows can be uploaded`, 413);
    const rowNumber = index + 1;
    const reasons = [];
    if (values.length !== headers.length) reasons.push(`Expected ${headers.length} columns but found ${values.length}`);
    const read = (header) => String(values[positions.get(header)] ?? '').trim();
    const state = read('State');
    const district = read('District');
    const market = read('Market');
    const commodity = read('Commodity');
    for (const [label, value] of [['State', state], ['District', district], ['Market', market], ['Commodity', commodity]]) {
      if (!value) reasons.push(`${label} is required`);
    }
    const arrivalDateRaw = read('Arrival_Date');
    const arrivalDate = parseArrivalDate(arrivalDateRaw);
    if (!arrivalDate) reasons.push('Arrival_Date must be a valid date (DD/MM/YYYY or YYYY-MM-DD)');
    const numericFields = [
      ['Min_x0020_Price', 'minPrice'],
      ['Max_x0020_Price', 'maxPrice'],
      ['Modal_x0020_Price', 'modalPrice'],
    ];
    const numeric = {};
    for (const [header, key] of numericFields) {
      const raw = read(header);
      if (!/^\d+(?:\.\d{1,4})?$/.test(raw) || !Number.isFinite(Number(raw))) {
        reasons.push(`${header} must be a non-negative number`);
      } else {
        numeric[key] = raw;
      }
    }
    if (numeric.minPrice && numeric.maxPrice && compareDecimal(numeric.minPrice, numeric.maxPrice) > 0) {
      reasons.push('Minimum price must not exceed maximum price');
    }
    if (
      numeric.minPrice && numeric.maxPrice && numeric.modalPrice &&
      (compareDecimal(numeric.modalPrice, numeric.minPrice) < 0 || compareDecimal(numeric.modalPrice, numeric.maxPrice) > 0)
    ) reasons.push('Modal price must be within the minimum and maximum range');

    const record = {
      state,
      district,
      market,
      commodity,
      variety: read('Variety'),
      grade: read('Grade'),
      arrivalDate,
      arrivalDateRaw,
      minPrice: numeric.minPrice,
      maxPrice: numeric.maxPrice,
      modalPrice: numeric.modalPrice,
      source: MARKET_PRICE_SOURCE,
      importedAt: new Date(),
    };
    const key = !reasons.length ? sourceKey(record) : '';
    records.push({
      rowNumber,
      status: reasons.length ? 'invalid' : 'valid',
      errors: reasons,
      record: reasons.length ? null : { ...record, sourceKey: key },
      sourceKey: key,
    });
  }
  if (!records.length) throw requestError('CSV contains a header but no data rows');
  return records;
}

async function identifyDuplicates(rows) {
  const firstRowByKey = new Map();
  for (const row of rows) {
    if (row.status !== 'valid') continue;
    if (firstRowByKey.has(row.sourceKey)) {
      row.status = 'duplicate';
      row.errors = [`Duplicate of row ${firstRowByKey.get(row.sourceKey)} in this file`];
      row.record = null;
    } else {
      firstRowByKey.set(row.sourceKey, row.rowNumber);
    }
  }
  const keys = [...firstRowByKey.keys()];
  if (!keys.length) return rows;
  const existing = await MarketPrice.find({ sourceKey: { $in: keys } }).select('sourceKey').lean();
  const existingKeys = new Set(existing.map((item) => item.sourceKey));
  for (const row of rows) {
    if (row.status === 'valid' && existingKeys.has(row.sourceKey)) {
      row.status = 'duplicate';
      row.errors = ['Identical source record is already imported'];
      row.record = null;
    }
  }
  return rows;
}

function summary(rows) {
  return {
    totalRows: rows.length,
    validRows: rows.filter((row) => row.status === 'valid').length,
    invalidRows: rows.filter((row) => row.status === 'invalid').length,
    duplicateRows: rows.filter((row) => row.status === 'duplicate').length,
  };
}

function publicRows(rows) {
  return rows.map(({ rowNumber, status, errors, record }) => ({
    rowNumber,
    status,
    errors,
    ...(record ? { state: record.state, district: record.district, market: record.market, commodity: record.commodity } : {}),
  }));
}

function checkUpload(req) {
  const fileName = req.get('x-file-name') || '';
  let decoded;
  try {
    decoded = decodeURIComponent(fileName);
  } catch {
    throw requestError('The uploaded file name is invalid');
  }
  if (!decoded.split(/[\\/]/).pop().toLowerCase().endsWith('.csv')) {
    throw requestError('Only .csv files are supported', 415);
  }
  const contentType = (req.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!['text/csv', 'application/csv', 'application/vnd.ms-excel'].includes(contentType)) {
    throw requestError('Upload must use a CSV content type', 415);
  }
  return req.body;
}

export async function previewMarketPriceImport(req, res) {
  const rows = await identifyDuplicates(validateCsv(checkUpload(req)));
  return res.json({ summary: summary(rows), rows: publicRows(rows) });
}

export async function importMarketPrices(req, res) {
  const rows = await identifyDuplicates(validateCsv(checkUpload(req)));
  const candidates = rows.filter((row) => row.status === 'valid');
  let inserted = 0;
  if (candidates.length) {
    try {
      const documents = candidates.map((row) => row.record);
      const result = await MarketPrice.insertMany(documents, { ordered: false });
      inserted = result.length;
      for (const row of candidates) row.status = 'imported';
    } catch (error) {
      if (!error.writeErrors && error.code !== 11000) throw error;
      const failedIndexes = new Map((error.writeErrors || []).map((writeError) => [writeError.index, writeError]));
      const insertedIndexes = new Set((error.insertedDocs || []).map((document) => (
        candidates.findIndex((row) => String(row.record.sourceKey) === String(document.sourceKey))
      )));
      for (let index = 0; index < candidates.length; index += 1) {
        const row = candidates[index];
        const writeError = failedIndexes.get(index);
        if (writeError?.code === 11000) {
          row.status = 'duplicate';
          row.errors = ['Identical source record was imported concurrently'];
        } else if (insertedIndexes.has(index)) {
          row.status = 'imported';
          inserted += 1;
        } else if (writeError) {
          row.status = 'failed';
          row.errors = ['Database could not save this record'];
        }
      }
    }
  }
  const finalSummary = {
    ...summary(rows),
    importedRows: inserted,
    failedRows: rows.filter((row) => row.status === 'failed').length,
  };
  return res.json({ message: 'Market price import completed', summary: finalSummary, rows: publicRows(rows) });
}

function adminFilter(query) {
  const filter = {};
  for (const key of ['state', 'district', 'commodity']) {
    if (typeof query[key] === 'string' && query[key].trim()) {
      filter[key] = new RegExp(`^${query[key].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
  }
  const from = query.arrivalDateFrom;
  const to = query.arrivalDateTo;
  if (from || to) {
    filter.arrivalDate = {};
    if (from) filter.arrivalDate.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) filter.arrivalDate.$lte = new Date(`${to}T23:59:59.999Z`);
  }
  return filter;
}

function validDateQuery(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function listAdminMarketPrices(req, res) {
  for (const value of [req.query.arrivalDateFrom, req.query.arrivalDateTo].filter(Boolean)) {
    if (!validDateQuery(value)) throw requestError('Arrival date filters must use YYYY-MM-DD');
  }
  if (req.query.arrivalDateFrom && req.query.arrivalDateTo && req.query.arrivalDateFrom > req.query.arrivalDateTo) {
    throw requestError('Arrival date start must not be after end');
  }
  const filter = adminFilter(req.query);
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const direction = req.query.sort === 'asc' ? 1 : -1;
  const [records, total] = await Promise.all([
    MarketPrice.find(filter).select('-sourceKey').sort({ modalPrice: direction, arrivalDate: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    MarketPrice.countDocuments(filter),
  ]);
  return res.json({ records, page, limit, total });
}

export async function getMarketPriceImportSummary(req, res) {
  const [count, latest] = await Promise.all([
    MarketPrice.countDocuments({}),
    MarketPrice.findOne({}).sort({ arrivalDate: -1, importedAt: -1 }).select('arrivalDate importedAt source').lean(),
  ]);
  const latestImport = await MarketPrice.findOne({}).sort({ importedAt: -1 }).select('importedAt').lean();
  return res.json({
    importedRecordCount: count,
    latestArrivalDate: latest?.arrivalDate || null,
    latestImportDate: latestImport?.importedAt || null,
    source: latest?.source || MARKET_PRICE_SOURCE,
  });
}

function validFarmerDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function listFarmerMarketPrices(req, res) {
  const cropId = req.query.cropId;
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  const from = req.query.arrivalDateFrom;
  const to = req.query.arrivalDateTo;
  if (!mongoose.isValidObjectId(cropId)) throw requestError('Select a valid crop');
  if (!ALLOWED_DISTRICTS.includes(district)) throw requestError('Select a supported Uttar Pradesh district');
  if (!validFarmerDate(from) || !validFarmerDate(to) || (from && to && from > to)) {
    throw requestError('Arrival date range is invalid');
  }
  const crop = await Crop.findOne({ _id: cropId, isActive: true }).select('name nameHi unit').lean();
  if (!crop) throw requestError('Selected crop is not active', 404);
  const includeNearby = req.query.includeNearby !== 'false';
  const districts = includeNearby ? ALLOWED_DISTRICTS : [district];
  const filter = {
    state: /^Uttar Pradesh$/i,
    district: { $in: districts.map((name) => new RegExp(`^${name}$`, 'i')) },
    commodity: new RegExp(`^${crop.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  };
  if (from || to) {
    filter.arrivalDate = {};
    if (from) filter.arrivalDate.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) filter.arrivalDate.$lte = new Date(`${to}T23:59:59.999Z`);
  }
  const recentArrivalDateFilter = { ...(filter.arrivalDate || {}) };
  const recentCutoff = new Date(Date.now() - 30 * 86400000);
  if (!recentArrivalDateFilter.$gte || recentArrivalDateFilter.$gte < recentCutoff) {
    recentArrivalDateFilter.$gte = recentCutoff;
  }
  const direction = req.query.sort === 'asc' ? 1 : -1;
  const [records, latest, recentCount] = await Promise.all([
    MarketPrice.find(filter).select('-sourceKey').sort({ modalPrice: direction, arrivalDate: -1 }).limit(500).lean(),
    MarketPrice.find(filter).sort({ arrivalDate: -1 }).select('arrivalDate importedAt source').lean().then((items) => items[0] || null),
    MarketPrice.countDocuments({ ...filter, arrivalDate: recentArrivalDateFilter }),
  ]);
  const now = new Date();
  const activeSeasons = await ProcurementSeason.find({
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now },
    jurisdiction: /^Uttar Pradesh$/i,
  }).sort({ endDate: -1 }).select('_id name').lean();
  const rate = activeSeasons.length
    ? await CropRate.findOne({
      crop: crop._id,
      season: { $in: activeSeasons.map((item) => item._id) },
      isActive: true,
      'approval.status': 'approved',
      effectiveFrom: { $lte: now },
      $and: [
        { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: now } }] },
        { $or: [{ centre: null }, { centre: { $exists: false } }] },
      ],
    }).sort({ effectiveFrom: -1 }).select('season procurementRate effectiveFrom effectiveTo officialSource').lean()
    : null;
  const season = rate && activeSeasons.find((item) => String(item._id) === String(rate.season));
  return res.json({
    records,
    crop: { id: crop._id, name: crop.name, nameHi: crop.nameHi, unit: crop.unit },
    requestedDistrict: district,
    districts,
    source: MARKET_PRICE_SOURCE,
    latestArrivalDate: latest?.arrivalDate || null,
    latestImportDate: latest?.importedAt || null,
    recentRecordsAvailable: recentCount > 0,
    governmentRate: rate ? {
      amount: rate.procurementRate,
      unit: 'quintal',
      season: season.name,
      source: rate.officialSource,
    } : null,
    mandiPriceUnit: { label: 'Unit unverified in the source dataset documentation', verified: false },
    comparison: { available: false, difference: null, reason: 'Mandi price unit could not be verified against accessible source documentation.' },
  });
}

export const marketPriceTestHelpers = { parseCsv, parseArrivalDate, validateCsv, sourceKey };
