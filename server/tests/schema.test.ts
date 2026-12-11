import { ObjectId } from 'mongodb';
import { closeMongo, connectMongo, databaseNameFromUri, getDb } from '../src/db/pool';
import { dropAllCollections, runMigrations } from '../src/db/migrate';

const uri = process.env.TEST_MONGODB_URI;

beforeAll(async () => {
  if (!uri) {
    throw new Error('TEST_MONGODB_URI must be set to run the database tests.');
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
});

afterAll(async () => {
  await dropAllCollections();
  await closeMongo();
});

async function collectionNames(): Promise<string[]> {
  const collections = await getDb().listCollections({}, { nameOnly: true }).toArray();
  return collections.map((collection) => collection.name);
}

async function indexesFor(collectionName: string) {
  return getDb().collection(collectionName).indexes();
}

const userId = new ObjectId();
const eventId = new ObjectId();

describe('database schema (mongodb)', () => {
  describe('collections and indexes', () => {
    it('creates the users, events, and bookings collections', async () => {
      expect(await collectionNames()).toEqual(
        expect.arrayContaining(['users', 'events', 'bookings'])
      );
    });

    it('enforces unique user emails', async () => {
      const indexes = await indexesFor('users');
      const emailIndex = indexes.find((index) => index.name === 'users_email_unique');

      expect(emailIndex).toMatchObject({ unique: true, key: { email: 1 } });
    });

    it('enforces unique event codes', async () => {
      const indexes = await indexesFor('events');
      const codeIndex = indexes.find((index) => index.name === 'events_code_unique');

      expect(codeIndex).toMatchObject({ unique: true, key: { code: 1 } });
    });

    it('indexes events by date for upcoming-event queries', async () => {
      const indexes = await indexesFor('events');
      const dateIndex = indexes.find((index) => index.name === 'events_event_date');

      expect(dateIndex).toMatchObject({ key: { event_date: 1 } });
    });

    it('indexes bookings by owner and event', async () => {
      const indexes = await indexesFor('bookings');
      const userIndex = indexes.find((index) => index.name === 'bookings_user_id');
      const eventIndex = indexes.find((index) => index.name === 'bookings_event_id');

      expect(userIndex).toMatchObject({ key: { user_id: 1 } });
      expect(eventIndex).toMatchObject({ key: { event_id: 1 } });
    });
  });

  describe('users collection', () => {
    it('rejects duplicate emails', async () => {
      await getDb().collection('users').insertOne({
        email: 'alice@example.com',
        password_hash: 'hash1',
        role: 'customer',
        created_at: new Date(),
      });

      await expect(
        getDb().collection('users').insertOne({
          email: 'alice@example.com',
          password_hash: 'hash2',
          role: 'customer',
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects a role other than customer or admin', async () => {
      await expect(
        getDb().collection('users').insertOne({
          email: 'bob@example.com',
          password_hash: 'hash1',
          role: 'superuser',
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects a user without a password hash', async () => {
      await expect(
        getDb().collection('users').insertOne({
          email: 'nopassword@example.com',
          role: 'customer',
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });
  });

  describe('events collection', () => {
    it('rejects duplicate event codes', async () => {
      await getDb().collection('events').insertOne({
        name: 'Concert',
        code: 'EVT-001',
        venue: 'Hall A',
        event_date: new Date('2027-01-10T20:00:00Z'),
        total_seats: 100,
        available_seats: 100,
        price: 50,
        created_at: new Date(),
      });

      await expect(
        getDb().collection('events').insertOne({
          name: 'Other',
          code: 'EVT-001',
          venue: 'Hall B',
          event_date: new Date('2027-01-11T20:00:00Z'),
          total_seats: 50,
          available_seats: 50,
          price: 30,
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects total_seats below 1', async () => {
      await expect(
        getDb().collection('events').insertOne({
          name: 'Bad',
          code: 'EVT-BAD',
          venue: 'Venue',
          event_date: new Date('2027-01-10T20:00:00Z'),
          total_seats: 0,
          available_seats: 0,
          price: 10,
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects negative available seats', async () => {
      await expect(
        getDb().collection('events').insertOne({
          name: 'Bad',
          code: 'EVT-BAD2',
          venue: 'Venue',
          event_date: new Date('2027-01-10T20:00:00Z'),
          total_seats: 10,
          available_seats: -1,
          price: 10,
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects negative prices', async () => {
      await expect(
        getDb().collection('events').insertOne({
          name: 'Bad',
          code: 'EVT-BAD3',
          venue: 'Venue',
          event_date: new Date('2027-01-10T20:00:00Z'),
          total_seats: 10,
          available_seats: 10,
          price: -1,
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects events that are missing a code', async () => {
      await expect(
        getDb().collection('events').insertOne({
          name: 'No code',
          venue: 'Venue',
          event_date: new Date('2027-01-10T20:00:00Z'),
          total_seats: 10,
          available_seats: 10,
          price: 10,
          created_at: new Date(),
        })
      ).rejects.toThrow();
    });
  });

  describe('bookings collection', () => {
    it('rejects ticket counts below 1', async () => {
      await expect(
        getDb().collection('bookings').insertOne({
          user_id: userId,
          event_id: eventId,
          ticket_count: 0,
          total_price: 100,
          status: 'confirmed',
          booked_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects a status other than confirmed or cancelled', async () => {
      await expect(
        getDb().collection('bookings').insertOne({
          user_id: userId,
          event_id: eventId,
          ticket_count: 1,
          total_price: 100,
          status: 'refunded',
          booked_at: new Date(),
        })
      ).rejects.toThrow();
    });

    it('rejects bookings without an event reference', async () => {
      await expect(
        getDb().collection('bookings').insertOne({
          user_id: userId,
          ticket_count: 1,
          total_price: 100,
          status: 'confirmed',
          booked_at: new Date(),
        })
      ).rejects.toThrow();
    });
  });
});
