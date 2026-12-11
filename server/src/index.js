const { config } = require('./config');
const { createApp } = require('./app');
const { closeMongo, connectMongo } = require('./db/pool');

async function start() {
  const db = await connectMongo(config.mongodbUri);
  const app = createApp();

  const server = app.listen(config.port, () => {
    console.log(`Server listening on http://localhost:${config.port}`);
    console.log(`Connected to MongoDB database "${db.databaseName}".`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
