"""Store progress and media type in watch history.

Revision ID: d38e6a10c7ab
Revises: c7d2a95e1f30
"""

import sqlalchemy as sa

from alembic import op

revision = "d38e6a10c7ab"
down_revision = "c7d2a95e1f30"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE watch_history RENAME COLUMN movie_id TO tmdb_id")
    op.add_column("watch_history", sa.Column("media_type", sa.String(5), nullable=False, server_default="movie"))
    op.add_column("watch_history", sa.Column("source_key", sa.String(100), nullable=False, server_default="legacy"))
    op.add_column("watch_history", sa.Column("position_seconds", sa.Float(), nullable=False, server_default="0"))
    op.add_column("watch_history", sa.Column("duration_seconds", sa.Float(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.execute("CREATE TEMPORARY TABLE history_downgrade_guard (value INTEGER CHECK (value = 0))")
    op.execute(
        "INSERT INTO history_downgrade_guard SELECT COUNT(*) FROM watch_history "
        "WHERE media_type != 'movie' OR source_key != 'legacy' OR position_seconds != 0 OR duration_seconds != 0"
    )
    op.drop_table("history_downgrade_guard")
    op.drop_column("watch_history", "duration_seconds")
    op.drop_column("watch_history", "position_seconds")
    op.drop_column("watch_history", "source_key")
    op.drop_column("watch_history", "media_type")
    op.execute("ALTER TABLE watch_history RENAME COLUMN tmdb_id TO movie_id")
