const SCALE = 4;

function assertDecimalString(value) {
  const raw = String(value).trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid decimal value: ${raw}`);
  }
  return raw;
}

export function decimalToString(value) {
  if (value == null) {
    return null;
  }
  if (typeof value === 'number') {
    throw new Error('Use a decimal string instead of a JavaScript number');
  }
  if (typeof value === 'string') {
    return assertDecimalString(value);
  }
  if (typeof value.toString === 'function') {
    return assertDecimalString(value.toString());
  }
  throw new Error('Invalid decimal value');
}

function parseScaled(value, scale = SCALE) {
  const raw = decimalToString(value);
  const negative = raw.startsWith('-');
  const unsigned = raw.replace(/^[+-]/, '');
  const [whole, fraction = ''] = unsigned.split('.');
  if (fraction.length > scale) {
    throw new Error(`Decimal value ${raw} exceeds ${scale} decimal places`);
  }
  const digits = `${whole}${fraction.padEnd(scale, '0')}`.replace(/^0+(?=\d)/, '');
  const scaled = BigInt(digits);
  return negative ? -scaled : scaled;
}

function formatScaled(scaled, scale = SCALE) {
  const negative = scaled < 0n;
  const absolute = (negative ? -scaled : scaled).toString().padStart(scale + 1, '0');
  const whole = absolute.slice(0, -scale);
  const fraction = absolute.slice(-scale).replace(/0+$/, '');
  const body = fraction ? `${whole}.${fraction}` : whole;
  return negative ? `-${body}` : body;
}

export function compareDecimal(left, right) {
  const difference = parseScaled(left) - parseScaled(right);
  if (difference === 0n) {
    return 0;
  }
  return difference > 0n ? 1 : -1;
}

export function addDecimal(left, right) {
  return formatScaled(parseScaled(left) + parseScaled(right));
}

export function subtractDecimal(left, right) {
  return formatScaled(parseScaled(left) - parseScaled(right));
}

export function divideDecimal(left, right) {
  const numerator = parseScaled(left);
  const denominator = parseScaled(right);
  if (denominator === 0n) throw new Error('Cannot divide by zero');
  const scaleFactor = 10n ** BigInt(SCALE);
  const dividend = numerator * scaleFactor;
  const negative = (numerator < 0n) !== (denominator < 0n);
  const absolute = dividend < 0n ? -dividend : dividend;
  const divisor = denominator < 0n ? -denominator : denominator;
  const quotient = (absolute + divisor / 2n) / divisor;
  return formatScaled(negative ? -quotient : quotient);
}

export function multiplyDecimal(left, right) {
  const product = parseScaled(left) * parseScaled(right);
  const divisor = 10n ** BigInt(SCALE);
  const negative = product < 0n;
  const absolute = negative ? -product : product;
  const rounded = (absolute + divisor / 2n) / divisor;
  return formatScaled(negative ? -rounded : rounded);
}

export const DECIMAL_SCALE = SCALE;
