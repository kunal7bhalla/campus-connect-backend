const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const FeedPost = require('../models/FeedPost');
const User = require('../models/User');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let authorUser;
let viewerUser;
let blockedUser;
let authorToken;
let viewerToken;
let blockedToken;

test.before(async () => {
  await ensureDBConnected();
  await FeedPost.deleteMany({});
  await User.deleteMany({ email: /@feed-test\.com$/ });

  authorUser = await User.create({
    fullName: 'Feed Author',
    email: 'author@feed-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  viewerUser = await User.create({
    fullName: 'Feed Viewer',
    email: 'viewer@feed-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  blockedUser = await User.create({
    fullName: 'Blocked User',
    email: 'blocked@feed-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  authorToken = generateTestToken(authorUser._id);
  viewerToken = generateTestToken(viewerUser._id);
  blockedToken = generateTestToken(blockedUser._id);
});

test.after(async () => {
  await FeedPost.deleteMany({});
  await User.deleteMany({ email: /@feed-test\.com$/ });
});

test('Feed & Photo Posting API - Edge Cases', async (t) => {
  let createdPostId;

  await t.test('Fails creating feed post without image', async () => {
    const res = await request(app)
      .post('/api/feed')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ caption: 'Just a text caption with no photo' });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /image URL is required/i);
  });

  await t.test('Creates post with photo, caption, location, and tags', async () => {
    const res = await request(app)
      .post('/api/feed')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        imageUrl: 'https://res.cloudinary.com/open-connect/image/upload/feed/photo1.jpg',
        caption: 'Beautiful sunset on campus grounds!',
        location: 'Central Plaza',
        tags: ['photography', 'sunset', 'vibe'],
      });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.post.caption, 'Beautiful sunset on campus grounds!');
    assert.strictEqual(res.body.post.location, 'Central Plaza');
    assert.strictEqual(res.body.post.likesCount, 0);
    createdPostId = res.body.post.id;
  });

  await t.test('Toggles like on post (like)', async () => {
    const res = await request(app)
      .put(`/api/feed/${createdPostId}/like`)
      .set('Authorization', `Bearer ${viewerToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isLiked, true);
    assert.strictEqual(res.body.likesCount, 1);
  });

  await t.test('Toggles like on post again (unlike)', async () => {
    const res = await request(app)
      .put(`/api/feed/${createdPostId}/like`)
      .set('Authorization', `Bearer ${viewerToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isLiked, false);
    assert.strictEqual(res.body.likesCount, 0);
  });

  await t.test('Adds comment to feed post', async () => {
    const res = await request(app)
      .post(`/api/feed/${createdPostId}/comment`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ text: 'Amazing picture!' });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.comment.text, 'Amazing picture!');
    assert.strictEqual(res.body.commentsCount, 1);
  });

  await t.test('Reports post for inappropriate content', async () => {
    const res = await request(app)
      .post(`/api/feed/${createdPostId}/report`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ reason: 'Spam' });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  await t.test('Prevents duplicate reporting by same user', async () => {
    const res = await request(app)
      .post(`/api/feed/${createdPostId}/report`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ reason: 'Spam' });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /already reported/i);
  });

  await t.test('Feed hides posts from blocked users', async () => {
    // Viewer blocks blockedUser
    await User.findByIdAndUpdate(viewerUser._id, {
      $push: { blockedUsers: blockedUser._id },
    });

    // Blocked user posts a photo
    const blockedPostRes = await request(app)
      .post('/api/feed')
      .set('Authorization', `Bearer ${blockedToken}`)
      .send({
        imageUrl: 'https://res.cloudinary.com/open-connect/image/upload/feed/blocked_pic.jpg',
        caption: 'You should not see this',
      });
    assert.strictEqual(blockedPostRes.status, 201);

    // Viewer gets feed — blocked user's post must NOT appear
    const feedRes = await request(app)
      .get('/api/feed')
      .set('Authorization', `Bearer ${viewerToken}`);
    assert.strictEqual(feedRes.status, 200);
    const captions = feedRes.body.posts.map((p) => p.caption);
    assert.ok(!captions.includes('You should not see this'));
  });

  await t.test('Unauthorized user cannot delete someone elses post', async () => {
    const res = await request(app)
      .delete(`/api/feed/${createdPostId}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    assert.strictEqual(res.status, 403);
  });

  await t.test('Author can delete their own post', async () => {
    const res = await request(app)
      .delete(`/api/feed/${createdPostId}`)
      .set('Authorization', `Bearer ${authorToken}`);
    assert.strictEqual(res.status, 200);
    assert.match(res.body.message, /deleted successfully/i);
  });
});
