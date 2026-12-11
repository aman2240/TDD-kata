const express = require('express');
const dns = require('dns');
const { HttpError } = require('./errors/http-error');
const { authRouter } = require('./routes/auth.routes');
const { bookingRouter } = require('./routes/booking.routes');
const { eventRouter } = require('./routes/event.routes');

dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);

function createApp() {
  const app = express();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/events', eventRouter);
  app.use('/api/bookings', bookingRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    if (error instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON body.' });
      return;
    }

    console.error(error);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = { createApp };
