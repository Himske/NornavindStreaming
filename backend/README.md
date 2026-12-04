# Backend

The backend is a FastAPI application using SQLAlchemy, SQLite, and the TMDB API.
It manages users and authentication, stores watch and subscription data, and
provides read-only movie, TV, and people endpoints.

## Getting started

### Requirements

- Python 3.13 or later and [uv](https://docs.astral.sh/uv/).
- SQLite 3.35 or later for login and the development email-confirmation flow.
- A TMDB API Read Access Token to use the movie, TV, search, and people endpoints.

### Setup and run

Run these commands from `backend/`:

1. Install the project dependencies:

   ```sh
   uv sync
   ```

2. If you do not already have a `backend/.env`, copy `.env.example` to `.env`
   and fill in the required values described below. Keep `.env` private; it is
   ignored by Git.
3. Start the server:

   ```sh
   uv run uvicorn app.main:app --reload --port 8000
   ```

The server is available at `http://localhost:8000`. Interactive API
documentation is available at `http://localhost:8000/docs`.

### Configuration

The application loads `.env` when `app.main` is imported. Existing environment
variables take precedence; `.env.example` is only a template and is not loaded
automatically.

| Variable | Purpose |
| --- | --- |
| `AUTH_JWT_SECRET` | Cryptographically random signing secret of at least 32 bytes. Required for login and token validation; never commit it. |
| `TMDB_READ_ACCESS_TOKEN` | TMDB API Read Access Token, required for TMDB endpoints. Sent as a bearer token; `TMDB_API_KEY` is not needed. |
| `ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION` | Set to `true` to enable the development-only confirmation simulation. Defaults to `false`; accepts `true` or `false`. |

### Checks

From `backend/`, run:

```sh
uv run python -m pytest
uv run ruff check .
```

## API paths and proxy

The Vite development proxy strips `/api` before forwarding requests to the
backend. TMDB and auth endpoints are available directly with and without
`/api`, so both direct and proxied requests work.

User endpoints are registered only without `/api`: for example, call
`/users/login` directly on the backend, or `/api/users/login` through the Vite
proxy. The latter is not a direct backend route.

## Users and authentication

| Method and backend path | Description |
| --- | --- |
| `POST /users/register` | Register a user; returns 201. |
| `POST /users/confirm-email` | Confirm a newly registered user using the development simulation. |
| `POST /users/login` | Exchange a username and password for a bearer token. |
| `POST /api/auth/register` | Register a user (same behavior as `/users/register`). |
| `POST /api/auth/confirm-email` | Confirm a user with the development simulation. |
| `POST /api/auth/login` | Exchange credentials for a bearer token. |
| `GET /api/auth/me` | Return the authenticated user's profile. |
| `GET /api/auth/test` | Test a protected endpoint. |

### Registration

Send a JSON body with `username`, `email`, and `password`; `phone_number` is
optional:

```json
{
  "username": "alice",
  "email": "alice@example.com",
  "password": "example-password"
}
```

Usernames and normalized emails must be unique under exact, case-sensitive
comparisons; duplicates return 409. New accounts are unconfirmed. Passwords are
stored as Argon2id hashes, not plaintext. User responses omit the password and
lockout internals.

### Development email confirmation

**This is not real email verification.** The token is returned to the
registering client, so it does not prove email ownership and must not be used
for production verification.

The simulation is disabled by default. To use it locally, set
`ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION=true` before starting the server:

1. Register a new user. The response contains `user` and `confirmation_token`.
2. Send the returned user ID and token to `POST /users/confirm-email`:

   ```json
   {
     "user_id": 1,
     "token": "<confirmation_token>"
   }
   ```

3. A successful confirmation returns 204. Invalid or expired tokens return 400.

Tokens expire after 30 minutes, are single-use, and apply only to the email at
issuance. Only token hashes are stored. Users registered before the simulation
was enabled do not receive tokens. When disabled, registration returns the
normal user response and confirmation returns 404.

### Login and protected routes

Send `username` and `password` as JSON to `POST /users/login`. Confirmed users
receive an HS256 JWT in `access_token`, with `token_type` set to `bearer` and
`expires_in` set to 1800 seconds. Send it to protected endpoints using:

```http
Authorization: Bearer <access_token>
```

Authentication failures return 401 without identifying the cause.
`get_current_user` in `app.core.security` also rejects deleted, unconfirmed,
or currently locked users. Tokens are not revoked by password changes; they
otherwise remain valid until expiration unless the signing key changes.

For accounts with `lockout_enabled`, five failed attempts lock login for
15 minutes. A successful login resets the failure count. Lockout is disabled for
new users by default.

The `app.schemas.user` schemas define the request and response shapes. Request
passwords and tokens use Pydantic `SecretStr`. Use `hash_password` and
`verify_password` from `app.core.security` for password storage and checking;
verification returns false for a wrong password and raises for an invalid hash.

## TMDB content API

These endpoints are public and return TMDB's JSON object unchanged:

| Method and path | Description |
| --- | --- |
| `GET /api/movies/trending` | Daily trending movies. |
| `GET /api/movies/popular` | Popular movies. |
| `GET /api/movies/{id}` | Movie details. |
| `GET /api/movies/{id}/cast` | Movie credits, including cast and crew. |
| `GET /api/tv/popular` | Popular TV shows. |
| `GET /api/tv/{id}` | TV show details. |
| `GET /api/content/search?q=batman` | Search movies, TV shows, and people. |
| `GET /api/people/{id}` | Person details. |
| `GET /api/people/{id}/credits` | Combined movie and TV credits. |

List and search endpoints accept `page` from 1 to 500, defaulting to 1, and
preserve TMDB's pagination metadata. Search requires a nonblank `q` of at most
200 characters. IDs must be positive integers.

Invalid parameters return 422 and missing content returns 404. TMDB request
failures and invalid responses return 502, timeouts return 504, and a missing
TMDB token returns 503. The asynchronous `TMDBService` in `app.services.tmdb`
is responsible for requests to TMDB.

## Database

The application creates `backend/nornavind.db` and missing tables at startup.
The local database is ignored by Git, and SQLite foreign keys are enabled.
SQLAlchemy `create_all` does **not** migrate existing tables; schema changes
require a separate migration.

Startup also creates unique username and email indexes if needed. If existing
duplicates prevent index creation, startup fails; resolve the duplicates before
restarting.

Use `get_session` from `app.database.session` as a FastAPI dependency for
request-scoped database access. Commit writes explicitly; the session closes
after the request. Import new models in that module so their tables are
registered before startup.

### Users and roles

`User`, `Role`, and `UserRole` map to `users`, `roles`, and `user_roles`.
The association uses a composite user/role key, foreign keys, and timestamps.
User `phone_number` and `lockout_end` are optional; confirmation and lockout
flags default to false, and `access_failed_count` defaults to zero.

### Watchlist and history

`Watchlist` stores one entry per user and integer movie ID in `watchlist`, with
an `added_at` timestamp. `WatchHistory` stores individual viewings, including
repeat viewings, in `watch_history`, with a `watched_at` timestamp. Both
reference users; movie IDs are not foreign keys because there is no movie table.

### Subscriptions

`SubscriptionPlan` and `UserSubscription` map to `subscription_plans` and
`user_subscriptions`. Plan prices are integers in minor currency units: for
example, `999` represents 9.99. A subscription references a user and plan,
uses calendar dates for its start and end, and requires an explicit `is_active`
value. Activation and expiration are not managed automatically.

Call `archive_subscription(session, subscription_id)` from
`app.services.subscription` to explicitly add a `subscription_history` snapshot.
Each call creates a snapshot without changing the original subscription and
participates in the caller's transaction; commit to save it. Archiving is not
automatic. The snapshot records the plan name, price, and duration at archive
time, which may differ from the values at subscription start. Its subscription
and plan IDs are retained as values rather than foreign keys, while its user ID
remains a foreign key.

### Timestamps

User, role, and subscription models use UTC defaults for `created_at` and
`updated_at`; SQLAlchemy updates `updated_at` when it emits an update. Watch
timestamps also use UTC defaults.
