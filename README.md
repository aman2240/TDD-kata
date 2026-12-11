# Event Ticket Booking System

Full-stack Event Ticket Booking System (Incubyte assessment), built feature by feature with strict TDD.

# URL
frontend- https://eventfronte.netlify.app/
backend- https://tdd-kata-fxwz.onrender.com  (plase start the backend first as it is deployed on render and render sleeps after ever 5 minutes of inactivity)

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

### Frontend environment

The client reads `VITE_API_BASE_URL` at build time:

- Empty (default) — requests go to relative `/api`, which the Vite dev server proxies to
  `http://localhost:4000`.
- Set to your deployed API URL — required for the split deployment, for example
  `VITE_API_BASE_URL=https://event-ticket-api.onrender.com`.

Copy `client/.env.example` to `client/.env` for local overrides. Vite only exposes variables
prefixed with `VITE_`.

## Deployment

The app is set up for a split deployment: the API on Render and the static SPA on Vercel or Netlify.

```
Browser ──> Vercel/Netlify (React SPA) ──fetch──> Render (Express API) ──> MongoDB Atlas
```

### 1. Backend on Render

A `render.yaml` blueprint is included at the repo root.

1. Push the repo to GitHub.
2. In Render, choose **New → Blueprint** and point it at this repository. Render reads
   `render.yaml` and creates a Node web service rooted at `server/`.
3. Set the secret environment variables in the Render dashboard:

   | Variable | Value |
   | --- | --- |
   | `MONGODB_URI` | Atlas connection string for `event_ticket_db` |
   | `JWT_SECRET` | long random string |
   | `CORS_ORIGIN` | deployed frontend origin(s), comma-separated |
   | `JWT_EXPIRES_IN` | optional, defaults to `1d` |
   | `DNS_SERVERS` | optional, defaults to `8.8.8.8,8.8.4.4,1.1.1.1` |

   `NODE_ENV=production` and `DNS_SERVERS` are pre-filled by the blueprint.
4. The service builds with `npm ci` and starts with `npm start`. Health checks use
   `GET /api/health`.
5. In Atlas, allow Render's outbound IPs (or `0.0.0.0/0`) in **Network Access**.
6. Run the one-time setup against the production database from your machine (or a Render shell):

   ```bash
   cd server
   MONGODB_URI="<atlas-uri>" JWT_SECRET="<secret>" npm run migrate
   MONGODB_URI="<atlas-uri>" JWT_SECRET="<secret>" npm run seed
   ```

   On Windows PowerShell, set them with `$env:MONGODB_URI=...` first.

### 2. Frontend on Vercel

1. Import the repository in Vercel.
2. Set **Root Directory** to `client`. `client/vercel.json` sets the Vite framework, build command,
   output directory, and SPA rewrites.
3. Add the environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`.
4. Deploy.

### 3. Frontend on Netlify (alternative)

1. Import the repository in Netlify. The root `netlify.toml` sets base `client`, build
   `npm run build`, publish `dist`, and the SPA redirect.
2. Add `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` under
   **Site configuration → Environment variables**.
3. Deploy.

### CORS

The API only returns CORS headers for origins listed in `CORS_ORIGIN` (comma-separated). Set it to
your deployed frontend origin(s), for example
`CORS_ORIGIN=https://your-app.vercel.app,https://your-app.netlify.app`. Use `*` only for a public,
credential-free API.

## End-to-end verification

Run a manual end-to-end pass against a local (or Atlas) database:

1. Start the backend:

   ```bash
   cd server
   npm run migrate
   npm run seed
   npm run dev
   ```

2. Start the frontend in another terminal:

   ```bash
   cd client
   npm run dev
   ```

3. In the browser at `http://localhost:5173`:
   - Register a new account and confirm you are redirected to the events dashboard.
   - Confirm the seeded placeholder events appear, then search and filter by date/price.
   - Open an event, book tickets, and confirm the seat count decreases.
   - Open **My Bookings**, confirm the booking appears with the correct total, and cancel it.
   - Log in as an admin, create an event, edit it, add seats, then delete it.

The Jest and Vitest suites already cover these flows at the API and component level, so the manual
pass is a final check of the wired-up stack.

## Full test suite

```bash
# Backend (Jest, integration tests against MongoDB)
cd server
npm test

# Frontend (Vitest + Testing Library)
cd client
npm test
npm run lint
npm run build
```

The server suite requires `TEST_MONGODB_URI` pointing at a database whose name contains `test`;
collections in that database are dropped before and after the run.

## Development workflow

One feature at a time, strict TDD (red-green-refactor), tests before implementation, simple commit,
then push and wait for the next instruction.
