import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-6 py-32 text-center">
      <p className="text-sm font-medium uppercase tracking-[0.2em] text-indigo-300">404</p>
      <h1 className="text-4xl font-semibold text-white">Page not found</h1>
      <p className="text-slate-400">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="mt-4 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
      >
        Back to events
      </Link>
    </section>
  )
}
