from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.core.subscription import require_subscription
from app.database.session import get_session
from app.models.user import User
from app.schemas.watchlist import WatchlistCreate, WatchlistResponse
from app.services.watchlist import DuplicateWatchlistEntryError, add_entry, delete_entry, list_entries

router = APIRouter(prefix="/watchlist", tags=["watchlist"])


@router.get("", response_model=list[WatchlistResponse])
def get_watchlist(
    response: Response, user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> list[WatchlistResponse]:
    response.headers["Cache-Control"] = "no-store"
    return [WatchlistResponse.model_validate(entry) for entry in list_entries(session, user.id)]


@router.post("", response_model=WatchlistResponse, status_code=status.HTTP_201_CREATED)
def post_watchlist(
    data: WatchlistCreate, response: Response, user: Annotated[User, Depends(require_subscription)],
    session: Annotated[Session, Depends(get_session)],
) -> WatchlistResponse:
    try:
        entry = add_entry(session, user.id, data)
    except DuplicateWatchlistEntryError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already in your watchlist") from exc
    response.headers["Cache-Control"] = "no-store"
    return WatchlistResponse.model_validate(entry)


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_watchlist(
    entry_id: int, user: Annotated[User, Depends(get_current_user)], session: Annotated[Session, Depends(get_session)]
) -> Response:
    if not delete_entry(session, user.id, entry_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Watchlist entry not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT, headers={"Cache-Control": "no-store"})
