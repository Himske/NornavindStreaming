from fastapi import APIRouter

from app.routers.tmdb import ContentId, tmdb_request
from app.services.tmdb import TMDBService

router = APIRouter(prefix="/people", tags=["people"])
service = TMDBService()


@router.get("/{person_id}")
async def person_details(person_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_person_details(person_id), not_found=True)


@router.get("/{person_id}/credits")
async def person_credits(person_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_person_credits(person_id), not_found=True)
