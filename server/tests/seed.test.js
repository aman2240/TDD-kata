const { closeMongo, connectMongo, databaseNameFromUri, getDb } = require('../src/db/pool');
const { dropAllCollections, runMigrations } = require('../src/db/migrate');
const { PLACEHOLDER_EVENTS, seedPlaceholderEvents } = require('../src/scripts/seed-events');

const uri = process.env.TEST_MONGODB_URI;

beforeAll(async () => {
  if (!uri) {
    throw new Error('TEST_MONGODB_URI must be set to run the seed tests.');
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

beforeEach(async () => {
  await getDb().collection('events').deleteMany({});
});

afterAll(async () => {
  await dropAllCollections();
  await closeMongo();
});

describe('seed placeholder events', () => {
  it('inserts every placeholder event with an upcoming date and full availability', async () => {
    const inserted = await seedPlaceholderEvents();

    expect(inserted).toBe(PLACEHOLDER_EVENTS.length);

    const events = await getDb().collection('events').find({}).toArray();
    expect(events).toHaveLength(PLACEHOLDER_EVENTS.length);

    const codes = events.map((event) => event.code);
    expect(new Set(codes).size).toBe(codes.length);

    for (const event of events) {
      expect(event.event_date.getTime()).toBeGreaterThan(Date.now());
      expect(event.available_seats).toBe(event.total_seats);
    }
  });

  it('is idempotent when run more than once', async () => {
    await seedPlaceholderEvents();

    const secondRun = await seedPlaceholderEvents();

    expect(secondRun).toBe(0);
    expect(await getDb().collection('events').countDocuments()).toBe(PLACEHOLDER_EVENTS.length);
  });
});
