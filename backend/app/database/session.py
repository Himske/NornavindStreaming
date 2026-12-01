from collections.abc import Iterator
from pathlib import Path
from sqlite3 import Connection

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
from app.database.base import Base
from app.models.user import email_unique_index, username_unique_index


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


def init_db() -> None:
    with engine.begin() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        Base.metadata.create_all(bind=connection)
        username_unique_index.create(bind=connection, checkfirst=True)
        email_unique_index.create(bind=connection, checkfirst=True)


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
