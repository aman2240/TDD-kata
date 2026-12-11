# Event Ticket Booking System

Full-stack Event Ticket Booking System (Incubyte assessment), built feature by feature with strict TDD.

## Stack

- Backend: Node.js, TypeScript, Express, PostgreSQL (no in-memory databases)
- Frontend: React, Vite, Tailwind CSS, React Router
- Authentication: JWT-based register and login

## Folder structure

```
server/   backend — Express + TypeScript + pg, SQL migrations, Jest tests
client/   frontend — React + Vite + Tailwind CSS + React Router
prompts/  AI conversation exports, saved exactly as received
```

## Backend setup

1. `cd server`
2. Copy `server/.env.example` to `server/.env` and fill in your PostgreSQL credentials.
   `.env` is gitignored — never commit secrets, JWT secrets, or database credentials.
3. Create two PostgreSQL databases (adjust the URLs in `.env` if needed):
   - `event_ticket_db` (development)
   - `event_ticket_test` (test suite)
4. `npm install`
5. `npm run migrate` — applies `src/db/migrations/*.sql` in order
6. `npm test` — runs the Jest integration tests against `TEST_DATABASE_URL`

## Database schema

- **users** — `id`, `email` (unique), `password_hash`, `role` (`customer`/`admin`), `created_at`
- **events** — `id`, `name`, `code` (unique), `venue`, `category`, `description`, `event_date`, `total_seats`, `available_seats`, `price`, `created_at`
- **bookings** — `id`, `user_id`, `event_id`, `ticket_count`, `total_price` (price at booking time), `status` (`confirmed`/`cancelled`), `booked_at`

## Scripts (server)

- `npm run dev` — start dev server (ts-node-dev)
- `npm run build` — TypeScript build
- `npm start` — run built server
- `npm test` — run Jest
- `npm run migrate` — apply SQL migrations

## Frontend setup

1. `cd client`
2. `npm install`
3. `npm run dev`

## Development workflow

One feature at a time, strict TDD (red-green-refactor), tests before implementation, conventional commit, then push and wait for the next instruction.
