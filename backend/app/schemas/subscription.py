from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class PlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    price: int
    quality: str
    duration_days: int


class SubscriptionCreate(BaseModel):
    """Simulated checkout request. Card details are rejected by `extra="forbid"`."""

    model_config = ConfigDict(extra="forbid")

    plan_id: Annotated[int, Field(strict=True, gt=0)]
    simulated_payment: Literal[True]


class PlanChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_id: Annotated[int, Field(strict=True, gt=0)]


class PaymentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    reference: str
    amount: int
    currency: str
    is_simulated: bool
    status: str
    created_at: datetime


class SubscriptionResponse(BaseModel):
    id: int
    plan: PlanResponse
    start_date: date
    end_date: date
    status: Literal["active"]
    auto_renew: bool
    next_plan: PlanResponse | None


class CheckoutResponse(SubscriptionResponse):
    payment: PaymentResponse
