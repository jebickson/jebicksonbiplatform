from datetime import timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import DEMO_OWNER, settings
from app.core.db import db_session
from app.models import AuditLog, User, utcnow

DB = Annotated[Session, Depends(db_session)]
oauth = OAuth2PasswordBearer(tokenUrl="/api/auth/token")
hasher = PasswordHasher(time_cost=2, memory_cost=32768)
dummy_hash = hasher.hash(settings.jwt_secret)


def password_ok(password, hashed):
    try:
        return hasher.verify(hashed, password)
    except VerificationError:
        return False


def token(user):
    return jwt.encode({
        "sub": str(user.id), "ver": user.token_version, "iat": utcnow(),
        "exp": utcnow() + timedelta(minutes=settings.token_minutes)
    }, settings.jwt_secret, algorithm="HS256")


def current_user(db: DB, bearer: Annotated[str, Depends(oauth)]):
    denied = HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})
    try:
        claims = jwt.decode(bearer, settings.jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]})
        user = db.get(User, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError):
        raise denied from None
    if not user or user.email == DEMO_OWNER or user.token_version != claims.get("ver"):
        raise denied
    return user


Current = Annotated[User, Depends(current_user)]


def require_admin(user: Current):
    if user.role != "admin":
        raise HTTPException(403, "Administrator access is required.")
    return user


Admin = Annotated[User, Depends(require_admin)]


def require_analyst(user: Current):
    if user.role == "viewer":
        raise HTTPException(403, "Analyst, manager, or administrator access is required.")
    return user


Editor = Annotated[User, Depends(require_analyst)]


def audit(db, user, action, **detail):
    db.add(AuditLog(actor_id=user.id if user else None, action=action, detail=detail))


def public_user(user):
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "theme": user.theme}
