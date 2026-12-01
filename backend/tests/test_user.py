from datetime import UTC, datetime

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session

from app.database.base import Base
from app.models.user import User


def test_user_table_and_persistence():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)

    assert inspect(engine).get_pk_constraint("users")["constrained_columns"] == ["id"]
    assert {column["name"] for column in inspect(engine).get_columns("users")} == {
        "id",
        "username",
        "email",
        "password",
        "email_confirmed",
        "phone_number",
        "phone_number_confirmed",
        "access_failed_count",
        "lockout_enabled",
        "lockout_end",
        "created_at",
        "updated_at",
    }

    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        session.add(user)
        session.commit()
        user_id = user.id

    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert (user.username, user.email, user.password) == (
            "alice",
            "alice@example.com",
            "hashed-password",
        )
        assert user.email_confirmed is False
        assert user.phone_number is None
        assert user.phone_number_confirmed is False
        assert user.access_failed_count == 0
        assert user.lockout_enabled is False
        assert user.lockout_end is None
        assert user.created_at is not None
        assert user.updated_at is not None


def test_updated_at_changes_on_update():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    old_time = datetime(2000, 1, 1, tzinfo=UTC)

    with Session(engine) as session:
        user = User(
            username="alice",
            email="alice@example.com",
            password="hashed-password",
            created_at=old_time,
            updated_at=old_time,
        )
        session.add(user)
        session.commit()
        user.username = "alice2"
        session.commit()

        assert user.created_at.year == 2000
        assert user.updated_at.year > 2000
