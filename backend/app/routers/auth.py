from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.core.security import get_current_user
from app.models.user import User
from app.schemas.user import UserResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=UserResponse)
def get_me(response: Response, user: Annotated[User, Depends(get_current_user)]) -> User:
    response.headers["Cache-Control"] = "no-store"
    return user


@router.get("/test", dependencies=[Depends(get_current_user)])
def authenticated_test(response: Response) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"message": "Authenticated"}
