from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import inspect
from sqlalchemy.orm import sessionmaker

from app.database import session as database
from app.main import app
from app.models.user import User


def test_startup_uses_migrated_database_and_sessions_persist_users(tmp_path: Path, monkeypatch, upgrade_database):
    database_path = tmp_path / "test.db"
    engine = database.create_sqlite_engine(database_path)
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))

    try:
        with TestClient(app) as client:
            assert client.get("/").json() == {"message": "Hello from FastAPI!"}
            assert database_path.exists()
            assert {
                "users", "roles", "user_roles", "watchlist", "watch_history",
                "subscription_plans", "user_subscriptions", "subscription_history", "email_confirmation_tokens",
            } <= set(
                inspect(engine).get_table_names()
            )

            sessions = database.get_session()
            session = next(sessions)
            session.add(User(username="alice", email="alice@example.com", password="hashed-password"))
            session.commit()
            session.add(User(username="uncommitted", email="pending@example.com", password="hashed-password"))
            session.flush()
            sessions.close()

        with TestClient(app):
            sessions = database.get_session()
            session = next(sessions)
            assert session.query(User).filter_by(username="alice").one().email == "alice@example.com"
            assert session.query(User).filter_by(username="uncommitted").first() is None
            sessions.close()
    finally:
        engine.dispose()
