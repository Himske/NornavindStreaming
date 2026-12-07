from typing import Annotated

from fastapi import APIRouter, Path

from app.routers.tmdb import ContentId, Page, tmdb_request
from app.services.tmdb import TMDBService

router = APIRouter(prefix="/tv", tags=["tv"])
service = TMDBService()


@router.get("/popular")
async def popular_tv(page: Page = 1) -> dict[str, object]:
    return await tmdb_request(service.get_popular_tv(page))


@router.get("/{tv_id}")
async def tv_details(tv_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_tv_details(tv_id), not_found=True)


@router.get("/{tv_id}/cast")
async def tv_cast(tv_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_tv_cast(tv_id), not_found=True)


@router.get("/{tv_id}/seasons/{season_number}")
async def tv_season(tv_id: ContentId, season_number: Annotated[int, Path(ge=0)]) -> dict[str, object]:
    return await tmdb_request(service.get_tv_season(tv_id, season_number), not_found=True)
