const { config } = require('../config');
const { connectMongo, closeMongo, getDb } = require('../db/pool');
const { runMigrations } = require('../db/migrate');
const { HttpError } = require('../errors/http-error');
const { createEvent } = require('../services/event.service');

const DAY_MS = 24 * 60 * 60 * 1000;

const PLACEHOLDER_EVENTS = [
  {
    name: 'Neon Nights Live',
    code: 'EVT-SEED-001',
    venue: 'Skyline Arena',
    category: 'Music',
    description: 'A synthwave concert with a full live band and light show.',
    daysFromNow: 7,
    total_seats: 250,
    price: 45,
  },
  {
    name: 'Future of AI Summit',
    code: 'EVT-SEED-002',
    venue: 'Convention Center',
    category: 'Technology',
    description: 'Talks and demos on the latest in artificial intelligence.',
    daysFromNow: 14,
    total_seats: 400,
    price: 120,
  },
  {
    name: 'Midnight Laughs',
    code: 'EVT-SEED-003',
    venue: 'The Comedy Loft',
    category: 'Comedy',
    description: 'Stand-up comedy from three touring headliners.',
    daysFromNow: 21,
    total_seats: 120,
    price: 30,
  },
  {
    name: 'Hamlet Reimagined',
    code: 'EVT-SEED-004',
    venue: 'Grand Theatre',
    category: 'Theatre',
    description: 'A modern staging of Shakespeare’s classic tragedy.',
    daysFromNow: 30,
    total_seats: 180,
    price: 55,
  },
  {
    name: 'City Derby Final',
    code: 'EVT-SEED-005',
    venue: 'Riverside Stadium',
    category: 'Sports',
    description: 'The season-deciding match between the city rivals.',
    daysFromNow: 45,
    total_seats: 800,
    price: 70,
  },
  {
    name: 'Indie Art Market',
    code: 'EVT-SEED-006',
    venue: 'Warehouse 9',
    category: 'Art',
    description: 'Local artists, prints, ceramics, and live painting.',
    daysFromNow: 60,
    total_seats: 300,
    price: 15,
  },
  {
    name: 'Symphony Under the Stars',
    code: 'EVT-SEED-007',
    venue: 'Botanical Gardens',
    category: 'Music',
    description: 'An open-air orchestral performance at sunset.',
    daysFromNow: 75,
    total_seats: 500,
    price: 65,
  },
  {
    name: 'Startup Pitch Night',
    code: 'EVT-SEED-008',
    venue: 'Innovation Hub',
    category: 'Technology',
    description: 'Early-stage founders pitch to investors and the community.',
    daysFromNow: 90,
    total_seats: 150,
    price: 25,
  },
];

async function seedPlaceholderEvents() {
  let inserted = 0;

  for (const placeholder of PLACEHOLDER_EVENTS) {
    const { daysFromNow, ...event } = placeholder;

    try {
      await createEvent({
        ...event,
        event_date: new Date(Date.now() + daysFromNow * DAY_MS).toISOString(),
      });
      inserted += 1;
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 409) {
        continue;
      }

      throw error;
    }
  }

  return inserted;
}

async function main() {
  const db = await connectMongo(config.mongodbUri);
  await runMigrations(db);

  const inserted = await seedPlaceholderEvents();
  console.log(
    inserted === 0
      ? `No new placeholder events added; "${db.databaseName}" is already seeded.`
      : `Added ${inserted} placeholder events to "${db.databaseName}".`
  );
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error('Seeding failed:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeMongo();
    });
}

module.exports = { PLACEHOLDER_EVENTS, seedPlaceholderEvents };
