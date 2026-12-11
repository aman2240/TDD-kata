import { ObjectId } from 'mongodb';
import request from 'supertest';
import { createApp } from '../src/app';
import { closeMongo, connectMongo, databaseNameFromUri, getDb } from '../src/db/pool';
import { dropAllCollections, runMigrations } from '../src/db/migrate';

const uri = process.env.TEST_MONGODB_URI;
const app = createApp();

const DAY_MS = 24 * 60 * 60 * 1000;

function futureDate(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function pastDate(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

function baseEvent() {
  return {
    name: 'Summer Concert',
    code: 'EVT-001',
    venue: 'Grand Hall',
    category: 'Music',
    description: 'A great show',
    event_date: futureDate(30),
    total_seats: 100,
    price: 50,
  };
}

let adminToken: string;
let customerToken: string;

async function tokenForRole(role: 'admin' | 'customer'): Promise<string> {
  const email = `${role}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
  const password = 'supersecret123';

  await request(app).post('/api/auth/register').send({ email, password });

  if (role === 'admin') {
    await getDb().collection('users').updateOne({ email }, { $set: { role: 'admin' } });
  }

  const login = await request(app).post('/api/auth/login').send({ email, password });
  return login.body.token;
}

async function createEvent(overrides: Record<string, unknown> = {}, token = adminToken) {
  return request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${token}`)
    .send({ ...baseEvent(), ...overrides });
}

async function updateEvent(id: string, overrides: Record<string, unknown>, token = adminToken) {
  return request(app)
    .put(`/api/events/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send(overrides);
}

beforeAll(async () => {
  if (!uri) {
    throw new Error('TEST_MONGODB_URI must be set to run the event tests.');
  }

  const databaseName = databaseNameFromUri(uri);
  if (!databaseName.includes('test')) {
    throw new Error(
      `Refusing to run destructive tests against "${databaseName}". Use a test database.`
    );
  }

  await connectMongo(uri);
  await dropAllCollections();
  await runMigrations();

  adminToken = await tokenForRole('admin');
  customerToken = await tokenForRole('customer');
});

beforeEach(async () => {
  await getDb().collection('events').deleteMany({});
  await getDb().collection('bookings').deleteMany({});
});

afterAll(async () => {
  await dropAllCollections();
  await closeMongo();
});

describe('POST /api/events', () => {
  it('creates an event as an admin and defaults available seats to total seats', async () => {
    const payload = baseEvent();
    const response = await createEvent(payload);

    expect(response.status).toBe(201);
    expect(response.body.event).toMatchObject({
      name: payload.name,
      code: payload.code,
      venue: payload.venue,
      category: payload.category,
      description: payload.description,
      total_seats: payload.total_seats,
      available_seats: payload.total_seats,
      price: payload.price,
    });
    expect(response.body.event.id).toEqual(expect.any(String));
    expect(new Date(response.body.event.event_date).toISOString()).toBe(
      new Date(payload.event_date).toISOString()
    );

    const stored = await getDb().collection('events').findOne({ code: payload.code });
    expect(stored).not.toBeNull();
  });

  it('normalizes and enforces unique event codes case-insensitively', async () => {
    const first = await createEvent({ code: '  evt-abc  ' });
    expect(first.status).toBe(201);
    expect(first.body.event.code).toBe('EVT-ABC');

    const duplicate = await createEvent({ code: 'evt-abc', name: 'Another event' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatch(/code/i);
  });

  it('requires an admin token', async () => {
    const noToken = await request(app).post('/api/events').send(baseEvent());
    expect(noToken.status).toBe(401);

    const customer = await createEvent({}, customerToken);
    expect(customer.status).toBe(403);
    expect(customer.body.error).toMatch(/admin/i);

    const invalid = await request(app)
      .post('/api/events')
      .set('Authorization', 'Bearer not-a-token')
      .send(baseEvent());
    expect(invalid.status).toBe(401);
  });

  it.each([
    ['missing name', { name: undefined }, /name/i],
    ['missing code', { code: undefined }, /code/i],
    ['missing venue', { venue: undefined }, /venue/i],
    ['invalid event date', { event_date: 'not-a-date' }, /date/i],
    ['total seats below 1', { total_seats: 0 }, /seats/i],
    ['fractional total seats', { total_seats: 2.5 }, /whole/i],
    ['negative price', { price: -1 }, /price/i],
    ['available seats above total', { available_seats: 101 }, /available/i],
  ])('rejects %s with 400', async (_label, overrides, pattern) => {
    const response = await createEvent(overrides);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(pattern);
  });

  it('accepts an explicit available seat count within the total', async () => {
    const response = await createEvent({ available_seats: 40 });

    expect(response.status).toBe(201);
    expect(response.body.event.available_seats).toBe(40);
  });
});

describe('GET /api/events', () => {
  it('returns only upcoming events ordered by date', async () => {
    await createEvent({ name: 'Later', code: 'EVT-LATER', event_date: futureDate(40) });
    await createEvent({ name: 'Sooner', code: 'EVT-SOONER', event_date: futureDate(10) });
    await createEvent({ name: 'Past', code: 'EVT-PAST', event_date: pastDate(2) });

    const response = await request(app).get('/api/events');

    expect(response.status).toBe(200);
    expect(response.body.events).toHaveLength(2);
    expect(response.body.events.map((event: { name: string }) => event.name)).toEqual([
      'Sooner',
      'Later',
    ]);
  });

  it('returns an empty list when no upcoming events exist', async () => {
    await createEvent({ event_date: pastDate(1) });

    const response = await request(app).get('/api/events');

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([]);
  });
});

describe('GET /api/events/:id', () => {
  it('returns a single event by id, even when it has already started', async () => {
    const created = await createEvent({ name: 'Detail Event', event_date: pastDate(1) });

    const response = await request(app).get(`/api/events/${created.body.event.id}`);

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: created.body.event.id,
      name: 'Detail Event',
    });
  });

  it('returns 404 for an unknown event id', async () => {
    const response = await request(app).get(`/api/events/${new ObjectId().toHexString()}`);

    expect(response.status).toBe(404);
    expect(response.body.error).toMatch(/not found/i);
  });

  it('returns 400 for a malformed event id', async () => {
    const response = await request(app).get('/api/events/not-an-id');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/invalid/i);
  });
});

describe('GET /api/events/search', () => {
  async function seedSearchEvents() {
    await createEvent({
      name: 'Jazz Night',
      code: 'EVT-JAZZ',
      venue: 'Blue Note',
      category: 'Music',
      event_date: futureDate(10),
      price: 40,
    });
    await createEvent({
      name: 'Tech Talk',
      code: 'EVT-TECH',
      venue: 'Convention Center',
      category: 'Technology',
      event_date: futureDate(20),
      price: 120,
    });
    await createEvent({
      name: 'Rock Fest',
      code: 'EVT-ROCK',
      venue: 'Blue Note',
      category: 'Music',
      event_date: futureDate(40),
      price: 80,
    });
  }

  it('filters by name using a case-insensitive partial match', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({ name: 'jazz' });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual(['EVT-JAZZ']);
  });

  it('filters by venue using a case-insensitive partial match', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({ venue: 'blue' });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual([
      'EVT-JAZZ',
      'EVT-ROCK',
    ]);
  });

  it('filters by category case-insensitively', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({ category: 'music' });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual([
      'EVT-JAZZ',
      'EVT-ROCK',
    ]);
  });

  it('filters by an inclusive date range', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({
      from: futureDate(15),
      to: futureDate(30),
    });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual(['EVT-TECH']);
  });

  it('filters by an inclusive price range', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({
      minPrice: 50,
      maxPrice: 100,
    });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual(['EVT-ROCK']);
  });

  it('combines filters', async () => {
    await seedSearchEvents();

    const response = await request(app)
      .get('/api/events/search')
      .query({ category: 'music', minPrice: 70 });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { code: string }) => event.code)).toEqual(['EVT-ROCK']);
  });

  it('returns an empty list when nothing matches', async () => {
    await seedSearchEvents();

    const response = await request(app).get('/api/events/search').query({ name: 'nothing-here' });

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([]);
  });

  it('rejects invalid date and price filters', async () => {
    const badDate = await request(app).get('/api/events/search').query({ from: 'nope' });
    expect(badDate.status).toBe(400);
    expect(badDate.body.error).toMatch(/date/i);

    const badPrice = await request(app).get('/api/events/search').query({ minPrice: 'cheap' });
    expect(badPrice.status).toBe(400);
    expect(badPrice.body.error).toMatch(/price/i);

    const badRange = await request(app)
      .get('/api/events/search')
      .query({ from: futureDate(30), to: futureDate(10) });
    expect(badRange.status).toBe(400);
  });
});

describe('PUT /api/events/:id', () => {
  it('updates event fields as an admin', async () => {
    const created = await createEvent();
    const id = created.body.event.id;

    const response = await updateEvent(id, {
      name: 'Updated Concert',
      code: 'evt-updated',
      venue: 'New Hall',
      category: 'Live Music',
      event_date: futureDate(45),
      price: 75,
    });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id,
      name: 'Updated Concert',
      code: 'EVT-UPDATED',
      venue: 'New Hall',
      category: 'Live Music',
      price: 75,
    });

    const stored = await getDb().collection('events').findOne({ _id: new ObjectId(id) });
    expect(stored).toMatchObject({ name: 'Updated Concert', code: 'EVT-UPDATED', price: 75 });
  });

  it('enforces unique event codes on update', async () => {
    await createEvent({ code: 'EVT-FIRST' });
    const second = await createEvent({ code: 'EVT-SECOND' });

    const response = await updateEvent(second.body.event.id, { code: 'evt-first' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/code/i);
  });

  it('adjusts available seats when total seats change', async () => {
    const created = await createEvent({ total_seats: 100, available_seats: 100 });

    const decreased = await updateEvent(created.body.event.id, { total_seats: 80 });
    expect(decreased.status).toBe(200);
    expect(decreased.body.event.available_seats).toBe(80);

    const increased = await updateEvent(created.body.event.id, { total_seats: 120 });
    expect(increased.status).toBe(200);
    expect(increased.body.event.available_seats).toBe(120);
  });

  it('rejects invalid updates', async () => {
    const created = await createEvent();
    const id = created.body.event.id;

    const emptyName = await updateEvent(id, { name: '   ' });
    expect(emptyName.status).toBe(400);

    const badDate = await updateEvent(id, { event_date: 'nope' });
    expect(badDate.status).toBe(400);

    const badSeats = await updateEvent(id, { total_seats: 0 });
    expect(badSeats.status).toBe(400);

    const badAvailable = await updateEvent(id, { available_seats: 1000 });
    expect(badAvailable.status).toBe(400);
  });

  it('returns 400 for an invalid id and 404 for a missing event', async () => {
    const invalid = await updateEvent('not-an-id', { name: 'Nope' });
    expect(invalid.status).toBe(400);

    const missing = await updateEvent(new ObjectId().toHexString(), { name: 'Nope' });
    expect(missing.status).toBe(404);
  });

  it('requires an admin token', async () => {
    const created = await createEvent();
    const id = created.body.event.id;

    const customer = await updateEvent(id, { name: 'Nope' }, customerToken);
    expect(customer.status).toBe(403);

    const noToken = await request(app).put(`/api/events/${id}`).send({ name: 'Nope' });
    expect(noToken.status).toBe(401);
  });
});

describe('DELETE /api/events/:id', () => {
  it('deletes an event as an admin', async () => {
    const created = await createEvent();

    const response = await request(app)
      .delete(`/api/events/${created.body.event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(204);

    const stored = await getDb()
      .collection('events')
      .findOne({ _id: new ObjectId(created.body.event.id) });
    expect(stored).toBeNull();
  });

  it('removes bookings that belong to the deleted event', async () => {
    const created = await createEvent();
    const eventId = new ObjectId(created.body.event.id);

    await getDb().collection('bookings').insertOne({
      user_id: new ObjectId(),
      event_id: eventId,
      ticket_count: 1,
      total_price: 50,
      status: 'confirmed',
      booked_at: new Date(),
    });

    const response = await request(app)
      .delete(`/api/events/${created.body.event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(204);
    expect(await getDb().collection('bookings').countDocuments({ event_id: eventId })).toBe(0);
  });

  it('returns 400 for an invalid id and 404 for a missing event', async () => {
    const invalid = await request(app)
      .delete('/api/events/not-an-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalid.status).toBe(400);

    const missing = await request(app)
      .delete(`/api/events/${new ObjectId().toHexString()}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });

  it('requires an admin token', async () => {
    const created = await createEvent();

    const customer = await request(app)
      .delete(`/api/events/${created.body.event.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customer.status).toBe(403);

    const noToken = await request(app).delete(`/api/events/${created.body.event.id}`);
    expect(noToken.status).toBe(401);
  });
});
