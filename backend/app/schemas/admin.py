from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class PlanUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
    price: Annotated[int, Field(strict=True, ge=0, le=1000000)]
    quality: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10)]
    duration_days: Annotated[int, Field(strict=True, ge=1, le=3650)]


class AdminUserResponse(BaseModel):
    id: int
    username: str
    email: str
    email_confirmed: bool
    is_admin: bool
