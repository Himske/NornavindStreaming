from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import verify_password
from app.database import session as database
from app.main import app
from app.models.user import User


def test_register_user_and_reject_duplicate_accounts(tmp_path: Path, monkeypatch):
    monkeypatch.delenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", raising=False)
    engine = database.create_sqlite_engine(tmp_path / "registration.db")
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    payload = {
        "username": "alice",
        "email": "alice@example.com",
        "password": "example-password",
        "phone_number": "12345",
    }

    try:
        with TestClient(app) as client:
            response = client.post("/users/register", json=payload)
            assert response.status_code == 201
            data = response.json()
            assert set(data) == {
                "id", "username", "email", "email_confirmed", "phone_number",
                "phone_number_confirmed", "created_at", "updated_at",
            }
            assert data["username"] == "alice"
            assert data["email_confirmed"] is False
            assert data["phone_number"] == "12345"
            assert data["phone_number_confirmed"] is False
            assert "example-password" not in response.text

            with Session(engine) as session:
                user = session.get(User, data["id"])
                assert user is not None
                assert user.password != payload["password"]
                assert verify_password(payload["password"], user.password)

            for other in (
                payload | {"email": "other@example.com"},
                payload | {"username": "bob"},
            ):
                duplicate = client.post("/users/register", json=other)
                assert duplicate.status_code == 409
                assert duplicate.json()["detail"] == "Username or email is already in use"

            assert client.post("/users/register", json=payload | {"email": "invalid"}).status_code == 422
            assert client.post("/users/register", json=payload | {"email_confirmed": True}).status_code == 422
            assert client.post(
                "/users/register", json=payload | {"username": "Alice", "email": "Alice@example.com"}
            ).status_code == 201
            with Session(engine) as session:
                assert len(session.scalars(select(User)).all()) == 2
    finally:
        engine.dispose()


def test_startup_adds_unique_indexes_to_existing_users_table(tmp_path: Path, monkeypatch):
    engine = database.create_sqlite_engine(tmp_path / "legacy.db")
    monkeypatch.setattr(database, "engine", engine)
    User.__table__.create(engine)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP INDEX uq_users_username")
        connection.exec_driver_sql("DROP INDEX uq_users_email")

    try:
        database.init_db()
        indexes = {index["name"] for index in inspect(engine).get_indexes("users") if index["unique"]}
        assert {"uq_users_username", "uq_users_email"} <= indexes
        database.init_db()
        with Session(engine) as session:
            session.add_all([
                User(username="alice", email="alice@example.com", password="hash"),
                User(username="alice", email="different@example.com", password="hash"),
            ])
            with pytest.raises(IntegrityError):
                session.commit()
    finally:
        engine.dispose()


def test_startup_rejects_legacy_duplicates_without_deleting_them(tmp_path: Path, monkeypatch):
    engine = database.create_sqlite_engine(tmp_path / "duplicates.db")
    monkeypatch.setattr(database, "engine", engine)
    User.__table__.create(engine)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP INDEX uq_users_username")
        connection.exec_driver_sql("DROP INDEX uq_users_email")
    with Session(engine) as session:
        session.add_all([
            User(username="alice", email="first@example.com", password="hash"),
            User(username="alice", email="second@example.com", password="hash"),
        ])
        session.commit()

    try:
        with pytest.raises(IntegrityError):
            database.init_db()
        with Session(engine) as session:
            assert len(session.scalars(select(User)).all()) == 2
        assert not inspect(engine).get_indexes("users")
    finally:
        engine.dispose()
