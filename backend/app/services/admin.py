from sqlalchemy import exists, func, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.models.role import Role, UserRole
from app.models.subscription import SubscriptionPlan
from app.models.user import User, utc_now
from app.schemas.admin import PlanUpdate

ADMIN_ROLE = "admin"


def is_admin(session: Session, user_id: int) -> bool:
    return bool(session.scalar(select(exists().where(
        UserRole.user_id == user_id, UserRole.role_id == Role.id, Role.name == ADMIN_ROLE,
    ))))


def grant_admin(session: Session, user_id: int) -> None:
    if session.get(User, user_id) is None:
        raise LookupError("User not found")
    role_id = session.scalar(select(Role.id).where(Role.name == ADMIN_ROLE).order_by(Role.id).limit(1))
    if role_id is None:
        raise RuntimeError("Admin role is missing; run the database migrations")
    now = utc_now()
    session.execute(
        insert(UserRole).values(user_id=user_id, role_id=role_id, created_at=now, updated_at=now)
        .on_conflict_do_nothing(index_elements=["user_id", "role_id"])
    )
    session.commit()


def list_users(session: Session, offset: int, limit: int) -> list[tuple[User, bool]]:
    admin_exists = exists().where(UserRole.user_id == User.id, UserRole.role_id == Role.id, Role.name == ADMIN_ROLE)
    return [(user, admin) for user, admin in session.execute(
        select(User, admin_exists).order_by(User.id).offset(offset).limit(limit)
    )]


def count_users(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(User)) or 0


def update_plan(session: Session, plan_id: int, data: PlanUpdate) -> SubscriptionPlan:
    plan = session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise LookupError("Plan not found")
    for field, value in data.model_dump().items():
        setattr(plan, field, value)
    session.commit()
    session.refresh(plan)
    return plan
