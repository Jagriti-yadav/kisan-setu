import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Crop } from '../models/Crop.js';
import { ProcurementSeason } from '../models/ProcurementSeason.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development sample data cannot be seeded in production');
}

const sampleCrops = [
  { cropCode: 'WHEAT', name: 'Wheat', category: 'Cereal', unit: 'quintal' },
  { cropCode: 'RICE', name: 'Rice', category: 'Cereal', unit: 'quintal' },
  { cropCode: 'MUSTARD', name: 'Mustard', category: 'Oilseed', unit: 'quintal' },
];

try {
  await connectDatabase();
  for (const crop of sampleCrops) {
    await Crop.updateOne({ cropCode: crop.cropCode }, { $setOnInsert: crop }, { upsert: true });
  }
  await ProcurementSeason.updateOne(
    { name: 'KisanSetu Demo 2026-27' },
    {
      $setOnInsert: {
        name: 'KisanSetu Demo 2026-27',
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
        jurisdiction: 'Demo',
        isActive: true,
      },
    },
    { upsert: true },
  );
  console.log('Development crops and demo season are ready. No sample data is seeded automatically.');
} finally {
  await disconnectDatabase();
}
