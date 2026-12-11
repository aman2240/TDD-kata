import { screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyResponse, jsonResponse } from '../test/responses'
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

function signInAsAdmin() {
  localStorage.setItem(
    'event-tickets:session',
    JSON.stringify({
      token: 'admin-token',
      user: { id: 'user-2', email: 'admin@example.com', role: 'admin' },
    }),
  )
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('AdminPage', () => {
  it('creates an event and adds it to the list', async () => {
    const user = userEvent.setup()
    const created = makeEvent({ id: 'event-9', name: 'New Show', code: 'EVT-NEW' })

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [] }))
      .mockResolvedValueOnce(jsonResponse({ event: created }, 201))

    signInAsAdmin()
    renderApp(['/admin'])

    expect(await screen.findByText(/no events yet/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText('Name'), 'New Show')
    await user.type(screen.getByLabelText('Code'), 'EVT-NEW')
    await user.type(screen.getByLabelText('Venue'), 'Grand Hall')
    await user.type(screen.getByLabelText('Event date'), '31-01-2027')
    await user.clear(screen.getByLabelText('Total seats'))
    await user.type(screen.getByLabelText('Total seats'), '80')
    await user.clear(screen.getByLabelText('Price'))
    await user.type(screen.getByLabelText('Price'), '25')

    await user.click(screen.getByRole('button', { name: /create event/i }))

    expect(await screen.findByText('New Show')).toBeInTheDocument()

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toMatch(/\/api\/events$/)
    expect(init).toMatchObject({ method: 'POST' })
    const body = JSON.parse(String(init?.body))
    expect(body).toMatchObject({
      name: 'New Show',
      code: 'EVT-NEW',
      venue: 'Grand Hall',
      total_seats: 80,
      price: 25,
    })
    expect(body.event_date).toContain('2027-01-31')
    expect(init?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer admin-token' }),
    )
  })

  it('updates an existing event', async () => {
    const user = userEvent.setup()
    const event = makeEvent()
    const updated = { ...event, name: 'Jazz Night Deluxe' }

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [event] }))
      .mockResolvedValueOnce(jsonResponse({ event: updated }))

    signInAsAdmin()
    renderApp(['/admin'])

    await screen.findByText('Jazz Night')
    await user.click(screen.getByRole('button', { name: /^edit$/i }))

    const name = screen.getByLabelText('Name')
    expect(name).toHaveValue('Jazz Night')

    await user.clear(name)
    await user.type(name, 'Jazz Night Deluxe')
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByText('Jazz Night Deluxe')).toBeInTheDocument()

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toContain('/api/events/event-1')
    expect(init).toMatchObject({ method: 'PUT' })
    expect(JSON.parse(String(init?.body))).toMatchObject({ name: 'Jazz Night Deluxe' })
  })

  it('deletes an event after confirmation', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [makeEvent()] }))
      .mockResolvedValueOnce(emptyResponse(204))

    signInAsAdmin()
    renderApp(['/admin'])

    await screen.findByText('Jazz Night')
    await user.click(screen.getByRole('button', { name: /^delete$/i }))

    expect(confirmSpy).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText('Jazz Night')).not.toBeInTheDocument())

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toContain('/api/events/event-1')
    expect(init).toMatchObject({ method: 'DELETE' })
  })

  it('adds seats to an event', async () => {
    const user = userEvent.setup()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [makeEvent()] }))
      .mockResolvedValueOnce(
        jsonResponse({ event: { ...makeEvent(), total_seats: 105, available_seats: 15 } }),
      )

    signInAsAdmin()
    renderApp(['/admin'])

    await screen.findByText('Jazz Night')
    await user.type(screen.getByLabelText('Add seats for Jazz Night'), '5')
    await user.click(screen.getByRole('button', { name: /^add seats$/i }))

    expect(await screen.findByText('15 of 105 seats available')).toBeInTheDocument()

    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(String(url)).toContain('/api/events/event-1/add-seats')
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(String(init?.body))).toEqual({ seats: 5 })
  })
})
