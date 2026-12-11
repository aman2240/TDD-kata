import type { Db, Document } from 'mongodb';
import { getDb } from './pool';
import { COLLECTION_SCHEMAS } from './schema';

async function ensureCollection(db: Db, name: string, validator: Document): Promise<void> {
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

export async function runMigrations(db: Db = getDb()): Promise<void> {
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

export async function dropAllCollections(db: Db = getDb()): Promise<void> {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();

  for (const collection of collections) {
    await db.collection(collection.name).drop();
  }
}
