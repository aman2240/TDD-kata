import { useEffect, useState, type FormEvent } from 'react'
import { apiRequest } from '../lib/api'
import { useAuth } from '../lib/auth-context'
import { dateInputToApiValue, normalizeDateInput } from '../lib/date-input'
import { formatEventDate, formatPrice } from '../lib/format'
import type { EventsResponse, TicketEvent } from '../types/api'

interface EventForm {
  name: string
  code: string
  venue: string
  category: string
  description: string
  event_date: string
  total_seats: string
  price: string
}

interface EventResponse {
  event: TicketEvent
}

const emptyForm: EventForm = {
  name: '',
  code: '',
  venue: '',
  category: '',
  description: '',
  event_date: '',
  total_seats: '100',
  price: '0',
}

const inputClassName =
  'w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400/60 focus:ring-2 focus:ring-indigo-400/20'

const labelClassName = 'block text-xs font-medium uppercase tracking-wide text-slate-400'

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback
}

export function AdminPage() {
  const { token } = useAuth()
  const [events, setEvents] = useState<TicketEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<EventForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [seatCounts, setSeatCounts] = useState<Record<string, string>>({})
  const [seatsBusyId, setSeatsBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      return
    }

    let active = true

    apiRequest<EventsResponse>('/api/events/search', { token })
      .then((result) => {
        if (active) {
          setEvents(result.events)
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(errorMessage(caught, 'Unable to load events. Please try again.'))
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
  }, [token])

  function updateForm(key: keyof EventForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()

    if (!token) {
      return
    }

    const normalizedDate = normalizeDateInput(form.event_date)

    if (!normalizedDate) {
      setFormError('Enter a valid event date in DD-MM-YYYY format.')
      return
    }

    const apiDate = dateInputToApiValue(normalizedDate)
    const payload = {
      name: form.name.trim(),
      code: form.code.trim(),
      venue: form.venue.trim(),
      ...(form.category.trim() ? { category: form.category.trim() } : {}),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      event_date: `${apiDate}T00:00:00`,
      total_seats: Number(form.total_seats),
      price: Number(form.price),
    }

    setSubmitting(true)
    setFormError(null)
    setActionError(null)

    try {
      if (editingId) {
        const result = await apiRequest<EventResponse>(`/api/events/${editingId}`, {
          method: 'PUT',
          token,
          body: JSON.stringify(payload),
        })

        setEvents((current) =>
          current.map((event) => (event.id === editingId ? result.event : event)),
        )
      } else {
        const result = await apiRequest<EventResponse>('/api/events', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        })

        setEvents((current) => [...current, result.event])
      }

      setForm(emptyForm)
      setEditingId(null)
    } catch (caught) {
      setFormError(errorMessage(caught, 'Unable to save the event. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  function startEdit(event: TicketEvent) {
    setEditingId(event.id)
    setForm({
      name: event.name,
      code: event.code,
      venue: event.venue,
      category: event.category ?? '',
      description: event.description ?? '',
      event_date: formatEventDate(event.event_date),
      total_seats: String(event.total_seats),
      price: String(event.price),
    })
    setFormError(null)
    setActionError(null)
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(emptyForm)
    setFormError(null)
  }

  async function handleDelete(event: TicketEvent) {
    if (!token) {
      return
    }

    if (!window.confirm(`Delete ${event.name}? This also removes its bookings.`)) {
      return
    }

    setActionError(null)

    try {
      await apiRequest<void>(`/api/events/${event.id}`, { method: 'DELETE', token })
      setEvents((current) => current.filter((item) => item.id !== event.id))

      if (editingId === event.id) {
        setEditingId(null)
        setForm(emptyForm)
      }
    } catch (caught) {
      setActionError(errorMessage(caught, 'Unable to delete the event. Please try again.'))
    }
  }

  async function handleAddSeats(event: TicketEvent) {
    if (!token) {
      return
    }

    const seats = Number(seatCounts[event.id] ?? '')

    if (!Number.isInteger(seats) || seats < 1) {
      setActionError('Enter a whole number of seats to add.')
      return
    }

    setSeatsBusyId(event.id)
    setActionError(null)

    try {
      const result = await apiRequest<EventResponse>(`/api/events/${event.id}/add-seats`, {
        method: 'POST',
        token,
        body: JSON.stringify({ seats }),
      })

      setEvents((current) =>
        current.map((item) => (item.id === event.id ? result.event : item)),
      )
      setSeatCounts((current) => ({ ...current, [event.id]: '' }))
    } catch (caught) {
      setActionError(errorMessage(caught, 'Unable to add seats. Please try again.'))
    } finally {
      setSeatsBusyId(null)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-16">
      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-amber-300">Admin</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Manage events</h1>
        <p className="text-base leading-7 text-slate-400">
          Create new events, edit the ones on sale, add seats, or remove an event entirely.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6"
      >
        <h2 className="text-lg font-semibold text-white">
          {editingId ? 'Edit event' : 'Add a new event'}
        </h2>

        {formError ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
          >
            {formError}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <label htmlFor="admin-name" className={labelClassName}>
              Name
            </label>
            <input
              id="admin-name"
              value={form.name}
              onChange={(event) => updateForm('name', event.target.value)}
              className={inputClassName}
              placeholder="Summer Concert"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-code" className={labelClassName}>
              Code
            </label>
            <input
              id="admin-code"
              value={form.code}
              onChange={(event) => updateForm('code', event.target.value)}
              className={inputClassName}
              placeholder="EVT-001"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-venue" className={labelClassName}>
              Venue
            </label>
            <input
              id="admin-venue"
              value={form.venue}
              onChange={(event) => updateForm('venue', event.target.value)}
              className={inputClassName}
              placeholder="Grand Hall"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-category" className={labelClassName}>
              Category
            </label>
            <input
              id="admin-category"
              value={form.category}
              onChange={(event) => updateForm('category', event.target.value)}
              className={inputClassName}
              placeholder="Music"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-event-date" className={labelClassName}>
              Event date
            </label>
            <input
              id="admin-event-date"
              value={form.event_date}
              onChange={(event) => updateForm('event_date', event.target.value)}
              className={inputClassName}
              placeholder="DD-MM-YYYY"
            />
            <p className="text-[11px] text-slate-500">DD-MM-YYYY</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-total-seats" className={labelClassName}>
              Total seats
            </label>
            <input
              id="admin-total-seats"
              type="number"
              min="1"
              value={form.total_seats}
              onChange={(event) => updateForm('total_seats', event.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-price" className={labelClassName}>
              Price
            </label>
            <input
              id="admin-price"
              type="number"
              min="0"
              value={form.price}
              onChange={(event) => updateForm('price', event.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="admin-description" className={labelClassName}>
              Description
            </label>
            <input
              id="admin-description"
              value={form.description}
              onChange={(event) => updateForm('description', event.target.value)}
              className={inputClassName}
              placeholder="A short description for attendees"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving…' : editingId ? 'Save changes' : 'Create event'}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:text-white"
            >
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>

      {actionError ? (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
        >
          {actionError}
        </p>
      ) : null}

      {loadError ? (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
        >
          {loadError}
        </p>
      ) : null}

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-white">All events</h2>

        {loading ? (
          <p className="text-sm text-slate-400">Loading events…</p>
        ) : events.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-white/10 px-6 py-12 text-center text-sm text-slate-400">
            No events yet. Create your first event above.
          </p>
        ) : (
          events.map((event) => (
            <article
              key={event.id}
              className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-xl font-semibold tracking-tight text-white">{event.name}</h3>
                  <p className="text-sm text-slate-400">
                    {event.code} · {event.venue} · {formatEventDate(event.event_date)}
                  </p>
                </div>
                <p className="text-sm font-medium text-white">
                  {event.available_seats} of {event.total_seats} seats available
                </p>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-2">
                    <label
                      htmlFor={`add-seats-${event.id}`}
                      className={labelClassName}
                    >
                      Add seats for {event.name}
                    </label>
                    <input
                      id={`add-seats-${event.id}`}
                      type="number"
                      min="1"
                      value={seatCounts[event.id] ?? ''}
                      onChange={(changeEvent) =>
                        setSeatCounts((current) => ({
                          ...current,
                          [event.id]: changeEvent.target.value,
                        }))
                      }
                      className={`${inputClassName} w-28`}
                      placeholder="Seats"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddSeats(event)}
                    disabled={seatsBusyId === event.id}
                    className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:border-emerald-400/50 hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {seatsBusyId === event.id ? 'Adding…' : 'Add seats'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <p className="mr-2 text-sm text-slate-400">{formatPrice(event.price)} per ticket</p>
                  <button
                    type="button"
                    onClick={() => startEdit(event)}
                    className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:text-white"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(event)}
                    className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-400/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
