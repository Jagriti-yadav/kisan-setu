import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { FarmerProfile } from '../models/FarmerProfile.js';
import { User } from '../models/User.js';
import { isIndianMobile, normalizeIndianMobile } from '../models/validators.js';
import { createAuthToken } from '../middleware/authenticate.js';

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}

function validationMessage(error) {
  return Object.values(error.errors)
    .map((item) => item.message)
    .join(', ');
}

export async function registerFarmer(req, res) {
  const { name, phone, email, password } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ status: 'error', message: 'Name is required' });
  }
  if (typeof phone !== 'string' || !isIndianMobile(normalizeIndianMobile(phone))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid 10-digit Indian mobile number' });
  }
  if (email != null && typeof email !== 'string') {
    return res.status(400).json({ status: 'error', message: 'Email must be text' });
  }
  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    return res.status(400).json({ status: 'error', message: 'Password must be at least 8 characters and no more than 72 bytes' });
  }
  if (!env.jwtSecret) {
    return res.status(500).json({ status: 'error', message: 'JWT_SECRET is not configured' });
  }

  try {
    const user = await User.create({
      name: name.trim(),
      phone,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'farmer',
    });
    await FarmerProfile.create({ user: user._id });

    return res.status(201).json({
      message: 'Farmer account created',
      token: createAuthToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'An account with this phone or email already exists' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ status: 'error', message: validationMessage(error) });
    }
    throw error;
  }
}

export async function login(req, res) {
  const { identifier, password } = req.body || {};
  if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string') {
    return res.status(400).json({ status: 'error', message: 'Phone or email and password are required' });
  }
  if (!env.jwtSecret) {
    return res.status(500).json({ status: 'error', message: 'JWT_SECRET is not configured' });
  }

  const value = identifier.trim();
  const query = value.includes('@')
    ? { email: value.toLowerCase() }
    : { phone: normalizeIndianMobile(value) };
  const user = await User.findOne(query).select('+passwordHash');
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ status: 'error', message: 'Phone/email or password is incorrect' });
  }

  user.lastLoginAt = new Date();
  await user.save();

  return res.json({
    message: 'Login successful',
    token: createAuthToken(user),
    user: publicUser(user),
  });
}

export function getCurrentUser(req, res) {
  return res.json({ user: publicUser(req.user) });
}

export function logout(req, res) {
  return res.json({ message: 'Logged out. Remove the token from this browser.' });
}
