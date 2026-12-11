from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_session
from app.models.user import User
from app.schemas.subscription import (
    CheckoutResponse,
    PaymentResponse,
    PlanChange,
    PlanResponse,
    SubscriptionCreate,
    SubscriptionResponse,
)
from app.services.subscription import (
    SubscriptionConflict,
    cancel_subscription,
    get_current_subscription,
    list_plans,
    schedule_plan_change,
    subscribe,
)

router = APIRouter(tags=["subscription"])


def _subscription_response(subscription) -> SubscriptionResponse:
    return SubscriptionResponse(
        id=subscription.id, plan=PlanResponse.model_validate(subscription.plan),
        start_date=subscription.start_date, end_date=subscription.end_date, status="active",
        auto_renew=subscription.auto_renew,
        next_plan=PlanResponse.model_validate(subscription.next_plan) if subscription.next_plan else None,
    )


@router.get("/plans", response_model=list[PlanResponse])
def get_plans(session: Annotated[Session, Depends(get_session)]) -> list[PlanResponse]:
    return [PlanResponse.model_validate(plan) for plan in list_plans(session)]


@router.get("/subscription", response_model=SubscriptionResponse | None)
def get_subscription(
    response: Response, user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> SubscriptionResponse | None:
    response.headers["Cache-Control"] = "no-store"
    subscription = get_current_subscription(session, user.id)
    return None if subscription is None else _subscription_response(subscription)


@router.post("/subscription", response_model=CheckoutResponse, status_code=status.HTTP_201_CREATED)
def post_subscription(
    data: SubscriptionCreate, response: Response, user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> CheckoutResponse:
    """Simulated checkout: records a test transaction and activates the plan. No real payment is made."""
    try:
        subscription, payment = subscribe(session, user.id, data.plan_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found") from exc
    except SubscriptionConflict as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    response.headers["Cache-Control"] = "no-store"
    return CheckoutResponse(**_subscription_response(subscription).model_dump(), payment=PaymentResponse.model_validate(payment))


@router.put("/subscription/plan", response_model=SubscriptionResponse)
def change_plan(
    data: PlanChange, response: Response, user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> SubscriptionResponse:
    try:
        subscription = schedule_plan_change(session, user.id, data.plan_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SubscriptionConflict as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    response.headers["Cache-Control"] = "no-store"
    return _subscription_response(subscription)


@router.delete("/subscription", status_code=status.HTTP_204_NO_CONTENT)
def delete_subscription(
    user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> Response:
    if not cancel_subscription(session, user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active subscription")
    return Response(status_code=status.HTTP_204_NO_CONTENT, headers={"Cache-Control": "no-store"})
