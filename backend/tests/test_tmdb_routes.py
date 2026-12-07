import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def tmdb_transport(monkeypatch):
    monkeypatch.setenv("TMDB_READ_ACCESS_TOKEN", "test-token")
    client_class = httpx.AsyncClient

    def install(handler):
        monkeypatch.setattr(
            "app.services.tmdb.httpx.AsyncClient",
            lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs),
        )

    return install


@pytest.mark.parametrize(
    ("route", "upstream", "paginated", "query"),
    [
        ("/movies/trending", "/3/trending/movie/day", True, None),
        ("/movies/popular", "/3/movie/popular", True, None),
        ("/movies/top-rated", "/3/movie/top_rated", True, None),
        ("/movies/123", "/3/movie/123", False, None),
        ("/movies/123/cast", "/3/movie/123/credits", False, None),
        ("/tv/popular", "/3/tv/popular", True, None),
        ("/tv/123", "/3/tv/123", False, None),
        ("/tv/123/cast", "/3/tv/123/credits", False, None),
        ("/tv/123/seasons/0", "/3/tv/123/season/0", False, None),
        ("/content/search", "/3/search/multi", True, "space & stars"),
        ("/people/123", "/3/person/123", False, None),
        ("/people/123/credits", "/3/person/123/combined_credits", False, None),
    ],
)
@pytest.mark.parametrize("prefix", ["", "/api"])
def test_routes_forward_to_tmdb(tmdb_transport, route, upstream, paginated, query, prefix):
    response_data = {"page": 2, "total_pages": 10, "results": [{"id": 123}]}

    def handle(request):
        assert request.url.host == "api.themoviedb.org"
        assert request.url.path == upstream
        assert request.url.params.get("page") == ("2" if paginated else None)
        assert request.url.params.get("query") == query
        assert request.url.params["language"] == "en-US"
        assert request.headers["authorization"] == "Bearer test-token"
        return httpx.Response(200, json=response_data)

    tmdb_transport(handle)
    params = {}
    if paginated:
        params["page"] = "2"
    if query is not None:
        params["q"] = query
    response = TestClient(app).get(prefix + route, params=params)
    assert response.status_code == 200
    assert response.json() == response_data


@pytest.mark.parametrize("route", ["/movies/trending", "/movies/popular", "/movies/top-rated", "/tv/popular", "/content/search?q=batman"])
def test_list_routes_default_to_first_page(tmdb_transport, route):
    def handle(request):
        assert request.url.params["page"] == "1"
        return httpx.Response(200, json={"page": 1, "results": []})

    tmdb_transport(handle)
    response = TestClient(app).get("/api" + route)
    assert response.status_code == 200
    assert response.json() == {"page": 1, "results": []}


@pytest.mark.parametrize("page", ["0", "-1", "501", "1.5", "abc"])
@pytest.mark.parametrize("route", ["/movies/trending", "/movies/popular", "/movies/top-rated", "/tv/popular", "/content/search?q=batman"])
def test_invalid_pages_are_rejected(tmdb_transport, route, page):
    tmdb_transport(lambda request: pytest.fail("Invalid page must not reach TMDB"))
    separator = "&" if "?" in route else "?"
    response = TestClient(app).get(f"/api{route}{separator}page={page}")
    assert response.status_code == 422


@pytest.mark.parametrize("params", [{}, {"q": ""}, {"q": "   "}, {"q": "x" * 201}])
def test_invalid_search_is_rejected(tmdb_transport, params):
    tmdb_transport(lambda request: pytest.fail("Invalid query must not reach TMDB"))
    assert TestClient(app).get("/api/content/search", params=params).status_code == 422


@pytest.mark.parametrize("route", ["/movies/0", "/movies/-1/cast", "/tv/0", "/tv/-1/cast", "/tv/1/seasons/-1", "/tv/0/seasons/1", "/people/0", "/people/0/credits"])
def test_invalid_ids_are_rejected(tmdb_transport, route):
    tmdb_transport(lambda request: pytest.fail("Invalid ID must not reach TMDB"))
    assert TestClient(app).get("/api" + route).status_code == 422


@pytest.mark.parametrize("route", ["/movies/123", "/movies/123/cast", "/tv/123", "/tv/123/cast", "/tv/123/seasons/1", "/people/123", "/people/123/credits"])
def test_missing_content_returns_404(tmdb_transport, route):
    tmdb_transport(lambda request: httpx.Response(404, json={"status_message": "not found"}))
    response = TestClient(app).get("/api" + route)
    assert response.status_code == 404
    assert response.json() == {"detail": "Content not found"}


@pytest.mark.parametrize("upstream_status", [401, 404, 429, 500])
def test_upstream_http_failures_return_502_without_internal_details(tmdb_transport, upstream_status):
    tmdb_transport(lambda request: httpx.Response(upstream_status, json={"secret": "upstream details"}))
    response = TestClient(app).get("/api/movies/popular")
    assert response.status_code == 502
    assert response.json() == {"detail": "TMDB request failed"}


def test_timeout_returns_504(tmdb_transport):
    def handle(request):
        raise httpx.ReadTimeout("timeout", request=request)

    tmdb_transport(handle)
    response = TestClient(app).get("/api/movies/popular")
    assert response.status_code == 504
    assert response.json() == {"detail": "TMDB request timed out"}


@pytest.mark.parametrize("content", [b"not json", b"[]", b"\xff"])
def test_invalid_upstream_response_returns_502(tmdb_transport, content):
    tmdb_transport(lambda request: httpx.Response(200, content=content))
    assert TestClient(app).get("/api/tv/popular").status_code == 502


def test_last_allowed_page_is_forwarded(tmdb_transport):
    def handle(request):
        assert request.url.params["page"] == "500"
        return httpx.Response(200, json={"page": 500, "results": []})

    tmdb_transport(handle)
    response = TestClient(app).get("/api/content/search", params={"q": "batman", "page": 500})
    assert response.status_code == 200
    assert response.json() == {"page": 500, "results": []}


def test_connection_error_returns_502(tmdb_transport):
    def handle(request):
        raise httpx.ConnectError("unavailable", request=request)

    tmdb_transport(handle)
    assert TestClient(app).get("/api/tv/popular").status_code == 502


def test_missing_token_returns_503(monkeypatch):
    monkeypatch.delenv("TMDB_READ_ACCESS_TOKEN", raising=False)
    response = TestClient(app).get("/api/movies/popular")
    assert response.status_code == 503
    assert response.json() == {"detail": "TMDB is not configured"}
