const { config } = require('../config');
const { connectMongo, closeMongo } = require('../db/pool');
const { runMigrations } = require('../db/migrate');

async function main() {
  const db = await connectMongo(config.mongodbUri);
  await runMigrations(db);
  console.log(`Database schema is ready in "${db.databaseName}".`);
}

main()
  .catch((error) => {
    console.error('Migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeMongo();
  });
