"""Support movie and TV watchlist entries.

Revision ID: b41f32d4e421
Revises: 8a728cc66caa
"""

import sqlalchemy as sa

from alembic import op

revision = "b41f32d4e421"
down_revision = "8a728cc66caa"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.rename_table("watchlist", "watchlist_old")
    op.create_table(
        "watchlist",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tmdb_id", sa.Integer(), nullable=False),
        sa.Column("media_type", sa.String(5), nullable=False),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "tmdb_id", "media_type", name="uq_watchlist_user_content"),
        sa.CheckConstraint("tmdb_id > 0", name="ck_watchlist_tmdb_id"),
        sa.CheckConstraint("media_type IN ('movie', 'tv')", name="ck_watchlist_media_type"),
    )
    op.execute(
        "INSERT INTO watchlist (user_id, tmdb_id, media_type, added_at) "
        "SELECT user_id, movie_id, 'movie', added_at FROM watchlist_old"
    )
    op.drop_table("watchlist_old")


def downgrade() -> None:
    # TV entries cannot be represented by the old schema; abort rather than discard them.
    op.execute(
        "CREATE TEMPORARY TABLE watchlist_downgrade_guard "
        "(value INTEGER CHECK (value = 0))"
    )
    op.execute("INSERT INTO watchlist_downgrade_guard SELECT COUNT(*) FROM watchlist WHERE media_type != 'movie'")
    op.drop_table("watchlist_downgrade_guard")
    op.rename_table("watchlist", "watchlist_new")
    op.create_table(
        "watchlist",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("movie_id", sa.Integer(), primary_key=True),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.execute(
        "INSERT INTO watchlist (user_id, movie_id, added_at) "
        "SELECT user_id, tmdb_id, added_at FROM watchlist_new"
    )
    op.drop_table("watchlist_new")
