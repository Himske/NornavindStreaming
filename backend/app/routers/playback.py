from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_session
from app.models.user import User
from app.routers.tmdb import ContentId, tmdb_request
from app.schemas.playback import HistoryCreate, HistoryResponse, MediaType, StreamResponse
from app.services.playback import list_history, save_progress, select_stream
from app.services.subscription import get_current_subscription
from app.services.tmdb import InvalidTMDBResponseError, TMDBService

router = APIRouter(tags=["playback"])
service = TMDBService()


def require_subscription(
    user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> User:
    if get_current_subscription(session, user.id) is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="An active subscription is required")
    return user


@router.get("/stream/{media_type}/{content_id}", response_model=StreamResponse, dependencies=[Depends(require_subscription)])
async def stream(
    media_type: MediaType, content_id: ContentId, response: Response,
) -> StreamResponse:
    data = await tmdb_request(service.get_videos(media_type, content_id), not_found=True)
    try:
        result = select_stream(data)
    except InvalidTMDBResponseError as exc:
        raise HTTPException(status_code=502, detail="Invalid TMDB videos response") from exc
    response.headers["Cache-Control"] = "no-store"
    return result


@router.get("/history", response_model=list[HistoryResponse])
def history(
    response: Response, user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> list[HistoryResponse]:
    response.headers["Cache-Control"] = "no-store"
    return [HistoryResponse.model_validate(entry) for entry in list_history(session, user.id)]


@router.post("/history", response_model=HistoryResponse)
def post_history(
    data: HistoryCreate, response: Response, user: Annotated[User, Depends(require_subscription)],
    session: Annotated[Session, Depends(get_session)],
) -> HistoryResponse:
    response.headers["Cache-Control"] = "no-store"
    return HistoryResponse.model_validate(save_progress(session, user.id, data))
