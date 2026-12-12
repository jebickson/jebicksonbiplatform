from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import DEMO_OWNER
from app.models import AuditLog, Notification, User
from app.schemas import Login, Preferences, Profile, Registration, RoleChange
from app.security import Admin, Current, DB, audit, dummy_hash, hasher, password_ok, public_user, token

router = APIRouter(tags=["Accounts"])


@router.post("/auth/register", status_code=201)
def register(body: Registration, db: DB):
    if body.email.lower() == DEMO_OWNER:
        raise HTTPException(409, "This email address is reserved.")
    user = User(email=body.email.lower(), name=body.name, password_hash=hasher.hash(body.password), role="analyst")
    db.add(user)
    try:
        db.flush()
        audit(db, user, "user.registered")
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with that email already exists.") from None
    return session(user)


def session(user):
    return {"access_token": token(user), "token_type": "bearer", "user": public_user(user)}


def authenticate(db, email, password):
    user = db.scalar(select(User).where(User.email == email.lower(), User.email != DEMO_OWNER))
    if len(password) > 128 or not password_ok(password, user.password_hash if user else dummy_hash) or not user:
        raise HTTPException(401, "Invalid email or password.")
    audit(db, user, "user.signed_in")
    db.commit()
    return session(user)


@router.post("/auth/login")
def login(body: Login, db: DB):
    return authenticate(db, body.email, body.password)


@router.post("/auth/token", include_in_schema=False)
def oauth_token(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DB):
    return authenticate(db, form.username, form.password)


@router.post("/auth/logout")
def logout(user: Current, db: DB):
    user.token_version += 1
    audit(db, user, "user.signed_out")
    db.commit()
    return {"status": "signed_out"}


@router.get("/auth/me")
def me(user: Current):
    return public_user(user)


@router.patch("/users/me")
def profile(body: Profile, user: Current, db: DB):
    user.name = body.name.strip()
    audit(db, user, "profile.updated")
    db.commit()
    return public_user(user)


@router.patch("/users/me/preferences")
def preferences(body: Preferences, user: Current, db: DB):
    user.theme = body.theme
    db.commit()
    return public_user(user)


Page = Annotated[int, Query(ge=1, le=10000)]


@router.get("/users")
def users(db: DB, admin: Admin, page: Page = 1):
    result = db.scalars(select(User).where(User.email != DEMO_OWNER).order_by(User.id).offset((page - 1) * 25).limit(26)).all()
    return {"items": [public_user(user) for user in result[:25]], "has_more": len(result) > 25}


@router.patch("/users/{user_id}/role")
def change_role(user_id: int, body: RoleChange, db: DB, admin: Admin):
    user = db.get(User, user_id)
    if user is None or user.email == DEMO_OWNER:
        raise HTTPException(404, "User not found.")
    if user.id == admin.id:
        raise HTTPException(400, "Your own administrator role cannot be changed here.")
    user.role = body.role
    audit(db, admin, "user.role_changed", user_id=user.id, role=body.role)
    db.commit()
    return public_user(user)


@router.get("/audit")
def audit_logs(db: DB, user: Current, page: Page = 1):
    if user.role not in {"admin", "manager"}:
        raise HTTPException(403, "Manager or administrator access is required.")
    query = select(AuditLog)
    if user.role == "manager":
        query = query.where(AuditLog.actor_id == user.id)
    rows = db.scalars(query.order_by(AuditLog.id.desc()).offset((page - 1) * 25).limit(26)).all()
    return {"items": [{"id": row.id, "action": row.action, "actor_id": row.actor_id,
                       "created_at": row.created_at, "detail": row.detail} for row in rows[:25]], "has_more": len(rows) > 25}


@router.get("/notifications")
def notifications(db: DB, user: Current, page: Page = 1):
    rows = db.scalars(select(Notification).where(Notification.owner_id == user.id).order_by(Notification.id.desc())
                     .offset((page - 1) * 25).limit(26)).all()
    return {"items": [{"id": row.id, "message": row.message, "read": row.read, "created_at": row.created_at}
                      for row in rows[:25]], "has_more": len(rows) > 25}


@router.patch("/notifications/{notification_id}")
def read_notification(notification_id: int, db: DB, user: Current):
    row = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.owner_id == user.id))
    if row is None:
        raise HTTPException(404, "Notification not found.")
    row.read = True
    db.commit()
    return {"status": "read"}
