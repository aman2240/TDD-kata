import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  getEventById,
  listUpcomingEvents,
  searchEvents,
  updateEvent,
} from '../services/event.service';
import { bookTickets } from '../services/booking.service';

export const eventRouter = Router();

eventRouter.get('/search', async (req, res, next) => {
  try {
    const events = await searchEvents(req.query);
    res.status(200).json({ events });
  } catch (error) {
    next(error);
  }
});

eventRouter.get('/', async (_req, res, next) => {
  try {
    const events = await listUpcomingEvents();
    res.status(200).json({ events });
  } catch (error) {
    next(error);
  }
});

eventRouter.get('/:id', async (req, res, next) => {
  try {
    const event = await getEventById(req.params.id);
    res.status(200).json({ event });
  } catch (error) {
    next(error);
  }
});

eventRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const event = await createEvent(req.body);
    res.status(201).json({ event });
  } catch (error) {
    next(error);
  }
});

eventRouter.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const event = await updateEvent(req.params.id, req.body);
    res.status(200).json({ event });
  } catch (error) {
    next(error);
  }
});

eventRouter.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    await deleteEvent(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

eventRouter.post('/:id/book', requireAuth, async (req, res, next) => {
  try {
    const booking = await bookTickets(req.params.id, String(res.locals.auth.sub), req.body);
    res.status(201).json({ booking });
  } catch (error) {
    next(error);
  }
});

eventRouter.post('/:id/add-seats', requireAdmin, async (req, res, next) => {
  try {
    const event = await addEventSeats(req.params.id, req.body);
    res.status(200).json({ event });
  } catch (error) {
    next(error);
  }
});
