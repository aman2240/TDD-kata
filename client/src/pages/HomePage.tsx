export function HomePage() {
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col items-start gap-8 px-6 py-24">
      <span className="rounded-full border border-indigo-400/30 bg-indigo-400/10 px-4 py-1 text-xs font-medium uppercase tracking-[0.2em] text-indigo-300">
        Project scaffold ready
      </span>

      <div className="max-w-3xl space-y-6">
        <h1 className="text-5xl font-semibold tracking-tight text-white sm:text-6xl">
          Find your next event and book a seat in seconds.
        </h1>
        <p className="max-w-2xl text-lg leading-8 text-slate-400">
          The Event Ticket Booking System is being built feature by feature with strict test-driven
          development. Authentication, event discovery, and ticket booking are on the way.
        </p>
      </div>

      <div className="grid w-full gap-4 sm:grid-cols-3">
        {[
          { label: 'Unique event codes', detail: 'Every event is easy to identify.' },
          { label: 'Seat-aware booking', detail: 'No overbooking, ever.' },
          { label: 'Owner-only cancellation', detail: 'Cancel before the event starts.' },
        ].map((item) => (
          <article
            key={item.label}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
          >
            <h2 className="text-sm font-semibold text-white">{item.label}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">{item.detail}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
