const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const User = require('../models/User');
const Report = require('../models/Report');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let adminUser;
let regularUser;
let adminToken;
let regularToken;

test.before(async () => {
  await ensureDBConnected();
  await User.deleteMany({ email: /@admintest\.com$/ });

  adminUser = await User.create({
    fullName: 'Master Admin',
    email: 'admin@admintest.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isAdmin: true,
    isVerified: true,
  });

  regularUser = await User.create({
    fullName: 'Test Member',
    email: 'member@admintest.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isAdmin: false,
    isVerified: true,
  });

  adminToken = generateTestToken(adminUser._id, true);
  regularToken = generateTestToken(regularUser._id, false);
});

test.after(async () => {
  await User.deleteMany({ email: /@admintest\.com$/ });
  await Report.deleteMany({});
});

test('Admin & Moderation API - Edge Cases', async (t) => {
  await t.test('Regular user cannot access admin stats', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${regularToken}`);
    assert.strictEqual(res.status, 403);
  });

  await t.test('Admin can fetch comprehensive stats including events and deals', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(typeof res.body.stats.totalEvents === 'number');
    assert.ok(typeof res.body.stats.ongoingEvents === 'number');
    assert.ok(typeof res.body.stats.upcomingEvents === 'number');
    assert.ok(typeof res.body.stats.totalDeals === 'number');
    assert.ok(typeof res.body.stats.totalUsers === 'number');
  });

  await t.test('Admin can block and unblock member', async () => {
    const blockRes = await request(app)
      .put(`/api/admin/block/${regularUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(blockRes.status, 200);
    assert.strictEqual(blockRes.body.isBlocked, true);

    const unblockRes = await request(app)
      .put(`/api/admin/block/${regularUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(unblockRes.status, 200);
    assert.strictEqual(unblockRes.body.isBlocked, false);
  });

  await t.test('Cannot block an admin account', async () => {
    const res = await request(app)
      .put(`/api/admin/block/${adminUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Cannot block an administrator account/i);
  });
});
