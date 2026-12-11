import { MongoClient, type Db } from 'mongodb';

const DEFAULT_DATABASE_NAME = 'event_ticket_db';

let client: MongoClient | null = null;
let db: Db | null = null;

export function databaseNameFromUri(uri: string, fallback = DEFAULT_DATABASE_NAME): string {
  const withoutQuery = uri.split('?')[0];
  const lastSlash = withoutQuery.lastIndexOf('/');

  if (lastSlash === -1) {
    return fallback;
  }

  const name = withoutQuery.slice(lastSlash + 1).trim();
  return name || fallback;
}

export async function connectMongo(uri: string, dbName?: string): Promise<Db> {
  await closeMongo();

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS) || 15000,
  });
  await client.connect();
  db = client.db(dbName ?? databaseNameFromUri(uri));

  return db;
}

export function getDb(): Db {
  if (!db) {
    throw new Error('MongoDB not connected. Call connectMongo first.');
  }

  return db;
}

export async function closeMongo(): Promise<void> {
  if (client) {
    await client.close();
  }

  client = null;
  db = null;
}
