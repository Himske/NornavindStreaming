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
migrate existing tables; schema changes require a separate migration.
For an older database whose `subscription_history` still has an `is_active`
column, back it up and run `ALTER TABLE subscription_history DROP COLUMN
is_active;` with SQLite 3.35 or later before using the updated archive function.

Use `get_session` from `app.database.session` as a FastAPI dependency for
request-scoped database access. Commit writes explicitly; the session is closed
after the request. Import new models in that module so their tables are registered
before startup.

Store password hashes, not plaintext passwords, in the `password` field. Hashing
and user registration are not implemented by the model.

The user, role, and subscription models use UTC timestamps for `created_at` and
`updated_at`; `updated_at` is updated by SQLAlchemy when it emits an update.
`phone_number` and `lockout_end` are optional. Confirmation and lockout flags
default to false, and `access_failed_count` defaults to zero.
