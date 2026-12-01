from pathlib import Path

import pytest
from sqlalchemy import insert, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.base import Base
from app.database.session import create_sqlite_engine
from app.models.user import User
from app.models.watch_history import WatchHistory
from app.models.watchlist import Watchlist


def test_watchlist_and_history_persistence(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "watch.db")
    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    assert set(inspector.get_pk_constraint("watchlist")["constrained_columns"]) == {"user_id", "movie_id"}
    assert {column["name"] for column in inspector.get_columns("watchlist")} == {"user_id", "movie_id", "added_at"}
    assert {column["name"] for column in inspector.get_columns("watch_history")} == {
        "id", "user_id", "movie_id", "watched_at"
    }

    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        entry = Watchlist(user=user, movie_id=42)
        first_viewing = WatchHistory(user=user, movie_id=42)
        second_viewing = WatchHistory(user=user, movie_id=42)
        session.add_all([entry, first_viewing, second_viewing])
        session.commit()
        user_id = user.id

    with Session(engine) as session:
        entry = session.get(Watchlist, (user_id, 42))
        assert entry is not None
        assert entry.user.username == "alice"
        assert entry.added_at is not None
        viewings = session.scalars(select(WatchHistory).where(WatchHistory.user_id == user_id)).all()
        assert len(viewings) == 2
        assert {viewing.movie_id for viewing in viewings} == {42}
        assert len({viewing.id for viewing in viewings}) == 2
        assert all(viewing.watched_at is not None for viewing in viewings)
    engine.dispose()


@pytest.mark.parametrize("model", [Watchlist, WatchHistory])
def test_watch_records_require_existing_user(tmp_path: Path, model: type[Watchlist] | type[WatchHistory]):
    engine = create_sqlite_engine(tmp_path / "watch.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add(model(user_id=999, movie_id=42))
        with pytest.raises(IntegrityError):
            session.commit()
    engine.dispose()


def test_watchlist_rejects_duplicate_movie_for_user(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "watch.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        session.add(Watchlist(user=user, movie_id=42))
        session.commit()
        user_id = user.id

        with pytest.raises(IntegrityError):
            session.execute(insert(Watchlist).values(user_id=user_id, movie_id=42))
        session.rollback()
    engine.dispose()
