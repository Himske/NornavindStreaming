import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import utc_now
from app.models.watch_history import WatchHistory
from app.schemas.playback import HistoryCreate, StreamResponse
from app.services.tmdb import InvalidTMDBResponseError

SAMPLE_URL = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"


def select_stream(data: dict[str, object]) -> StreamResponse:
    results = data.get("results")
    if not isinstance(results, list):
        raise InvalidTMDBResponseError("TMDB videos response must contain a results list")
    trailers = [
        item for item in results
        if isinstance(item, dict) and item.get("site") == "YouTube" and item.get("type") == "Trailer"
        and isinstance(item.get("key"), str) and re.fullmatch(r"[a-zA-Z0-9_-]{11}", item["key"])
    ]
    if trailers:
        trailer = next((item for item in trailers if item.get("official") is True), trailers[0])
        key = trailer["key"]
        return StreamResponse(kind="youtube", video_id=key, source_key=f"youtube:{key}", sample_url=SAMPLE_URL)
    return StreamResponse(kind="sample", sample_url=SAMPLE_URL, source_key="sample:flower")


def list_history(session: Session, user_id: int) -> list[WatchHistory]:
    return list(session.scalars(
        select(WatchHistory).where(WatchHistory.user_id == user_id)
        .order_by(WatchHistory.watched_at.desc(), WatchHistory.id.desc())
    ))


def save_progress(session: Session, user_id: int, data: HistoryCreate) -> WatchHistory:
    entry = session.scalar(
        select(WatchHistory).where(
            WatchHistory.user_id == user_id, WatchHistory.tmdb_id == data.tmdb_id,
            WatchHistory.media_type == data.media_type, WatchHistory.source_key == data.source_key,
        ).order_by(WatchHistory.id.desc())
    )
    if entry is None:
        entry = WatchHistory(user_id=user_id, **data.model_dump())
        session.add(entry)
    else:
        entry.position_seconds = data.position_seconds
        entry.duration_seconds = data.duration_seconds
        entry.watched_at = utc_now()
    session.commit()
    session.refresh(entry)
    return entry
