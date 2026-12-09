"""Add plan quality, simulated payment transactions and the Bronze, Silver and Gold plans.

Revision ID: c7d2a95e1f30
Revises: b41f32d4e421
"""

import sqlalchemy as sa

from alembic import op

revision = "c7d2a95e1f30"
down_revision = "b41f32d4e421"
branch_labels = None
depends_on = None

PLANS = (("Bronze", 79, "720p"), ("Silver", 119, "1080p"), ("Gold", 159, "4K"))


def upgrade() -> None:
    with op.batch_alter_table("subscription_plans") as batch_op:
        batch_op.add_column(sa.Column("quality", sa.String(10), nullable=False, server_default="720p"))
    op.create_table(
        "payment_transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reference", sa.String(36), nullable=False, unique=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("subscription_id", sa.Integer(), sa.ForeignKey("user_subscriptions.id"), nullable=False),
        sa.Column("plan_id", sa.Integer(), sa.ForeignKey("subscription_plans.id"), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_payment_transactions_user_id", "payment_transactions", ["user_id"])
    op.create_index("ix_payment_transactions_subscription_id", "payment_transactions", ["subscription_id"])
    for name, price, quality in PLANS:
        op.execute(
            "INSERT INTO subscription_plans (name, price, quality, duration_days, created_at, updated_at) "
            f"SELECT '{name}', {price}, '{quality}', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP "
            f"WHERE NOT EXISTS (SELECT 1 FROM subscription_plans WHERE name = '{name}')"
        )

def downgrade() -> None:
    op.drop_index("ix_payment_transactions_subscription_id", table_name="payment_transactions")
    op.drop_index("ix_payment_transactions_user_id", table_name="payment_transactions")
    op.drop_table("payment_transactions")
    with op.batch_alter_table("subscription_plans") as batch_op:
        batch_op.drop_column("quality")
