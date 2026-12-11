const { getDb } = require('./pool');
const { COLLECTION_SCHEMAS } = require('./schema');

async function ensureCollection(db, name, validator) {
  const exists = await db.listCollections({ name }, { nameOnly: true }).hasNext();

  if (!exists) {
    await db.createCollection(name, {
      validator,
      validationLevel: 'strict',
      validationAction: 'error',
    });
    return;
  }

  await db.command({
    collMod: name,
    validator,
    validationLevel: 'strict',
    validationAction: 'error',
  });
}

async function runMigrations(db = getDb()) {
  for (const schema of COLLECTION_SCHEMAS) {
    await ensureCollection(db, schema.name, schema.validator);
  }

  await db.collection('users').createIndex(
    { email: 1 },
    { unique: true, name: 'users_email_unique' }
  );
  await db.collection('events').createIndex(
    { code: 1 },
    { unique: true, name: 'events_code_unique' }
  );
  await db.collection('events').createIndex(
    { event_date: 1 },
    { name: 'events_event_date' }
  );

  // MongoDB has no foreign keys, so referential integrity is enforced by the
  // application layer. These indexes keep booking lookups by owner/event fast.
  await db.collection('bookings').createIndex({ user_id: 1 }, { name: 'bookings_user_id' });
  await db.collection('bookings').createIndex({ event_id: 1 }, { name: 'bookings_event_id' });
}

async function dropAllCollections(db = getDb()) {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();

  for (const collection of collections) {
    await db.collection(collection.name).drop();
  }
}

module.exports = { runMigrations, dropAllCollections };
