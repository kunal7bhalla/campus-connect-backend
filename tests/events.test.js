const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const Event = require('../models/Event');
const User = require('../models/User');
const { ensureDBConnected, generateTestToken } = require('./testHelper');

let organizerUser;
let attendeeUser;
let organizerToken;
let attendeeToken;

test.before(async () => {
  await ensureDBConnected();
  await Event.deleteMany({ title: /Test Event/i });
  await User.deleteMany({ email: /@event-test\.com$/ });

  organizerUser = await User.create({
    fullName: 'Event Organizer',
    email: 'organizer@event-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  attendeeUser = await User.create({
    fullName: 'Event Attendee',
    email: 'attendee@event-test.com',
    password: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
    isVerified: true,
  });

  organizerToken = generateTestToken(organizerUser._id);
  attendeeToken = generateTestToken(attendeeUser._id);
});

test.after(async () => {
  await Event.deleteMany({ title: /Test Event/i });
  await User.deleteMany({ email: /@event-test\.com$/ });
});

test('Events API - Validation & Creation Edge Cases', async (t) => {
  await t.test('Fails creating event without authentication', async () => {
    const res = await request(app).post('/api/events').send({
      title: 'Test Event Unauthorized',
    });
    assert.strictEqual(res.status, 401);
  });

  await t.test('Fails creating event missing required fields', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: '',
        description: '',
      });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /title is required/i);
  });

  await t.test('Fails when end date is earlier than start date', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Test Event Bad Dates',
        description: 'Testing invalid dates',
        startDate: new Date('2026-12-01T10:00:00Z'),
        endDate: new Date('2026-11-01T10:00:00Z'),
      });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /End date must be greater than or equal to start date/i);
  });

  await t.test('Creates upcoming event successfully', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Test Event - Tech Hackathon',
        description: 'Join the annual Open Connect hackathon with prizes!',
        category: 'hackathon',
        startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days in future
        endDate: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000),
        location: 'Innovation Hub & Online',
        isOnline: true,
        maxAttendees: 50,
        tags: ['coding', 'ai', 'hackathon'],
      });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.event.title, 'Test Event - Tech Hackathon');
    assert.strictEqual(res.body.event.organizerName, 'Event Organizer');
  });
});

test('Events API - Ongoing & Upcoming Events Discovery', async (t) => {
  // Create an ongoing event: started 1 hour ago, ends in 3 hours
  const ongoingEvent = await Event.create({
    title: 'Test Event - Ongoing Live Workshop',
    description: 'Hands on live coding workshop happening right now',
    category: 'workshop',
    startDate: new Date(Date.now() - 60 * 60 * 1000),
    endDate: new Date(Date.now() + 3 * 60 * 60 * 1000),
    organizer: organizerUser._id,
    organizerName: organizerUser.fullName,
    isActive: true,
  });

  // Create an upcoming event: starts tomorrow
  const upcomingEvent = await Event.create({
    title: 'Test Event - Upcoming Keynote',
    description: 'Keynote speech starting tomorrow morning',
    category: 'conference',
    startDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
    endDate: new Date(Date.now() + 26 * 60 * 60 * 1000),
    organizer: organizerUser._id,
    organizerName: organizerUser.fullName,
    isActive: true,
  });

  await t.test('GET /api/events/ongoing returns currently ongoing events', async () => {
    const res = await request(app)
      .get('/api/events/ongoing')
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    const titles = res.body.events.map((e) => e.title);
    assert.ok(titles.includes('Test Event - Ongoing Live Workshop'));
    // Upcoming event must not be in ongoing list
    assert.ok(!titles.includes('Test Event - Upcoming Keynote'));
  });

  await t.test('GET /api/events/upcoming returns future upcoming events', async () => {
    const res = await request(app)
      .get('/api/events/upcoming')
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    const titles = res.body.events.map((e) => e.title);
    assert.ok(titles.includes('Test Event - Upcoming Keynote'));
    // Ongoing event must not be in upcoming list
    assert.ok(!titles.includes('Test Event - Ongoing Live Workshop'));
  });

  await t.test('Filter events with query parameter status=ongoing', async () => {
    const res = await request(app)
      .get('/api/events?status=ongoing')
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    const titles = res.body.events.map((e) => e.title);
    assert.ok(titles.includes('Test Event - Ongoing Live Workshop'));
  });

  await t.test('Filter events by search keyword', async () => {
    const res = await request(app)
      .get('/api/events?search=Hackathon')
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.events.length >= 1);
    assert.match(res.body.events[0].title, /Hackathon/i);
  });
});

test('Events API - RSVP and Capacity Edge Cases', async (t) => {
  // Create an event with max capacity of 1
  const limitedEvent = await Event.create({
    title: 'Test Event - Exclusive VIP Session',
    description: 'Only 1 seat available!',
    startDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    endDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
    maxAttendees: 1,
    attendees: [organizerUser._id], // organizer already occupies the 1 seat
    organizer: organizerUser._id,
    isActive: true,
  });

  await t.test('Fails RSVP when event is at full capacity', async () => {
    const res = await request(app)
      .post(`/api/events/${limitedEvent._id}/rsvp`)
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /event is already full/i);
  });

  await t.test('RSVPs successfully when capacity is available', async () => {
    limitedEvent.maxAttendees = 10;
    await limitedEvent.save();

    const res = await request(app)
      .post(`/api/events/${limitedEvent._id}/rsvp`)
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isAttending, true);
    assert.strictEqual(res.body.attendeesCount, 2);
  });

  await t.test('Toggling RSVP cancels attendance', async () => {
    const res = await request(app)
      .post(`/api/events/${limitedEvent._id}/rsvp`)
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isAttending, false);
    assert.strictEqual(res.body.attendeesCount, 1);
  });
});

test('Events API - Update and Delete Authorization Edge Cases', async (t) => {
  const event = await Event.create({
    title: 'Test Event - Auth Protected Event',
    description: 'Only organizer can modify',
    startDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    endDate: new Date(Date.now() + 11 * 24 * 60 * 60 * 1000),
    organizer: organizerUser._id,
    isActive: true,
  });

  await t.test('Non-organizer cannot update event', async () => {
    const res = await request(app)
      .put(`/api/events/${event._id}`)
      .set('Authorization', `Bearer ${attendeeToken}`)
      .send({ title: 'Hacked Title' });
    assert.strictEqual(res.status, 403);
    assert.match(res.body.message, /Unauthorized/i);
  });

  await t.test('Organizer can update event', async () => {
    const res = await request(app)
      .put(`/api/events/${event._id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ title: 'Test Event - Updated Title' });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.event.title, 'Test Event - Updated Title');
  });

  await t.test('Non-organizer cannot delete event', async () => {
    const res = await request(app)
      .delete(`/api/events/${event._id}`)
      .set('Authorization', `Bearer ${attendeeToken}`);
    assert.strictEqual(res.status, 403);
  });

  await t.test('Organizer can delete event', async () => {
    const res = await request(app)
      .delete(`/api/events/${event._id}`)
      .set('Authorization', `Bearer ${organizerToken}`);
    assert.strictEqual(res.status, 200);
    assert.match(res.body.message, /deleted successfully/i);
  });
});
