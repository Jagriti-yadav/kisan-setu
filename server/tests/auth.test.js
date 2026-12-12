import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { FarmerProfile } from '../models/FarmerProfile.js';
import { User } from '../models/User.js';

const createdUserIds = [];
let server;
let baseUrl;
let registeredFarmer;
let registeredEmail;
let farmerToken;
let phoneCounter = 0;

function nextPhone() {
  phoneCounter += 1;
  const suffix = String((Date.now() + phoneCounter) % 1_000_000_000).padStart(9, '0');
  return `9${suffix}`;
}

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}

async function createRoleUser(role) {
  const user = await User.create({
    name: `Auth test ${role}`,
    phone: nextPhone(),
    email: `${role}-${Date.now()}-${phoneCounter}@example.test`,
    passwordHash: await bcrypt.hash('test-password-123', 4),
    role,
  });
  createdUserIds.push(user._id);
  return user;
}

describe('authentication API', { concurrency: 1, timeout: 60000 }, () => {
  before(async () => {
    env.jwtSecret = 'auth-test-secret-that-is-only-used-by-the-test-suite';
    env.jwtExpiresIn = '1h';
    env.nodeEnv = 'test';
    await connectDatabase();
    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }, { timeout: 60000 });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (createdUserIds.length > 0) {
      await FarmerProfile.deleteMany({ user: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await disconnectDatabase();
  });

  it('registers farmers only, creates their profile, and hashes passwords', async () => {
    const password = 'farmer-password-123';
    registeredEmail = `farmer-${Date.now()}@example.test`;
    const response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Test Farmer',
        phone: nextPhone(),
        email: registeredEmail,
        password,
        role: 'super_admin',
      },
    });

    assert.equal(response.status, 201);
    assert.equal(response.data.user.role, 'farmer');
    assert.equal(Object.hasOwn(response.data.user, 'passwordHash'), false);
    registeredFarmer = response.data.user;
    farmerToken = response.data.token;
    createdUserIds.push(registeredFarmer.id);

    const storedUser = await User.findById(registeredFarmer.id).select('+passwordHash');
    assert.notEqual(storedUser.passwordHash, password);
    assert.equal(await bcrypt.compare(password, storedUser.passwordHash), true);
    assert.ok(await FarmerProfile.findOne({ user: storedUser._id }));

    const duplicate = await request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Duplicate Farmer',
        phone: registeredFarmer.phone,
        password,
      },
    });
    assert.equal(duplicate.status, 409);

    const invalid = await request('/api/v1/auth/register', {
      method: 'POST',
      body: { name: '', phone: '123', password: 'short' },
    });
    assert.equal(invalid.status, 400);
  });

  it('logs in with correct credentials and rejects incorrect passwords', async () => {
    const correct = await request('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: registeredFarmer.phone, password: 'farmer-password-123' },
    });
    assert.equal(correct.status, 200);
    assert.equal(correct.data.user.role, 'farmer');
    assert.equal(Object.hasOwn(correct.data.user, 'passwordHash'), false);
    assert.ok(correct.data.token);

    const byEmail = await request('/api/v1/auth/login', {
      method: 'POST',
      body: {
        identifier: registeredEmail,
        password: 'farmer-password-123',
      },
    });
    assert.equal(byEmail.status, 200);
    assert.equal(byEmail.data.user.id, registeredFarmer.id);

    const incorrect = await request('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: registeredFarmer.phone, password: 'wrong-password' },
    });
    assert.equal(incorrect.status, 401);
  });

  it('allows the localhost loopback alias for the development client origin', async () => {
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type',
        },
      });
      assert.equal(response.status, 204);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
    }
  });

  it('validates JWTs and protects farmer profile access by role', async () => {
    const me = await request('/api/v1/auth/me', { token: farmerToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.id, registeredFarmer.id);
    assert.equal(Object.hasOwn(me.data.user, 'passwordHash'), false);

    const invalidToken = await request('/api/v1/auth/me', { token: 'not-a-valid-token' });
    assert.equal(invalidToken.status, 401);

    const noToken = await request('/api/v1/farmer/profile');
    assert.equal(noToken.status, 401);

    const operator = await createRoleUser('operator');
    const admin = await createRoleUser('super_admin');
    for (const user of [operator, admin]) {
      const login = await request('/api/v1/auth/login', {
        method: 'POST',
        body: { identifier: user.phone, password: 'test-password-123' },
      });
      assert.equal(login.status, 200);
      assert.equal(login.data.user.role, user.role);
      const forbidden = await request('/api/v1/farmer/profile', { token: login.data.token });
      assert.equal(forbidden.status, 403);
    }

    const logout = await request('/api/v1/auth/logout', { method: 'POST', token: farmerToken });
    assert.equal(logout.status, 200);
  });

  it('lets a farmer view and update only their own profile fields', async () => {
    const view = await request('/api/v1/farmer/profile', { token: farmerToken });
    assert.equal(view.status, 200);
    assert.equal(view.data.profile.user, registeredFarmer.id);

    const update = await request('/api/v1/farmer/profile', {
      method: 'PATCH',
      token: farmerToken,
      body: {
        address: { village: 'Test Village', district: 'Lucknow', state: 'Uttar Pradesh' },
        role: 'super_admin',
      },
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.profile.address.village, 'Test Village');

    const user = await User.findById(registeredFarmer.id);
    assert.equal(user.role, 'farmer');
  });
});
