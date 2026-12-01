# Backend

The SQLAlchemy `User` model maps to `users`; `Role` and `UserRole` map to
`roles` and `user_roles`. The association uses a composite user/role key,
foreign keys, and timestamps; SQLite foreign-key enforcement is enabled.
The application creates `backend/nornavind.db` and any missing tables on startup.
The database file is local and is not committed to Git. `create_all` does not
migrate existing tables; schema changes require a separate migration.

Use `get_session` from `app.database.session` as a FastAPI dependency for
request-scoped database access. Commit writes explicitly; the session is closed
after the request. Import new models in that module so their tables are registered
before startup.

Store password hashes, not plaintext passwords, in the `password` field. Hashing
and user registration are not implemented by the model.

The models use UTC timestamps for `created_at` and `updated_at`; `updated_at` is
updated by SQLAlchemy when it emits an update. `phone_number` and `lockout_end`
are optional. Confirmation and lockout flags default to false, and
`access_failed_count` defaults to zero.
