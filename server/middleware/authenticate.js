import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function getJwtSecret() {
  if (!env.jwtSecret) {
    throw Object.assign(new Error('JWT_SECRET is not configured'), { statusCode: 500 });
  }
  return env.jwtSecret;
}

export const authenticate = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ status: 'error', message: 'Authentication required' });
  }

  const secret = getJwtSecret();
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    return res.status(401).json({ status: 'error', message: 'Invalid or expired token' });
  }

  if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') {
    return res.status(401).json({ status: 'error', message: 'Invalid or expired token' });
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ status: 'error', message: 'Account is unavailable' });
  }

  req.user = user;
  next();
});

export function createAuthToken(user) {
  const secret = getJwtSecret();
  return jwt.sign({ role: user.role }, secret, {
    subject: user.id,
    expiresIn: env.jwtExpiresIn,
  });
}
