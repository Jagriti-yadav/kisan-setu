import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ensureSystemConfig } from '../config/systemConfig.js';

async function main() {
  try {
    await connectDatabase();
    await ensureSystemConfig();
    console.log('System configuration initialized.');
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
