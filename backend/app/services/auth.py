import secrets
from datetime import timedelta
from functools import lru_cache

from sqlalchemy import and_, case, or_, select, update
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User, utc_now
from app.schemas.user import UserLogin


class InvalidCredentialsError(Exception):
    pass


@lru_cache(maxsize=1)
def _dummy_password_hash() -> str:
    return hash_password(secrets.token_urlsafe(32))


def authenticate_user(session: Session, request: UserLogin) -> int:
    user = session.scalar(select(User).where(User.username == request.username))
    password = request.password.get_secret_value()
    if user is None:
        verify_password(password, _dummy_password_hash())
        raise InvalidCredentialsError

    user_id, password_hash = user.id, user.password
    valid_password = verify_password(password, password_hash)
    now = utc_now()
    unlocked = or_(User.lockout_enabled.is_(False), User.lockout_end.is_(None), User.lockout_end <= now)

    if not valid_password:
        failures = case(
            (and_(User.lockout_end.is_not(None), User.lockout_end <= now), 1),
            else_=User.access_failed_count + 1,
        )
        session.execute(
            update(User)
            .where(User.id == user_id, User.password == password_hash, unlocked)
            .execution_options(synchronize_session=False)
            .values(
                access_failed_count=failures,
                lockout_end=case(
                    (and_(User.lockout_enabled.is_(True), failures >= 5), now + timedelta(minutes=15)),
                    else_=None,
                ),
            )
        )
        session.commit()
        raise InvalidCredentialsError

    authenticated_id = session.scalar(
        update(User)
        .where(User.id == user_id, User.password == password_hash, User.email_confirmed.is_(True), unlocked)
        .execution_options(synchronize_session=False)
        .values(access_failed_count=0, lockout_end=None)
        .returning(User.id)
    )
    session.commit()
    if authenticated_id is None:
        raise InvalidCredentialsError
    return authenticated_id
