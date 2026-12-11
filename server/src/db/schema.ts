import type { Document } from 'mongodb';

export interface CollectionSchema {
  name: string;
  validator: Document;
}

export const USER_VALIDATOR: Document = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['email', 'password_hash', 'role', 'created_at'],
    properties: {
      email: { bsonType: 'string', description: 'must be a string and is required' },
      password_hash: { bsonType: 'string', description: 'must be a string and is required' },
      role: { enum: ['customer', 'admin'], description: 'must be customer or admin' },
      created_at: { bsonType: 'date', description: 'must be a date and is required' },
    },
  },
};

export const EVENT_VALIDATOR: Document = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'name',
      'code',
      'venue',
      'event_date',
      'total_seats',
      'available_seats',
      'price',
      'created_at',
    ],
    properties: {
      name: { bsonType: 'string', description: 'must be a string and is required' },
      code: { bsonType: 'string', description: 'must be a string and is required' },
      venue: { bsonType: 'string', description: 'must be a string and is required' },
      category: { bsonType: 'string', description: 'must be a string when present' },
      description: { bsonType: 'string', description: 'must be a string when present' },
      event_date: { bsonType: 'date', description: 'must be a date and is required' },
      total_seats: { bsonType: 'number', minimum: 1, description: 'must be at least 1' },
      available_seats: { bsonType: 'number', minimum: 0, description: 'must be at least 0' },
      price: { bsonType: 'number', minimum: 0, description: 'must be at least 0' },
      created_at: { bsonType: 'date', description: 'must be a date and is required' },
    },
  },
};

export const BOOKING_VALIDATOR: Document = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'user_id',
      'event_id',
      'ticket_count',
      'total_price',
      'status',
      'booked_at',
    ],
    properties: {
      user_id: { bsonType: 'objectId', description: 'must reference a user and is required' },
      event_id: { bsonType: 'objectId', description: 'must reference an event and is required' },
      ticket_count: { bsonType: 'number', minimum: 1, description: 'must be at least 1' },
      total_price: { bsonType: 'number', minimum: 0, description: 'must be at least 0' },
      status: { enum: ['confirmed', 'cancelled'], description: 'must be confirmed or cancelled' },
      booked_at: { bsonType: 'date', description: 'must be a date and is required' },
    },
  },
};

export const COLLECTION_SCHEMAS: CollectionSchema[] = [
  { name: 'users', validator: USER_VALIDATOR },
  { name: 'events', validator: EVENT_VALIDATOR },
  { name: 'bookings', validator: BOOKING_VALIDATOR },
];
