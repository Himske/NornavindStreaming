from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=255)
    email: EmailStr = Field(max_length=255)
    password: SecretStr = Field(min_length=1)
    phone_number: str | None = Field(default=None, max_length=255)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr
    email_confirmed: bool
    phone_number: str | None
    phone_number_confirmed: bool
    created_at: datetime
    updated_at: datetime


class CurrentUserResponse(UserResponse):
    is_admin: bool


class DevelopmentRegistrationResponse(BaseModel):
    user: UserResponse
    confirmation_token: str = Field(min_length=1, repr=False)


class EmailConfirmationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: int = Field(gt=0)
    token: SecretStr = Field(min_length=1, max_length=512)


class UserLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=255)
    password: SecretStr = Field(min_length=1)


class LoginResponse(BaseModel):
    access_token: str = Field(repr=False)
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
