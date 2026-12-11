export type UserRole = 'customer' | 'admin'

export interface User {
  id: string
  email: string
  role: UserRole
}

export interface AuthResponse {
  token: string
  user: User
}

export interface TicketEvent {
  id: string
  name: string
  code: string
  venue: string
  category?: string
  description?: string
  event_date: string
  total_seats: number
  available_seats: number
  price: number
  created_at: string
}

export interface EventsResponse {
  events: TicketEvent[]
}

export type BookingEventSummary = Omit<TicketEvent, 'created_at'>

export type BookingStatus = 'confirmed' | 'cancelled'

export interface Booking {
  id: string
  event: BookingEventSummary
  ticket_count: number
  total_price: number
  status: BookingStatus
  booked_at: string
  cancelled_at?: string
}

export interface BookingResponse {
  booking: Booking
}

export interface BookingsResponse {
  bookings: Booking[]
}
