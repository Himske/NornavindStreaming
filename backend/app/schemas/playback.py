from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

MediaType = Literal["movie", "tv"]
ContentId = Annotated[int, Field(strict=True, gt=0, le=9223372036854775807)]
Seconds = Annotated[float, Field(ge=0, le=86400, allow_inf_nan=False)]


class HistoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tmdb_id: ContentId
    media_type: MediaType
    source_key: Annotated[str, Field(min_length=1, max_length=100, pattern=r"^[a-zA-Z0-9:_-]+$")]
    position_seconds: Seconds
    duration_seconds: Seconds

    @model_validator(mode="after")
    def valid_position(self) -> "HistoryCreate":
        if self.position_seconds > self.duration_seconds:
            raise ValueError("position cannot exceed duration")
        return self


class HistoryResponse(HistoryCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    watched_at: datetime


class StreamResponse(BaseModel):
    kind: Literal["youtube", "sample"]
    source_key: str
    video_id: str | None = None
    sample_url: str | None = None
