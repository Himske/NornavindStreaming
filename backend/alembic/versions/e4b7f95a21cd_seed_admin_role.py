"""Seed the administrator role.

Revision ID: e4b7f95a21cd
Revises: d38e6a10c7ab
"""

from alembic import op

revision = "e4b7f95a21cd"
down_revision = "d38e6a10c7ab"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "INSERT INTO roles (name, created_at, updated_at) "
        "SELECT 'admin', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP "
        "WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'admin')"
    )


def downgrade() -> None:
    # Preserve pre-existing roles and assignments; there is no ownership marker for the seed.
    pass
