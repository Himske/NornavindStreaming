import os

import httpx


class TMDBService:
    async def _get(self, path: str, *, params: dict[str, str] | None = None) -> dict[str, object]:
        token = os.getenv("TMDB_READ_ACCESS_TOKEN")
        if not token or not token.strip():
            raise RuntimeError("TMDB_READ_ACCESS_TOKEN must be set")

        async with httpx.AsyncClient(
            base_url="https://api.themoviedb.org/3/",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            timeout=10.0,
        ) as client:
            response = await client.get(path, params=params)
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise TypeError("TMDB response must be a JSON object")
            return data

    async def get_trending_movies(self) -> dict[str, object]:
        return await self._get("trending/movie/day")

    async def get_popular_movies(self) -> dict[str, object]:
        return await self._get("movie/popular")

    async def get_popular_tv(self) -> dict[str, object]:
        return await self._get("tv/popular")

    async def get_movie_details(self, movie_id: int) -> dict[str, object]:
        if isinstance(movie_id, bool) or not isinstance(movie_id, int) or movie_id < 1:
            raise ValueError("movie_id must be a positive integer")
        return await self._get(f"movie/{movie_id}")

    async def search_content(self, query: str) -> dict[str, object]:
        if not query.strip():
            raise ValueError("query must not be blank")
        return await self._get("search/multi", params={"query": query})
