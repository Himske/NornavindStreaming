"""Track whether subscriptions renew.

Revision ID: f6a2c01d8b43
Revises: e4b7f95a21cd
"""

import sqlalchemy as sa

from alembic import op

revision = "f6a2c01d8b43"
down_revision = "e4b7f95a21cd"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "user_subscriptions",
        sa.Column("auto_renew", sa.Boolean(), nullable=False, server_default=sa.true()),
    )


def downgrade() -> None:
    with op.batch_alter_table("user_subscriptions") as batch_op:
        batch_op.drop_column("auto_renew")
