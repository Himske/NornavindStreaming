from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import development_email_confirmation_enabled, jwt_signing_key
from app.core.security import ACCESS_TOKEN_SECONDS, create_access_token
from app.database.session import get_session
from app.routers.auth import router as auth_router
from app.schemas.user import (
    DevelopmentRegistrationResponse,
    EmailConfirmationRequest,
    LoginResponse,
    UserCreate,
    UserLogin,
    UserResponse,
)
from app.services.auth import InvalidCredentialsError, authenticate_user
from app.services.user import InvalidEmailConfirmationError, UserAlreadyExistsError, confirm_email, create_user

router = APIRouter(prefix="/users", tags=["users"])


@router.post("/login", response_model=LoginResponse)
@auth_router.post("/login", response_model=LoginResponse)
def login(request: UserLogin, response: Response, session: Annotated[Session, Depends(get_session)]) -> LoginResponse:
    key = jwt_signing_key()
    try:
        user_id = authenticate_user(session, request)
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    response.headers["Cache-Control"] = "no-store"
    return LoginResponse(access_token=create_access_token(user_id, key), expires_in=ACCESS_TOKEN_SECONDS)


@router.post("/register", response_model=UserResponse | DevelopmentRegistrationResponse, status_code=status.HTTP_201_CREATED)
@auth_router.post("/register", response_model=UserResponse | DevelopmentRegistrationResponse, status_code=status.HTTP_201_CREATED)
def register_user(
    request: UserCreate, response: Response, session: Annotated[Session, Depends(get_session)]
) -> UserResponse | DevelopmentRegistrationResponse:
    try:
        user, token = create_user(
            session, request, issue_confirmation=development_email_confirmation_enabled()
        )
    except UserAlreadyExistsError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    user_response = UserResponse.model_validate(user)
    if token is not None:
        response.headers["Cache-Control"] = "no-store"
        return DevelopmentRegistrationResponse(user=user_response, confirmation_token=token)
    return user_response


@router.post("/confirm-email", status_code=status.HTTP_204_NO_CONTENT)
@auth_router.post("/confirm-email", status_code=status.HTTP_204_NO_CONTENT)
def confirm_user_email(request: EmailConfirmationRequest, session: Annotated[Session, Depends(get_session)]) -> Response:
    if not development_email_confirmation_enabled():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    try:
        confirm_email(session, request)
    except InvalidEmailConfirmationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
