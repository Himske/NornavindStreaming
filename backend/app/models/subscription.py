from datetime import date, datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.user import User, utc_now


class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    price: Mapped[int]
    quality: Mapped[str] = mapped_column(String(10), default="720p", server_default="720p")
    duration_days: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class UserSubscription(Base):
    __tablename__ = "user_subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("subscription_plans.id"), index=True)
    next_plan_id: Mapped[int | None] = mapped_column(ForeignKey("subscription_plans.id"))
    start_date: Mapped[date]
    end_date: Mapped[date]
    is_active: Mapped[bool]
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    user: Mapped[User] = relationship()
    plan: Mapped[SubscriptionPlan] = relationship(foreign_keys=[plan_id])
    next_plan: Mapped[SubscriptionPlan | None] = relationship(foreign_keys=[next_plan_id])


class SubscriptionHistory(Base):
    __tablename__ = "subscription_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    subscription_id: Mapped[int]
    plan_id: Mapped[int]
    plan_name: Mapped[str] = mapped_column(String(255))
    plan_price: Mapped[int]
    plan_duration_days: Mapped[int]
    start_date: Mapped[date]
    end_date: Mapped[date]
    archived_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    user: Mapped[User] = relationship()


class PaymentTransaction(Base):
    """Record of a simulated test payment. No real payment data is ever stored."""

    __tablename__ = "payment_transactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(36), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    subscription_id: Mapped[int] = mapped_column(ForeignKey("user_subscriptions.id"), index=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("subscription_plans.id"))
    amount: Mapped[int]
    currency: Mapped[str] = mapped_column(String(3), default="SEK")
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(20), default="simulated_success")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)