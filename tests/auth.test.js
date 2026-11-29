const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const User = require('../models/User');
const { ensureDBConnected } = require('./testHelper');

test.before(async () => {
  await ensureDBConnected();
  // Clean up any old test users
  await User.deleteMany({ email: /@openconnect-test\.com$/ });
});

test.after(async () => {
  await User.deleteMany({ email: /@openconnect-test\.com$/ });
});

test('Auth Edge Cases - Registration', async (t) => {
  await t.test('Fails when required fields are missing', async () => {
    const res = await request(app).post('/api/auth/register').send({});
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Full name is required/i);
  });

  await t.test('Fails on invalid email format', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'John Doe',
      email: 'invalid-email-format',
      password: 'password123',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /valid email address/i);
  });

  await t.test('Fails when password is too short (< 6 characters)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'John Doe',
      email: 'john@openconnect-test.com',
      password: '123',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /at least 6 characters/i);
  });

  await t.test('Registers successfully with any standard valid email (Open Connect)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Test User One',
      email: 'user1@openconnect-test.com',
      password: 'SecurePassword123!',
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.userId);
    assert.match(res.body.message, /OTP sent/i);
  });

  await t.test('Allows re-registration if user is not verified yet (resends OTP)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Test User One Updated',
      email: 'user1@openconnect-test.com',
      password: 'NewSecurePassword123!',
    });
    assert.strictEqual(res.status, 200);
    assert.match(res.body.message, /OTP sent/i);
  });
});

test('Auth Edge Cases - OTP Verification & Login', async (t) => {
  let createdUser;

  // Create a user in DB directly with known OTP
  createdUser = await User.create({
    fullName: 'OTP Verify Test User',
    email: 'otpuser@openconnect-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    otp: {
      code: '123456',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
    isVerified: false,
  });

  await t.test('Fails verify-otp with invalid userId format', async () => {
    const res = await request(app).post('/api/auth/verify-otp').send({
      userId: 'not-a-valid-id',
      otp: '123456',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Invalid or missing user ID/i);
  });

  await t.test('Fails verify-otp with incorrect OTP', async () => {
    const res = await request(app).post('/api/auth/verify-otp').send({
      userId: createdUser._id,
      otp: '999999',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Invalid OTP/i);
  });

  await t.test('Fails verify-otp with expired OTP', async () => {
    createdUser.otp.expiresAt = new Date(Date.now() - 1000);
    await createdUser.save();

    const res = await request(app).post('/api/auth/verify-otp').send({
      userId: createdUser._id,
      otp: '123456',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /OTP expired/i);
  });

  await t.test('Verifies OTP successfully and returns token', async () => {
    createdUser.otp.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await createdUser.save();

    const res = await request(app).post('/api/auth/verify-otp').send({
      userId: createdUser._id,
      otp: '123456',
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
    assert.strictEqual(res.body.user.email, 'otpuser@openconnect-test.com');
  });

  await t.test('Prevents duplicate registration once verified', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Duplicate Check',
      email: 'otpuser@openconnect-test.com',
      password: 'password123',
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /already registered/i);
  });
});

test('Auth Edge Cases - Login and Password Reset', async (t) => {
  await t.test('Fails login with non-existent email', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'ghost@openconnect-test.com',
      password: 'password123',
    });
    assert.strictEqual(res.status, 404);
    assert.match(res.body.message, /User not found/i);
  });

  await t.test('Fails forgot-password with non-existent email', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'nonexistent@openconnect-test.com',
    });
    assert.strictEqual(res.status, 404);
  });

  await t.test('Forgot-password sends OTP for registered email (any domain)', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'otpuser@openconnect-test.com',
    });
    assert.strictEqual(res.status, 200);
    assert.match(res.body.message, /OTP sent/i);
  });
});
