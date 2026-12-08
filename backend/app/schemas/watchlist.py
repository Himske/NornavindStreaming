from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class WatchlistCreate(BaseModel):
    tmdb_id: Annotated[int, Field(strict=True, gt=0, le=9223372036854775807)]
    media_type: Literal["movie", "tv"]


class WatchlistResponse(WatchlistCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    added_at: datetime
