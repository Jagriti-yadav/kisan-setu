import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Crop } from '../models/Crop.js';
import { ProcurementCentre } from '../models/ProcurementCentre.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';
import { ProcurementSlot } from '../models/ProcurementSlot.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development sample data cannot be seeded in production');
}

const sampleCrops = [
  { cropCode: 'WHEAT', name: 'Wheat', nameHi: 'गेहूं', category: 'Cereal', unit: 'quintal' },
  { cropCode: 'RICE', name: 'Rice', nameHi: 'चावल', category: 'Cereal', unit: 'quintal' },
  { cropCode: 'MUSTARD', name: 'Mustard', nameHi: 'सरसों', category: 'Oilseed', unit: 'quintal' },
];
const sampleSeasons = [
  {
    name: 'KisanSetu Demo 2026-27',
    startDate: new Date('2026-04-01T00:00:00.000Z'),
    endDate: new Date('2027-03-31T00:00:00.000Z'),
    jurisdiction: 'Demo',
  },
  {
    name: 'Rabi 2026-27',
    startDate: new Date('2026-10-01T00:00:00.000Z'),
    endDate: new Date('2027-03-31T00:00:00.000Z'),
    jurisdiction: 'Uttar Pradesh',
  },
  {
    name: 'Kharif 2026',
    startDate: new Date('2026-06-01T00:00:00.000Z'),
    endDate: new Date('2026-10-31T00:00:00.000Z'),
    jurisdiction: 'Uttar Pradesh',
  },
  {
    name: 'Rabi 2025-26',
    startDate: new Date('2025-10-01T00:00:00.000Z'),
    endDate: new Date('2026-03-31T00:00:00.000Z'),
    jurisdiction: 'Uttar Pradesh',
  },
  {
    name: 'Kharif 2025',
    startDate: new Date('2025-06-01T00:00:00.000Z'),
    endDate: new Date('2025-10-31T00:00:00.000Z'),
    jurisdiction: 'Uttar Pradesh',
  },
];

function dateKeyInTimezone(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function nextProcurementDates(centre, now = new Date()) {
  const timeZone = centre.settings?.timezone || env.defaultTimezone;
  const firstDate = new Date(`${dateKeyInTimezone(now, timeZone)}T00:00:00.000Z`);
  firstDate.setUTCDate(firstDate.getUTCDate() + 1);
  return Array.from({ length: 14 }, (_, dayOffset) => {
    const date = new Date(firstDate);
    date.setUTCDate(date.getUTCDate() + dayOffset);
    return date;
  });
}

function operatingTimeSlots(centre) {
  const { start, end } = centre.operatingHours || {};
  if (!start || !end) return [];

  const toMinutes = (time) => {
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  };
  const duration = centre.settings?.slotDurationMinutes || 60;
  if (!Number.isInteger(duration) || duration < 15 || duration > 240) return [];

  const startMinutes = toMinutes(start);
  const endMinutes = toMinutes(end);
  const slots = [];
  for (let slotStart = startMinutes; slotStart + duration <= endMinutes; slotStart += duration) {
    const slotEnd = slotStart + duration;
    slots.push({
      startTime: `${String(Math.floor(slotStart / 60)).padStart(2, '0')}:${String(slotStart % 60).padStart(2, '0')}`,
      endTime: `${String(Math.floor(slotEnd / 60)).padStart(2, '0')}:${String(slotEnd % 60).padStart(2, '0')}`,
    });
  }
  return slots;
}

try {
  await connectDatabase();
  for (const crop of sampleCrops) {
    await Crop.updateOne({ cropCode: crop.cropCode }, { $setOnInsert: crop }, { upsert: true });
  }
  for (const season of sampleSeasons) {
    await ProcurementSeason.updateOne(
      { name: season.name },
      { $setOnInsert: { ...season, isActive: true } },
      { upsert: true },
    );
  }

  const [centres, crops, seasons] = await Promise.all([
    ProcurementCentre.find({ isActive: true }),
    Crop.find({ isActive: true }),
    ProcurementSeason.find({ isActive: true }),
  ]);
  let insertedSlotCount = 0;
  let existingSlotCount = 0;
  for (const centre of centres) {
    const timeSlots = operatingTimeSlots(centre);
    if (!timeSlots.length) continue;
    const supportedCropIds = new Set((centre.supportedCrops || []).map(String));
    const centreCrops = supportedCropIds.size
      ? crops.filter((crop) => supportedCropIds.has(String(crop._id)))
      : crops;

    for (const date of nextProcurementDates(centre)) {
      const dateKey = date.toISOString().slice(0, 10);
      const dateSeasons = seasons.filter((season) => (
        season.startDate.toISOString().slice(0, 10) <= dateKey &&
        season.endDate.toISOString().slice(0, 10) >= dateKey
      ));
      for (const crop of centreCrops) {
        for (const season of dateSeasons) {
          for (const timeSlot of timeSlots) {
            const result = await ProcurementSlot.updateOne(
              {
                centre: centre._id,
                crop: crop._id,
                season: season._id,
                date,
                startTime: timeSlot.startTime,
              },
              {
                $setOnInsert: {
                  centre: centre._id,
                  crop: crop._id,
                  season: season._id,
                  date,
                  ...timeSlot,
                  capacity: 10,
                  bookedCount: 0,
                  status: 'open',
                },
              },
              { upsert: true },
            );
            insertedSlotCount += result.upsertedCount;
            existingSlotCount += result.matchedCount;
          }
        }
      }
    }
  }
  console.log(
    `Development crops and seasons are ready. Added ${insertedSlotCount} slots and preserved ${existingSlotCount} existing slots across the next 14 days. No sample data is seeded automatically.`,
  );
} finally {
  await disconnectDatabase();
}
