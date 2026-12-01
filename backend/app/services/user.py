import hashlib
import secrets
import sqlite3
from datetime import timedelta

from sqlalchemy import delete, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.email_confirmation import EmailConfirmationToken
from app.models.user import User, utc_now
from app.schemas.user import EmailConfirmationRequest, UserCreate


class UserAlreadyExistsError(Exception):
    pass


class InvalidEmailConfirmationError(Exception):
    pass


def create_user(session: Session, request: UserCreate, *, issue_confirmation: bool = False) -> tuple[User, str | None]:
    user = User(
        username=request.username,
        email=request.email,
        password=hash_password(request.password.get_secret_value()),
        phone_number=request.phone_number,
    )
    session.add(user)
    token = None
    if issue_confirmation:
        token = secrets.token_urlsafe(32)
        session.add(EmailConfirmationToken(
            user=user,
            email=user.email,
            token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
            expires_at=utc_now() + timedelta(minutes=30),
        ))
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if (
            isinstance(exc.orig, sqlite3.IntegrityError)
            and exc.orig.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE
            and str(exc.orig) in {
                "UNIQUE constraint failed: users.username",
                "UNIQUE constraint failed: users.email",
            }
        ):
            raise UserAlreadyExistsError("Username or email is already in use") from exc
        raise
    session.refresh(user)
    return user, token


def confirm_email(session: Session, request: EmailConfirmationRequest) -> None:
    token_hash = hashlib.sha256(request.token.get_secret_value().encode("utf-8")).hexdigest()
    with session.begin():
        consumed = session.execute(
            delete(EmailConfirmationToken)
            .where(
                EmailConfirmationToken.user_id == request.user_id,
                EmailConfirmationToken.token_hash == token_hash,
                EmailConfirmationToken.expires_at > utc_now(),
            )
            .returning(EmailConfirmationToken.user_id, EmailConfirmationToken.email)
        ).one_or_none()
        if consumed is None:
            raise InvalidEmailConfirmationError("Invalid or expired confirmation token")

        updated_user_id = session.scalar(
            update(User)
            .where(User.id == consumed.user_id, User.email == consumed.email, User.email_confirmed.is_(False))
            .values(email_confirmed=True)
            .returning(User.id)
        )
        if updated_user_id is None:
            raise InvalidEmailConfirmationError("Invalid or expired confirmation token")
