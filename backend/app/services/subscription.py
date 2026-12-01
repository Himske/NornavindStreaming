from sqlalchemy.orm import Session

from app.models.subscription import SubscriptionHistory, UserSubscription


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
