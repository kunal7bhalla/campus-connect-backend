const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const User = require('../models/User');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let testUser;
let authToken;

test.before(async () => {
  await ensureDBConnected();
  await User.deleteMany({ email: /@profile-test\.com$/ });

  testUser = await User.create({
    fullName: 'Profile Test User',
    email: 'profileuser@profile-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });
  authToken = generateTestToken(testUser._id);
});

test.after(async () => {
  await User.deleteMany({ email: /@profile-test\.com$/ });
});

test('Profile Setup, Update, and Fetch (/api/profile)', async (t) => {
  await t.test('PUT /api/profile/setup saves all profile fields and socialLinks cleanly', async () => {
    const payload = {
      age: 22,
      gender: 'Non-Binary',
      headline: 'Full-Stack Builder & Designer',
      department: 'Computer Science',
      profession: 'Software Engineer',
      city: 'Bengaluru',
      lookingFor: 'Co-founders & Builders',
      bio: 'Building community products and open source tools.',
      interests: ['AI', 'Design', 'Coffee'],
      photos: ['https://example.com/photo1.jpg'],
      socialLinks: {
        instagram: '@builder',
        github: 'https://github.com/builder',
      },
    };

    const res = await request(app)
      .put('/api/profile/setup')
      .set('Authorization', `Bearer ${authToken}`)
      .send(payload);

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.profile.headline, payload.headline);
    assert.strictEqual(res.body.profile.profession, payload.profession);
    assert.strictEqual(res.body.profile.city, payload.city);
    assert.strictEqual(res.body.profile.department, payload.department);
    assert.strictEqual(res.body.profile.age, payload.age);
    assert.strictEqual(res.body.profile.gender, payload.gender);
    assert.strictEqual(res.body.profile.lookingFor, payload.lookingFor);
    assert.strictEqual(res.body.profile.bio, payload.bio);
    assert.deepStrictEqual(res.body.profile.interests, payload.interests);
    assert.deepStrictEqual(res.body.profile.photos, payload.photos);
    assert.strictEqual(res.body.profile.socialLinks.instagram, '@builder');
    assert.strictEqual(res.body.profile.socialLinks.github, 'https://github.com/builder');
    assert.strictEqual(res.body.profile.socialLinks.$__, undefined);
  });

  await t.test('PUT /api/profile/update merges socialLinks without losing previous keys', async () => {
    const res = await request(app)
      .put('/api/profile/update')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        headline: 'Senior Product Engineer',
        city: 'Mumbai',
        socialLinks: {
          linkedin: 'https://linkedin.com/in/builder',
          website: 'https://builder.dev',
        },
      });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.profile.headline, 'Senior Product Engineer');
    assert.strictEqual(res.body.profile.city, 'Mumbai');
    assert.strictEqual(res.body.profile.profession, 'Software Engineer');
    assert.strictEqual(res.body.profile.socialLinks.instagram, '@builder');
    assert.strictEqual(res.body.profile.socialLinks.github, 'https://github.com/builder');
    assert.strictEqual(res.body.profile.socialLinks.linkedin, 'https://linkedin.com/in/builder');
    assert.strictEqual(res.body.profile.socialLinks.website, 'https://builder.dev');
  });

  await t.test('GET /api/profile/me returns all persisted profile fields', async () => {
    const res = await request(app)
      .get('/api/profile/me')
      .set('Authorization', `Bearer ${authToken}`);

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    const { profile } = res.body.user;
    assert.strictEqual(profile.headline, 'Senior Product Engineer');
    assert.strictEqual(profile.profession, 'Software Engineer');
    assert.strictEqual(profile.city, 'Mumbai');
    assert.strictEqual(profile.lookingFor, 'Co-founders & Builders');
    assert.strictEqual(profile.bio, 'Building community products and open source tools.');
    assert.deepStrictEqual(profile.interests, ['AI', 'Design', 'Coffee']);
    assert.deepStrictEqual(profile.photos, ['https://example.com/photo1.jpg']);
    assert.strictEqual(profile.socialLinks.instagram, '@builder');
    assert.strictEqual(profile.socialLinks.linkedin, 'https://linkedin.com/in/builder');
    assert.strictEqual(profile.socialLinks.website, 'https://builder.dev');
  });

  await t.test('POST /api/auth/forgot-password allows any valid registered email', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'profileuser@profile-test.com' });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.userId);
  });

  await t.test('Upload endpoints are mounted and do not return 404', async () => {
    const postEndpoints = [
      '/api/upload/profile',
      '/api/upload/deal',
      '/api/upload/event',
      '/api/upload/chat-image',
      '/api/upload/feed-image',
    ];

    for (const endpoint of postEndpoints) {
      const res = await request(app)
        .post(endpoint)
        .set('Authorization', `Bearer ${authToken}`);
      assert.strictEqual(res.status, 400, `${endpoint} should return 400 when no file is sent`);
    }

    const delRes = await request(app)
      .delete('/api/upload/profile')
      .set('Authorization', `Bearer ${authToken}`)
      .send({});
    assert.strictEqual(delRes.status, 400);
  });
});
