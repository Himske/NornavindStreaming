from typing import Annotated

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_session
from app.models.user import User
from app.services.subscription import get_current_subscription


def require_subscription(
    user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> User:
    if get_current_subscription(session, user.id) is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="An active subscription is required")
    return user
