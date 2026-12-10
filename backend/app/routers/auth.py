from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_session
from app.models.user import User
from app.schemas.user import CurrentUserResponse, UserResponse
from app.services.admin import is_admin

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=CurrentUserResponse)
def get_me(
    response: Response, user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> CurrentUserResponse:
    response.headers["Cache-Control"] = "no-store"
    return CurrentUserResponse(**UserResponse.model_validate(user).model_dump(), is_admin=is_admin(session, user.id))


@router.get("/test", dependencies=[Depends(get_current_user)])
def authenticated_test(response: Response) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"message": "Authenticated"}
