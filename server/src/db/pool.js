const { MongoClient } = require('mongodb');
const { configureDnsServers } = require('./dns');

// Node's bundled resolver can fail SRV lookups for mongodb+srv:// Atlas URIs
// on some networks. Point it at reliable public resolvers before connecting.
configureDnsServers();

const DEFAULT_DATABASE_NAME = 'event_ticket_db';

let client = null;
let db = null;

function databaseNameFromUri(uri, fallback = DEFAULT_DATABASE_NAME) {
  const withoutQuery = uri.split('?')[0];
  const lastSlash = withoutQuery.lastIndexOf('/');

  if (lastSlash === -1) {
    return fallback;
  }

  const name = withoutQuery.slice(lastSlash + 1).trim();
  return name || fallback;
}

async function connectMongo(uri, dbName) {
  await closeMongo();

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS) || 15000,
  });
  await client.connect();
  db = client.db(dbName ?? databaseNameFromUri(uri));

  return db;
}

function getDb() {
  if (!db) {
    throw new Error('MongoDB not connected. Call connectMongo first.');
  }

  return db;
}

async function closeMongo() {
  if (client) {
    await client.close();
  }

  client = null;
  db = null;
}

module.exports = { databaseNameFromUri, connectMongo, getDb, closeMongo };
