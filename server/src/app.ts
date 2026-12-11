import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { HttpError } from './errors/http-error';
import { authRouter } from './routes/auth.routes';
import { bookingRouter } from './routes/booking.routes';
import { eventRouter } from './routes/event.routes';

export function createApp(): Express {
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

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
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
