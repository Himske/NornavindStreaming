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
3. For a new database, apply migrations:

   ```sh
   uv run alembic upgrade head
   ```

   For an existing unversioned database, follow the baseline procedure below
   instead. Do not run `upgrade head` against existing unversioned tables.
4. Start the server:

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

These endpoints are public and return TMDB's JSON object unchanged. Every TMDB
request sends `language=en-US`, so titles, overviews, and biographies are in
English where TMDB has a translation:

| Method and path | Description |
| --- | --- |
| `GET /api/movies/trending` | Daily trending movies. |
| `GET /api/movies/popular` | Popular movies. |
| `GET /api/movies/top-rated` | Top-rated movies. |
| `GET /api/movies/{id}` | Movie details. |
| `GET /api/movies/{id}/cast` | Movie credits, including cast and crew. |
| `GET /api/tv/popular` | Popular TV shows. |
| `GET /api/tv/{id}` | TV show details. |
| `GET /api/tv/{id}/cast` | TV show credits, including cast and crew. |
| `GET /api/tv/{id}/seasons/{season_number}` | Season details with its episodes (season 0 is specials). |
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

## Watchlist API

All watchlist endpoints require a bearer access token and operate only on the
authenticated user's entries. `GET /api/watchlist` returns entries with `id`,
`tmdb_id`, `media_type` (`movie` or `tv`), and `added_at`.
`POST /api/watchlist` accepts `{"tmdb_id": 42, "media_type": "movie"}` and
returns the created entry (201), or 409 if already saved.
`DELETE /api/watchlist/{id}` removes an entry by its watchlist entry ID (204);
missing or other users' entries return 404. Only TMDB identifiers are stored;
the frontend loads current details separately.

Existing Alembic-versioned databases must run `uv run alembic upgrade head`
from `backend/` before starting the application. The watchlist migration preserves existing movie
entries; downgrading it requires removing TV entries first.

## Database and migrations

The application and Alembic both use `backend/nornavind.db`, independently of
the current working directory. The local database is ignored by Git, and SQLite
foreign keys are enabled. Migrations run explicitly, not at API startup.
Startup rejects missing, unversioned, or out-of-date databases; it does not
create tables or modify the schema.

For a new database, run `uv run alembic upgrade head` from `backend/`. Run
`uv run alembic current` to see the revision. For model changes, create a
revision with `uv run alembic revision --autogenerate -m "description"`,
review and test the generated migration, and run `uv run alembic upgrade head`.
`uv run alembic check` detects supported differences between the current schema
and models. SQLite batch mode is enabled for autogeneration; review migrations
that rebuild tables with foreign keys or data carefully and test them on a copy.

### Entity relationship diagram

The diagram shows application tables and database foreign keys. `next_plan_id`
is optional; the subscription and plan IDs in `subscription_history` are
snapshot values, not foreign keys. TMDB IDs refer to external content rather
than local tables. Alembic's `alembic_version` bookkeeping table is omitted.

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned
    users ||--o| email_confirmation_tokens : has
    users ||--o{ watchlist : saves
    users ||--o{ watch_history : watches
    users ||--o{ user_subscriptions : holds
    subscription_plans ||--o{ user_subscriptions : current_plan
    subscription_plans o|--o{ user_subscriptions : next_plan
    users ||--o{ subscription_history : has
    users ||--o{ payment_transactions : makes
    user_subscriptions ||--o{ payment_transactions : records
    subscription_plans ||--o{ payment_transactions : charged_for

    users {
        int id PK
        string username UK
        string email UK
        string password
        boolean email_confirmed
        string phone_number
        boolean phone_number_confirmed
        int access_failed_count
        boolean lockout_enabled
        datetime lockout_end
        datetime created_at
        datetime updated_at
    }
    roles {
        int id PK
        string name
        datetime created_at
        datetime updated_at
    }
    user_roles {
        int user_id PK, FK
        int role_id PK, FK
        datetime created_at
        datetime updated_at
    }
    email_confirmation_tokens {
        int user_id PK, FK
        string email
        string token_hash
        datetime expires_at
    }
    watchlist {
        int id PK
        int user_id FK
        int tmdb_id
        string media_type
        datetime added_at
    }
    watch_history {
        int id PK
        int user_id FK
        int tmdb_id
        string media_type
        string source_key
        float position_seconds
        float duration_seconds
        datetime watched_at
    }
    subscription_plans {
        int id PK
        string name
        int price
        string quality
        int duration_days
        datetime created_at
        datetime updated_at
    }
    user_subscriptions {
        int id PK
        int user_id FK
        int plan_id FK
        int next_plan_id FK
        date start_date
        date end_date
        boolean is_active
        boolean auto_renew
        datetime created_at
        datetime updated_at
    }
    subscription_history {
        int id PK
        int user_id FK
        int subscription_id
        int plan_id
        string plan_name
        int plan_price
        int plan_duration_days
        date start_date
        date end_date
        datetime archived_at
    }
    payment_transactions {
        int id PK
        string reference UK
        int user_id FK
        int subscription_id FK
        int plan_id FK
        int amount
        string currency
        boolean is_simulated
        string status
        datetime created_at
    }
```

### Existing unversioned databases

Do not blindly stamp an existing database or run the initial migration against
its existing tables. The initial revision `8a728cc66caa` describes the schema
before Alembic was introduced. Stop the API and all other writers and keep them
stopped for the entire procedure:

1. Make a separate backup and a working copy using SQLite's backup API. The
   following PowerShell command refuses to overwrite an existing working copy:

   ```powershell
   @'
   import sqlite3
   from pathlib import Path

   source = Path("nornavind.db")
   copy = Path("nornavind-baseline-check.db")
   if not source.is_file() or copy.exists():
       raise SystemExit("Source is missing or working copy already exists")
   with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as src:
       with sqlite3.connect(copy) as dst:
           src.backup(dst)
   '@ | uv run python -
   ```

   Keep a second, separate backup of the original before continuing.
2. Verify that the working copy matches the initial migration, including all
   tables, columns, primary keys, foreign keys, and indexes. Inspect the
   `sqlite_schema` definitions and the initial revision; Alembic's comparison
   does not detect every constraint or schema difference. While the initial
   revision is still the latest revision, also run:

   ```powershell
   uv run alembic -x db_path=nornavind-baseline-check.db stamp 8a728cc66caa
   uv run alembic -x db_path=nornavind-baseline-check.db check
   ```

   `-x db_path` targets only that copy; `stamp` changes its revision record
   without changing its schema. If verification or `check` fails, do not stamp
   the original. Resolve discrepancies safely first, including missing unique
   indexes or duplicate usernames/emails. If later revisions exist, compare
   against the initial revision using a checkout at that revision instead of
   using `check` against newer models.
3. Only after verifying the copy and ensuring the original has not changed,
   record the baseline on the original and apply later migrations:

   ```sh
   uv run alembic stamp 8a728cc66caa
   uv run alembic upgrade head
   ```

   Keep the backup until the upgraded application and data are verified.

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

`Watchlist` stores one entry per user, TMDB ID and media type, with an `added_at`
timestamp. `WatchHistory` stores individual viewings, including repeat viewings,
in `watch_history`, with a `watched_at` timestamp. Both reference users; TMDB
IDs are not foreign keys because there is no movie table.

### Subscriptions

`SubscriptionPlan` and `UserSubscription` map to `subscription_plans` and
`user_subscriptions`. Plan prices are integers in minor currency units: for
example, `999` represents 9.99. A subscription references a user and plan,
uses calendar dates for its start and end, and requires an explicit `is_active`
value. Existing active subscriptions and new subscriptions renew automatically.
The end date is inclusive; after it passes, the running API processes simulated
renewals and catches up missed periods after downtime. Every period records a
simulated payment at the plan's current price and duration; no money is charged.
Cancellation stops renewal without a refund and preserves access through the
end date. A plan change is scheduled for renewal; it does not change the
current plan or create an immediate payment. Selecting a plan while cancelled
resumes automatic renewal. Cancelling again clears the scheduled change.
Run `uv run alembic upgrade head` before starting the API.

Call `archive_subscription(session, subscription_id)` from
`app.services.subscription` to explicitly add a `subscription_history` snapshot.
Each call creates a snapshot without changing the original subscription and
participates in the caller's transaction; commit to save it. A plan change
automatically archives the previous subscription when it takes effect at renewal.
The snapshot records the plan name, price, and duration at archive
time, which may differ from the values at subscription start. Its subscription
and plan IDs are retained as values rather than foreign keys, while its user ID
remains a foreign key.

### Timestamps

User, role, and subscription models use UTC defaults for `created_at` and
`updated_at`; SQLAlchemy updates `updated_at` when it emits an update. Watch
timestamps also use UTC defaults.

## Subscription API
`GET /api/plans` (public) lists the Bronze (79 kr, 720p), Silver (119 kr, 1080p) and Gold (159 kr, 4K)
plans, seeded by the `c7d2a95e1f30` migration (run `uv run alembic upgrade head`).
The other endpoints require a bearer token and act on the authenticated user only:

- `GET /api/subscription` returns the current active subscription, including its `auto_renew` flag and
  optional `next_plan`, or `null`.
- `POST /api/subscription` with `{"plan_id": 2, "simulated_payment": true}` is a **simulated** checkout: it records
  a test row in `payment_transactions` (`is_simulated = true`) and activates the plan for its `duration_days`.
  It rejects existing active subscriptions with 409. No card data is accepted (unknown fields are rejected with 422).
- `PUT /api/subscription/plan` with `{"plan_id": 2}` schedules that plan for the next renewal and enables renewal.
  Selecting the current plan clears a scheduled change; no payment is recorded until renewal.
- `DELETE /api/subscription` disables renewal (204, or 404 when there is no renewable subscription);
  access continues through the current end date, and any scheduled plan change is removed.

## Playback and watch history

Run `uv run alembic upgrade head` before starting the API. The playback migration
preserves existing movie history and records progress separately for each media
type and playback source.

- `GET /api/stream/{media_type}/{id}` requires authentication and an active
  subscription. It selects a TMDB YouTube trailer when available, otherwise
  returns a public sample video. `media_type` is `movie` or `tv`.
- `GET /api/history` requires authentication and returns only the current
  user's history, including after a subscription expires.
- `POST /api/history` requires an active subscription and accepts
  `tmdb_id`, `media_type`, `source_key`, `position_seconds`, and
  `duration_seconds`. Progress is saved per title and source.

Playback is a demo, not the actual movie or show. The trailer and sample are
publicly hosted by third parties: the API gates the application workflow, not
access to those public videos, and is not DRM.

## Administration

Run `uv run alembic upgrade head` to seed the `admin` role. Create and confirm an
account first, then grant the initial administrator role from the `backend/`
directory with `uv run python -m app.grant_admin USERNAME` (use the exact
username). The command operates on the configured local database; it does not
create a user or change a password. Only trusted operators with local database
access should run it.

Administrators can list users (`GET /api/admin/users`, with `offset` and
`limit`), grant the role (`PUT /api/admin/users/{id}/admin`) and edit an
existing plan (`PUT /api/admin/plans/{id}`). Every endpoint checks the current
role in the database on each request. The management page only grants roles; it
does not revoke roles or delete users. `/api/auth/me` reports `is_admin` for
navigation; a newly promoted user should refresh or sign in again.

Plan name, price, quality and duration updates change the shared plan shown on
existing subscriptions as well as future selections. Existing subscription end
dates and recorded payment amounts are not modified.
