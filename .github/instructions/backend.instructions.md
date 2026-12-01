---
applyTo: "backend/**"
---

# Backend instructions

- Keep backend changes within `backend/`. The service uses Python 3.13, FastAPI, SQLAlchemy, and HTTPX; use the existing `uv`-managed project and dependencies rather than introducing another package manager.
- Define HTTP endpoints with FastAPI and preserve clear request/response schemas and useful HTTP status codes. Coordinate endpoint paths and response shapes with the frontend, which calls the service through the Vite `/api` proxy.
- Keep I/O-bound endpoint work asynchronous where the libraries support it. Use SQLAlchemy for database access; avoid embedding database or network work in route handlers when it can follow an existing service or repository pattern.
- Read configuration from the environment, keep secrets out of source control, and update `.env.example` when adding required environment variables.
- Run backend commands from `backend/`: `uv run pytest` and `uv run ruff check .`. For local development, start the API with `uv run uvicorn app.main:app --reload --port 8000`.
