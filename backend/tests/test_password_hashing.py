import pytest
from argon2.exceptions import InvalidHashError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.database.base import Base
from app.models.user import User
from app.schemas.user import UserCreate


def test_hash_and_verify_passwords():
    password = "long password " * 10 + "\u00e5"
    first_hash = hash_password(password)
    second_hash = hash_password(password)

    assert first_hash.startswith("$argon2id$")
    assert first_hash != second_hash
    assert password not in first_hash
    assert verify_password(password, first_hash)
    assert not verify_password(password + "wrong", first_hash)


def test_invalid_hash_is_not_treated_as_password_mismatch():
    with pytest.raises(InvalidHashError):
        verify_password("password", "not-an-argon2-hash")


def test_hash_can_be_stored_and_verified_for_user():
    request = UserCreate(username="alice", email="alice@example.com", password="example-password")
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        user = User(
            username=request.username,
            email=request.email,
            password=hash_password(request.password.get_secret_value()),
        )
        session.add(user)
        session.commit()
        user_id = user.id

    with Session(engine) as session:
        user = session.get(User, user_id)
        assert user is not None
        assert user.password != request.password.get_secret_value()
        assert verify_password(request.password.get_secret_value(), user.password)
    engine.dispose()
