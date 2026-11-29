const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const Message = require('../models/Message');
const User = require('../models/User');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let aliceUser;
let bobUser;
let charlieUser;
let aliceToken;
let bobToken;
let charlieToken;

test.before(async () => {
  await ensureDBConnected();
  await Message.deleteMany({});
  await User.deleteMany({ email: /@chat-test\.com$/ });

  aliceUser = await User.create({
    fullName: 'Alice Walker',
    email: 'alice@chat-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  bobUser = await User.create({
    fullName: 'Bob Smith',
    email: 'bob@chat-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  charlieUser = await User.create({
    fullName: 'Charlie Brown',
    email: 'charlie@chat-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  aliceToken = generateTestToken(aliceUser._id);
  bobToken = generateTestToken(bobUser._id);
  charlieToken = generateTestToken(charlieUser._id);
});

test.after(async () => {
  await Message.deleteMany({});
  await User.deleteMany({ email: /@chat-test\.com$/ });
});

test('Matching & Chat Edge Cases', async (t) => {
  await t.test('Cannot like yourself', async () => {
    const res = await request(app)
      .post(`/api/match/like/${aliceUser._id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /cannot like yourself/i);
  });

  await t.test('Alice likes Bob (one-way like, not matched yet)', async () => {
    const res = await request(app)
      .post(`/api/match/like/${bobUser._id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.matched, false);
  });

  await t.test('Alice cannot like Bob again (duplicate like check)', async () => {
    const res = await request(app)
      .post(`/api/match/like/${bobUser._id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Already liked/i);
  });

  await t.test('Bob cannot message Alice before mutual match', async () => {
    const res = await request(app)
      .post('/api/chat/send')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        receiverId: aliceUser._id,
        message: 'Hey Alice!',
      });
    assert.strictEqual(res.status, 403);
    assert.match(res.body.message, /only message matched users/i);
  });

  await t.test('Bob likes Alice -> It is a mutual match!', async () => {
    const res = await request(app)
      .post(`/api/match/like/${aliceUser._id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.matched, true);
  });

  await t.test('Matched users can exchange encrypted text messages', async () => {
    const sendRes = await request(app)
      .post('/api/chat/send')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        receiverId: bobUser._id,
        message: 'Hello Bob! Great to connect with you.',
      });
    assert.strictEqual(sendRes.status, 201);
    assert.strictEqual(sendRes.body.success, true);
    assert.strictEqual(sendRes.body.data.message, 'Hello Bob! Great to connect with you.');

    // Check message in DB is encrypted
    const storedMsg = await Message.findById(sendRes.body.data.id);
    assert.strictEqual(storedMsg.isEncrypted, true);
    assert.notStrictEqual(storedMsg.message, 'Hello Bob! Great to connect with you.');

    // Bob fetches messages and gets decrypted content
    const getRes = await request(app)
      .get(`/api/chat/${aliceUser._id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.strictEqual(getRes.status, 200);
    assert.strictEqual(getRes.body.messages[0].message, 'Hello Bob! Great to connect with you.');
  });

  await t.test('Matched users can send temporary image messages with 24h expiration', async () => {
    const res = await request(app)
      .post('/api/chat/send')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        receiverId: aliceUser._id,
        imageUrl: 'https://res.cloudinary.com/open-connect/image/upload/chat/selfie.jpg',
      });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.data.messageType, 'image');
    assert.strictEqual(res.body.data.isTemporary, true);
    assert.ok(res.body.data.expireAt);
  });

  await t.test('Bob marks messages as read', async () => {
    const res = await request(app)
      .put(`/api/chat/read/${aliceUser._id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.strictEqual(res.status, 200);
    assert.match(res.body.message, /marked as read/i);
  });

  await t.test('Cannot message unmatched third party (Charlie)', async () => {
    const res = await request(app)
      .post('/api/chat/send')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        receiverId: charlieUser._id,
        message: 'Hello Charlie',
      });
    assert.strictEqual(res.status, 403);
  });
});
