import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth-context'

export function AppLayout() {
  const { user, isAdmin, logout } = useAuth()

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link to="/" className="flex items-center gap-3 text-lg font-semibold tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-sm font-bold text-white">
              ET
            </span>
            EventTickets
          </Link>

          <nav className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
            <Link className="transition hover:text-white" to="/">
              Events
            </Link>

            {user ? (
              <div className="flex flex-wrap items-center gap-3">
                {isAdmin ? (
                  <Link className="transition hover:text-white" to="/admin">
                    Manage events
                  </Link>
                ) : null}
                <Link className="transition hover:text-white" to="/bookings">
                  My bookings
                </Link>
                <span className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
                  {user.email}
                  {isAdmin ? (
                    <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                      Admin
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:text-white"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Link className="transition hover:text-white" to="/login">
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-indigo-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
                >
                  Create account
                </Link>
              </div>
            )}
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
