from datetime import date, timedelta
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.subscription import PaymentTransaction, SubscriptionHistory, SubscriptionPlan, UserSubscription


def archive_subscription(session: Session, subscription_id: int) -> SubscriptionHistory:
    subscription = session.get(UserSubscription, subscription_id)
    if subscription is None:
        raise LookupError(f"Subscription {subscription_id} not found")

    history = SubscriptionHistory(
        user_id=subscription.user_id,
        subscription_id=subscription.id,
        plan_id=subscription.plan_id,
        plan_name=subscription.plan.name,
        plan_price=subscription.plan.price,
        plan_duration_days=subscription.plan.duration_days,
        start_date=subscription.start_date,
        end_date=subscription.end_date,
    )
    session.add(history)
    return history


def list_plans(session: Session) -> list[SubscriptionPlan]:
    return list(session.scalars(select(SubscriptionPlan).order_by(SubscriptionPlan.price, SubscriptionPlan.id)))


def get_active_subscription(session: Session, user_id: int) -> UserSubscription | None:
    return session.scalar(
        select(UserSubscription)
        .where(UserSubscription.user_id == user_id, UserSubscription.is_active.is_(True))
        .order_by(UserSubscription.id.desc())
    )


def _is_current(subscription: UserSubscription) -> bool:
    return subscription.is_active and subscription.end_date >= date.today()


def get_current_subscription(session: Session, user_id: int) -> UserSubscription | None:
    subscription = get_active_subscription(session, user_id)
    return subscription if subscription is not None and _is_current(subscription) else None


def _end_subscription(session: Session, subscription: UserSubscription) -> None:
    archive_subscription(session, subscription.id)
    subscription.is_active = False


def subscribe(session: Session, user_id: int, plan_id: int) -> tuple[UserSubscription, PaymentTransaction]:
    """Record a simulated payment and activate the plan, replacing any existing subscription."""
    plan = session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise LookupError(f"Plan {plan_id} not found")

    existing = get_active_subscription(session, user_id)
    if existing is not None:
        _end_subscription(session, existing)

    start = date.today()
    subscription = UserSubscription(
        user_id=user_id, plan_id=plan.id, start_date=start, end_date=start + timedelta(days=plan.duration_days),
        is_active=True,
    )
    session.add(subscription)
    session.flush()
    payment = PaymentTransaction(
        reference=str(uuid4()), user_id=user_id, subscription_id=subscription.id, plan_id=plan.id,
        amount=plan.price, currency="SEK", is_simulated=True, status="simulated_success",
    )
    session.add(payment)
    session.commit()
    session.refresh(subscription)
    session.refresh(payment)
    return subscription, payment


def cancel_subscription(session: Session, user_id: int) -> bool:
    subscription = get_current_subscription(session, user_id)
    if subscription is None:
        return False
    _end_subscription(session, subscription)
    session.commit()
    return True