import { screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/responses'
import { renderApp } from '../test/render-app'
import type { Booking, BookingEventSummary } from '../types/api'

const fetchMock = vi.fn()

const DAY_MS = 24 * 60 * 60 * 1000

function makeEvent(overrides: Partial<BookingEventSummary> = {}): BookingEventSummary {
  return {
    id: 'event-1',
    name: 'Jazz Night',
    code: 'EVT-JAZZ',
    venue: 'Blue Note',
    category: 'Music',
    event_date: new Date(Date.now() + 10 * DAY_MS).toISOString(),
    total_seats: 100,
    available_seats: 10,
    price: 50,
    ...overrides,
  }
}

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'booking-1',
    event: makeEvent(),
    ticket_count: 2,
    total_price: 100,
    status: 'confirmed',
    booked_at: new Date().toISOString(),
    ...overrides,
  }
}

function signIn() {
  localStorage.setItem(
    'event-tickets:session',
    JSON.stringify({
      token: 'token-1',
      user: { id: 'user-1', email: 'alice@example.com', role: 'customer' },
    }),
  )
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('MyBookingsPage', () => {
  it('lists bookings and only offers cancel on cancellable ones', async () => {
    const upcoming = makeBooking({
      id: 'booking-1',
      event: makeEvent({ name: 'Upcoming Show' }),
    })
    const cancelled = makeBooking({
      id: 'booking-2',
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
      event: makeEvent({ name: 'Cancelled Show' }),
    })
    const past = makeBooking({
      id: 'booking-3',
      event: makeEvent({
        name: 'Past Show',
        event_date: new Date(Date.now() - DAY_MS).toISOString(),
      }),
    })

    fetchMock.mockResolvedValueOnce(jsonResponse({ bookings: [upcoming, cancelled, past] }))

    signIn()
    renderApp(['/bookings'])

    expect(await screen.findByText('Upcoming Show')).toBeInTheDocument()
    expect(screen.getByText('Cancelled Show')).toBeInTheDocument()
    expect(screen.getByText('Past Show')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /cancel booking/i })).toHaveLength(1)
  })

  it('cancels a booking and updates it in place', async () => {
    const user = userEvent.setup()
    const booking = makeBooking()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ bookings: [booking] }))
      .mockResolvedValueOnce(
        jsonResponse({
          booking: {
            ...booking,
            status: 'cancelled',
            cancelled_at: new Date().toISOString(),
            event: { ...booking.event, available_seats: 12 },
          },
        }),
      )

    signIn()
    renderApp(['/bookings'])

    await user.click(await screen.findByRole('button', { name: /cancel booking/i }))

    expect(await screen.findByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    expect(screen.getByText('12 seats left')).toBeInTheDocument()

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toContain('/api/bookings/booking-1/cancel')
    expect(init).toMatchObject({ method: 'POST' })
    expect(init?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer token-1' }),
    )
  })

  it('shows the API error when a cancellation fails', async () => {
    const user = userEvent.setup()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ bookings: [makeBooking()] }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Booking is already cancelled.' }, 409))

    signIn()
    renderApp(['/bookings'])

    await user.click(await screen.findByRole('button', { name: /cancel booking/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Booking is already cancelled.')
  })

  it('shows an empty state when the user has no bookings', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ bookings: [] }))

    signIn()
    renderApp(['/bookings'])

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument()
  })
})
