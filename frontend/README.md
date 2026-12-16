# Frontend

The Nornavind Streaming frontend is a React application for discovering movies,
TV shows, and people, managing a watchlist and subscription, and trying the demo
player. It uses Vite, React Router, Material UI, and the FastAPI backend.

## Getting started

### Requirements

- Node.js 20.19 or later in the 20.x series, or 22.12 or later, and npm.
- The [backend](../backend/README.md) set up and running on port 8000.
- A TMDB API Read Access Token configured in the backend to load movies, TV
  shows, search results, and people.

### Setup and run

1. Follow the [backend setup instructions](../backend/README.md#getting-started),
   including configuring `.env` and applying database migrations. Start the
   backend on port 8000.
2. In a separate terminal, install the frontend dependencies from `frontend/`:

   ```sh
   npm install
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

4. Open the local URL printed by Vite, normally `http://localhost:5173`.

The frontend sends `/api` requests through Vite's development proxy to
`http://localhost:8000`, removing the `/api` prefix before forwarding them.
Backend settings and secrets belong in the backend environment, not the
frontend.

### Checks

From `frontend/`, run:

```sh
npm run lint
npm run build
npx vitest run
```

`npm run build` creates the production files in `dist/`. Run `npm run preview`
after a build to preview them locally; the development proxy is not a
production API configuration.

## Browsing and search

The home page shows trending, popular, and top-rated movies, as well as popular
TV shows. Use the search bar to find movies, TV shows, and people. Search results
are paginated.

Movie and TV pages show title information and cast; TV pages also show seasons
and episodes. Select a person to see their biography and paginated filmography.
The information comes from TMDB through the backend.

## Accounts and sign-in

Register at `/register` and sign in at `/login`. For local registration, configure
`AUTH_JWT_SECRET` and set `ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION=true` in the
backend environment before starting it. After registering, select **Simulate
email confirmation** on the registration page, then sign in. The one-time token
is held only on that page and is lost if you leave it.

**This is a development simulation, not real email verification.** Do not enable
it in production. When confirmation is disabled, an account can be created but
cannot be confirmed through this frontend; there is no real email delivery or
resend flow. See the [backend guide](../backend/README.md#development-email-confirmation)
for details.

The access token is stored in `sessionStorage` to survive refresh in the same
tab, and the backend revalidates the user on reload. JavaScript can access this
token, making it vulnerable to XSS; use secure HttpOnly cookie-based sessions for
production. Signing out clears the local session but does not revoke the JWT
server-side, so it remains valid until expiry. Frontend route protection is for
navigation only; the backend must enforce authorization.

## Watchlist and history

Signed-in users with an active subscription can add movies and TV shows using
**Watchlist** on cards and detail pages. Existing entries can be viewed and
removed without a subscription. These controls are hidden for signed-out visitors.
Open `/watchlist` to see saved titles and recent viewing progress. A title whose
details cannot be loaded can still be removed.

When available, **Continue watching** resumes the most recently watched source;
**Watch again** starts over. Playback requires an active subscription.

## Subscriptions

Anyone can compare plans at `/subscription`; sign in to select one. Selecting a
first plan opens a checkout with a **simulated payment**: no real payment is
made and no card details are collected. Confirmation activates the subscription
and shows a test transaction.

Plans renew automatically through simulated payments. Cancellation stops
renewal without a refund and preserves access through the end date. Plan
changes take effect at the next renewal; selecting a plan after cancellation
resumes renewal.

## Demo player

Select **Play** on a featured title or details page to open the player. Sign-in
and an active subscription are required. The player uses a TMDB YouTube trailer
when available, falling back to the public
[MDN CC0 sample video](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4)
when no trailer is available or the embed cannot play.

Playback is simulated: neither the trailer nor the sample is the actual movie
or show. Loading a trailer contacts YouTube; loading the sample contacts MDN's
hosting service. Progress is saved during playback and on pause, then resumed
for the same source.

## Administration

Admins can use `/admin/users` to list users and grant admin access, and
`/admin/plans` to edit existing subscription plans. Backend authorization is
required for management requests. A newly promoted user must refresh or sign in
again for the admin navigation to appear. See the
[backend administration guide](../backend/README.md#administration) for
initial admin setup and the effect of plan edits on existing subscriptions.

## Troubleshooting

- **Movies, TV shows, or people do not load:** Check that the backend is
  running on port 8000 and has a valid TMDB token. The page displays request
  errors and offers retry controls where available.
- **Registration cannot be confirmed:** Enable the backend's development
  confirmation setting before registering, and confirm without leaving the
  registration page.
- **Playback is unavailable:** Sign in and check that your subscription is
  active. A trailer or sample video also needs access to its external host.
- **Admin navigation is missing:** Confirm that your account has the admin role,
  then refresh or sign in again.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/pages/` | Route-level screens such as search, checkout, and the player. |
| `src/components/` | Shared components, including movie cards and pagination. |
| `src/services/` | The Axios client and API helpers. |
| `src/auth/` | Authentication state and session handling. |
| `src/watchlist/` | Shared watchlist state. |
| `public/` | Static assets served by Vite. |
