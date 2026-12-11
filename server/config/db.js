import mongoose from 'mongoose';
import { registeredModels } from '../models/index.js';
import { env } from './env.js';
import { ensureSystemConfig } from './systemConfig.js';

mongoose.set('strictQuery', true);

export async function connectDatabase() {
  await mongoose.connect(env.mongoUri, {
    dbName: env.mongoDbName,
    serverSelectionTimeoutMS: 8000,
    directConnection: true,
  });

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (hello.setName !== env.replicaSetName) {
    const observed = hello.setName || 'standalone';
    throw new Error(
      `Expected replica set "${env.replicaSetName}" but MongoDB reported "${observed}". Run server/scripts/enable-replica-set.ps1 as Administrator, then npm run replica:init.`,
    );
  }

  await ensureDeploymentRecord();
  await ensureModelIndexes();
  await ensureSystemConfig();
  return hello;
}

async function ensureModelIndexes() {
  for (const model of registeredModels) {
    try {
      await model.createIndexes();
    } catch (error) {
      throw new Error(`Failed to create indexes for ${model.modelName}: ${error.message}`);
    }
  }
}

async function ensureDeploymentRecord() {
  const now = new Date();
  await mongoose.connection.db.collection('app_meta').updateOne(
    { _id: 'deployment' },
    {
      $setOnInsert: {
        application: 'kisansetu',
        createdAt: now,
      },
      $set: {
        phase: 0,
        timestampPolicy: 'utc',
        defaultTimezone: env.defaultTimezone,
        updatedAt: now,
      },
    },
    { upsert: true },
  );
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
