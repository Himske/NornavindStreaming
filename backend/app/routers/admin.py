from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_session
from app.models.user import User
from app.schemas.admin import AdminUserResponse, PlanUpdate
from app.schemas.subscription import PlanResponse
from app.services.admin import count_users, grant_admin, is_admin, list_users, update_plan

router = APIRouter(prefix="/admin", tags=["admin"])


def require_admin(
    user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> User:
    if not is_admin(session, user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user


@router.get("/users", response_model=list[AdminUserResponse], dependencies=[Depends(require_admin)])
def get_users(
    response: Response, session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[AdminUserResponse]:
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Total-Count"] = str(count_users(session))
    return [
        AdminUserResponse(id=user.id, username=user.username, email=user.email,
                          email_confirmed=user.email_confirmed, is_admin=admin)
        for user, admin in list_users(session, offset, limit)
    ]


@router.put("/users/{user_id}/admin", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def add_admin(
    user_id: Annotated[int, Path(ge=1, le=9223372036854775807)], session: Annotated[Session, Depends(get_session)],
) -> Response:
    try:
        grant_admin(session, user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@router.put("/plans/{plan_id}", response_model=PlanResponse, dependencies=[Depends(require_admin)])
def edit_plan(
    plan_id: Annotated[int, Path(ge=1, le=9223372036854775807)], data: PlanUpdate, response: Response,
    session: Annotated[Session, Depends(get_session)],
) -> PlanResponse:
    try:
        plan = update_plan(session, plan_id, data)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    response.headers["Cache-Control"] = "no-store"
    return PlanResponse.model_validate(plan)
