from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.user import User, utc_now


class Watchlist(Base):
    __tablename__ = "watchlist"
    __table_args__ = (
        UniqueConstraint("user_id", "tmdb_id", "media_type", name="uq_watchlist_user_content"),
        CheckConstraint("tmdb_id > 0", name="ck_watchlist_tmdb_id"),
        CheckConstraint("media_type IN ('movie', 'tv')", name="ck_watchlist_media_type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    tmdb_id: Mapped[int] = mapped_column(nullable=False)
    media_type: Mapped[str] = mapped_column(String(5), nullable=False)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    user: Mapped[User] = relationship()
