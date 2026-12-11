import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

const app = createApp();

let server;

async function start() {
  await connectDatabase();
  server = app.listen(env.port, () => {
    console.log(`KisanSetu API listening on http://127.0.0.1:${env.port}`);
  });
}

async function shutdown(signal) {
  console.log(`Received ${signal}. Closing API.`);
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => {
  shutdown('SIGINT').catch((error) => {
    console.error(error);
    process.exit(1);
  });
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM').catch((error) => {
    console.error(error);
    process.exit(1);
  });
});

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
