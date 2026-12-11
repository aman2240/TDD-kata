import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../lib/api'
import { useAuth } from '../lib/auth-context'
import { formatEventDate, formatPrice } from '../lib/format'
import type { Booking, BookingResponse, BookingsResponse } from '../types/api'

function errorMessage(caught: unknown): string {
  return caught instanceof Error
    ? caught.message
    : 'Something went wrong with your bookings. Please try again.'
}

export function MyBookingsPage() {
  const { token } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [now, setNow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      return
    }

    let active = true

    apiRequest<BookingsResponse>('/api/bookings/me', { token })
      .then((result) => {
        if (active) {
          setBookings(result.bookings)
          setNow(Date.now())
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
  }, [token])

  async function handleCancel(bookingId: string) {
    if (!token) {
      return
    }

    setCancellingId(bookingId)
    setError(null)

    try {
      const result = await apiRequest<BookingResponse>(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
        token,
      })

      setBookings((current) =>
        current.map((booking) => (booking.id === bookingId ? result.booking : booking)),
      )
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-indigo-300">Your plans</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">My bookings</h1>
        <p className="text-base leading-7 text-slate-400">
          Review your tickets, see how many seats are left, and cancel plans that have not started yet.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-400">Loading your bookings…</p>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 px-6 py-16 text-center">
          <p className="text-lg font-medium text-white">You have no bookings yet</p>
          <p className="mt-2 text-sm text-slate-400">
            Find an upcoming event and book your first seats.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const cancellable =
              booking.status === 'confirmed' &&
              new Date(booking.event.event_date).getTime() > now

            return (
              <article
                key={booking.id}
                className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-xl font-semibold tracking-tight text-white">
                      {booking.event.name}
                    </h2>
                    <p className="text-sm text-slate-400">
                      {booking.event.venue} · {formatEventDate(booking.event.event_date)}
                    </p>
                  </div>
                  <span
                    className={
                      booking.status === 'confirmed'
                        ? 'rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300'
                        : 'rounded-full border border-slate-400/30 bg-slate-400/10 px-3 py-1 text-xs font-semibold text-slate-300'
                    }
                  >
                    {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                  </span>
                </div>

                <div className="grid gap-4 border-t border-white/10 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Tickets</p>
                    <p className="mt-1 font-medium text-white">{booking.ticket_count}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Total paid</p>
                    <p className="mt-1 font-medium text-white">{formatPrice(booking.total_price)}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Availability</p>
                    <p className="mt-1 font-medium text-white">
                      {booking.event.available_seats} seats left
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <p className="text-xs text-slate-500">
                    Booked {formatEventDate(booking.booked_at)}
                  </p>
                  {cancellable ? (
                    <button
                      type="button"
                      onClick={() => handleCancel(booking.id)}
                      disabled={cancellingId === booking.id}
                      className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cancellingId === booking.id ? 'Cancelling…' : 'Cancel booking'}
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
