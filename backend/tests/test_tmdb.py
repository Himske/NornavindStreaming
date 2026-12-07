import asyncio

import httpx
import pytest

from app.services.tmdb import TMDBService


@pytest.mark.parametrize(
    ("method", "args", "path", "query"),
    [
        ("get_trending_movies", (), "/3/trending/movie/day", None),
        ("get_popular_movies", (), "/3/movie/popular", None),
        ("get_top_rated_movies", (), "/3/movie/top_rated", None),
        ("get_popular_tv", (), "/3/tv/popular", None),
        ("get_movie_details", (123,), "/3/movie/123", None),
        ("get_movie_cast", (123,), "/3/movie/123/credits", None),
        ("get_tv_details", (123,), "/3/tv/123", None),
        ("get_tv_cast", (123,), "/3/tv/123/credits", None),
        ("get_tv_season", (123, 2), "/3/tv/123/season/2", None),
        ("get_person_details", (123,), "/3/person/123", None),
        ("get_person_credits", (123,), "/3/person/123/combined_credits", None),
        ("search_content", ("space & stars",), "/3/search/multi", "space & stars"),
    ],
)
def test_tmdb_service_requests(monkeypatch, method, args, path, query):
    monkeypatch.setenv("TMDB_READ_ACCESS_TOKEN", "test-token")
    response_data = {"page": 1, "results": [{"id": 123}], "total_pages": 2}

    def handle(request):
        assert request.method == "GET"
        assert request.url.scheme == "https"
        assert request.url.host == "api.themoviedb.org"
        assert request.url.path == path
        assert request.url.params.get("query") == query
        assert request.url.params["language"] == "en-US"
        assert "api_key" not in request.url.params
        assert request.headers["authorization"] == "Bearer test-token"
        assert request.headers["accept"] == "application/json"
        return httpx.Response(200, json=response_data)

    client_class = httpx.AsyncClient
    monkeypatch.setattr(
        "app.services.tmdb.httpx.AsyncClient",
        lambda **kwargs: client_class(transport=httpx.MockTransport(handle), **kwargs),
    )
    result = asyncio.run(getattr(TMDBService(), method)(*args))
    assert result == response_data


def test_missing_token_fails_explicitly(monkeypatch):
    monkeypatch.delenv("TMDB_READ_ACCESS_TOKEN", raising=False)
    with pytest.raises(RuntimeError, match="TMDB_READ_ACCESS_TOKEN must be set"):
        asyncio.run(TMDBService().get_popular_movies())


@pytest.mark.parametrize("movie_id", [0, -1, True, "1/../../tv"])
def test_movie_id_must_be_positive_integer(movie_id):
    with pytest.raises(ValueError, match="movie_id must be a positive integer"):
        asyncio.run(TMDBService().get_movie_details(movie_id))


def test_search_rejects_blank_query():
    with pytest.raises(ValueError, match="query must not be blank"):
        asyncio.run(TMDBService().search_content("  "))


@pytest.mark.parametrize("status_code", [401, 404, 429, 500])
def test_tmdb_http_errors_are_propagated(monkeypatch, status_code):
    monkeypatch.setenv("TMDB_READ_ACCESS_TOKEN", "test-token")
    client_class = httpx.AsyncClient
    monkeypatch.setattr(
        "app.services.tmdb.httpx.AsyncClient",
        lambda **kwargs: client_class(
            transport=httpx.MockTransport(lambda request: httpx.Response(status_code, json={"error": "failed"})),
            **kwargs,
        ),
    )
    with pytest.raises(httpx.HTTPStatusError) as exc_info:
        asyncio.run(TMDBService().get_popular_movies())
    assert exc_info.value.response.status_code == status_code


def test_non_object_response_fails_explicitly(monkeypatch):
    monkeypatch.setenv("TMDB_READ_ACCESS_TOKEN", "test-token")
    client_class = httpx.AsyncClient
    monkeypatch.setattr(
        "app.services.tmdb.httpx.AsyncClient",
        lambda **kwargs: client_class(
            transport=httpx.MockTransport(lambda request: httpx.Response(200, json=[])), **kwargs
        ),
    )
    with pytest.raises(TypeError, match="TMDB response must be a JSON object"):
        asyncio.run(TMDBService().get_popular_movies())
