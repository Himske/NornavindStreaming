import subprocess
import sys
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.util import CommandError
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from alembic import command
from app.database import session as database
from app.database.base import Base
from app.models.user import User

BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_renewal_upgrade_enables_existing_subscriptions(tmp_path: Path):
    engine = database.create_sqlite_engine(tmp_path / "legacy-subscription.db")
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    try:
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "e4b7f95a21cd")
            connection.execute(text(
                "INSERT INTO users (username, email, password, email_confirmed, phone_number_confirmed, "
                "access_failed_count, lockout_enabled, created_at, updated_at) VALUES "
                "('alice', 'alice@example.com', 'hash', 1, 0, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))
            connection.execute(text(
                "INSERT INTO user_subscriptions (user_id, plan_id, start_date, end_date, is_active, "
                "created_at, updated_at) VALUES (1, 1, '2026-01-01', '2026-01-31', 1, "
                "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))
            command.upgrade(config, "head")
            assert connection.execute(text(
                "SELECT is_active, auto_renew, end_date, next_plan_id FROM user_subscriptions"
            )).one() == (1, 1, "2026-01-31", None)
    finally:
        engine.dispose()


def test_watchlist_upgrade_preserves_legacy_movie(tmp_path: Path):
    engine = database.create_sqlite_engine(tmp_path / "legacy-watchlist.db")
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    try:
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "8a728cc66caa")
            connection.execute(text(
                "INSERT INTO users (username, email, password, email_confirmed, phone_number_confirmed, "
                "access_failed_count, lockout_enabled, created_at, updated_at) VALUES "
                "('alice', 'alice@example.com', 'hash', 1, 0, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))
            connection.execute(text(
                "INSERT INTO watchlist (user_id, movie_id, added_at) VALUES (1, 42, CURRENT_TIMESTAMP)"
            ))
            command.upgrade(config, "head")
            assert connection.execute(text(
                "SELECT user_id, tmdb_id, media_type FROM watchlist"
            )).one() == (1, 42, "movie")
    finally:
        engine.dispose()


def test_fresh_migration_matches_models_and_can_downgrade(tmp_path: Path, upgrade_database):
    engine = database.create_sqlite_engine(tmp_path / "fresh.db")
    try:
        upgrade_database(engine)
        config = Config(str(BACKEND_DIR / "alembic.ini"))
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar_one() == 1
            command.check(config)
            assert connection.execute(text("SELECT COUNT(*) FROM alembic_version")).scalar_one() == 1
            command.downgrade(config, "base")
        assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    finally:
        engine.dispose()


def test_existing_schema_can_be_verified_and_stamped_without_losing_data(tmp_path: Path):
    engine = database.create_sqlite_engine(tmp_path / "legacy-copy.db")
    try:
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add(User(username="alice", email="alice@example.com", password="hash"))
            session.commit()
        config = Config(str(BACKEND_DIR / "alembic.ini"))
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            command.stamp(config, "head")
            command.check(config)
            command.upgrade(config, "head")
        with Session(engine) as session:
            assert session.query(User).filter_by(username="alice").one().email == "alice@example.com"
    finally:
        engine.dispose()


def test_schema_comparison_detects_a_missing_legacy_index(tmp_path: Path):
    engine = database.create_sqlite_engine(tmp_path / "legacy-copy.db")
    try:
        Base.metadata.create_all(engine)
        config = Config(str(BACKEND_DIR / "alembic.ini"))
        with engine.begin() as connection:
            connection.exec_driver_sql("DROP INDEX uq_users_email")
            config.attributes["connection"] = connection
            command.stamp(config, "head")
            with pytest.raises(CommandError, match="New upgrade operations detected"):
                command.check(config)
    finally:
        engine.dispose()


def test_startup_rejects_missing_and_outdated_databases(tmp_path: Path, monkeypatch, upgrade_database):
    path = tmp_path / "missing.db"
    engine = database.create_sqlite_engine(path)
    monkeypatch.setattr(database, "engine", engine)
    try:
        with pytest.raises(RuntimeError, match="Database does not exist"):
            database.verify_database_revision()
        assert not path.exists()
        upgrade_database(engine)
        database.verify_database_revision()
        with engine.begin() as connection:
            connection.execute(text("UPDATE alembic_version SET version_num = 'outdated'"))
        with pytest.raises(RuntimeError, match="required Alembic revision"):
            database.verify_database_revision()
    finally:
        engine.dispose()


def test_cli_can_upgrade_and_check_an_isolated_database_from_another_directory(tmp_path: Path):
    path = tmp_path / "cli.db"
    args = [
        sys.executable, "-m", "alembic", "-c", str(BACKEND_DIR / "alembic.ini"),
        "-x", f"db_path={path}",
    ]
    subprocess.run([*args, "upgrade", "head"], cwd=tmp_path, check=True, capture_output=True, text=True)
    subprocess.run([*args, "check"], cwd=tmp_path, check=True, capture_output=True, text=True)
    engine = database.create_sqlite_engine(path)
    try:
        assert "users" in inspect(engine).get_table_names()
    finally:
        engine.dispose()


def test_offline_migration_generates_sql_without_creating_a_database(tmp_path: Path):
    path = tmp_path / "offline.db"
    result = subprocess.run(
        [
            sys.executable, "-m", "alembic", "-c", str(BACKEND_DIR / "alembic.ini"),
            "-x", f"db_path={path}", "upgrade", "head", "--sql",
        ],
        cwd=tmp_path, check=True, capture_output=True, text=True,
    )
    assert "CREATE TABLE users" in result.stdout
    assert "CREATE UNIQUE INDEX uq_users_email" in result.stdout
    assert not path.exists()
