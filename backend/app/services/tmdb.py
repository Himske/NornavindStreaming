import os

import httpx


class TMDBConfigurationError(RuntimeError):
    pass


class InvalidTMDBResponseError(TypeError):
    pass


def _validate_id(value: int, name: str) -> None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValueError(f"{name} must be a positive integer")


def _page_params(page: int) -> dict[str, str]:
    if isinstance(page, bool) or not isinstance(page, int) or not 1 <= page <= 500:
        raise ValueError("page must be an integer between 1 and 500")
    return {"page": str(page)}


DEFAULT_LANGUAGE = "en-US"


class TMDBService:
    async def _get(self, path: str, *, params: dict[str, str] | None = None) -> dict[str, object]:
        token = os.getenv("TMDB_READ_ACCESS_TOKEN")
        if not token or not token.strip():
            raise TMDBConfigurationError("TMDB_READ_ACCESS_TOKEN must be set")

        async with httpx.AsyncClient(
            base_url="https://api.themoviedb.org/3/",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            timeout=10.0,
        ) as client:
            response = await client.get(path, params={"language": DEFAULT_LANGUAGE, **(params or {})})
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise InvalidTMDBResponseError("TMDB response must be a JSON object")
            return data

    async def get_trending_movies(self, page: int = 1) -> dict[str, object]:
        return await self._get("trending/movie/day", params=_page_params(page))

    async def get_popular_movies(self, page: int = 1) -> dict[str, object]:
        return await self._get("movie/popular", params=_page_params(page))

    async def get_top_rated_movies(self, page: int = 1) -> dict[str, object]:
        return await self._get("movie/top_rated", params=_page_params(page))

    async def get_popular_tv(self, page: int = 1) -> dict[str, object]:
        return await self._get("tv/popular", params=_page_params(page))

    async def get_movie_details(self, movie_id: int) -> dict[str, object]:
        _validate_id(movie_id, "movie_id")
        return await self._get(f"movie/{movie_id}")

    async def get_movie_cast(self, movie_id: int) -> dict[str, object]:
        _validate_id(movie_id, "movie_id")
        return await self._get(f"movie/{movie_id}/credits")

    async def get_tv_details(self, tv_id: int) -> dict[str, object]:
        _validate_id(tv_id, "tv_id")
        return await self._get(f"tv/{tv_id}")

    async def get_tv_cast(self, tv_id: int) -> dict[str, object]:
        _validate_id(tv_id, "tv_id")
        return await self._get(f"tv/{tv_id}/credits")

    async def get_videos(self, media_type: str, content_id: int) -> dict[str, object]:
        if media_type not in ("movie", "tv"):
            raise ValueError("media_type must be movie or tv")
        _validate_id(content_id, "content_id")
        return await self._get(f"{media_type}/{content_id}/videos")

    async def get_tv_season(self, tv_id: int, season_number: int) -> dict[str, object]:
        _validate_id(tv_id, "tv_id")
        if isinstance(season_number, bool) or not isinstance(season_number, int) or season_number < 0:
            raise ValueError("season_number must be a non-negative integer")
        return await self._get(f"tv/{tv_id}/season/{season_number}")

    async def get_person_details(self, person_id: int) -> dict[str, object]:
        _validate_id(person_id, "person_id")
        return await self._get(f"person/{person_id}")

    async def get_person_credits(self, person_id: int) -> dict[str, object]:
        _validate_id(person_id, "person_id")
        return await self._get(f"person/{person_id}/combined_credits")

    async def search_content(self, query: str, page: int = 1) -> dict[str, object]:
        if not query.strip():
            raise ValueError("query must not be blank")
        return await self._get("search/multi", params={**_page_params(page), "query": query})
