import { Link } from 'react-router-dom'
import { formatEventDate, formatPrice } from '../lib/format'
import type { TicketEvent } from '../types/api'

export function EventCard({ event }: { event: TicketEvent }) {
  const soldOut = event.available_seats <= 0

  return (
    <article className="flex h-full flex-col gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition hover:border-indigo-400/30 hover:bg-white/[0.05]">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
          {event.category ?? 'General'}
        </span>
        <span className="text-xs font-medium text-slate-500">{event.code}</span>
      </div>

      <div className="space-y-2">
        <Link to={`/events/${event.id}`} className="group">
          <h2 className="text-xl font-semibold tracking-tight text-white transition group-hover:text-indigo-200">
            {event.name}
          </h2>
        </Link>
        <p className="text-sm text-slate-400">{event.venue}</p>
        <p className="text-sm font-medium text-indigo-300">{formatEventDate(event.event_date)}</p>
      </div>

      {event.description ? (
        <p className="line-clamp-3 text-sm leading-6 text-slate-400">{event.description}</p>
      ) : null}

      <div className="mt-auto flex items-end justify-between gap-4 border-t border-white/10 pt-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">From</p>
          <p className="text-lg font-semibold text-white">{formatPrice(event.price)}</p>
        </div>
        <span
          className={
            soldOut
              ? 'rounded-full border border-rose-400/30 bg-rose-400/10 px-3 py-1 text-xs font-semibold text-rose-300'
              : 'rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300'
          }
        >
          {soldOut ? 'Sold out' : `${event.available_seats} seats left`}
        </span>
      </div>
    </article>
  )
}
