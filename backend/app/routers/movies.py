from fastapi import APIRouter

from app.routers.tmdb import ContentId, Page, tmdb_request
from app.services.tmdb import TMDBService

router = APIRouter(prefix="/movies", tags=["movies"])
service = TMDBService()


@router.get("/trending")
async def trending_movies(page: Page = 1) -> dict[str, object]:
    return await tmdb_request(service.get_trending_movies(page))


@router.get("/popular")
async def popular_movies(page: Page = 1) -> dict[str, object]:
    return await tmdb_request(service.get_popular_movies(page))


@router.get("/top-rated")
async def top_rated_movies(page: Page = 1) -> dict[str, object]:
    return await tmdb_request(service.get_top_rated_movies(page))


@router.get("/{movie_id}")
async def movie_details(movie_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_movie_details(movie_id), not_found=True)


@router.get("/{movie_id}/cast")
async def movie_cast(movie_id: ContentId) -> dict[str, object]:
    return await tmdb_request(service.get_movie_cast(movie_id), not_found=True)
