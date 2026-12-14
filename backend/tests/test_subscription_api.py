import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from threading import Event
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app import main as main_module
from app.core.security import create_access_token
from app.database import session as database
from app.main import app
from app.models.subscription import PaymentTransaction, SubscriptionHistory, SubscriptionPlan, UserSubscription
from app.models.user import User
from app.services.subscription import renew_due_subscriptions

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


def change_plan(client, headers, plan_id):
    return client.put("/api/subscription/plan", json={"plan_id": plan_id}, headers=headers)


def test_renewal_worker_runs_at_startup_and_waits_six_hours(monkeypatch):
    stop = asyncio.Event()
    process = Mock()
    timeouts = []

    async def wait_for_stop(awaitable, timeout):
        timeouts.append(timeout)
        if len(timeouts) == 1:
            awaitable.close()
            raise TimeoutError
        stop.set()
        await awaitable

    monkeypatch.setattr(main_module, "_process_renewals", process)
    monkeypatch.setattr(main_module.asyncio, "wait_for", wait_for_stop)
    asyncio.run(main_module._renewal_worker(stop))

    assert process.call_count == 2
    assert timeouts == [21600, 21600]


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


def test_scheduled_plan_change_takes_effect_only_at_renewal(subscription_client):
    client, (alice, _), engine = subscription_client
    plans = {p["name"]: p["id"] for p in client.get("/api/plans").json()}
    initial = checkout(client, alice, plans["Bronze"]).json()
    scheduled = change_plan(client, alice, plans["Gold"])
    assert scheduled.status_code == 200
    assert scheduled.json()["plan"]["name"] == "Bronze"
    assert scheduled.json()["end_date"] == initial["end_date"]
    assert scheduled.json()["next_plan"]["name"] == "Gold"
    assert checkout(client, alice, plans["Silver"]).status_code == 409
    assert client.get("/api/subscription", headers=alice).json()["next_plan"]["name"] == "Gold"

    with Session(engine) as session:
        assert len(list(session.scalars(select(PaymentTransaction)))) == 1
        assert not list(session.scalars(select(SubscriptionHistory)))
        subscription = session.get(UserSubscription, initial["id"])
        subscription.end_date = date.today()
        session.commit()
    assert client.get("/api/subscription", headers=alice).json()["plan"]["name"] == "Bronze"
    with Session(engine) as session:
        subscription = session.get(UserSubscription, initial["id"])
        subscription.end_date = date.today() - timedelta(days=1)
        session.commit()
    renewed = client.get("/api/subscription", headers=alice).json()
    assert renewed["plan"]["name"] == "Gold"
    assert renewed["next_plan"] is None
    assert renewed["start_date"] == date.today().isoformat()
    with Session(engine) as session:
        payments = list(session.scalars(select(PaymentTransaction).order_by(PaymentTransaction.id)))
        assert [(p.plan_id, p.amount) for p in payments] == [(plans["Bronze"], 79), (plans["Gold"], 159)]
        assert [h.plan_name for h in session.scalars(select(SubscriptionHistory))] == ["Bronze"]


def test_scheduling_on_cancelled_subscription_resumes_renewal_and_cancellation_clears_change(subscription_client):
    client, (alice, _), _ = subscription_client
    checkout(client, alice, 1)
    assert client.delete("/api/subscription", headers=alice).status_code == 204
    resumed = change_plan(client, alice, 2).json()
    assert resumed["plan"]["name"] == "Bronze"
    assert resumed["next_plan"]["name"] == "Silver"
    assert resumed["auto_renew"] is True
    replaced = change_plan(client, alice, 3).json()
    assert replaced["next_plan"]["name"] == "Gold"
    kept = change_plan(client, alice, 1).json()
    assert kept["next_plan"] is None
    assert kept["auto_renew"] is True
    change_plan(client, alice, 2)
    assert client.delete("/api/subscription", headers=alice).status_code == 204
    cancelled = client.get("/api/subscription", headers=alice).json()
    assert cancelled["auto_renew"] is False
    assert cancelled["next_plan"] is None
    assert client.delete("/api/subscription", headers=alice).status_code == 404


def test_plan_change_requires_authentication_and_valid_current_subscription(subscription_client):
    client, (alice, bob), _ = subscription_client
    assert client.put("/api/subscription/plan", json={"plan_id": 1}).status_code == 401
    assert change_plan(client, alice, 1).status_code == 409
    checkout(client, alice, 1)
    assert change_plan(client, alice, 999).status_code == 404
    assert change_plan(client, bob, 2).status_code == 409
    assert client.get("/api/subscription", headers=alice).json()["next_plan"] is None


def test_renewals_catch_up_once_and_skip_cancelled_subscriptions(subscription_client):
    client, (alice, bob), engine = subscription_client
    checkout(client, alice, 1)
    checkout(client, bob, 1)
    assert client.delete("/api/subscription", headers=bob).status_code == 204
    old_end = date.today() - timedelta(days=61)
    with Session(engine) as session:
        for subscription in session.scalars(select(UserSubscription)):
            subscription.end_date = old_end
        session.commit()
        renew_due_subscriptions(session)
        renew_due_subscriptions(session)
        subscriptions = list(session.scalars(select(UserSubscription).order_by(UserSubscription.user_id)))
        assert subscriptions[0].end_date == old_end + timedelta(days=90)
        assert subscriptions[1].end_date == old_end
        payments = list(session.scalars(select(PaymentTransaction)))
        assert len(payments) == 5
        assert all(payment.is_simulated for payment in payments)
    assert client.get("/api/subscription", headers=alice).json()["auto_renew"] is True
    assert client.get("/api/subscription", headers=bob).json() is None


def test_scheduled_plan_applies_during_missed_renewals(subscription_client):
    client, (alice, _), engine = subscription_client
    checkout(client, alice, 1)
    change_plan(client, alice, 2)
    old_end = date.today() - timedelta(days=15)
    with Session(engine) as session:
        session.get(SubscriptionPlan, 2).duration_days = 7
        session.scalars(select(UserSubscription)).one().end_date = old_end
        session.commit()
        renew_due_subscriptions(session)
        subscription = session.scalars(select(UserSubscription)).one()
        assert subscription.plan_id == 2
        assert subscription.end_date == old_end + timedelta(days=21)
        payments = list(session.scalars(select(PaymentTransaction).order_by(PaymentTransaction.id)))
        assert [(p.plan_id, p.amount) for p in payments] == [(1, 79), (2, 119), (2, 119), (2, 119)]
        assert [h.plan_name for h in session.scalars(select(SubscriptionHistory))] == ["Bronze"]


def test_concurrent_renewals_do_not_duplicate_payments(subscription_client):
    client, (alice, _), engine = subscription_client
    checkout(client, alice, 1)
    change_plan(client, alice, 2)
    with Session(engine) as session:
        session.scalars(select(UserSubscription)).one().end_date = date.today() - timedelta(days=1)
        session.commit()

    def renew():
        with Session(engine) as session:
            renew_due_subscriptions(session)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: renew(), range(4)))
    with Session(engine) as session:
        payments = list(session.scalars(select(PaymentTransaction).order_by(PaymentTransaction.id)))
        assert [(payment.plan_id, payment.amount) for payment in payments] == [(1, 79), (2, 119)]
        subscription = session.scalars(select(UserSubscription)).one()
        assert subscription.end_date == date.today() + timedelta(days=29)
        assert subscription.plan_id == 2
        assert subscription.next_plan_id is None
        assert [h.plan_name for h in session.scalars(select(SubscriptionHistory))] == ["Bronze"]


def test_server_startup_processes_overdue_renewals(tmp_path: Path, monkeypatch, upgrade_database):
    engine = database.create_sqlite_engine(tmp_path / "renewal-startup.db")
    upgrade_database(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=engine))
    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hash", email_confirmed=True)
        session.add(UserSubscription(user=user, plan_id=1, start_date=date.today() - timedelta(days=31),
                                     end_date=date.today() - timedelta(days=1), is_active=True))
        session.commit()

    finished = Event()
    process = main_module._process_renewals

    def signal_after_processing():
        try:
            process()
        finally:
            finished.set()

    monkeypatch.setattr(main_module, "_process_renewals", signal_after_processing)
    try:
        with TestClient(app):
            assert finished.wait(5)
        with Session(engine) as session:
            assert session.scalars(select(UserSubscription)).one().end_date == date.today() + timedelta(days=29)
            assert len(list(session.scalars(select(PaymentTransaction)))) == 1
    finally:
        engine.dispose()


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
