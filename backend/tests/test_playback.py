from datetime import date, timedelta
from pathlib import Path

import httpx
import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.core.security import create_access_token
from app.database import session as database
from app.main import app
from app.models.subscription import UserSubscription
from app.models.user import User

KEY = "test-key-" * 5


@pytest.fixture
def playback_client(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("AUTH_JWT_SECRET", KEY)
    monkeypatch.setenv("TMDB_READ_ACCESS_TOKEN", "test-token")
    engine = database.create_sqlite_engine(tmp_path / "playback.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    with Session(engine) as session:
        users = [
            User(username=name, email=f"{name}@example.com", password="hash", email_confirmed=True)
            for name in ("alice", "bob")
        ]
        session.add_all(users)
        session.flush()
        session.add(UserSubscription(
            user_id=users[0].id, plan_id=1, start_date=date.today(),
            end_date=date.today() + timedelta(days=1), is_active=True,
        ))
        session.commit()
        headers = [{"Authorization": f"Bearer {create_access_token(user.id, KEY)}"} for user in users]
    client_class = httpx.AsyncClient

    def install(handler):
        monkeypatch.setattr(
            "app.services.tmdb.httpx.AsyncClient",
            lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs),
        )

    with TestClient(app) as client:
        yield client, headers, engine, install
    engine.dispose()


def test_stream_requires_auth_and_current_subscription(playback_client):
    client, (alice, bob), engine, install = playback_client
    install(lambda request: pytest.fail("Unauthorized requests must not reach TMDB"))
    assert client.get("/api/stream/movie/42").status_code == 401
    assert client.get("/api/stream/movie/42", headers=bob).status_code == 403
    with Session(engine) as session:
        subscription = session.query(UserSubscription).one()
        subscription.end_date = date.today() - timedelta(days=1)
        subscription.auto_renew = False
        session.commit()
    assert client.get("/api/stream/movie/42", headers=alice).status_code == 403


def test_cancellation_keeps_playback_until_end_date(playback_client):
    client, (alice, _), engine, install = playback_client
    install(lambda request: httpx.Response(200, json={"results": []}))
    assert client.delete("/api/subscription", headers=alice).status_code == 204
    assert client.get("/api/stream/movie/42", headers=alice).status_code == 200
    with Session(engine) as session:
        session.query(UserSubscription).one().end_date = date.today() - timedelta(days=1)
        session.commit()
    assert client.get("/api/stream/movie/42", headers=alice).status_code == 403


@pytest.mark.parametrize("kind", ["movie", "tv"])
def test_trailer_and_sample_fallback(playback_client, kind):
    client, (alice, _), _, install = playback_client

    def trailer(request):
        assert request.url.path == f"/3/{kind}/42/videos"
        assert request.url.params["language"] == "en-US"
        return httpx.Response(200, json={"results": [
            {"site": "YouTube", "type": "Trailer", "key": "12345678901", "official": False},
            {"site": "YouTube", "type": "Trailer", "key": "abcdefghijk", "official": True},
            {"site": "YouTube", "type": "Trailer", "key": "../../evil", "official": True},
        ]})

    install(trailer)
    result = client.get(f"/api/stream/{kind}/42", headers=alice)
    assert result.status_code == 200
    assert result.json()["video_id"] == "abcdefghijk"
    assert result.json()["source_key"] == "youtube:abcdefghijk"
    install(lambda request: httpx.Response(200, json={"results": []}))
    result = client.get(f"/api/stream/{kind}/42", headers=alice)
    assert result.json()["kind"] == "sample"
    assert result.json()["sample_url"].endswith("/flower.mp4")
    install(lambda request: httpx.Response(200, json={}))
    assert client.get(f"/api/stream/{kind}/42", headers=alice).status_code == 502


def test_history_is_private_and_progress_is_updated(playback_client):
    client, (alice, bob), _, _ = playback_client
    data = {"tmdb_id": 42, "media_type": "tv", "source_key": "youtube:abcdefghijk",
            "position_seconds": 10, "duration_seconds": 100}
    assert client.get("/api/history").status_code == 401
    assert client.post("/api/history", json=data).status_code == 401
    assert client.post("/api/history", headers=bob, json=data).status_code == 403
    first = client.post("/api/history", headers=alice, json=data)
    assert first.status_code == 200
    data["position_seconds"] = 25
    second = client.post("/api/history", headers=alice, json=data)
    assert second.json()["id"] == first.json()["id"]
    assert client.get("/api/history", headers=alice).json()[0]["position_seconds"] == 25
    assert client.get("/api/history", headers=bob).json() == []
    data["position_seconds"] = 101
    assert client.post("/api/history", headers=alice, json=data).status_code == 422


def test_history_migration_preserves_legacy_rows(tmp_path: Path):
    engine = database.create_sqlite_engine(tmp_path / "legacy-history.db")
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "c7d2a95e1f30")
        connection.execute(text(
            "INSERT INTO users (username, email, password, email_confirmed, phone_number_confirmed, "
            "access_failed_count, lockout_enabled, created_at, updated_at) VALUES "
            "('alice', 'alice@example.com', 'hash', 1, 0, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        ))
        connection.execute(text(
            "INSERT INTO watch_history (user_id, movie_id, watched_at) VALUES (1, 42, CURRENT_TIMESTAMP)"
        ))
        command.upgrade(config, "head")
        assert connection.execute(text(
            "SELECT tmdb_id, media_type, source_key, position_seconds FROM watch_history"
        )).one() == (42, "movie", "legacy", 0)
    engine.dispose()
