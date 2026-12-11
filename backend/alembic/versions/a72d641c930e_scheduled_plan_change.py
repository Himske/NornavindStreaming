"""Store the plan selected for the next renewal.

Revision ID: a72d641c930e
Revises: f6a2c01d8b43
"""

from alembic import op

revision = "a72d641c930e"
down_revision = "f6a2c01d8b43"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE user_subscriptions ADD COLUMN next_plan_id INTEGER REFERENCES subscription_plans (id)")


def downgrade() -> None:
    op.execute("CREATE TEMPORARY TABLE scheduled_plan_downgrade_guard (value INTEGER CHECK (value = 0))")
    op.execute(
        "INSERT INTO scheduled_plan_downgrade_guard SELECT COUNT(*) FROM user_subscriptions "
        "WHERE next_plan_id IS NOT NULL"
    )
    op.drop_table("scheduled_plan_downgrade_guard")
    op.drop_column("user_subscriptions", "next_plan_id")
