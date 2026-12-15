import { readSheet } from 'read-excel-file/node';
import { ProcurementCentre } from '../models/ProcurementCentre.js';

const MAX_RECORDS = 500;
const requiredHeaders = [
  'Centre Name',
  'Centre Code',
  'District',
  'State',
  'Address',
  'Latitude',
  'Longitude',
  'Operating Hours Start',
  'Operating Hours End',
];
const columns = {
  'Centre Name': 'name',
  'Centre Name (Hindi)': 'nameHi',
  'Centre Code': 'centreCode',
  Village: 'village',
  District: 'district',
  State: 'state',
  'PIN Code': 'pinCode',
  Address: 'address',
  'Contact Number': 'contactNumber',
  Latitude: 'latitude',
  Longitude: 'longitude',
  Status: 'status',
  'Operating Hours Start': 'openingTime',
  'Operating Hours End': 'closingTime',
};

function requestError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

function parseCsv(buffer) {
  const input = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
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
      if (character === '\r' && input[index + 1] === '\n') index += 1;
    } else {
      cell += character;
    }
  }

  if (quoted) throw requestError('CSV file has an unclosed quoted field', 400);
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function cellText(value, column) {
  if (value == null) return '';
  if (value instanceof Date && ['openingTime', 'closingTime'].includes(column)) {
    return `${String(value.getUTCHours()).padStart(2, '0')}:${String(value.getUTCMinutes()).padStart(2, '0')}`;
  }
  return String(value).trim();
}

function normalizeHeader(value) {
  return cellText(value).toLowerCase().replace(/[\s_-]+/g, ' ');
}

function isBlankRow(values) {
  return values.every((value) => cellText(value) === '');
}

function getFileExtension(req) {
  const fileName = req.get('x-file-name') || '';
  let decodedName;
  try {
    decodedName = decodeURIComponent(fileName);
  } catch {
    throw requestError('The uploaded file name is invalid', 400);
  }
  const name = decodedName.split(/[\\/]/).pop();
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (!['.csv', '.xlsx'].includes(extension)) {
    throw requestError('Only CSV and XLSX files are supported', 415);
  }
  return extension;
}

async function readUpload(req) {
  const extension = getFileExtension(req);
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw requestError('The uploaded file is empty', 400);
  }

  let rows;
  try {
    rows = extension === '.csv'
      ? parseCsv(req.body)
      : await readSheet(req.body);
  } catch (error) {
    if (error.statusCode) throw error;
    throw requestError('Could not read the file. Check that it is a valid CSV or XLSX file.', 400);
  }
  if (!rows.length) throw requestError('The file has no header row', 400);

  const normalizedHeaders = rows[0].map(normalizeHeader);
  const duplicateHeaders = normalizedHeaders.filter(
    (header, index) => header && normalizedHeaders.indexOf(header) !== index,
  );
  if (duplicateHeaders.length) throw requestError('The file contains duplicate column headings', 400);

  const headerIndexes = new Map(normalizedHeaders.map((header, index) => [header, index]));
  const missingHeaders = requiredHeaders.filter((header) => !headerIndexes.has(normalizeHeader(header)));
  if (missingHeaders.length) {
    throw requestError(`Missing required columns: ${missingHeaders.join(', ')}`, 400);
  }

  const records = [];
  for (let index = 1; index < rows.length; index += 1) {
    const values = rows[index] || [];
    if (isBlankRow(values)) continue;
    if (records.length >= MAX_RECORDS) {
      throw requestError(`A maximum of ${MAX_RECORDS} records can be uploaded at once`, 413);
    }
    const raw = {};
    for (const [header, key] of Object.entries(columns)) {
      const position = headerIndexes.get(normalizeHeader(header));
      raw[key] = position == null ? '' : cellText(values[position], key);
    }
    records.push({ rowNumber: index + 1, raw });
  }

  if (!records.length) throw requestError('The file contains a header but no data records', 400);
  return records;
}

function numberValue(value) {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

function validationMessages(error) {
  const labels = {
    name: 'Centre name',
    nameHi: 'Centre name (Hindi)',
    centreCode: 'Centre code',
    'address.line1': 'Address',
    district: 'District',
    state: 'State',
    'location.coordinates': 'Latitude and longitude',
    'operatingHours.start': 'Operating Hours Start',
    'operatingHours.end': 'Operating Hours End',
  };
  return Object.values(error.errors).map((item) => {
    if (item.kind === 'required') return `${labels[item.path] || item.path} is required`;
    if (item.path.startsWith('location.coordinates')) {
      return 'Latitude and longitude must be valid numbers within their allowed ranges';
    }
    return item.message;
  });
}

async function validateRows(records) {
  const results = [];
  for (const { rowNumber, raw } of records) {
    const statusValue = raw.status.toLowerCase();
    const isActive = statusValue === '' || statusValue === 'active';
    const statusError = statusValue && !['active', 'inactive'].includes(statusValue)
      ? 'Status must be Active or Inactive'
      : '';
    const fields = {
      name: raw.name,
      nameHi: raw.nameHi || undefined,
      centreCode: raw.centreCode.toUpperCase(),
      address: {
        line1: raw.address,
        village: raw.village || undefined,
        pinCode: raw.pinCode || undefined,
      },
      contactNumber: raw.contactNumber || undefined,
      district: raw.district,
      state: raw.state,
      location: {
        type: 'Point',
        coordinates: [numberValue(raw.longitude), numberValue(raw.latitude)],
      },
      operatingHours: { start: raw.openingTime, end: raw.closingTime },
      isActive,
    };
    const document = new ProcurementCentre(fields);
    const reasons = statusError ? [statusError] : [];
    try {
      await document.validate();
    } catch (error) {
      if (error.name !== 'ValidationError') throw error;
      reasons.push(...validationMessages(error));
    }

    const outcome = reasons.length ? 'invalid' : 'ready';
    results.push({
      rowNumber,
      centreName: raw.name,
      centreNameHi: raw.nameHi,
      centreCode: raw.centreCode,
      village: raw.village,
      district: raw.district,
      state: raw.state,
      pinCode: raw.pinCode,
      centreStatus: raw.status || 'Active',
      outcome,
      reason: reasons.join('; '),
      codeKey: /^[A-Z0-9]{3,12}$/.test(raw.centreCode.toUpperCase())
        ? raw.centreCode.toUpperCase()
        : '',
      document: outcome === 'ready' ? document : null,
    });
  }

  const firstRowByCode = new Map();
  for (const row of results) {
    if (!row.codeKey) continue;
    if (firstRowByCode.has(row.codeKey)) {
      if (row.outcome === 'ready') {
        row.outcome = 'duplicate';
        row.reason = `Centre code is repeated in this file (first listed on row ${firstRowByCode.get(row.codeKey)})`;
        row.document = null;
      }
    } else {
      firstRowByCode.set(row.codeKey, row.rowNumber);
    }
  }

  const candidateCodes = [...new Set(
    results.filter((row) => row.outcome === 'ready').map((row) => row.codeKey),
  )];
  if (candidateCodes.length) {
    const existingCentres = await ProcurementCentre.find({ centreCode: { $in: candidateCodes } })
      .select('centreCode')
      .lean();
    const existingCodes = new Set(existingCentres.map((centre) => centre.centreCode.toUpperCase()));
    for (const row of results) {
      if (row.outcome === 'ready' && existingCodes.has(row.codeKey)) {
        row.outcome = 'duplicate';
        row.reason = 'Centre code already exists in MongoDB; existing centre was not changed';
        row.document = null;
      }
    }
  }
  return results;
}

function publicRows(rows) {
  return rows.map((row) => ({
    rowNumber: row.rowNumber,
    centreName: row.centreName,
    centreNameHi: row.centreNameHi,
    centreCode: row.centreCode,
    village: row.village,
    district: row.district,
    state: row.state,
    pinCode: row.pinCode,
    centreStatus: row.centreStatus,
    outcome: row.outcome,
    reason: row.reason,
  }));
}

function previewSummary(rows) {
  return {
    totalRecords: rows.length,
    readyToImport: rows.filter((row) => row.outcome === 'ready').length,
    duplicateRecordsSkipped: rows.filter((row) => row.outcome === 'duplicate').length,
    invalidRecords: rows.filter((row) => row.outcome === 'invalid').length,
  };
}

export async function previewCentreImport(req, res) {
  const rows = await validateRows(await readUpload(req));
  return res.json({
    message: 'Review the preview before importing',
    summary: previewSummary(rows),
    rows: publicRows(rows),
  });
}

export async function importCentres(req, res) {
  const rows = await validateRows(await readUpload(req));
  for (const row of rows) {
    if (row.outcome !== 'ready') continue;
    try {
      await row.document.save();
      row.outcome = 'imported';
      row.reason = '';
    } catch (error) {
      if (error?.code === 11000) {
        row.outcome = 'duplicate';
        row.reason = 'Centre code already exists in MongoDB; existing centre was not changed';
      } else if (error?.name === 'ValidationError') {
        row.outcome = 'invalid';
        row.reason = validationMessages(error).join('; ');
      } else {
        row.outcome = 'failed';
        row.reason = 'Database error while saving this record';
        console.error(`Bulk centre import failed on row ${row.rowNumber}:`, error.message);
      }
    }
  }

  const summary = {
    totalRecords: rows.length,
    successfullyImported: rows.filter((row) => row.outcome === 'imported').length,
    duplicateRecordsSkipped: rows.filter((row) => row.outcome === 'duplicate').length,
    invalidRecords: rows.filter((row) => row.outcome === 'invalid').length,
    failedRecords: rows.filter((row) => row.outcome === 'failed').length,
  };
  return res.json({
    message: 'Centre import completed',
    summary,
    rows: publicRows(rows),
  });
}
