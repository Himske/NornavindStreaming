from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import create_access_token
from app.database import session as database
from app.main import app
from app.models.subscription import UserSubscription
from app.models.user import User
from app.services.subscription import subscribe

KEY = "test-key-" * 5


@pytest.fixture
def watchlist_client(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("AUTH_JWT_SECRET", KEY)
    engine = database.create_sqlite_engine(tmp_path / "watchlist.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    with Session(engine) as session:
        users = [
            User(username=name, email=f"{name}@example.com", password="hash", email_confirmed=True)
            for name in ("alice", "bob")
        ]
        session.add_all(users)
        session.commit()
        headers = [{"Authorization": f"Bearer {create_access_token(user.id, KEY)}"} for user in users]
        for user in users:
            subscribe(session, user.id, 1)
    with TestClient(app) as client:
        yield client, headers
    engine.dispose()


@pytest.mark.parametrize("method,path", [("get", "/api/watchlist"), ("post", "/api/watchlist"), ("delete", "/api/watchlist/1")])
def test_watchlist_requires_authentication(watchlist_client, method, path):
    client, _ = watchlist_client
    response = getattr(client, method)(path)
    assert response.status_code == 401


def test_watchlist_users_are_isolated_and_duplicates_rejected(watchlist_client):
    client, (alice, bob) = watchlist_client
    movie = {"tmdb_id": 42, "media_type": "movie"}
    tv = {"tmdb_id": 42, "media_type": "tv"}
    first = client.post("/api/watchlist", json=movie, headers=alice)
    assert first.status_code == 201
    entry_id = first.json()["id"]
    assert first.json()["tmdb_id"] == 42
    assert first.json()["media_type"] == "movie"
    assert client.post("/api/watchlist", json=movie, headers=alice).status_code == 409
    assert client.post("/api/watchlist", json=tv, headers=alice).status_code == 201
    assert client.get("/api/watchlist", headers=bob).json() == []
    assert client.delete(f"/api/watchlist/{entry_id}", headers=bob).status_code == 404
    assert client.post("/api/watchlist", json=movie, headers=bob).status_code == 201
    assert len(client.get("/api/watchlist", headers=alice).json()) == 2
    assert client.delete(f"/api/watchlist/{entry_id}", headers=alice).status_code == 204
    assert [entry["media_type"] for entry in client.get("/api/watchlist", headers=alice).json()] == ["tv"]
    assert len(client.get("/api/watchlist", headers=bob).json()) == 1


def test_adding_requires_subscription_but_existing_entries_remain_accessible(watchlist_client):
    client, (alice, _) = watchlist_client
    entry = client.post("/api/watchlist", json={"tmdb_id": 42, "media_type": "movie"}, headers=alice).json()
    with database.SessionLocal() as session:
        subscription = session.scalar(select(UserSubscription).where(UserSubscription.user_id == 1))
        subscription.auto_renew = False
        subscription.end_date = date.today() - timedelta(days=1)
        user = User(username="charlie", email="charlie@example.com", password="hash", email_confirmed=True)
        session.add(user)
        session.commit()
        charlie = {"Authorization": f"Bearer {create_access_token(user.id, KEY)}"}

    response = client.post("/api/watchlist", json={"tmdb_id": 43, "media_type": "tv"}, headers=alice)
    assert response.status_code == 403
    assert response.json()["detail"] == "An active subscription is required"
    assert client.post("/api/watchlist", json={"tmdb_id": 43, "media_type": "tv"}, headers=charlie).status_code == 403
    assert [item["id"] for item in client.get("/api/watchlist", headers=alice).json()] == [entry["id"]]
    assert client.delete(f"/api/watchlist/{entry['id']}", headers=alice).status_code == 204


@pytest.mark.parametrize("data", [
    {"tmdb_id": 0, "media_type": "movie"},
    {"tmdb_id": True, "media_type": "movie"},
    {"tmdb_id": 1, "media_type": "person"},
])
def test_watchlist_rejects_invalid_content(watchlist_client, data):
    client, (alice, _) = watchlist_client
    assert client.post("/api/watchlist", json=data, headers=alice).status_code == 422
