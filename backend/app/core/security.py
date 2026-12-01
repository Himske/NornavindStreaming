from datetime import timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import jwt_signing_key
from app.database.session import get_session
from app.models.user import User, utc_now

_password_hasher = PasswordHasher()
_bearer = HTTPBearer(auto_error=False)
ACCESS_TOKEN_SECONDS = 1800


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def create_access_token(user_id: int, key: str) -> str:
    now = utc_now()
    return jwt.encode(
        {"sub": str(user_id), "iat": now, "exp": now + timedelta(seconds=ACCESS_TOKEN_SECONDS)},
        key,
        algorithm="HS256",
    )


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    session: Annotated[Session, Depends(get_session)],
) -> User:
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired access token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise invalid
    try:
        payload = jwt.decode(
            credentials.credentials, jwt_signing_key(), algorithms=["HS256"],
            options={"require": ["sub", "iat", "exp"]},
        )
    except jwt.InvalidTokenError as exc:
        raise invalid from exc
    subject = payload["sub"]
    if not isinstance(subject, str) or not subject.isascii() or not subject.isdecimal() or len(subject) > 19:
        raise invalid
    user_id = int(subject)
    if user_id < 1 or user_id > 9223372036854775807:
        raise invalid
    user = session.scalar(
        select(User).where(
            User.id == user_id,
            User.email_confirmed.is_(True),
            or_(User.lockout_enabled.is_(False), User.lockout_end.is_(None), User.lockout_end <= utc_now()),
        )
    )
    if user is None:
        raise invalid
    return user
