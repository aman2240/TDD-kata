import { ObjectId, type WithId } from 'mongodb';
import { getDb } from '../db/pool';
import { HttpError } from '../errors/http-error';
import type { BookingDocument, BookingEventSummary, PublicBooking } from '../types/booking';
import type { EventDocument } from '../types/event';

interface BookInput {
  eventId: ObjectId;
  userId: ObjectId;
  ticketCount: number;
}

function parseObjectId(id: string, label: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new HttpError(`Invalid ${label} id.`, 400);
  }

  return new ObjectId(id);
}

function parseTicketCount(body: unknown): number {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError('ticket_count must be a number.', 400);
  }

  const value = (body as Record<string, unknown>).ticket_count;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError('ticket_count must be a number.', 400);
  }

  if (!Number.isInteger(value)) {
    throw new HttpError('ticket_count must be a whole number.', 400);
  }

  if (value < 1) {
    throw new HttpError('ticket_count must be at least 1.', 400);
  }

  return value;
}

function eventSummary(event: WithId<EventDocument>): BookingEventSummary {
  return {
    id: event._id.toHexString(),
    name: event.name,
    code: event.code,
    venue: event.venue,
    ...(event.category !== undefined ? { category: event.category } : {}),
    ...(event.description !== undefined ? { description: event.description } : {}),
    event_date: event.event_date.toISOString(),
    total_seats: event.total_seats,
    available_seats: event.available_seats,
    price: event.price,
  };
}

function toPublicBooking(
  booking: WithId<BookingDocument>,
  event: WithId<EventDocument>
): PublicBooking {
  return {
    id: booking._id.toHexString(),
    event: eventSummary(event),
    ticket_count: booking.ticket_count,
    total_price: booking.total_price,
    status: booking.status,
    booked_at: booking.booked_at.toISOString(),
    ...(booking.cancelled_at !== undefined
      ? { cancelled_at: booking.cancelled_at.toISOString() }
      : {}),
  };
}

async function readBookingInput(eventId: string, userId: string, body: unknown): Promise<BookInput> {
  return {
    eventId: parseObjectId(eventId, 'event'),
    userId: parseObjectId(userId, 'user'),
    ticketCount: parseTicketCount(body),
  };
}

export async function bookTickets(
  eventId: string,
  userId: string,
  body: unknown
): Promise<PublicBooking> {
  const input = await readBookingInput(eventId, userId, body);
  const events = getDb().collection<EventDocument>('events');
  const bookings = getDb().collection<BookingDocument>('bookings');

  const existing = await events.findOne({ _id: input.eventId });

  if (!existing) {
    throw new HttpError('Event not found.', 404);
  }

  if (existing.event_date.getTime() < Date.now()) {
    throw new HttpError('Cannot book a past event.', 400);
  }

  const updatedEvent = await events.findOneAndUpdate(
    { _id: input.eventId, available_seats: { $gte: input.ticketCount } },
    { $inc: { available_seats: -input.ticketCount } },
    { returnDocument: 'after' }
  );

  if (!updatedEvent) {
    throw new HttpError('Not enough seats available.', 400);
  }

  const booking: BookingDocument = {
    user_id: input.userId,
    event_id: input.eventId,
    ticket_count: input.ticketCount,
    total_price: updatedEvent.price * input.ticketCount,
    status: 'confirmed',
    booked_at: new Date(),
  };

  try {
    const result = await bookings.insertOne(booking);

    return toPublicBooking({ _id: result.insertedId, ...booking }, updatedEvent);
  } catch (error) {
    await events.updateOne(
      { _id: input.eventId },
      { $inc: { available_seats: input.ticketCount } }
    );

    throw error;
  }
}

export async function listBookingsForUser(userId: string): Promise<PublicBooking[]> {
  const ownerId = parseObjectId(userId, 'user');
  const bookings = getDb().collection<BookingDocument>('bookings');
  const events = getDb().collection<EventDocument>('events');

  const docs = await bookings
    .find({ user_id: ownerId })
    .sort({ booked_at: -1, _id: -1 })
    .toArray();

  if (docs.length === 0) {
    return [];
  }

  const eventIds = [...new Set(docs.map((doc) => doc.event_id.toHexString()))].map(
    (id) => new ObjectId(id)
  );
  const eventDocs = await events.find({ _id: { $in: eventIds } }).toArray();
  const eventsById = new Map(eventDocs.map((event) => [event._id.toHexString(), event]));

  return docs.flatMap((booking) => {
    const event = eventsById.get(booking.event_id.toHexString());
    return event ? [toPublicBooking(booking, event)] : [];
  });
}

export async function cancelBooking(bookingId: string, userId: string): Promise<PublicBooking> {
  const id = parseObjectId(bookingId, 'booking');
  const ownerId = parseObjectId(userId, 'user');
  const bookings = getDb().collection<BookingDocument>('bookings');
  const events = getDb().collection<EventDocument>('events');

  const existing = await bookings.findOne({ _id: id });

  if (!existing) {
    throw new HttpError('Booking not found.', 404);
  }

  if (!existing.user_id.equals(ownerId)) {
    throw new HttpError('You can only cancel your own bookings.', 403);
  }

  if (existing.status === 'cancelled') {
    throw new HttpError('Booking is already cancelled.', 409);
  }

  const event = await events.findOne({ _id: existing.event_id });

  if (!event) {
    throw new HttpError('Event not found.', 404);
  }

  if (event.event_date.getTime() < Date.now()) {
    throw new HttpError('Cannot cancel a booking after the event has started.', 400);
  }

  const cancelled = await bookings.findOneAndUpdate(
    { _id: id, status: 'confirmed' },
    { $set: { status: 'cancelled', cancelled_at: new Date() } },
    { returnDocument: 'after' }
  );

  if (!cancelled) {
    throw new HttpError('Booking is already cancelled.', 409);
  }

  const updatedEvent = await events.findOneAndUpdate(
    { _id: existing.event_id },
    { $inc: { available_seats: cancelled.ticket_count } },
    { returnDocument: 'after' }
  );

  return toPublicBooking(cancelled, updatedEvent ?? event);
}
