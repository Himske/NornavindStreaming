from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import create_access_token
from app.database import session as database
from app.main import app
from app.models.subscription import PaymentTransaction, SubscriptionHistory
from app.models.user import User

KEY = "test-key-" * 5


@pytest.fixture
def subscription_client(tmp_path: Path, monkeypatch, upgrade_database):
    monkeypatch.setenv("AUTH_JWT_SECRET", KEY)
    engine = database.create_sqlite_engine(tmp_path / "subscription.db")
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
    with TestClient(app) as client:
        yield client, headers, engine
    engine.dispose()


def checkout(client, headers, plan_id):
    return client.post("/api/subscription", json={"plan_id": plan_id, "simulated_payment": True}, headers=headers)


def test_plans_are_seeded_and_public(subscription_client):
    client, _, _ = subscription_client
    response = client.get("/api/plans")
    assert response.status_code == 200
    assert [(p["name"], p["price"], p["quality"]) for p in response.json()] == [
        ("Bronze", 79, "720p"), ("Silver", 119, "1080p"), ("Gold", 159, "4K"),
    ]


@pytest.mark.parametrize("method", ["get", "post", "delete"])
def test_subscription_requires_authentication(subscription_client, method):
    client, _, _ = subscription_client
    assert getattr(client, method)("/api/subscription").status_code == 401


def test_checkout_activates_subscription_and_records_simulated_payment(subscription_client):
    client, (alice, bob), engine = subscription_client
    plans = {p["name"]: p["id"] for p in client.get("/api/plans").json()}
    assert client.get("/api/subscription", headers=alice).json() is None

    response = checkout(client, alice, plans["Silver"])
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "active"
    assert body["plan"]["name"] == "Silver"
    assert body["payment"]["is_simulated"] is True
    assert body["payment"]["amount"] == 119
    assert client.get("/api/subscription", headers=alice).json()["plan"]["name"] == "Silver"
    assert client.get("/api/subscription", headers=bob).json() is None

    with Session(engine) as session:
        payment = session.scalars(select(PaymentTransaction)).one()
        assert (payment.is_simulated, payment.reference) == (True, body["payment"]["reference"])


def test_changing_plan_archives_previous_and_cancel_ends_subscription(subscription_client):
    client, (alice, _), engine = subscription_client
    plans = {p["name"]: p["id"] for p in client.get("/api/plans").json()}
    checkout(client, alice, plans["Bronze"])
    checkout(client, alice, plans["Gold"])
    assert client.get("/api/subscription", headers=alice).json()["plan"]["name"] == "Gold"

    assert client.delete("/api/subscription", headers=alice).status_code == 204
    assert client.get("/api/subscription", headers=alice).json() is None
    assert client.delete("/api/subscription", headers=alice).status_code == 404

    with Session(engine) as session:
        assert [h.plan_name for h in session.scalars(select(SubscriptionHistory).order_by(SubscriptionHistory.id))] == [
            "Bronze", "Gold",
        ]


@pytest.mark.parametrize("payload,expected", [
    ({"plan_id": 999, "simulated_payment": True}, 404),
    ({"plan_id": 1}, 422),
    ({"plan_id": 1, "simulated_payment": False}, 422),
    ({"plan_id": 1, "simulated_payment": True, "card_number": "4242424242424242"}, 422),
])
def test_checkout_validation(subscription_client, payload, expected):
    client, (alice, _), _ = subscription_client
    assert client.post("/api/subscription", json=payload, headers=alice).status_code == expected
    assert client.get("/api/subscription", headers=alice).json() is None
