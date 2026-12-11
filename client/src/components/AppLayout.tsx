import { Link, Outlet } from 'react-router-dom'

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3 text-lg font-semibold tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-sm font-bold text-white">
              ET
            </span>
            EventTickets
          </Link>

          <nav className="flex items-center gap-6 text-sm text-slate-300">
            <Link className="transition hover:text-white" to="/">
              Events
            </Link>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">
              Sign in coming soon
            </span>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-slate-500">
        Event Ticket Booking System
      </footer>
    </div>
  )
}
