import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiRequest } from '../lib/api'
import { useAuth } from '../lib/auth-context'
import { formatEventDate, formatPrice } from '../lib/format'
import type { BookingResponse, TicketEvent } from '../types/api'

interface EventResponse {
  event: TicketEvent
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Unable to load this event. Please try again.'
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user, token } = useAuth()
  const [event, setEvent] = useState<TicketEvent | null>(null)
  const [loading, setLoading] = useState(true)
  const [started, setStarted] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }

    let active = true

    apiRequest<EventResponse>(`/api/events/${id}`)
      .then((result) => {
        if (active) {
          setEvent(result.event)
          setStarted(new Date(result.event.event_date).getTime() <= Date.now())
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(errorMessage(caught))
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
  }, [id])

  if (loading) {
    return (
      <section className="mx-auto w-full max-w-4xl px-6 py-20">
        <p className="text-sm text-slate-400">Loading event…</p>
      </section>
    )
  }

  if (loadError || !event) {
    return (
      <section className="mx-auto w-full max-w-4xl px-6 py-20">
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
        >
          {loadError ?? 'Event not found.'}
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
        >
          Back to events
        </Link>
      </section>
    )
  }

  const soldOut = event.available_seats <= 0
  const bookingClosed = started || soldOut
  const maxTickets = Math.max(1, event.available_seats)
  const totalPrice = event.price * quantity

  function updateQuantity(next: number) {
    if (Number.isNaN(next)) {
      setQuantity(1)
      return
    }

    setQuantity(Math.min(Math.max(1, Math.trunc(next)), maxTickets))
  }

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()

    if (!token || !event || bookingClosed) {
      return
    }

    const ticketCount = Math.min(Math.max(1, quantity), maxTickets)

    setSubmitting(true)
    setBookingError(null)
    setConfirmation(null)

    try {
      const result = await apiRequest<BookingResponse>(`/api/events/${event.id}/book`, {
        method: 'POST',
        token,
        body: JSON.stringify({ ticket_count: ticketCount }),
      })

      setEvent((current) =>
        current ? { ...current, available_seats: result.booking.event.available_seats } : current,
      )
      setQuantity(1)
      setConfirmation(
        `Booked ${result.booking.ticket_count} ${
          result.booking.ticket_count === 1 ? 'ticket' : 'tickets'
        }. Booking reference: ${result.booking.id}.`,
      )
    } catch (caught) {
      setBookingError(
        caught instanceof Error ? caught.message : 'Unable to book tickets. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <Link to="/" className="text-sm font-medium text-slate-400 transition hover:text-white">
        ← Back to events
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <article className="space-y-6 rounded-3xl border border-white/10 bg-white/[0.03] p-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
              {event.category ?? 'General'}
            </span>
            <span className="text-xs font-medium text-slate-500">{event.code}</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl font-semibold tracking-tight text-white">{event.name}</h1>
            <p className="text-sm text-slate-400">{event.venue}</p>
            <p className="text-sm font-medium text-indigo-300">{formatEventDate(event.event_date)}</p>
          </div>

          {event.description ? (
            <p className="text-sm leading-7 text-slate-400">{event.description}</p>
          ) : null}

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-6">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Price per ticket</p>
              <p className="text-2xl font-semibold text-white">{formatPrice(event.price)}</p>
            </div>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              {event.available_seats} seats left
            </span>
          </div>
        </article>

        <aside className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-white">Book tickets</h2>
            <p className="text-sm text-slate-400">
              Choose how many seats you need for {event.name}.
            </p>
          </div>

          {!user ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-400">You need an account to book tickets.</p>
              <Link
                to="/login"
                className="inline-flex rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
              >
                Sign in to book
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {started ? (
                <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
                  This event has already started, so booking is closed.
                </p>
              ) : null}

              {soldOut ? (
                <p className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                  This event is sold out.
                </p>
              ) : null}

              {bookingError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
                >
                  {bookingError}
                </p>
              ) : null}

              {confirmation ? (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
                >
                  {confirmation}
                </p>
              ) : null}

              <div className="space-y-2">
                <label htmlFor="ticket-quantity" className="block text-sm font-medium text-slate-200">
                  Tickets
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => updateQuantity(quantity - 1)}
                    disabled={bookingClosed || quantity <= 1}
                    className="h-10 w-10 rounded-xl border border-white/10 text-lg font-semibold text-slate-200 transition hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    −
                  </button>
                  <input
                    id="ticket-quantity"
                    type="number"
                    min={1}
                    max={maxTickets}
                    value={quantity}
                    onChange={(changeEvent) => updateQuantity(changeEvent.target.valueAsNumber)}
                    disabled={bookingClosed}
                    className="w-20 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-center text-sm text-white outline-none transition focus:border-indigo-400/60 focus:ring-2 focus:ring-indigo-400/20 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => updateQuantity(quantity + 1)}
                    disabled={bookingClosed || quantity >= maxTickets}
                    className="h-10 w-10 rounded-xl border border-white/10 text-lg font-semibold text-slate-200 transition hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
                <p className="text-xs text-slate-500">Up to {event.available_seats} seats per booking.</p>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4 text-sm">
                <span className="text-slate-400">Total</span>
                <span className="text-lg font-semibold text-white">{formatPrice(totalPrice)}</span>
              </div>

              <button
                type="submit"
                disabled={submitting || bookingClosed}
                className="w-full rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Booking…' : 'Book tickets'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </section>
  )
}
