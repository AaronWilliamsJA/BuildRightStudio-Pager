"""FastAPI dependencies for authentication and authorization."""
from typing import Optional

from fastapi import Depends, Header, HTTPException

from backend.services import users as users_svc
from backend.services.sessions import AuthError, authenticate


class Principal(dict):
    """The authenticated user row plus the session id it came from."""

    @property
    def id(self) -> str:
        return str(self["id"])

    @property
    def session_id(self) -> str:
        return self["_session_id"]


def _bearer(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail={"code": "missing_token", "message": "Not signed in."})
    return authorization.split(" ", 1)[1].strip()


def current_user(authorization: Optional[str] = Header(None)) -> Principal:
    try:
        user, session_id = authenticate(_bearer(authorization))
    except AuthError as exc:
        raise HTTPException(status_code=exc.status, detail={"code": exc.code, "message": exc.message})
    principal = Principal(user)
    principal["_session_id"] = session_id
    return principal


def require_admin(user: Principal = Depends(current_user)) -> Principal:
    if not users_svc.is_admin(user):
        raise HTTPException(status_code=403, detail={"code": "forbidden", "message": "Supervisor access required."})
    return user


def http_error(status: int, message: str, code: str = "error") -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})
