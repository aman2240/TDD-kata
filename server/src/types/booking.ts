import type { ObjectId } from 'mongodb';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingDocument {
  user_id: ObjectId;
  event_id: ObjectId;
  ticket_count: number;
  total_price: number;
  status: BookingStatus;
  booked_at: Date;
  cancelled_at?: Date;
}

export interface BookingEventSummary {
  id: string;
  name: string;
  code: string;
  venue: string;
  category?: string;
  description?: string;
  event_date: string;
  total_seats: number;
  available_seats: number;
  price: number;
}

export interface PublicBooking {
  id: string;
  event: BookingEventSummary;
  ticket_count: number;
  total_price: number;
  status: BookingStatus;
  booked_at: string;
  cancelled_at?: string;
}
