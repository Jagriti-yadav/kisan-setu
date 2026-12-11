import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';

const initiate = process.argv.includes('--initiate');

async function initiateReplicaSet() {
  const client = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27017/?directConnection=true', {
    serverSelectionTimeoutMS: 8000,
    directConnection: true,
  });

  await client.connect();
  try {
    const admin = client.db('admin');
    try {
      const result = await admin.command({
        replSetInitiate: {
          _id: env.replicaSetName,
          members: [{ _id: 0, host: '127.0.0.1:27017' }],
        },
      });
      console.log(`replSetInitiate: ${JSON.stringify(result)}`);
    } catch (error) {
      const alreadyInitialized = error.code === 23 || error.codeName === 'AlreadyInitialized';
      if (!alreadyInitialized) {
        throw error;
      }
      console.log('Replica set is already initialized.');
    }
  } finally {
    await client.close();
  }
}

async function waitForPrimary() {
  const client = new mongoose.mongo.MongoClient(env.mongoUri, {
    serverSelectionTimeoutMS: 8000,
    directConnection: true,
  });
  const started = Date.now();

  while (Date.now() - started < 30000) {
    try {
      await client.connect();
      const hello = await client.db('admin').command({ hello: 1 });
      if (hello.setName === env.replicaSetName && hello.isWritablePrimary) {
        await client.close();
        return hello;
      }
    } catch {
      // Election can take a few seconds after rs.initiate.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  await client.close().catch(() => {});
  throw new Error('Replica set did not elect a writable primary within 30 seconds.');
}

async function runTransactionProbe() {
  const session = await mongoose.startSession();
  const probe = mongoose.connection.db.collection('phase0_txn_probe');
  try {
    await session.withTransaction(async () => {
      await probe.insertOne({ createdAt: new Date(), note: 'phase0-transaction-probe' }, { session });
      await probe.deleteMany({ note: 'phase0-transaction-probe' }, { session });
    });
  } finally {
    await session.endSession();
  }

  const leftover = await probe.countDocuments();
  if (leftover === 0) {
    await probe.drop().catch((error) => {
      if (error.codeName !== 'NamespaceNotFound') {
        throw error;
      }
    });
  }
}

async function main() {
  if (initiate) {
    await initiateReplicaSet();
    await waitForPrimary();
  }

  const hello = await connectDatabase();
  await runTransactionProbe();

  console.log(
    JSON.stringify(
      {
        database: env.mongoDbName,
        replicaSet: hello.setName,
        writablePrimary: Boolean(hello.isWritablePrimary),
        transaction: 'committed',
        timeUtc: new Date().toISOString(),
        defaultTimezone: env.defaultTimezone,
        compassUri: 'mongodb://127.0.0.1:27017/?directConnection=true&replicaSet=rs0',
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });
