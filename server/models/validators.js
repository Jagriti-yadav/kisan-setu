import mongoose from 'mongoose';
import { compareDecimal } from '../utils/decimal.js';

export function normalizeIndianMobile(value) {
  if (value == null) {
    return value;
  }
  let digits = String(value).trim();
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  digits = digits.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

export function isIndianMobile(value) {
  return typeof value === 'string' && /^[6-9]\d{9}$/.test(value);
}

export function isMaskedAccountNumber(value) {
  if (value == null || value === '') {
    return true;
  }
  return /^\*{2,12}\d{4}$/.test(value);
}

export function isIfsc(value) {
  if (value == null || value === '') {
    return true;
  }
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value);
}

export function isPositiveDecimal(value) {
  if (value == null) {
    return false;
  }
  try {
    return compareDecimal(value, '0') > 0;
  } catch {
    return false;
  }
}

export function isNonNegativeDecimal(value) {
  if (value == null) {
    return false;
  }
  try {
    return compareDecimal(value, '0') >= 0;
  } catch {
    return false;
  }
}

function keepDecimalInput(value) {
  if (value == null || value?._bsontype === 'Decimal128') {
    return value;
  }
  if (typeof value === 'number') {
    throw new Error('Use a decimal string instead of a JavaScript number');
  }
  return value;
}

export function decimal128(extra = {}) {
  return {
    type: mongoose.Schema.Types.Decimal128,
    set: keepDecimalInput,
    ...extra,
  };
}

export function positiveDecimal(message) {
  return {
    validator: isPositiveDecimal,
    message,
  };
}

export function nonNegativeDecimal(message) {
  return {
    validator: isNonNegativeDecimal,
    message,
  };
}

export function validCoordinates(value) {
  if (!Array.isArray(value) || value.length !== 2) {
    return false;
  }
  const [longitude, latitude] = value;
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}
