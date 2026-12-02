from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.routers.tmdb import Page, tmdb_request
from app.services.tmdb import TMDBService

router = APIRouter(prefix="/content", tags=["content"])
service = TMDBService()


@router.get("/search")
async def search_content(q: Annotated[str, Query(min_length=1, max_length=200)], page: Page = 1) -> dict[str, object]:
    if not q.strip():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Search query must not be blank")
    return await tmdb_request(service.search_content(q, page))
