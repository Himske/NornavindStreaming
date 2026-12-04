import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.database import session as database
from app.main import app
from app.models.email_confirmation import EmailConfirmationToken
from app.models.user import User, utc_now


def register(client: TestClient, username: str) -> dict:
    response = client.post(
        "/users/register",
        json={"username": username, "email": f"{username}@example.com", "password": "example-password"},
    )
    assert response.status_code == 201
    return response.json()


def test_confirmation_is_disabled_by_default(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.delenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", raising=False)
    engine = database.create_sqlite_engine(tmp_path / "confirmation.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    try:
        with TestClient(app) as client:
            user = register(client, "alice")
            assert "confirmation_token" not in user
            assert client.post("/users/confirm-email", json={"user_id": user["id"], "token": "test"}).status_code == 404
            with Session(engine) as session:
                assert session.get(EmailConfirmationToken, user["id"]) is None
                stored_user = session.get(User, user["id"])
                assert stored_user is not None
                assert stored_user.email_confirmed is False
            monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
            assert client.post("/users/confirm-email", json={"user_id": user["id"], "token": "test"}).status_code == 400
    finally:
        engine.dispose()


def test_confirm_email_validates_and_consumes_token(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    engine = database.create_sqlite_engine(tmp_path / "confirmation.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    try:
        with TestClient(app) as client:
            before_registration = utc_now().replace(tzinfo=None)
            response = client.post(
                "/users/register",
                json={"username": "alice", "email": "alice@example.com", "password": "example-password"},
            )
            after_registration = utc_now().replace(tzinfo=None)
            assert response.status_code == 201
            assert response.headers["cache-control"] == "no-store"
            registration = response.json()
            user_id = registration["user"]["id"]
            token = registration["confirmation_token"]
            other = register(client, "bob")
            assert registration["user"]["email_confirmed"] is False

            with Session(engine) as session:
                stored = session.get(EmailConfirmationToken, user_id)
                assert stored is not None
                assert stored.token_hash == hashlib.sha256(token.encode()).hexdigest()
                assert stored.token_hash != token
                assert before_registration + timedelta(minutes=30) <= stored.expires_at
                assert stored.expires_at <= after_registration + timedelta(minutes=30)

            for body in (
                {"user_id": user_id, "token": "wrong"},
                {"user_id": other["user"]["id"], "token": token},
                {"user_id": 999, "token": token},
            ):
                assert client.post("/users/confirm-email", json=body).status_code == 400
            with Session(engine) as session:
                stored_user = session.get(User, user_id)
                assert stored_user is not None
                assert stored_user.email_confirmed is False

            body = {"user_id": user_id, "token": token}
            confirmation = client.post("/users/confirm-email", json=body)
            assert confirmation.status_code == 204
            assert confirmation.content == b""
            assert client.post("/users/confirm-email", json=body).status_code == 400
            with Session(engine) as session:
                stored_user = session.get(User, user_id)
                assert stored_user is not None
                assert stored_user.email_confirmed is True
                assert session.get(EmailConfirmationToken, user_id) is None
    finally:
        engine.dispose()


def test_expired_and_disabled_tokens_cannot_confirm(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    engine = database.create_sqlite_engine(tmp_path / "confirmation.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    try:
        with TestClient(app) as client:
            registration = register(client, "alice")
            user_id = registration["user"]["id"]
            body = {"user_id": user_id, "token": registration["confirmation_token"]}
            monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "false")
            assert client.post("/users/confirm-email", json=body).status_code == 404
            monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
            with Session(engine) as session:
                stored = session.get(EmailConfirmationToken, user_id)
                assert stored is not None
                stored.expires_at = utc_now() - timedelta(seconds=1)
                session.commit()
            assert client.post("/users/confirm-email", json=body).status_code == 400
            with Session(engine) as session:
                stored_user = session.get(User, user_id)
                assert stored_user is not None
                assert stored_user.email_confirmed is False
    finally:
        engine.dispose()


def test_token_cannot_confirm_a_changed_email(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    engine = database.create_sqlite_engine(tmp_path / "confirmation.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    try:
        with TestClient(app) as client:
            registration = register(client, "alice")
            user_id = registration["user"]["id"]
            body = {"user_id": user_id, "token": registration["confirmation_token"]}
            with Session(engine) as session:
                user = session.get(User, user_id)
                assert user is not None
                user.email = "changed@example.com"
                session.commit()

            assert client.post("/users/confirm-email", json=body).status_code == 400
            with Session(engine) as session:
                user = session.get(User, user_id)
                assert user is not None
                assert user.email_confirmed is False
                assert session.get(EmailConfirmationToken, user_id) is not None
    finally:
        engine.dispose()


def test_confirmation_token_can_only_be_used_once_concurrently(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    engine = database.create_sqlite_engine(tmp_path / "confirmation.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    try:
        with TestClient(app) as client:
            registration = register(client, "alice")
            body = {"user_id": registration["user"]["id"], "token": registration["confirmation_token"]}
            with ThreadPoolExecutor(max_workers=2) as executor:
                statuses = list(executor.map(lambda _: client.post("/users/confirm-email", json=body).status_code, range(2)))
            assert sorted(statuses) == [204, 400]
    finally:
        engine.dispose()
