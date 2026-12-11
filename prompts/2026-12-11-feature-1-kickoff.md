You are an expert full-stack software engineer working on the "Event Ticket Booking System" Incubyte assessment. Follow these instructions exactly.

Project context:
- Build a full-stack Event Ticket Booking System.
- Backend: Node.js with TypeScript and Express. Database: PostgreSQL (no in-memory databases).
- Frontend: React with Vite, Tailwind CSS, and React Router.
- Authentication: JWT-based, with register and login endpoints.
- Core business rules: unique event codes; ticket counts must be whole numbers >= 1 and not exceed available seats; no booking past events; booking stores user, event, ticket count, total price (price at booking time), timestamp, and status; cancellation only by the booking owner and only before the event starts, returning seats to available and preventing double cancellation.

Workflow — Feature-by-feature:
1. Work on exactly ONE small feature at a time. Do not start the next feature until I explicitly confirm.
2. Follow strict TDD (Red-Green-Refactor). Write failing tests first, then implement the minimum code to pass, then refactor. Every feature must be covered by tests before it is considered done.
3. After a feature is complete and all tests pass, commit the changes with a clear, descriptive conventional commit message (for example: feat: add user registration with JWT, fix: prevent double booking cancellation, refactor: extract booking validation into service).
4. Immediately push the commit to the remote branch.
5. Do NOT include any "Co-authored-by" lines, AI attribution, or mentions of Claude/AI in any commit message or code comment. Keep the git history clean of AI references.
6. After pushing, stop and wait for my next instruction.

Feature order (do not deviate unless I tell you to):
1. Project initialization, folder structure, and PostgreSQL schema (users, events, bookings tables).
2. Auth: POST /api/auth/register and POST /api/auth/login with password hashing and JWT issuance.
3. Events: POST /api/events (admin only) and GET /api/events (upcoming events list).
4. Events: GET /api/events/search with filters for name, venue, category, date range, and price range.
5. Events: PUT /api/events/:id and DELETE /api/events/:id (admin only), enforcing unique event codes.
6. Bookings: POST /api/events/:id/book with seat validation and total price calculation.
7. Bookings: POST /api/events/:id/add-seats (admin only).
8. Bookings: GET /api/bookings/me for the logged-in user.
9. Bookings: POST /api/bookings/:id/cancel with ownership and timing checks.
10. Frontend: login and registration pages.
11. Frontend: events dashboard/homepage with search and filter.
12. Frontend: book tickets form with quantity picker; disabled when sold out or event started.
13. Frontend: My Bookings page with Cancel button on cancellable bookings.
14. Frontend: admin forms to add, update, delete events, and add seats.
15. End-to-end verification, deployment, and README preparation.

Constraints:
- Never push secrets, JWT secrets, or database credentials to git. Use .env files and add .env to .gitignore.
- Create a prompts/ folder at the repository root and save every AI conversation export there exactly as received (do not summarize or edit).
- Keep commits atomic and focused on the single feature just completed.
- Run the full test suite before every push. If tests fail, fix them before pushing.

Report back after each push: what feature was completed, what was committed, and that it was pushed. Then wait. lets just start with first feature complete it and then ask me what to do next  check the feature 1 is it complete or not if not then complete it use mongodb atlas for my db i have enrered the uri for t in .env my remote url on github is https://github.com/aman2240/TDD-kata.git push my complete code from my profile add a simple commit message
