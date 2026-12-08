from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.watchlist import Watchlist
from app.schemas.watchlist import WatchlistCreate


class DuplicateWatchlistEntryError(Exception):
    pass


def list_entries(session: Session, user_id: int) -> list[Watchlist]:
    return list(session.scalars(
        select(Watchlist).where(Watchlist.user_id == user_id).order_by(Watchlist.added_at.desc(), Watchlist.id.desc())
    ))


def add_entry(session: Session, user_id: int, data: WatchlistCreate) -> Watchlist:
    entry = Watchlist(user_id=user_id, tmdb_id=data.tmdb_id, media_type=data.media_type)
    session.add(entry)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        existing = session.scalar(select(Watchlist.id).where(
            Watchlist.user_id == user_id, Watchlist.tmdb_id == data.tmdb_id, Watchlist.media_type == data.media_type
        ))
        if existing is not None:
            raise DuplicateWatchlistEntryError from exc
        raise
    session.refresh(entry)
    return entry


def delete_entry(session: Session, user_id: int, entry_id: int) -> bool:
    entry = session.scalar(select(Watchlist).where(Watchlist.id == entry_id, Watchlist.user_id == user_id))
    if entry is None:
        return False
    session.delete(entry)
    session.commit()
    return True
