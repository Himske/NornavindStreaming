from datetime import UTC, datetime
from pathlib import Path

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.base import Base
from app.database.session import create_sqlite_engine
from app.models.role import Role, UserRole
from app.models.user import User


def test_role_and_assignment_persistence_and_timestamps(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "roles.db")
    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    assert inspector.get_pk_constraint("roles")["constrained_columns"] == ["id"]
    assert set(inspector.get_pk_constraint("user_roles")["constrained_columns"]) == {"user_id", "role_id"}
    assert {column["name"] for column in inspector.get_columns("roles")} == {
        "id", "name", "created_at", "updated_at"
    }
    assert {column["name"] for column in inspector.get_columns("user_roles")} == {
        "user_id", "role_id", "created_at", "updated_at"
    }
    old_time = datetime(2000, 1, 1, tzinfo=UTC)

    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        role = Role(name="member", created_at=old_time, updated_at=old_time)
        other_role = Role(name="admin")
        assignment = UserRole(user=user, role=role, created_at=old_time, updated_at=old_time)
        default_assignment = UserRole(
            user=User(username="bob", email="bob@example.com", password="hashed-password"),
            role=other_role,
        )
        session.add_all([assignment, default_assignment])
        session.commit()
        user_id, role_id, other_role_id = user.id, role.id, other_role.id
        assert other_role.created_at is not None
        assert other_role.updated_at is not None
        assert default_assignment.created_at is not None
        assert default_assignment.updated_at is not None

    with Session(engine) as session:
        assignment = session.get(UserRole, (user_id, role_id))
        assert assignment is not None
        assert assignment.user.username == "alice"
        assert assignment.role.name == "member"
        assignment.role.name = "subscriber"
        assignment.role_id = other_role_id
        session.commit()
        assert assignment.created_at.year == 2000
        assert assignment.updated_at.year > 2000
        role = session.get(Role, role_id)
        assert role is not None
        assert role.created_at.year == 2000
        assert role.updated_at.year > 2000
    engine.dispose()


def test_user_role_rejects_duplicate_and_missing_references(tmp_path: Path):
    engine = create_sqlite_engine(tmp_path / "roles.db")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        assignment = UserRole(
            user=User(username="alice", email="alice@example.com", password="hashed-password"),
            role=Role(name="member"),
        )
        session.add(assignment)
        session.commit()
        user_id, role_id = assignment.user_id, assignment.role_id
        session.expunge(assignment)

        session.add(UserRole(user_id=user_id, role_id=role_id))
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

        session.add(UserRole(user_id=user_id, role_id=role_id + 1))
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

        session.add(UserRole(user_id=user_id + 1, role_id=role_id))
        with pytest.raises(IntegrityError):
            session.commit()
    engine.dispose()
