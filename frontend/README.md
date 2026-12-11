# Nornavind Streaming frontend

Run `npm install` and `npm run dev` from this directory. The Vite server proxies `/api` requests to the backend at `http://localhost:8000`. Configure the backend's TMDB token to load movie lists; errors are displayed in each row.

The shared Axios client and title helpers live in `src/services/api.js`. Reusable layout and movie components are in `src/components/`. The home page loads trending, popular and top-rated movies, and popular TV shows. Featured movie playback opens the demo player.

Signed-in users can add or remove movies and TV shows using Watchlist on cards and detail pages. Play and Watchlist controls are hidden for signed-out visitors. The protected Watchlist page loads saved identifiers from `/api/watchlist` and fetches each title's current details separately. A title whose details cannot be loaded can still be removed. The page also shows the most recently watched source for each title from `/api/history`, with progress, Continue watching when resumable, and Watch again to start over. Playback still requires an active subscription.

Authentication uses `/api/auth/register`, `/api/auth/confirm-email`, `/api/auth/login` and `/api/auth/me`. For local registration, set `ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION=true` and a sufficiently long `AUTH_JWT_SECRET` in the backend environment before starting it. Registration returns a one-time development token, held only on the registration page, for the simulated confirmation button. If confirmation is disabled, an account can be created but cannot be confirmed using this frontend; there is no real email delivery or resend flow yet. Do not enable this simulation in production.

The access token is kept in `sessionStorage` to survive refresh in the same tab, and the current user is revalidated by FastAPI on reload. It is accessible to JavaScript and therefore vulnerable to XSS; use a secure HttpOnly cookie-based session for production. Sign-out clears the local session but does not revoke the JWT server-side; it remains valid until expiry. Protected frontend routes are for navigation only: backend resources must independently enforce authentication and authorization.

Run `npm run lint`, `npm run build`, and `npx vitest run` to validate changes.

## Subscriptions
Anyone can compare plans at `/subscription`; signed-out visitors are prompted to register and sign in to select one.
Signed-in users can view their status and cancel renewal there. Plans automatically renew through simulated payments;
cancellation is not refunded and preserves access through the end date. Plan changes are confirmed and take effect
at the next renewal; choosing a plan after cancellation resumes renewal. Selecting a first plan opens `/checkout/:planId`,
a clearly labelled simulated payment that never collects card details. Confirming calls
`POST /api/subscription`, then `/payment-success` shows the test transaction and redirects to the homepage.

## Administration

Admins can use `/admin/users` to list users and grant admin access, and
`/admin/plans` to edit existing subscription plans. Backend authorization is
required for all management requests. A newly promoted user must refresh or
sign in again for the admin navigation to appear. See the backend README for
the initial admin setup and the effect of plan edits on existing subscriptions.

## Demo player

Use Play on a featured title or details page to open `/player/:mediaType/:id`.
An active subscription is required. The player uses a TMDB YouTube trailer
when available, falling back to the public
[MDN CC0 sample video](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4)
when no trailer is available or the embed cannot play. Playback is simulated:
neither the trailer nor the sample is the actual movie or show. Loading a
trailer contacts YouTube; loading the sample contacts MDN's hosting service.
Progress is saved while playing and on pause, then resumed for the same source.
