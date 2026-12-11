import { config } from '../config';
import { connectMongo, closeMongo } from '../db/pool';
import { runMigrations } from '../db/migrate';

async function main(): Promise<void> {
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
