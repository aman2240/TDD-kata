export interface EventDocument {
  name: string;
  code: string;
  venue: string;
  category?: string;
  description?: string;
  event_date: Date;
  total_seats: number;
  available_seats: number;
  price: number;
  created_at: Date;
}

export interface PublicEvent {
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
  created_at: string;
}
