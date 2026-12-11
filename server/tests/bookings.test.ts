import jwt, { type JwtPayload } from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { createApp } from '../src/app';
import { config } from '../src/config';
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
    code: 'EVT-BOOK-001',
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
let otherCustomerToken: string;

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

function userIdFromToken(token: string): string {
  const payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
  return String(payload.sub);
}

async function createEvent(overrides: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...baseEvent(), ...overrides });
}

async function updateEvent(id: string, overrides: Record<string, unknown>) {
  return request(app)
    .put(`/api/events/${id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(overrides);
}

async function book(eventId: string, ticketCount: unknown, token = customerToken) {
  return request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', `Bearer ${token}`)
    .send({ ticket_count: ticketCount });
}

async function addSeats(eventId: string, seats: unknown, token = adminToken) {
  return request(app)
    .post(`/api/events/${eventId}/add-seats`)
    .set('Authorization', `Bearer ${token}`)
    .send({ seats });
}

async function cancelBooking(bookingId: string, token = customerToken) {
  return request(app)
    .post(`/api/bookings/${bookingId}/cancel`)
    .set('Authorization', `Bearer ${token}`);
}

async function myBookings(token = customerToken) {
  return request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);
}

async function availableSeats(eventId: string): Promise<number> {
  const event = await getDb().collection('events').findOne({ _id: new ObjectId(eventId) });
  return event!.available_seats;
}

beforeAll(async () => {
  if (!uri) {
    throw new Error('TEST_MONGODB_URI must be set to run the booking tests.');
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
  otherCustomerToken = await tokenForRole('customer');
});

beforeEach(async () => {
  await getDb().collection('bookings').deleteMany({});
  await getDb().collection('events').deleteMany({});
});

afterAll(async () => {
  await dropAllCollections();
  await closeMongo();
});

describe('POST /api/events/:id/book', () => {
  it('books tickets, snapshots the price, and decrements available seats', async () => {
    const created = await createEvent({ price: 50, total_seats: 100 });
    const eventId = created.body.event.id;

    const response = await book(eventId, 2);

    expect(response.status).toBe(201);
    expect(response.body.booking).toMatchObject({
      event: { id: eventId, available_seats: 98 },
      ticket_count: 2,
      total_price: 100,
      status: 'confirmed',
    });
    expect(response.body.booking.id).toEqual(expect.any(String));
    expect(new Date(response.body.booking.booked_at).toISOString()).toBe(
      response.body.booking.booked_at
    );

    const stored = await getDb()
      .collection('bookings')
      .findOne({ _id: new ObjectId(response.body.booking.id) });
    expect(stored!.user_id.toHexString()).toBe(userIdFromToken(customerToken));
    expect(stored!.event_id.toHexString()).toBe(eventId);
    expect(stored!.ticket_count).toBe(2);
    expect(stored!.total_price).toBe(100);
    expect(stored!.status).toBe('confirmed');
    expect(await availableSeats(eventId)).toBe(98);
  });

  it('requires authentication', async () => {
    const created = await createEvent();

    const response = await request(app)
      .post(`/api/events/${created.body.event.id}/book`)
      .send({ ticket_count: 1 });

    expect(response.status).toBe(401);
  });

  it('rejects booking a past event', async () => {
    const created = await createEvent({ event_date: pastDate(1) });

    const response = await book(created.body.event.id, 1);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/past|started/i);
    expect(await availableSeats(created.body.event.id)).toBe(100);
  });

  it.each([0, -1, 1.5, '2'])('rejects invalid ticket count %p', async (ticketCount) => {
    const created = await createEvent();

    const response = await book(created.body.event.id, ticketCount);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/ticket/i);
    expect(await availableSeats(created.body.event.id)).toBe(100);
  });

  it('rejects a missing ticket count', async () => {
    const created = await createEvent();

    const response = await request(app)
      .post(`/api/events/${created.body.event.id}/book`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/ticket/i);
  });

  it('rejects a booking that exceeds available seats', async () => {
    const created = await createEvent({ total_seats: 5 });

    const response = await book(created.body.event.id, 6);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/seats/i);
    expect(await availableSeats(created.body.event.id)).toBe(5);
  });

  it('returns 400 for an invalid event id and 404 for a missing event', async () => {
    const invalid = await book('not-an-id', 1);
    expect(invalid.status).toBe(400);

    const missing = await book(new ObjectId().toHexString(), 1);
    expect(missing.status).toBe(404);
  });

  it('prevents overbooking when two requests race for the last seats', async () => {
    const created = await createEvent({ total_seats: 5 });
    const eventId = created.body.event.id;

    const [first, second] = await Promise.all([book(eventId, 3), book(eventId, 3)]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([201, 400]);
    expect(await availableSeats(eventId)).toBe(2);
    expect(await getDb().collection('bookings').countDocuments({ event_id: new ObjectId(eventId) })).toBe(
      1
    );
  });

  it('uses the event price at the time each booking is made', async () => {
    const created = await createEvent({ price: 50 });
    const eventId = created.body.event.id;

    const first = await book(eventId, 2);
    expect(first.body.booking.total_price).toBe(100);

    await updateEvent(eventId, { price: 70 });

    const second = await book(eventId, 1);
    expect(second.body.booking.total_price).toBe(70);

    const storedFirst = await getDb()
      .collection('bookings')
      .findOne({ _id: new ObjectId(first.body.booking.id) });
    expect(storedFirst!.total_price).toBe(100);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats to an event as an admin', async () => {
    const created = await createEvent({ total_seats: 100 });
    const eventId = created.body.event.id;
    await book(eventId, 2);

    const response = await addSeats(eventId, 10);

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: eventId,
      total_seats: 110,
      available_seats: 108,
    });
    expect(await availableSeats(eventId)).toBe(108);
  });

  it('requires an admin token', async () => {
    const created = await createEvent();
    const eventId = created.body.event.id;

    const customer = await addSeats(eventId, 5, customerToken);
    expect(customer.status).toBe(403);

    const noToken = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .send({ seats: 5 });
    expect(noToken.status).toBe(401);
  });

  it.each([0, -1, 1.5, undefined, '5'])('rejects invalid seat count %p', async (seats) => {
    const created = await createEvent();
    const eventId = created.body.event.id;

    const response = await addSeats(eventId, seats);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/seats/i);
    expect(await availableSeats(eventId)).toBe(100);
  });

  it('returns 400 for an invalid id and 404 for a missing event', async () => {
    const invalid = await addSeats('not-an-id', 5);
    expect(invalid.status).toBe(400);

    const missing = await addSeats(new ObjectId().toHexString(), 5);
    expect(missing.status).toBe(404);
  });
});

describe('GET /api/bookings/me', () => {
  it('returns only the logged-in user bookings, newest first', async () => {
    const firstEvent = await createEvent({ name: 'First Event', code: 'EVT-FIRST' });
    const secondEvent = await createEvent({ name: 'Second Event', code: 'EVT-SECOND' });
    const otherEvent = await createEvent({ name: 'Other Event', code: 'EVT-OTHER' });

    await book(firstEvent.body.event.id, 1);
    await book(secondEvent.body.event.id, 2);
    await book(otherEvent.body.event.id, 1, otherCustomerToken);

    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(2);
    expect(
      response.body.bookings.map((booking: { event: { name: string } }) => booking.event.name)
    ).toEqual(['Second Event', 'First Event']);
    expect(response.body.bookings[0]).toMatchObject({
      ticket_count: 2,
      total_price: 100,
      status: 'confirmed',
      event: {
        id: secondEvent.body.event.id,
        name: 'Second Event',
        code: 'EVT-SECOND',
        venue: 'Grand Hall',
      },
    });
  });

  it('includes cancelled bookings', async () => {
    const created = await createEvent();
    const booked = await book(created.body.event.id, 1);
    await cancelBooking(booked.body.booking.id);

    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(1);
    expect(response.body.bookings[0].status).toBe('cancelled');
    expect(response.body.bookings[0].cancelled_at).toEqual(expect.any(String));
  });

  it('requires authentication', async () => {
    const response = await request(app).get('/api/bookings/me');

    expect(response.status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels the owner booking before the event and restores seats', async () => {
    const created = await createEvent({ total_seats: 100 });
    const eventId = created.body.event.id;
    const booked = await book(eventId, 3);
    expect(await availableSeats(eventId)).toBe(97);

    const response = await cancelBooking(booked.body.booking.id);

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      id: booked.body.booking.id,
      status: 'cancelled',
      ticket_count: 3,
      event: { id: eventId, available_seats: 100 },
    });
    expect(response.body.booking.cancelled_at).toEqual(expect.any(String));
    expect(await availableSeats(eventId)).toBe(100);

    const stored = await getDb()
      .collection('bookings')
      .findOne({ _id: new ObjectId(booked.body.booking.id) });
    expect(stored!.status).toBe('cancelled');
  });

  it('prevents a double cancellation from restoring seats twice', async () => {
    const created = await createEvent({ total_seats: 100 });
    const eventId = created.body.event.id;
    const booked = await book(eventId, 3);

    const first = await cancelBooking(booked.body.booking.id);
    expect(first.status).toBe(200);

    const second = await cancelBooking(booked.body.booking.id);

    expect(second.status).toBe(409);
    expect(second.body.error).toMatch(/already cancelled/i);
    expect(await availableSeats(eventId)).toBe(100);
  });

  it('rejects cancellation by someone other than the owner', async () => {
    const created = await createEvent({ total_seats: 100 });
    const eventId = created.body.event.id;
    const booked = await book(eventId, 2);

    const response = await cancelBooking(booked.body.booking.id, otherCustomerToken);

    expect(response.status).toBe(403);
    expect(response.body.error).toMatch(/own/i);
    expect(await availableSeats(eventId)).toBe(98);

    const stored = await getDb()
      .collection('bookings')
      .findOne({ _id: new ObjectId(booked.body.booking.id) });
    expect(stored!.status).toBe('confirmed');
  });

  it('rejects cancellation after the event has started', async () => {
    const created = await createEvent({ total_seats: 100 });
    const eventId = created.body.event.id;
    const booked = await book(eventId, 2);

    await updateEvent(eventId, { event_date: pastDate(1) });

    const response = await cancelBooking(booked.body.booking.id);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/started|past/i);
    expect(await availableSeats(eventId)).toBe(98);
  });

  it('requires authentication', async () => {
    const created = await createEvent();
    const booked = await book(created.body.event.id, 1);

    const response = await request(app).post(`/api/bookings/${booked.body.booking.id}/cancel`);

    expect(response.status).toBe(401);
  });

  it('returns 400 for an invalid id and 404 for a missing booking', async () => {
    const invalid = await cancelBooking('not-an-id');
    expect(invalid.status).toBe(400);

    const missing = await cancelBooking(new ObjectId().toHexString());
    expect(missing.status).toBe(404);
  });
});
