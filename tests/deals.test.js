const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const Deal = require('../models/Deals');
const Event = require('../models/Event');
const User = require('../models/User');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let adminUser;
let regularUser;
let adminToken;
let regularToken;

test.before(async () => {
  await ensureDBConnected();
  await Deal.deleteMany({ title: /Test Deal/i });
  await Event.deleteMany({ title: /Test Deal Event/i });
  await User.deleteMany({ email: /@deal-test\.com$/ });

  adminUser = await User.create({
    fullName: 'Admin User',
    email: 'admin@deal-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isAdmin: true,
    isVerified: true,
  });

  regularUser = await User.create({
    fullName: 'Regular User',
    email: 'regular@deal-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isAdmin: false,
    isVerified: true,
  });

  adminToken = generateTestToken(adminUser._id, true);
  regularToken = generateTestToken(regularUser._id, false);

  // Seed sample deals and events
  await Deal.create({
    title: 'Test Deal - 50% Off Campus Cafe',
    subtitle: 'Get half off on your favorite coffee and sandwich',
    category: 'Food',
    image: 'https://res.cloudinary.com/open-connect/image/upload/sample_deal.jpg',
    storeName: 'Open Connect Cafe',
    isActive: true,
  });

  const now = new Date();
  await Event.create({
    title: 'Test Deal Event - Ongoing Mixer',
    description: 'Ongoing social mixer at the cafe',
    category: 'meetup',
    startDate: new Date(now.getTime() - 30 * 60 * 1000),
    endDate: new Date(now.getTime() + 2 * 60 * 60 * 1000),
    organizer: adminUser._id,
    isActive: true,
  });

  await Event.create({
    title: 'Test Deal Event - Upcoming Concert',
    description: 'Upcoming acoustic concert next weekend',
    category: 'cultural',
    startDate: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
    endDate: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000),
    organizer: adminUser._id,
    isActive: true,
  });
});

test.after(async () => {
  await Deal.deleteMany({ title: /Test Deal/i });
  await Event.deleteMany({ title: /Test Deal Event/i });
  await User.deleteMany({ email: /@deal-test\.com$/ });
});

test('Deals & Ads Section with Ongoing/Upcoming Events', async (t) => {
  await t.test('GET /api/deals returns active deals', async () => {
    const res = await request(app)
      .get('/api/deals')
      .set('Authorization', `Bearer ${regularToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.deals.length >= 1);
  });

  await t.test('GET /api/deals?includeEvents=true returns deals along with ongoing & upcoming events', async () => {
    const res = await request(app)
      .get('/api/deals?includeEvents=true')
      .set('Authorization', `Bearer ${regularToken}`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body.deals));
    assert.ok(Array.isArray(res.body.ongoingEvents));
    assert.ok(Array.isArray(res.body.upcomingEvents));
    assert.ok(res.body.ongoingEvents.length >= 1);
    assert.ok(res.body.upcomingEvents.length >= 1);
  });

  await t.test('GET /api/deals/feed returns unified cards with badges for ads & ongoing/upcoming events', async () => {
    const res = await request(app)
      .get('/api/deals/feed')
      .set('Authorization', `Bearer ${regularToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.combined));
    assert.ok(res.body.combined.length >= 3);

    const ongoingCard = res.body.combined.find((c) => c.status === 'ongoing');
    const upcomingCard = res.body.combined.find((c) => c.status === 'upcoming');
    const dealCard = res.body.combined.find((c) => c.cardType === 'deal');

    assert.ok(ongoingCard, 'Ongoing event card exists in unified feed');
    assert.strictEqual(ongoingCard.badge, 'LIVE NOW 🔴');
    assert.ok(upcomingCard, 'Upcoming event card exists in unified feed');
    assert.strictEqual(upcomingCard.badge, 'UPCOMING 🚀');
    assert.ok(dealCard, 'Deal card exists in unified feed');
  });

  await t.test('Non-admin cannot create deal', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${regularToken}`)
      .send({
        title: 'Unauthorized Deal',
        subtitle: 'Should fail',
        image: 'img.jpg',
        storeName: 'Fake',
      });
    assert.strictEqual(res.status, 403);
  });

  await t.test('Admin can create new deal', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Test Deal - Admin Special Offer',
        subtitle: 'Exclusive student discount',
        category: 'Tech',
        image: 'https://res.cloudinary.com/open-connect/image/upload/sample_deal_2.jpg',
        storeName: 'Tech Gear',
      });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.deal.title, 'Test Deal - Admin Special Offer');
  });
});
