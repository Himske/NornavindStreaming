import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database.base import Base
from app.models.user import User
from app.schemas.user import DevelopmentRegistrationResponse, EmailConfirmationRequest, UserCreate, UserResponse


def test_user_create_validates_input_and_masks_password():
    request = UserCreate(username="alice", email="alice@example.com", password="example-password")
    assert request.phone_number is None
    assert request.password.get_secret_value() == "example-password"
    assert "example-password" not in repr(request)
    assert "example-password" not in request.model_dump_json()

    for fields in (
        {"email": "not-an-email"},
        {"username": ""},
        {"password": ""},
        {"email_confirmed": True},
    ):
        data = {"username": "alice", "email": "alice@example.com", "password": "example-password"} | fields
        with pytest.raises(ValidationError):
            UserCreate.model_validate(data)


def test_user_response_and_development_confirmation_contract():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        user = User(username="alice", email="alice@example.com", password="hashed-password")
        session.add(user)
        session.commit()

        response = UserResponse.model_validate(user)
        assert response.model_dump().keys() == {
            "id", "username", "email", "email_confirmed", "phone_number",
            "phone_number_confirmed", "created_at", "updated_at",
        }
        assert response.email_confirmed is False
        assert "hashed-password" not in response.model_dump_json()

        registration = DevelopmentRegistrationResponse(user=response, confirmation_token="development-token")
        assert registration.model_dump()["confirmation_token"] == "development-token"
        assert "development-token" not in repr(registration)
        confirmation = EmailConfirmationRequest(user_id=user.id, token="development-token")
        assert confirmation.token.get_secret_value() == "development-token"
        assert "development-token" not in repr(confirmation)

    for fields in (
        {"user_id": 0, "token": "token"},
        {"user_id": 1, "token": ""},
        {"user_id": 1, "token": "token", "email_confirmed": True},
    ):
        with pytest.raises(ValidationError):
            EmailConfirmationRequest.model_validate(fields)
    engine.dispose()
