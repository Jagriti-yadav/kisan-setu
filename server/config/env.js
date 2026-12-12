import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverRoot, '.env') });

function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value.trim();
}

function readTimezone(value) {
  const timeZone = (value || 'Asia/Kolkata').trim();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new Error(`DEFAULT_TIMEZONE is not a valid IANA timezone: ${timeZone}`);
  }
  return timeZone;
}

function readPositiveInteger(value, fallback, name) {
  if (value == null || value.trim() === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive whole number`);
  }
  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongoUri: required('MONGO_URI'),
  mongoDbName: (process.env.MONGO_DB_NAME || 'kisansetu').trim(),
  replicaSetName: (process.env.REPLICA_SET_NAME || 'rs0').trim(),
  defaultTimezone: readTimezone(process.env.DEFAULT_TIMEZONE),
  queueDefaultProcessingMinutes: readPositiveInteger(
    process.env.QUEUE_DEFAULT_PROCESSING_MINUTES,
    30,
    'QUEUE_DEFAULT_PROCESSING_MINUTES',
  ),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  superAdminName: process.env.SUPER_ADMIN_NAME || '',
  superAdminPhone: process.env.SUPER_ADMIN_PHONE || '',
  superAdminEmail: process.env.SUPER_ADMIN_EMAIL || '',
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || '',
};
