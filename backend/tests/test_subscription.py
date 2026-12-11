from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from sqlalchemy import func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.base import Base
from app.database.session import create_sqlite_engine
from app.models.subscription import SubscriptionHistory, SubscriptionPlan, UserSubscription
from app.models.user import User
from app.services.subscription import archive_subscription


def test_subscription_persistence_and_timestamps(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "subscriptions.db")
    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    assert inspector.get_pk_constraint("subscription_plans")["constrained_columns"] == ["id"]
    assert inspector.get_pk_constraint("user_subscriptions")["constrained_columns"] == ["id"]
    assert {column["name"] for column in inspector.get_columns("subscription_plans")} == {
        "id", "name", "price", "quality", "duration_days", "created_at", "updated_at"
    }
    assert {column["name"] for column in inspector.get_columns("user_subscriptions")} == {
        "id", "user_id", "plan_id", "next_plan_id", "start_date", "end_date", "is_active", "auto_renew",
        "created_at", "updated_at"
    }
    assert {column["name"] for column in inspector.get_columns("subscription_history")} == {
        "id", "user_id", "subscription_id", "plan_id", "plan_name", "plan_price",
        "plan_duration_days", "start_date", "end_date", "archived_at",
    }
    old_time = datetime(2000, 1, 1, tzinfo=UTC)
    start_date, end_date = date(2026, 12, 1), date(2026, 12, 31)

    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        plan = SubscriptionPlan(name="Monthly", price=999, duration_days=30, created_at=old_time, updated_at=old_time)
        subscription = UserSubscription(
            user=user, plan=plan, start_date=start_date, end_date=end_date, is_active=True,
            created_at=old_time, updated_at=old_time,
        )
        default_subscription = UserSubscription(
            user=user, plan=plan, start_date=start_date, end_date=end_date, is_active=False
        )
        session.add_all([subscription, default_subscription])
        session.commit()
        subscription_id = subscription.id
        assert default_subscription.created_at is not None
        assert default_subscription.updated_at is not None

    with Session(engine) as session:
        subscription = session.get(UserSubscription, subscription_id)
        assert subscription is not None
        assert subscription.user.username == "alice"
        assert (subscription.plan.name, subscription.plan.price, subscription.plan.duration_days) == ("Monthly", 999, 30)
        assert (subscription.start_date, subscription.end_date, subscription.is_active) == (start_date, end_date, True)
        subscription.plan.price = 1099
        subscription.is_active = False
        session.commit()
        assert subscription.created_at.year == 2000
        assert subscription.updated_at.year > 2000
        assert subscription.plan.created_at.year == 2000
        assert subscription.plan.updated_at.year > 2000
    engine.dispose()


@pytest.mark.parametrize("missing", ["user", "plan"])
def test_subscription_requires_existing_user_and_plan(tmp_path: Path, missing: str):
    engine = create_sqlite_engine(tmp_path / "subscriptions.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        plan = SubscriptionPlan(name="Monthly", price=999, duration_days=30)
        session.add_all([user, plan])
        session.commit()
        assert plan.created_at is not None
        assert plan.updated_at is not None
        subscription = UserSubscription(
            user_id=999 if missing == "user" else user.id,
            plan_id=999 if missing == "plan" else plan.id,
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 31),
            is_active=True,
        )
        session.add(subscription)
        with pytest.raises(IntegrityError):
            session.commit()
    engine.dispose()


def test_archive_subscription_preserves_snapshot_and_original(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "subscriptions.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        plan = SubscriptionPlan(name="Monthly", price=999, duration_days=30)
        subscription = UserSubscription(
            user=user, plan=plan, start_date=date(2026, 1, 1), end_date=date(2026, 1, 31), is_active=False
        )
        session.add(subscription)
        session.commit()
        subscription_id, user_id, plan_id = subscription.id, user.id, plan.id

        history = archive_subscription(session, subscription_id)
        session.commit()
        history_id = history.id
        assert history.archived_at is not None
        assert not subscription.is_active
        assert subscription.plan_id == plan_id
        assert subscription.end_date == date(2026, 1, 31)

        plan.name = "Changed"
        plan.price = 1999
        plan.duration_days = 60
        session.delete(subscription)
        session.commit()

    with Session(engine) as session:
        history = session.get(SubscriptionHistory, history_id)
        assert history is not None
        assert (history.user_id, history.subscription_id, history.plan_id) == (user_id, subscription_id, plan_id)
        assert (history.plan_name, history.plan_price, history.plan_duration_days) == ("Monthly", 999, 30)
        assert (history.start_date, history.end_date) == (date(2026, 1, 1), date(2026, 1, 31))
        assert session.get(UserSubscription, subscription_id) is None
        plan = session.get(SubscriptionPlan, plan_id)
        assert plan is not None
        session.delete(plan)
        session.commit()
        assert session.get(SubscriptionHistory, history_id) is not None
    engine.dispose()


def test_archive_subscription_is_explicit_and_transactional(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "subscriptions.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        subscription = UserSubscription(
            user=User(username="alice", email="alice@example.com", password="hashed-password"),
            plan=SubscriptionPlan(name="Monthly", price=999, duration_days=30),
            start_date=date(2026, 1, 1),
            end_date=date(2026, 1, 31),
            is_active=True,
        )
        session.add(subscription)
        session.commit()
        subscription_id = subscription.id
        assert session.scalar(select(func.count()).select_from(SubscriptionHistory)) == 0

        archive_subscription(session, subscription_id)
        session.flush()
        session.rollback()
        assert session.scalar(select(func.count()).select_from(SubscriptionHistory)) == 0
        assert subscription.is_active is True

        with pytest.raises(LookupError, match="Subscription 999 not found"):
            archive_subscription(session, 999)

        archive_subscription(session, subscription_id)
        archive_subscription(session, subscription_id)
        session.commit()
        assert session.scalar(select(func.count()).select_from(SubscriptionHistory)) == 2
        assert subscription.is_active is True
    engine.dispose()
