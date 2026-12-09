from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.user import User, utc_now


class WatchHistory(Base):
    __tablename__ = "watch_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    tmdb_id: Mapped[int]
    media_type: Mapped[str] = mapped_column(String(5), default="movie", server_default="movie")
    source_key: Mapped[str] = mapped_column(String(100), default="legacy", server_default="legacy")
    position_seconds: Mapped[float] = mapped_column(Float, default=0, server_default="0")
    duration_seconds: Mapped[float] = mapped_column(Float, default=0, server_default="0")
    watched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    user: Mapped[User] = relationship()
