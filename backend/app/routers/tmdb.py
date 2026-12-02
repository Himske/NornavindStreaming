import logging
from collections.abc import Awaitable
from json import JSONDecodeError
from typing import Annotated

import httpx
from fastapi import HTTPException, Path, Query, status

from app.services.tmdb import InvalidTMDBResponseError, TMDBConfigurationError

logger = logging.getLogger(__name__)

Page = Annotated[int, Query(ge=1, le=500)]
ContentId = Annotated[int, Path(ge=1)]


async def tmdb_request(request: Awaitable[dict[str, object]], *, not_found: bool = False) -> dict[str, object]:
    try:
        return await request
    except httpx.HTTPStatusError as exc:
        if not_found and exc.response.status_code == 404:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found") from exc
        logger.warning("TMDB returned HTTP %s", exc.response.status_code)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="TMDB request failed") from exc
    except httpx.TimeoutException as exc:
        logger.warning("TMDB request timed out")
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="TMDB request timed out") from exc
    except (httpx.RequestError, JSONDecodeError, UnicodeDecodeError, InvalidTMDBResponseError) as exc:
        logger.warning("TMDB request failed or returned an invalid response: %s", type(exc).__name__)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="TMDB request failed") from exc
    except TMDBConfigurationError as exc:
        logger.error("TMDB read access token is not configured")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="TMDB is not configured") from exc
