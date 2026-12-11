import { useEffect, useState, type FormEvent } from 'react'
import { EventCard } from '../components/EventCard'
import { apiRequest } from '../lib/api'
import { dateInputToApiValue, normalizeDateInput } from '../lib/date-input'
import type { EventsResponse, TicketEvent } from '../types/api'

interface Filters {
  name: string
  venue: string
  category: string
  from: string
  to: string
  minPrice: string
  maxPrice: string
}

const emptyFilters: Filters = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Unable to load events. Please try again.'
}

function buildSearchPath(filters: Filters): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(filters)) {
    const raw = key === 'from' || key === 'to' ? dateInputToApiValue(value) : value
    const trimmed = raw.trim()

    if (trimmed) {
      params.set(key, trimmed)
    }
  }

  const query = params.toString()
  return query ? `/api/events/search?${query}` : '/api/events'
}

const inputClassName =
  'w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400/60 focus:ring-2 focus:ring-indigo-400/20'

const labelClassName = 'block text-xs font-medium uppercase tracking-wide text-slate-400'

export function HomePage() {
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [events, setEvents] = useState<TicketEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dateError, setDateError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    apiRequest<EventsResponse>('/api/events')
      .then((result) => {
        if (active) {
          setEvents(result.events)
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(errorMessage(caught))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function loadEvents(path: string) {
    setLoading(true)
    setError(null)

    try {
      const result = await apiRequest<EventsResponse>(path)
      setEvents(result.events)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  function updateFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const from = normalizeDateInput(filters.from)
    const to = normalizeDateInput(filters.to)

    if (from === null || to === null) {
      setDateError('Enter a valid date like 2027-01-31 or 31/01/2027.')
      return
    }

    setDateError(null)

    const normalizedFilters = { ...filters, from, to }
    setFilters(normalizedFilters)
    await loadEvents(buildSearchPath(normalizedFilters))
  }

  function handleDateBlur(key: 'from' | 'to') {
    const normalized = normalizeDateInput(filters[key])

    if (normalized === null) {
      setDateError('Enter a valid date like 2027-01-31 or 31/01/2027.')
      return
    }

    setDateError(null)
    updateFilter(key, normalized)
  }

  async function handleReset() {
    setFilters(emptyFilters)
    setDateError(null)
    await loadEvents('/api/events')
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-16">
      <div className="max-w-3xl space-y-4">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-indigo-300">Upcoming events</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          Find your next event and book a seat in seconds.
        </h1>
        <p className="text-base leading-7 text-slate-400">
          Browse upcoming shows, search by name or venue, and narrow things down by date, category, and
          price.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <label htmlFor="filter-name" className={labelClassName}>
              Name
            </label>
            <input
              id="filter-name"
              value={filters.name}
              onChange={(event) => updateFilter('name', event.target.value)}
              className={inputClassName}
              placeholder="Search by event name"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="filter-venue" className={labelClassName}>
              Venue
            </label>
            <input
              id="filter-venue"
              value={filters.venue}
              onChange={(event) => updateFilter('venue', event.target.value)}
              className={inputClassName}
              placeholder="Search by venue"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="filter-category" className={labelClassName}>
              Category
            </label>
            <input
              id="filter-category"
              value={filters.category}
              onChange={(event) => updateFilter('category', event.target.value)}
              className={inputClassName}
              placeholder="Music, Theatre, Sports…"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="filter-from" className={labelClassName}>
              From
            </label>
            <input
              id="filter-from"
              type="text"
              inputMode="text"
              value={filters.from}
              onChange={(event) => updateFilter('from', event.target.value)}
              onBlur={() => handleDateBlur('from')}
              className={inputClassName}
              placeholder="DD-MM-YYYY"
            />
            <p className="text-[11px] text-slate-500">DD-MM-YYYY (or DD/MM/YYYY)</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="filter-to" className={labelClassName}>
              To
            </label>
            <input
              id="filter-to"
              type="text"
              inputMode="text"
              value={filters.to}
              onChange={(event) => updateFilter('to', event.target.value)}
              onBlur={() => handleDateBlur('to')}
              className={inputClassName}
              placeholder="DD-MM-YYYY"
            />
            <p className="text-[11px] text-slate-500">DD-MM-YYYY (or DD/MM/YYYY)</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="filter-min-price" className={labelClassName}>
                Min price
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                value={filters.minPrice}
                onChange={(event) => updateFilter('minPrice', event.target.value)}
                className={inputClassName}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="filter-max-price" className={labelClassName}>
                Max price
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                value={filters.maxPrice}
                onChange={(event) => updateFilter('maxPrice', event.target.value)}
                className={inputClassName}
                placeholder="Any"
              />
            </div>
          </div>
        </div>

        {dateError ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
          >
            {dateError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Search events
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={loading}
            className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            Reset
          </button>
        </div>
      </form>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-400">Loading events…</p>
      ) : events.length === 0 && !error ? (
        <div className="rounded-3xl border border-dashed border-white/10 px-6 py-16 text-center">
          <p className="text-lg font-medium text-white">No events found</p>
          <p className="mt-2 text-sm text-slate-400">
            Try adjusting your filters or check back soon for new events.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </section>
  )
}
