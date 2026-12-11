# Event Ticket Booking System

Full-stack Event Ticket Booking System (Incubyte assessment), built feature by feature with strict TDD.

## Stack

- Backend: Node.js, Express, MongoDB Atlas (no in-memory databases), written in plain CommonJS JavaScript
- Frontend: React, Vite, Tailwind CSS, React Router
- Authentication: JWT-based register and login

## Folder structure

```
server/                 backend — Express + Node.js + MongoDB driver, Jest tests
  src/app.js            Express app factory
  src/index.js          server bootstrap (connects to MongoDB, starts listening)
  src/config.js         environment configuration
  src/db/pool.js        MongoDB connection manager
  src/db/schema.js      collection validators
  src/db/migrate.js     collection/index migration runner
  src/scripts/migrate.js  migration CLI entrypoint
  tests/                Jest integration tests
client/                 frontend — React + Vite + Tailwind CSS + React Router
  src/components/       shared layout components
  src/pages/            route pages
prompts/                AI conversation exports, saved exactly as received
```

## Backend setup

1. `cd server`
2. Copy `server/.env.example` to `server/.env` and fill in your MongoDB Atlas credentials.
   `.env` is gitignored — never commit secrets, JWT secrets, or database credentials.
3. Use two databases on the Atlas cluster (adjust the URIs in `.env` if needed):
   - `event_ticket_db` (development)
   - `event_ticket_test` (test suite)
4. `npm install`
5. `npm run migrate` — creates collections with validators and indexes
6. `npm run seed` — adds a set of placeholder upcoming events (safe to run more than once)
7. `npm run dev` — start the API on `http://localhost:4000`
8. `npm test` — runs the Jest integration tests against `TEST_MONGODB_URI`

The test suite refuses to run against a database whose name does not contain `test`, and it
drops the collections in that test database before and after each run.

### Troubleshooting Atlas connections

If `mongodb+srv://` fails with `querySrv ECONNREFUSED`, Node's bundled resolver cannot reach a
DNS server that answers SRV queries. The server points Node at public resolvers
(`8.8.8.8,8.8.4.4,1.1.1.1`) by default. To use different resolvers, set `DNS_SERVERS`
(comma-separated) before starting any command:

```bash
# macOS / Linux
DNS_SERVERS=1.1.1.1,8.8.8.8 npm run seed

# Windows PowerShell
$env:DNS_SERVERS='1.1.1.1,8.8.8.8'; npm run seed
```

## Database schema (MongoDB collections)

- **users** — `email` (unique), `password_hash`, `role` (`customer`/`admin`), `created_at`
- **events** — `name`, `code` (unique), `venue`, `category`, `description`, `event_date`, `total_seats`, `available_seats`, `price`, `created_at`
- **bookings** — `user_id`, `event_id`, `ticket_count`, `total_price` (price at booking time), `status` (`confirmed`/`cancelled`), `booked_at`

Schema validators enforce required fields, allowed roles/statuses, and non-negative seat/price values.
MongoDB does not enforce foreign keys or cascading deletes, so referential integrity (for example,
cancelling bookings when a user or event is removed) is handled at the application layer.

## API

- `GET /api/health` — health check
- `POST /api/auth/register` — create a customer account, hash the password, and return a JWT
- `POST /api/auth/login` — verify credentials and return a JWT
- `POST /api/events` — create an event (admin token required)
- `GET /api/events` — list upcoming events ordered by date
- `GET /api/events/:id` — fetch a single event by id, including events that have started
- `GET /api/events/search` — search events with optional filters
- `PUT /api/events/:id` — update an event (admin token required)
- `DELETE /api/events/:id` — delete an event and its bookings (admin token required)
- `POST /api/events/:id/book` — book tickets for an upcoming event (auth required)
- `POST /api/events/:id/add-seats` — add seats to an event (admin token required)
- `GET /api/bookings/me` — list the logged-in user's bookings, newest first (auth required)
- `POST /api/bookings/:id/cancel` — cancel an owned booking and restore seats (auth required)

Both auth endpoints accept `{ "email": "...", "password": "..." }`. Registration requires a valid
email and a password of at least 8 characters. Public registration always creates a `customer`
account; admin accounts are provisioned separately. Tokens are signed with `JWT_SECRET` and expire
after `JWT_EXPIRES_IN` (default `1d`).

Admin routes require an `Authorization: Bearer <token>` header whose JWT belongs to an admin.
Event codes are trimmed, uppercased, and unique. `GET /api/events/search` supports `name`, `venue`,
`category`, `from`, `to`, `minPrice`, and `maxPrice` query parameters; name and venue use
case-insensitive partial matching, category uses case-insensitive exact matching, and date/price
ranges are inclusive.

Booking requests accept `{ "ticket_count": <positive integer> }`. The server atomically checks and
decrements available seats so concurrent requests cannot overbook an event, and snapshots the
event price into `total_price` at booking time. Cancellation is allowed only for the booking owner,
only while the event is still upcoming, and restores the booked seats; a second cancellation
returns `409`.

## Scripts (server)

- `npm run dev` — start the server with `node --watch` (auto-restart on changes)
- `npm start` — run the server directly with Node.js
- `npm test` — run Jest
- `npm run migrate` — create collections, validators, and indexes
- `npm run seed` — insert placeholder events (skips codes that already exist)

## Frontend setup

1. `cd client`
2. `npm install`
3. `npm run dev` — start the Vite dev server (proxies `/api` to `http://localhost:4000`)
4. `npm test` — run the Vitest suite
5. `npm run build` — production build
6. `npm run lint` — lint the client

Dates are displayed as `DD-MM-YYYY`. Date fields accept manual entry in `DD-MM-YYYY`,
`DD/MM/YYYY`, `YYYY-MM-DD`, or `YYYYMMDD`, normalize on blur, and send ISO dates to the API.

## Development workflow

One feature at a time, strict TDD (red-green-refactor), tests before implementation, conventional
commit, then push and wait for the next instruction.
