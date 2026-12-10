from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.core.security import create_access_token
from app.database import session as database
from app.grant_admin import main as grant_admin_cli
from app.main import app
from app.models.role import Role, UserRole
from app.models.user import User
from app.services.admin import grant_admin

KEY = "test-key-" * 5


@pytest.fixture
def admin_client(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("AUTH_JWT_SECRET", KEY)
    engine = database.create_sqlite_engine(tmp_path / "admin.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setattr(database, "SessionLocal", sessions)
    with sessions() as session:
        users = [
            User(username=name, email=f"{name}@example.com", password="hash", email_confirmed=True)
            for name in ("admin", "alice", "bob")
        ]
        session.add_all(users)
        session.commit()
        grant_admin(session, users[0].id)
        headers = [{"Authorization": f"Bearer {create_access_token(user.id, KEY)}"} for user in users]
    with TestClient(app) as client:
        yield client, headers, sessions
    engine.dispose()


@pytest.mark.parametrize(("method", "path", "payload"), [
    ("get", "/api/admin/users", None),
    ("put", "/api/admin/users/3/admin", None),
    ("put", "/api/admin/plans/1", {"name": "New", "price": 99, "quality": "4K", "duration_days": 30}),
])
def test_admin_endpoints_enforce_authorization(admin_client, method, path, payload):
    client, (_, alice, _), _ = admin_client
    call = getattr(client, method)
    assert call(path, **({"json": payload} if payload else {})).status_code == 401
    assert call(path, headers=alice, **({"json": payload} if payload else {})).status_code == 403


def test_admin_can_list_and_grant_role_idempotently(admin_client):
    client, (admin, alice, _), sessions = admin_client
    users = client.get("/api/admin/users?limit=2", headers=admin)
    assert users.status_code == 200
    assert [(user["username"], user["is_admin"]) for user in users.json()] == [("admin", True), ("alice", False)]
    assert "password" not in users.json()[0]
    assert users.headers["X-Total-Count"] == "3"
    assert client.get("/api/admin/users?offset=2", headers=admin).json()[0]["username"] == "bob"
    assert client.get("/api/auth/me", headers=alice).json()["is_admin"] is False
    assert client.put("/api/admin/users/2/admin", headers=admin).status_code == 204
    assert client.put("/api/admin/users/2/admin", headers=admin).status_code == 204
    assert client.get("/api/auth/me", headers=alice).json()["is_admin"] is True
    assert client.get("/api/admin/users", headers=alice).status_code == 200
    assert client.put("/api/admin/users/999/admin", headers=admin).status_code == 404
    with sessions() as session:
        assert len(session.scalars(select(UserRole).where(UserRole.user_id == 2)).all()) == 1
        assignment = session.scalar(select(UserRole).where(UserRole.user_id == 2))
        session.delete(assignment)
        session.commit()
    assert client.get("/api/admin/users", headers=alice).status_code == 403


def test_edit_plan_updates_public_and_existing_subscription(admin_client):
    client, (admin, alice, _), _ = admin_client
    assert client.post("/api/subscription", json={"plan_id": 1, "simulated_payment": True}, headers=alice).status_code == 201
    plan = {"name": " Bronze Plus ", "price": 85, "quality": "HD", "duration_days": 31}
    result = client.put("/api/admin/plans/1", json=plan, headers=admin)
    assert result.status_code == 200
    assert result.json()["name"] == "Bronze Plus"
    assert client.get("/api/plans").json()[0]["price"] == 85
    subscription = client.get("/api/subscription", headers=alice).json()
    assert subscription["plan"]["name"] == "Bronze Plus"
    assert subscription["plan"]["price"] == 85
    assert client.put("/api/admin/plans/999", json=plan, headers=admin).status_code == 404
    for bad in ({"price": -1}, {"name": "  "}, {"duration_days": 0}, {"quality": "x" * 11}, {"price": True}):
        assert client.put("/api/admin/plans/1", json={**plan, **bad}, headers=admin).status_code == 422


def test_bootstrap_command_requires_existing_user(admin_client, monkeypatch, capsys):
    _, _, sessions = admin_client
    monkeypatch.setattr("app.grant_admin.SessionLocal", sessions)
    monkeypatch.setattr("app.grant_admin.verify_database_revision", lambda: None)
    monkeypatch.setattr("sys.argv", ["grant_admin", "bob"])
    grant_admin_cli()
    assert "Admin role granted" in capsys.readouterr().out
    with sessions() as session:
        assert session.scalar(select(Role).where(Role.name == "admin")) is not None
        assert session.scalar(select(UserRole).where(UserRole.user_id == 3)) is not None
    monkeypatch.setattr("sys.argv", ["grant_admin", "missing"])
    with pytest.raises(SystemExit) as exc:
        grant_admin_cli()
    assert exc.value.code == 1
