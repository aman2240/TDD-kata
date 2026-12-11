import { fireEvent, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/responses'
import { renderApp } from '../test/render-app'
import type { TicketEvent } from '../types/api'

const fetchMock = vi.fn()
let sequence = 0

function makeEvent(overrides: Partial<TicketEvent> = {}): TicketEvent {
  sequence += 1

  return {
    id: `event-${sequence}`,
    name: `Event ${sequence}`,
    code: `EVT-${sequence}`,
    venue: 'Grand Hall',
    category: 'Music',
    description: 'A great show',
    event_date: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
    total_seats: 100,
    available_seats: 100,
    price: 50,
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('HomePage', () => {
  it('loads and renders upcoming events with seat availability', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        events: [
          makeEvent({
            name: 'Jazz Night',
            venue: 'Blue Note',
            category: 'Music',
            available_seats: 12,
            price: 40,
          }),
          makeEvent({ name: 'Sold Out Show', available_seats: 0, price: 80 }),
        ],
      }),
    )

    renderApp(['/'])

    expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
    expect(screen.getByText('Sold Out Show')).toBeInTheDocument()
    expect(screen.getByText('12 seats left')).toBeInTheDocument()
    expect(screen.getByText('Sold out')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/events'),
      expect.any(Object),
    )
    expect(fetchMock.mock.calls[0][0]).not.toContain('/search')
  })

  it('sends every filter to the search endpoint', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [] }))
      .mockResolvedValueOnce(
        jsonResponse({ events: [makeEvent({ name: 'Filtered Jazz', venue: 'Blue Note' })] }),
      )

    renderApp(['/'])

    await screen.findByText(/no events/i)

    await user.type(screen.getByLabelText('Name'), 'jazz')
    await user.type(screen.getByLabelText('Venue'), 'blue note')
    await user.type(screen.getByLabelText('Category'), 'Music')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2027-01-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2027-02-01' } })
    await user.type(screen.getByLabelText('Min price'), '20')
    await user.type(screen.getByLabelText('Max price'), '100')
    await user.click(screen.getByRole('button', { name: /search events/i }))

    expect(await screen.findByText('Filtered Jazz')).toBeInTheDocument()

    const searchCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/search'))
    expect(searchCall).toBeDefined()

    const params = new URL(String(searchCall![0]), 'http://localhost').searchParams
    expect(params.get('name')).toBe('jazz')
    expect(params.get('venue')).toBe('blue note')
    expect(params.get('category')).toBe('Music')
    expect(params.get('from')).toBe('2027-01-01')
    expect(params.get('to')).toBe('2027-02-01')
    expect(params.get('minPrice')).toBe('20')
    expect(params.get('maxPrice')).toBe('100')
  })

  it('resets the filters and reloads upcoming events', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [makeEvent({ name: 'First Load' })] }))
      .mockResolvedValueOnce(jsonResponse({ events: [makeEvent({ name: 'Search Result' })] }))
      .mockResolvedValueOnce(jsonResponse({ events: [makeEvent({ name: 'Reloaded' })] }))

    renderApp(['/'])

    await screen.findByText('First Load')
    await user.type(screen.getByLabelText('Name'), 'jazz')
    await user.click(screen.getByRole('button', { name: /search events/i }))
    await screen.findByText('Search Result')

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(await screen.findByText('Reloaded')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('')

    const lastCall = String(fetchMock.mock.calls.at(-1)?.[0])
    expect(lastCall).toContain('/api/events')
    expect(lastCall).not.toContain('/search')
  })

  it('shows an error when events cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Database unavailable.' }, 500))

    renderApp(['/'])

    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable.')
  })

  it('shows an empty state when no events match', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: [] }))

    renderApp(['/'])

    expect(await screen.findByText(/no events found/i)).toBeInTheDocument()
  })

  it('accepts manually typed dates and normalizes them to DD-MM-YYYY', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: [] }))

    renderApp(['/'])

    await screen.findByText(/no events found/i)

    const from = screen.getByLabelText('From')
    expect(from).not.toHaveAttribute('type', 'date')

    fireEvent.change(from, { target: { value: '01/02/2027' } })
    fireEvent.blur(from)
    expect(from).toHaveValue('01-02-2027')

    const to = screen.getByLabelText('To')
    fireEvent.change(to, { target: { value: '20270228' } })
    fireEvent.blur(to)
    expect(to).toHaveValue('28-02-2027')
  })

  it('sends normalized ISO dates to the API for DD-MM-YYYY input', async () => {
    const user = userEvent.setup()

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [] }))
      .mockResolvedValueOnce(jsonResponse({ events: [] }))

    renderApp(['/'])

    await screen.findByText(/no events found/i)

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '31-12-2027' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '15-01-2028' } })
    await user.click(screen.getByRole('button', { name: /search events/i }))

    const searchCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/search'))
    expect(searchCall).toBeDefined()

    const params = new URL(String(searchCall![0]), 'http://localhost').searchParams
    expect(params.get('from')).toBe('2027-12-31')
    expect(params.get('to')).toBe('2028-01-15')
  })

  it('rejects an impossible date instead of searching', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: [] }))

    renderApp(['/'])

    await screen.findByText(/no events found/i)

    const from = screen.getByLabelText('From')
    fireEvent.change(from, { target: { value: '31/02/2027' } })
    fireEvent.blur(from)

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid date/i)

    await user.click(screen.getByRole('button', { name: /search events/i }))

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
