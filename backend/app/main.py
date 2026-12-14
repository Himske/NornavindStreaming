import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import session as database
from app.routers.admin import router as admin_router
from app.routers.auth import router as auth_router
from app.routers.content import router as content_router
from app.routers.movies import router as movies_router
from app.routers.people import router as people_router
from app.routers.playback import router as playback_router
from app.routers.subscription import router as subscription_router
from app.routers.tv import router as tv_router
from app.routers.user import router as user_router
from app.routers.watchlist import router as watchlist_router
from app.services.subscription import renew_due_subscriptions

logger = logging.getLogger(__name__)


def _process_renewals() -> None:
    with database.SessionLocal() as session:
        renew_due_subscriptions(session)


async def _renewal_worker(stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            await asyncio.to_thread(_process_renewals)
        except Exception:
            logger.exception("Failed to process simulated subscription renewals; will retry")
        try:
            await asyncio.wait_for(stop.wait(), timeout=6 * 60 * 60)
        except TimeoutError:
            pass


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    database.verify_database_revision()
    stop = asyncio.Event()
    worker = asyncio.create_task(_renewal_worker(stop))
    try:
        yield
    finally:
        stop.set()
        await worker


load_dotenv()

app = FastAPI(lifespan=lifespan)
app.include_router(auth_router)
app.include_router(auth_router, prefix="/api")
app.include_router(user_router)
for router in (movies_router, tv_router, content_router, people_router, watchlist_router, subscription_router, playback_router, admin_router):
    app.include_router(router)
    app.include_router(router, prefix="/api")

origins = ["http://localhost", "http://localhost:8080"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,  # Allowed domains
    allow_credentials=True,  # Allow cookies/auth headers
    allow_methods=["*"],  # Allow all HTTP methods
    allow_headers=["*"],  # Allow all headers
    expose_headers=["X-Total-Count"],
)
