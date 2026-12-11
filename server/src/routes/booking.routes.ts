import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { cancelBooking, listBookingsForUser } from '../services/booking.service';

export const bookingRouter = Router();

bookingRouter.get('/me', requireAuth, async (_req, res, next) => {
  try {
    const bookings = await listBookingsForUser(String(res.locals.auth.sub));
    res.status(200).json({ bookings });
  } catch (error) {
    next(error);
  }
});

bookingRouter.post('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const booking = await cancelBooking(req.params.id, String(res.locals.auth.sub));
    res.status(200).json({ booking });
  } catch (error) {
    next(error);
  }
});
