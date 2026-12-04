from collections.abc import Iterator
from pathlib import Path
from sqlite3 import Connection

from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import URL, create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import ConnectionPoolEntry

import app.models.email_confirmation
import app.models.role
import app.models.subscription
import app.models.user
import app.models.watch_history
import app.models.watchlist  # noqa: F401


def create_sqlite_engine(path: Path) -> Engine:
    sqlite_engine = create_engine(
        URL.create("sqlite", database=str(path)),
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(sqlite_engine, "connect")
    def enable_foreign_keys(connection: Connection, _record: ConnectionPoolEntry) -> None:
        cursor = connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
        finally:
            cursor.close()

    return sqlite_engine


database_path = Path(__file__).resolve().parents[2] / "nornavind.db"
engine = create_sqlite_engine(database_path)
SessionLocal = sessionmaker(bind=engine)


def verify_database_revision() -> None:
    database = engine.url.database
    if database and database != ":memory:" and not Path(database).exists():
        raise RuntimeError("Database does not exist. Run 'uv run alembic upgrade head' before starting the API.")
    script = ScriptDirectory(str(Path(__file__).resolve().parents[2] / "alembic"))
    expected = set(script.get_heads())
    with engine.connect() as connection:
        current = set(MigrationContext.configure(connection).get_current_heads())
    if not expected or current != expected:
        raise RuntimeError(
            "Database is not at the required Alembic revision. Run 'uv run alembic upgrade head' "
            "or follow the existing-database baseline instructions in backend/README.md."
        )


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
