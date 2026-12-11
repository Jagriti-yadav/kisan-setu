import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHealth = asyncHandler(async (req, res) => {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });

  res.json({
    status: 'ok',
    service: 'kisansetu-api',
    phase: 0,
    timeUtc: new Date().toISOString(),
    timestampPolicy: 'utc',
    defaultTimezone: env.defaultTimezone,
    database: {
      name: env.mongoDbName,
      connected: mongoose.connection.readyState === 1,
      replicaSet: hello.setName || null,
      writablePrimary: Boolean(hello.isWritablePrimary),
    },
  });
});
