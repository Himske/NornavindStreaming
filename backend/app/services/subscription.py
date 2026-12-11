from datetime import date, timedelta
from uuid import uuid4

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.subscription import PaymentTransaction, SubscriptionHistory, SubscriptionPlan, UserSubscription


class SubscriptionConflict(Exception):
    pass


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
    renew_due_subscriptions(session, user_id=user_id)
    subscription = get_active_subscription(session, user_id)
    return subscription if subscription is not None and _is_current(subscription) else None


def renew_due_subscriptions(session: Session, user_id: int | None = None) -> None:
    """Catch up simulated renewals, committing each subscription atomically."""
    today = date.today()
    query = (
        select(UserSubscription.id, UserSubscription.user_id, UserSubscription.plan_id,
               UserSubscription.next_plan_id, UserSubscription.end_date)
        .join(SubscriptionPlan, UserSubscription.plan_id == SubscriptionPlan.id)
        .where(UserSubscription.is_active.is_(True), UserSubscription.auto_renew.is_(True),
               UserSubscription.end_date < today)
    )
    if user_id is not None:
        query = query.where(UserSubscription.user_id == user_id)
    for subscription_id, owner_id, plan_id, next_plan_id, old_end in session.execute(query).all():
        subscription = session.get(UserSubscription, subscription_id)
        target_plan = session.get(SubscriptionPlan, next_plan_id or plan_id)
        if subscription is None or target_plan is None:
            raise RuntimeError(f"Subscription {subscription_id} or its renewal plan is missing")
        duration, price = target_plan.duration_days, target_plan.price
        if duration <= 0:
            raise ValueError(f"Plan {target_plan.id} has an invalid duration")
        periods = ((today - old_end).days - 1) // duration + 1
        new_end = old_end + timedelta(days=periods * duration)
        values = {"end_date": new_end, "plan_id": target_plan.id, "next_plan_id": None}
        if next_plan_id is not None:
            values["start_date"] = old_end + timedelta(days=1)
        claimed = session.execute(
            update(UserSubscription)
            .where(UserSubscription.id == subscription_id, UserSubscription.is_active.is_(True),
                   UserSubscription.auto_renew.is_(True), UserSubscription.end_date == old_end,
                   UserSubscription.plan_id == plan_id, UserSubscription.next_plan_id == next_plan_id)
            .values(**values)
            .execution_options(synchronize_session=False)
        )
        if claimed.rowcount:
            if next_plan_id is not None:
                archive_subscription(session, subscription_id)
            session.add_all([
                PaymentTransaction(
                    reference=str(uuid4()), user_id=owner_id, subscription_id=subscription_id,
                    plan_id=target_plan.id, amount=price, currency="SEK", is_simulated=True, status="simulated_success",
                )
                for _ in range(periods)
            ])
        session.commit()
    session.expire_all()


def _end_subscription(session: Session, subscription: UserSubscription) -> None:
    archive_subscription(session, subscription.id)
    subscription.is_active = False


def subscribe(session: Session, user_id: int, plan_id: int) -> tuple[UserSubscription, PaymentTransaction]:
    """Record a simulated payment and activate a plan when there is no current subscription."""
    plan = session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise LookupError(f"Plan {plan_id} not found")

    if get_current_subscription(session, user_id) is not None:
        raise SubscriptionConflict("An active subscription already exists; schedule a plan change instead")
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


def schedule_plan_change(session: Session, user_id: int, plan_id: int) -> UserSubscription:
    if session.get(SubscriptionPlan, plan_id) is None:
        raise LookupError("Plan not found")
    subscription = get_current_subscription(session, user_id)
    if subscription is None:
        raise SubscriptionConflict("No active subscription; choose a plan at checkout")
    claimed = session.execute(
        update(UserSubscription)
        .where(
            UserSubscription.id == subscription.id, UserSubscription.is_active.is_(True),
            UserSubscription.end_date == subscription.end_date, UserSubscription.plan_id == subscription.plan_id,
            UserSubscription.next_plan_id == subscription.next_plan_id,
            UserSubscription.auto_renew == subscription.auto_renew,
        )
        .values(next_plan_id=None if plan_id == subscription.plan_id else plan_id, auto_renew=True)
        .execution_options(synchronize_session=False)
    )
    if not claimed.rowcount:
        session.rollback()
        raise SubscriptionConflict("Your subscription changed; refresh and try again")
    session.commit()
    session.refresh(subscription)
    return subscription


def cancel_subscription(session: Session, user_id: int) -> bool:
    subscription = get_current_subscription(session, user_id)
    if subscription is None or not subscription.auto_renew:
        return False
    result = session.execute(
        update(UserSubscription)
        .where(UserSubscription.id == subscription.id, UserSubscription.is_active.is_(True),
               UserSubscription.auto_renew.is_(True), UserSubscription.end_date >= date.today())
        .values(auto_renew=False, next_plan_id=None)
        .execution_options(synchronize_session=False)
    )
    session.commit()
    return bool(result.rowcount)