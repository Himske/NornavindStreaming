# Backend

The SQLAlchemy `User` model maps to `users`; `Role` and `UserRole` map to
`roles` and `user_roles`. The association uses a composite user/role key,
foreign keys, and timestamps; SQLite foreign-key enforcement is enabled.
`Watchlist` stores one entry per user and integer movie ID in `watchlist`;
`WatchHistory` stores individual viewings in `watch_history`, including repeat
viewings. Both reference `users` and use UTC timestamp defaults for `added_at`
and `watched_at`. Movie IDs are not foreign keys because there is no movie table yet.
`SubscriptionPlan` and `UserSubscription` map to `subscription_plans` and
`user_subscriptions`. Plan prices are integers in minor currency units (for
example, 999 represents 9.99). Subscriptions reference a user and plan, use
calendar dates for their start and end, and require an explicit `is_active`
value; activation and expiration are not managed automatically.
Use `archive_subscription(session, subscription_id)` from
`app.services.subscription` to explicitly add a `subscription_history` snapshot.
It leaves the original unchanged and participates in the caller's transaction;
commit to save it. Each call creates a snapshot, including the plan's name,
price and duration at archive time, not necessarily at subscription start.
The history retains the original subscription and plan IDs as values rather
than foreign keys, so it remains available if those records are deleted.
The history's user ID remains a foreign key. Archiving is not automatic.
The application creates `backend/nornavind.db` and any missing tables on startup.
The database file is local and is not committed to Git. `create_all` does not
migrate existing tables; schema changes require a separate migration. On startup,
unique indexes on usernames and emails are also created if missing. Startup fails
if existing duplicate values prevent creating either index; resolve duplicates
before restarting.

Use `get_session` from `app.database.session` as a FastAPI dependency for
request-scoped database access. Commit writes explicitly; the session is closed
after the request. Import new models in that module so their tables are registered
before startup.

Use `hash_password` and `verify_password` from `app.core.security` to store and
check Argon2id hashes in the user's `password` field, never plaintext passwords.
Verification returns false for a wrong password and raises for an invalid hash.
`POST /users/register` accepts `UserCreate`, hashes the password, and returns
status 201. Usernames and normalized emails must be unique
using exact, case-sensitive comparisons; duplicates return 409. New accounts
remain unconfirmed.

`POST /users/login` accepts a username and password and returns a 30-minute
HS256 JWT bearer token for confirmed users. Set `AUTH_JWT_SECRET` to a
cryptographically random secret of at least 32 bytes before using login; do not
commit it. Authentication failures return 401 without identifying the cause.
`get_current_user` in `app.core.security` validates bearer tokens for protected
routes and rejects deleted, unconfirmed, or currently locked users. JWTs are not
revoked by a password change and otherwise remain valid until expiration unless
the signing key changes.
`GET /api/auth/me` returns the authenticated user's `UserResponse` when sent an
`Authorization: Bearer <token>` header. `GET /auth/me` is also available for
the Vite development proxy, which removes the `/api` prefix before forwarding.
`GET /api/auth/test` is a protected test endpoint that returns an authenticated
message; `GET /auth/test` is its Vite proxy target. Both require a bearer token.
For users with `lockout_enabled`, five failed attempts lock login for 15 minutes.
Successful login resets the failure count; lockout is disabled for new users by
default. Existing unconfirmed users cannot log in, and email confirmation is
currently only a development simulation.

`app.schemas.user` defines user creation and response schemas, plus a
development-only registration response and email confirmation request. Returning
a confirmation token to the registering client does not prove email ownership and
must not be used for production verification. This simulation is disabled by
default. To enable it locally, export `ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION=true`
before starting the server (`.env.example` is not loaded automatically). When
enabled, registration returns `{ "user": ..., "confirmation_token": ... }`;
send the user ID and token to `POST /users/confirm-email` to confirm. Tokens
expire after 30 minutes, are single-use, and apply only to the email at issuance;
only their hashes are stored. The confirmation flow requires SQLite 3.35 or
later. Users registered before enabling the simulation do not receive tokens.
When disabled, registration returns the normal `UserResponse` and confirmation
returns 404.
Request passwords and tokens use Pydantic `SecretStr`.

The public TMDB-backed endpoints are:

- `GET /api/movies/trending`, `/api/movies/popular`, `/api/movies/{id}`,
  and `/api/movies/{id}/cast` (TMDB movie credits, including cast and crew).
- `GET /api/tv/popular` and `/api/tv/{id}`.
- `GET /api/content/search?q=batman` (movies, TV shows, and people).
- `GET /api/people/{id}` and `/api/people/{id}/credits` (combined movie and TV credits).

List and search endpoints accept `page` from 1 to 500, defaulting to 1; trending
uses the daily time window. Search requires a nonblank `q` of at most 200
characters. IDs must be positive integers. Responses preserve TMDB's JSON and
pagination metadata. These paths also work without `/api` for the Vite proxy.
Missing content returns 404; invalid parameters return 422; upstream failures
and invalid responses return 502, timeouts return 504, and a missing token
returns 503. Set `TMDB_READ_ACCESS_TOKEN` in the environment or `backend/.env`;
the service uses it as a bearer credential and does not need `TMDB_API_KEY`.
When the FastAPI app starts, `load_dotenv` loads `backend/.env` without
overriding existing environment variables.

The user, role, and subscription models use UTC timestamps for `created_at` and
`updated_at`; `updated_at` is updated by SQLAlchemy when it emits an update.
`phone_number` and `lockout_end` are optional. Confirmation and lockout flags
default to false, and `access_failed_count` defaults to zero.
