import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Crop } from '../models/Crop.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';

const cropNames = [
  { code: 'WHEAT', name: 'Wheat', nameHi: 'गेहूं' },
  { code: 'RICE', name: 'Rice', nameHi: 'चावल' },
  { code: 'MUSTARD', name: 'Mustard', nameHi: 'सरसों' },
  { code: 'MAZ001', name: 'Maize', nameHi: 'मक्का' },
];

const centreNames = [
  { code: 'BRL001', name: 'Bareilly Procurement Centre', nameHi: 'बरेली खरीद केंद्र' },
  { code: 'BIJ001', name: 'Bijnor Procurement Centre', nameHi: 'बिजनौर खरीद केंद्र' },
  { code: 'GZB001', name: 'Ghaziabad Procurement Centre', nameHi: 'गाज़ियाबाद खरीद केंद्र' },
  { code: 'HPR001', name: 'Hapur Procurement Centre', nameHi: 'हापुड़ खरीद केंद्र' },
  { code: 'MRT001', name: 'Meerut Procurement Centre', nameHi: 'मेरठ खरीद केंद्र' },
  { code: 'MRT002', name: 'Modipuram Procurement Centre', nameHi: 'मोदीपुरम खरीद केंद्र' },
  { code: 'MRD001', name: 'Moradabad Procurement Centre', nameHi: 'मुरादाबाद खरीद केंद्र' },
  { code: 'MZN001', name: 'Muzaffarnagar Procurement Centre', nameHi: 'मुज़फ्फ़रनगर खरीद केंद्र' },
  { code: 'RMP001', name: 'Rampur Procurement Centre', nameHi: 'रामपुर खरीद केंद्र' },
  { code: 'SRE001', name: 'Saharanpur Procurement Centre', nameHi: 'सहारनपुर खरीद केंद्र' },
];

function normalizeName(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function nameMap(entries) {
  const byCode = new Map();
  const byName = new Map();
  for (const entry of entries) {
    byCode.set(entry.code.toUpperCase(), entry.nameHi);
    byName.set(normalizeName(entry.name), entry.nameHi);
  }
  return { byCode, byName };
}

function hasHindiName(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

async function backfill({ model, entries, codeField, label }) {
  const { byCode, byName } = nameMap(entries);
  const records = await model.find().select(`${codeField} name nameHi`).lean();
  const summary = {
    total: records.length,
    updated: 0,
    skippedExisting: 0,
    skippedUnmapped: 0,
    actions: [],
  };

  for (const record of records) {
    const code = String(record[codeField] || '').toUpperCase();
    const name = record.name || '';
    const display = `${label} ${code || record._id} "${name}"`;

    if (hasHindiName(record.nameHi)) {
      summary.skippedExisting += 1;
      summary.actions.push(`skip  ${display} (already has "${record.nameHi}")`);
      continue;
    }

    const nameHi = byCode.get(code) || byName.get(normalizeName(name));
    if (!nameHi) {
      summary.skippedUnmapped += 1;
      summary.actions.push(`skip  ${display} (no Hindi mapping)`);
      continue;
    }

    const result = await model.updateOne(
      {
        _id: record._id,
        $or: [
          { nameHi: { $exists: false } },
          { nameHi: null },
          { nameHi: '' },
          { nameHi: /^\s*$/ },
        ],
      },
      { $set: { nameHi } },
    );

    if (result.modifiedCount) {
      summary.updated += 1;
      summary.actions.push(`set   ${display} -> "${nameHi}"`);
    } else {
      summary.skippedExisting += 1;
      summary.actions.push(`skip  ${display} (already has a Hindi name)`);
    }
  }

  return summary;
}

function printSummary(title, summary) {
  console.log(`\n${title}`);
  console.log(`Total records: ${summary.total}`);
  console.log(`Updated: ${summary.updated}`);
  console.log(`Skipped (existing Hindi name): ${summary.skippedExisting}`);
  console.log(`Skipped (no mapping): ${summary.skippedUnmapped}`);
  for (const action of summary.actions) console.log(action);
}

await connectDatabase();
try {
  const crops = await backfill({
    model: Crop,
    entries: cropNames,
    codeField: 'cropCode',
    label: 'Crop',
  });
  const centres = await backfill({
    model: ProcurementCentre,
    entries: centreNames,
    codeField: 'centreCode',
    label: 'Centre',
  });
  printSummary('Crop Hindi names', crops);
  printSummary('Procurement centre Hindi names', centres);
} finally {
  await disconnectDatabase();
}
