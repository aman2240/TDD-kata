import { fireEvent, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/responses'
import { renderApp } from '../test/render-app'
import type { TicketEvent } from '../types/api'

const fetchMock = vi.fn()

const DAY_MS = 24 * 60 * 60 * 1000

function makeEvent(overrides: Partial<TicketEvent> = {}): TicketEvent {
  return {
    id: 'event-1',
    name: 'Jazz Night',
    code: 'EVT-JAZZ',
    venue: 'Blue Note',
    category: 'Music',
    description: 'An evening of live jazz.',
    event_date: new Date(Date.now() + 10 * DAY_MS).toISOString(),
    total_seats: 100,
    available_seats: 10,
    price: 50,
    created_at: new Date().toISOString(),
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

describe('EventDetailPage', () => {
  it('books the selected quantity and shows the confirmation', async () => {
    const user = userEvent.setup()
    const event = makeEvent()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ event }))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: 'booking-1',
              event: { ...event, available_seats: 8 },
              ticket_count: 2,
              total_price: 100,
              status: 'confirmed',
              booked_at: new Date().toISOString(),
            },
          },
          201,
        ),
      )

    signIn()
    renderApp(['/events/event-1'])

    expect(await screen.findByRole('heading', { name: 'Jazz Night' })).toBeInTheDocument()

    const quantity = screen.getByLabelText('Tickets')
    fireEvent.change(quantity, { target: { value: '2' } })

    expect(screen.getByText(/\$100\.00/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /book tickets/i }))

    expect(await screen.findByRole('status')).toHaveTextContent(/booked 2 tickets/i)
    expect(screen.getByText('8 seats left')).toBeInTheDocument()

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toContain('/api/events/event-1/book')
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(String(init?.body))).toEqual({ ticket_count: 2 })
    expect(init?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer token-1' }),
    )
  })

  it('disables booking when the event is sold out', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ event: makeEvent({ available_seats: 0 }) }))

    signIn()
    renderApp(['/events/event-1'])

    expect(await screen.findByRole('heading', { name: 'Jazz Night' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled()
    expect(screen.getByText(/sold out/i)).toBeInTheDocument()
  })

  it('disables booking once the event has started', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        event: makeEvent({ event_date: new Date(Date.now() - DAY_MS).toISOString() }),
      }),
    )

    signIn()
    renderApp(['/events/event-1'])

    expect(await screen.findByRole('heading', { name: 'Jazz Night' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled()
    expect(screen.getByText(/already started/i)).toBeInTheDocument()
  })

  it('shows the API error when booking fails', async () => {
    const user = userEvent.setup()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ event: makeEvent() }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Not enough seats available.' }, 400))

    signIn()
    renderApp(['/events/event-1'])

    await screen.findByRole('heading', { name: 'Jazz Night' })
    await user.click(screen.getByRole('button', { name: /book tickets/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough seats available.')
  })

  it('asks signed-out visitors to sign in before booking', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ event: makeEvent() }))

    renderApp(['/events/event-1'])

    expect(await screen.findByRole('heading', { name: 'Jazz Night' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /book tickets/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /sign in to book/i })).toHaveAttribute(
      'href',
      '/login',
    )
  })
})
