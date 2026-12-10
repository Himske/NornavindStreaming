from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.database import session as database
from app.main import app
from app.models.user import User

TEST_KEY = "test-key-" * 5


@pytest.fixture
def client(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("AUTH_JWT_SECRET", TEST_KEY)
    monkeypatch.delenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", raising=False)
    engine = database.create_sqlite_engine(tmp_path / "login.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    with TestClient(app) as test_client:
        yield test_client, engine
    engine.dispose()


def add_user(engine, *, confirmed=True, lockout_enabled=False):
    with Session(engine) as session:
        user = User(
            username="alice",
            email="alice@example.com",
            password=hash_password("example-password"),
            email_confirmed=confirmed,
            lockout_enabled=lockout_enabled,
        )
        session.add(user)
        session.commit()
        return user.id


def test_login_issues_verifiable_token_and_rejects_bad_tokens(client):
    test_client, engine = client
    user_id = add_user(engine)
    response = test_client.post("/users/login", json={"username": "alice", "password": "example-password"})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["expires_in"] == 1800
    payload = jwt.decode(data["access_token"], TEST_KEY, algorithms=["HS256"])
    assert payload["sub"] == str(user_id)
    assert payload["exp"] - payload["iat"] == 1800
    assert set(payload) == {"sub", "iat", "exp"}

    unauthorized = test_client.get("/api/auth/me")
    assert unauthorized.status_code == 401
    assert unauthorized.headers["www-authenticate"] == "Bearer"
    token = data["access_token"]
    for path in ("/api/auth/me", "/auth/me"):
        me = test_client.get(path, headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.headers["cache-control"] == "no-store"
        assert me.json().keys() == {
            "id", "username", "email", "email_confirmed", "phone_number",
            "phone_number_confirmed", "created_at", "updated_at", "is_admin",
        }
        assert me.json()["id"] == user_id
        assert me.json()["username"] == "alice"
        assert "example-password" not in me.text
    assert test_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}x"}).status_code == 401
    expired = jwt.encode(
        {"sub": str(user_id), "iat": datetime.now(UTC) - timedelta(minutes=2), "exp": datetime.now(UTC) - timedelta(minutes=1)},
        TEST_KEY, algorithm="HS256",
    )
    for path in ("/api/auth/me", "/auth/me"):
        response = test_client.get(path, headers={"Authorization": f"Bearer {expired}"})
        assert response.status_code == 401
        assert response.json() == {"detail": "Invalid or expired access token"}
        assert response.headers["www-authenticate"] == "Bearer"
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        user.lockout_enabled = True
        user.lockout_end = datetime.now(UTC) + timedelta(minutes=1)
        session.commit()
    assert test_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        user.lockout_enabled = False
        user.email_confirmed = False
        session.commit()
    assert test_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


@pytest.mark.parametrize(
    ("username", "password", "expected_failures"),
    [
        ("missing", "example-password", 0),
        ("alice", "wrong", 1),
    ],
)
def test_login_rejects_invalid_credentials_for_confirmed_user(client, username, password, expected_failures):
    test_client, engine = client
    user_id = add_user(engine)
    response = test_client.post("/users/login", json={"username": username, "password": password})
    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid username or password"}
    assert response.headers["www-authenticate"] == "Bearer"
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == expected_failures


def test_login_requires_confirmed_email_and_hides_failure_reason(client):
    test_client, engine = client
    user_id = add_user(engine, confirmed=False)
    failures = [
        {"username": "missing", "password": "example-password"},
        {"username": "alice", "password": "wrong"},
        {"username": "alice", "password": "example-password"},
    ]
    responses = [test_client.post("/users/login", json=body) for body in failures]
    assert {response.status_code for response in responses} == {401}
    assert {response.json()["detail"] for response in responses} == {"Invalid username or password"}
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 1
        assert user.lockout_end is None


def test_authenticated_test_endpoint(client):
    test_client, engine = client
    user_id = add_user(engine)
    login = test_client.post("/users/login", json={"username": "alice", "password": "example-password"})
    assert login.status_code == 200
    token = login.json()["access_token"]
    expired = jwt.encode(
        {"sub": str(user_id), "iat": datetime.now(UTC) - timedelta(minutes=2), "exp": datetime.now(UTC) - timedelta(minutes=1)},
        TEST_KEY, algorithm="HS256",
    )
    for path in ("/api/auth/test", "/auth/test"):
        unauthorized = test_client.get(path)
        assert unauthorized.status_code == 401
        assert unauthorized.headers["www-authenticate"] == "Bearer"
        assert test_client.get(path, headers={"Authorization": "Bearer invalid"}).status_code == 401
        expired_response = test_client.get(path, headers={"Authorization": f"Bearer {expired}"})
        assert expired_response.status_code == 401
        assert expired_response.json() == {"detail": "Invalid or expired access token"}
        assert expired_response.headers["www-authenticate"] == "Bearer"
        response = test_client.get(path, headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 200
        assert response.json() == {"message": "Authenticated"}
        assert response.headers["cache-control"] == "no-store"


def test_lockout_and_expiry_reset(client, monkeypatch):
    test_client, engine = client
    user_id = add_user(engine, lockout_enabled=True)
    now = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)
    monkeypatch.setattr("app.services.auth.utc_now", lambda: now)
    wrong = {"username": "alice", "password": "wrong"}
    right = {"username": "alice", "password": "example-password"}
    for _ in range(5):
        assert test_client.post("/users/login", json=wrong).status_code == 401
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 5
        assert user.lockout_end == (now + timedelta(minutes=15)).replace(tzinfo=None)
    assert test_client.post("/users/login", json=right).status_code == 401
    monkeypatch.setattr("app.services.auth.utc_now", lambda: now + timedelta(minutes=15))
    assert test_client.post("/users/login", json=wrong).status_code == 401
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 1
        assert user.lockout_end is None
    assert test_client.post("/users/login", json=right).status_code == 200
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 0
        assert user.lockout_end is None


def test_registration_confirmation_and_login(client, monkeypatch):
    test_client, _ = client
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    response = test_client.post(
        "/users/register", json={"username": "alice", "email": "alice@example.com", "password": "example-password"}
    )
    assert response.status_code == 201
    data = response.json()
    credentials = {"username": "alice", "password": "example-password"}
    assert test_client.post("/users/login", json=credentials).status_code == 401
    assert test_client.post(
        "/users/confirm-email", json={"user_id": data["user"]["id"], "token": data["confirmation_token"]}
    ).status_code == 204
    assert test_client.post("/users/login", json=credentials).status_code == 200


@pytest.mark.parametrize("prefix", ["/auth", "/api/auth"])
def test_auth_routes_registration_confirmation_and_login(client, monkeypatch, prefix):
    test_client, _ = client
    monkeypatch.setenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "true")
    response = test_client.post(
        f"{prefix}/register", json={"username": "alice", "email": "alice@example.com", "password": "example-password"}
    )
    assert response.status_code == 201
    data = response.json()
    credentials = {"username": "alice", "password": "example-password"}
    assert test_client.post(f"{prefix}/login", json=credentials).status_code == 401
    assert test_client.post(
        f"{prefix}/confirm-email", json={"user_id": data["user"]["id"], "token": data["confirmation_token"]}
    ).status_code == 204
    login = test_client.post(f"{prefix}/login", json=credentials)
    assert login.status_code == 200
    assert test_client.get("/api/auth/me").status_code == 401
    assert test_client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {login.json()['access_token']}"}
    ).json()["username"] == "alice"


def test_concurrent_failed_attempts_are_not_lost(client):
    test_client, engine = client
    user_id = add_user(engine, lockout_enabled=True)
    body = {"username": "alice", "password": "wrong"}
    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(lambda _: test_client.post("/users/login", json=body).status_code, range(2)))
    assert statuses == [401, 401]
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 2


def test_lockout_disabled_accounts_can_still_log_in_after_five_failures(client):
    test_client, engine = client
    user_id = add_user(engine, lockout_enabled=False)
    for _ in range(5):
        assert test_client.post("/users/login", json={"username": "alice", "password": "wrong"}).status_code == 401
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 5
        assert user.lockout_end is None
    assert test_client.post("/users/login", json={"username": "alice", "password": "example-password"}).status_code == 200
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 0


def test_missing_signing_key_does_not_authenticate(client, monkeypatch):
    _, engine = client
    user_id = add_user(engine)
    monkeypatch.delenv("AUTH_JWT_SECRET")
    with TestClient(app, raise_server_exceptions=False) as test_client:
        response = test_client.post("/users/login", json={"username": "alice", "password": "example-password"})
    assert response.status_code == 500
    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.access_failed_count == 0
