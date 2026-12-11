import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { normalizeIndianMobile } from '../models/validators.js';

function requireValue(value, name) {
  if (!value || !value.trim()) {
    throw new Error(`${name} must be set in server/.env`);
  }
  return value.trim();
}

async function main() {
  try {
    await connectDatabase();

    const name = requireValue(env.superAdminName, 'SUPER_ADMIN_NAME');
    const phone = normalizeIndianMobile(requireValue(env.superAdminPhone, 'SUPER_ADMIN_PHONE'));
    const email = requireValue(env.superAdminEmail, 'SUPER_ADMIN_EMAIL').toLowerCase();
    const password = requireValue(env.superAdminPassword, 'SUPER_ADMIN_PASSWORD');
    if (Buffer.byteLength(password, 'utf8') < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error('SUPER_ADMIN_PASSWORD must be between 8 and 72 bytes');
    }

    const existing = await User.findOne({ $or: [{ phone }, { email }] });
    if (existing) {
      if (existing.role !== 'super_admin') {
        throw new Error('The configured phone or email already belongs to a non-admin account');
      }
      console.log('The configured super_admin account already exists.');
      return;
    }

    await User.create({
      name,
      phone,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'super_admin',
    });
    console.log('Initial super_admin account created.');
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
