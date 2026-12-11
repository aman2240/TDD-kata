import { MongoServerError, ObjectId, type Filter, type WithId } from 'mongodb';
import { getDb } from '../db/pool';
import { HttpError } from '../errors/http-error';
import type { EventDocument, PublicEvent } from '../types/event';

const MAX_EVENT_CODE_LENGTH = 50;

interface CreateEventInput {
  name: string;
  code: string;
  venue: string;
  category?: string;
  description?: string;
  event_date: Date;
  total_seats: number;
  available_seats: number;
  price: number;
}

interface ParsedSearch {
  name?: string;
  venue?: string;
  category?: string;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
}

function readBody(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError('Request body must be a JSON object.', 400);
  }

  return body as Record<string, unknown>;
}

function requiredString(body: Record<string, unknown>, field: string): string {
  const value = body[field];

  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(`${field} is required.`, 400);
  }

  return value.trim();
}

function optionalString(body: Record<string, unknown>, field: string): string | undefined {
  const value = body[field];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new HttpError(`${field} must be a string.`, 400);
  }

  return value.trim();
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw new HttpError(`${field} must be a valid date.`, 400);
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new HttpError(`${field} must be a valid date.`, 400);
  }

  return date;
}

function parseNumber(
  value: unknown,
  field: string,
  options: { min?: number; integer?: boolean } = {}
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(`${field} must be a number.`, 400);
  }

  if (options.integer && !Number.isInteger(value)) {
    throw new HttpError(`${field} must be a whole number.`, 400);
  }

  if (options.min !== undefined && value < options.min) {
    throw new HttpError(`${field} must be at least ${options.min}.`, 400);
  }

  return value;
}

function normalizeCode(code: string): string {
  const normalized = code.trim().toUpperCase();

  if (normalized.length > MAX_EVENT_CODE_LENGTH) {
    throw new HttpError(
      `code must be ${MAX_EVENT_CODE_LENGTH} characters or fewer.`,
      400
    );
  }

  return normalized;
}

function parseObjectId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new HttpError('Invalid event id.', 400);
  }

  return new ObjectId(id);
}

function parseCreateInput(body: unknown): CreateEventInput {
  const data = readBody(body);
  const name = requiredString(data, 'name');
  const code = normalizeCode(requiredString(data, 'code'));
  const venue = requiredString(data, 'venue');
  const category = optionalString(data, 'category');
  const description = optionalString(data, 'description');
  const event_date = parseDate(data.event_date, 'event_date');
  const total_seats = parseNumber(data.total_seats, 'total_seats', {
    min: 1,
    integer: true,
  });
  const available_seats =
    data.available_seats === undefined
      ? total_seats
      : parseNumber(data.available_seats, 'available_seats', { min: 0, integer: true });
  const price = parseNumber(data.price, 'price', { min: 0 });

  if (available_seats > total_seats) {
    throw new HttpError('available_seats cannot exceed total_seats.', 400);
  }

  return {
    name,
    code,
    venue,
    ...(category !== undefined ? { category } : {}),
    ...(description !== undefined ? { description } : {}),
    event_date,
    total_seats,
    available_seats,
    price,
  };
}

function readQueryString(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new HttpError('Invalid query parameter.', 400);
  }

  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function parseOptionalDate(value: unknown, field: string): Date | undefined {
  const raw = readQueryString(value);
  return raw === undefined ? undefined : parseDate(raw, field);
}

function parseOptionalPrice(value: unknown, field: string): number | undefined {
  const raw = readQueryString(value);

  if (raw === undefined) {
    return undefined;
  }

  const parsed = Number(raw);

  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new HttpError(`${field} must be a non-negative number.`, 400);
  }

  return parsed;
}

function parseSearch(query: unknown): ParsedSearch {
  const params =
    typeof query === 'object' && query !== null
      ? (query as Record<string, unknown>)
      : {};

  const parsed: ParsedSearch = {
    name: readQueryString(params.name),
    venue: readQueryString(params.venue),
    category: readQueryString(params.category),
    from: parseOptionalDate(params.from, 'from'),
    to: parseOptionalDate(params.to, 'to'),
    minPrice: parseOptionalPrice(params.minPrice, 'minPrice'),
    maxPrice: parseOptionalPrice(params.maxPrice, 'maxPrice'),
  };

  if (parsed.from && parsed.to && parsed.from > parsed.to) {
    throw new HttpError('from must be before or equal to to.', 400);
  }

  if (
    parsed.minPrice !== undefined &&
    parsed.maxPrice !== undefined &&
    parsed.minPrice > parsed.maxPrice
  ) {
    throw new HttpError('minPrice must be less than or equal to maxPrice.', 400);
  }

  return parsed;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toPublicEvent(event: WithId<EventDocument>): PublicEvent {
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
    created_at: event.created_at.toISOString(),
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11000;
}

export async function createEvent(body: unknown): Promise<PublicEvent> {
  const input = parseCreateInput(body);
  const events = getDb().collection<EventDocument>('events');
  const existing = await events.findOne({ code: input.code });

  if (existing) {
    throw new HttpError('Event code is already in use.', 409);
  }

  const created_at = new Date();

  try {
    const result = await events.insertOne({ ...input, created_at });

    return toPublicEvent({ _id: result.insertedId, ...input, created_at });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new HttpError('Event code is already in use.', 409);
    }

    throw error;
  }
}

export async function listUpcomingEvents(): Promise<PublicEvent[]> {
  const events = getDb().collection<EventDocument>('events');
  const docs = await events
    .find({ event_date: { $gte: new Date() } })
    .sort({ event_date: 1 })
    .toArray();

  return docs.map(toPublicEvent);
}

export async function getEventById(id: string): Promise<PublicEvent> {
  const eventId = parseObjectId(id);
  const event = await getDb().collection<EventDocument>('events').findOne({ _id: eventId });

  if (!event) {
    throw new HttpError('Event not found.', 404);
  }

  return toPublicEvent(event);
}

export async function searchEvents(query: unknown): Promise<PublicEvent[]> {
  const parsed = parseSearch(query);
  const filter: Filter<EventDocument> = {};

  if (parsed.name) {
    filter.name = { $regex: escapeRegExp(parsed.name), $options: 'i' };
  }

  if (parsed.venue) {
    filter.venue = { $regex: escapeRegExp(parsed.venue), $options: 'i' };
  }

  if (parsed.category) {
    filter.category = { $regex: `^${escapeRegExp(parsed.category)}$`, $options: 'i' };
  }

  if (parsed.from || parsed.to) {
    filter.event_date = {
      ...(parsed.from ? { $gte: parsed.from } : {}),
      ...(parsed.to ? { $lte: parsed.to } : {}),
    };
  }

  if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
    filter.price = {
      ...(parsed.minPrice !== undefined ? { $gte: parsed.minPrice } : {}),
      ...(parsed.maxPrice !== undefined ? { $lte: parsed.maxPrice } : {}),
    };
  }

  const events = getDb().collection<EventDocument>('events');
  const docs = await events.find(filter).sort({ event_date: 1 }).toArray();

  return docs.map(toPublicEvent);
}

export async function updateEvent(id: string, body: unknown): Promise<PublicEvent> {
  const eventId = parseObjectId(id);
  const data = readBody(body);

  if (Object.keys(data).length === 0) {
    throw new HttpError('At least one field is required.', 400);
  }

  const events = getDb().collection<EventDocument>('events');
  const existing = await events.findOne({ _id: eventId });

  if (!existing) {
    throw new HttpError('Event not found.', 404);
  }

  const update: Partial<EventDocument> = {};

  if ('name' in data) {
    update.name = requiredString(data, 'name');
  }

  if ('code' in data) {
    update.code = normalizeCode(requiredString(data, 'code'));

    if (update.code !== existing.code) {
      const duplicate = await events.findOne({
        code: update.code,
        _id: { $ne: eventId },
      });

      if (duplicate) {
        throw new HttpError('Event code is already in use.', 409);
      }
    }
  }

  if ('venue' in data) {
    update.venue = requiredString(data, 'venue');
  }

  if ('category' in data) {
    const category = optionalString(data, 'category');

    if (category !== undefined) {
      update.category = category;
    }
  }

  if ('description' in data) {
    const description = optionalString(data, 'description');

    if (description !== undefined) {
      update.description = description;
    }
  }

  if ('event_date' in data) {
    update.event_date = parseDate(data.event_date, 'event_date');
  }

  let totalSeats = existing.total_seats;

  if ('total_seats' in data) {
    totalSeats = parseNumber(data.total_seats, 'total_seats', { min: 1, integer: true });
    update.total_seats = totalSeats;
  }

  if ('available_seats' in data) {
    update.available_seats = parseNumber(data.available_seats, 'available_seats', {
      min: 0,
      integer: true,
    });
  } else if ('total_seats' in data) {
    const adjusted = existing.available_seats + (totalSeats - existing.total_seats);

    if (adjusted < 0) {
      throw new HttpError(
        'total_seats cannot be reduced below the number of booked seats.',
        400
      );
    }

    update.available_seats = adjusted;
  }

  const finalAvailableSeats = update.available_seats ?? existing.available_seats;

  if (finalAvailableSeats > totalSeats) {
    throw new HttpError('available_seats cannot exceed total_seats.', 400);
  }

  if ('price' in data) {
    update.price = parseNumber(data.price, 'price', { min: 0 });
  }

  try {
    const updated = await events.findOneAndUpdate(
      { _id: eventId },
      { $set: update },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new HttpError('Event not found.', 404);
    }

    return toPublicEvent(updated);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new HttpError('Event code is already in use.', 409);
    }

    throw error;
  }
}

export async function deleteEvent(id: string): Promise<void> {
  const eventId = parseObjectId(id);
  const events = getDb().collection<EventDocument>('events');
  const result = await events.deleteOne({ _id: eventId });

  if (result.deletedCount === 0) {
    throw new HttpError('Event not found.', 404);
  }

  await getDb().collection('bookings').deleteMany({ event_id: eventId });
}

export async function addEventSeats(id: string, body: unknown): Promise<PublicEvent> {
  const eventId = parseObjectId(id);
  const data = readBody(body);
  const seats = parseNumber(data.seats, 'seats', { min: 1, integer: true });
  const events = getDb().collection<EventDocument>('events');

  const updated = await events.findOneAndUpdate(
    { _id: eventId },
    { $inc: { total_seats: seats, available_seats: seats } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new HttpError('Event not found.', 404);
  }

  return toPublicEvent(updated);
}
