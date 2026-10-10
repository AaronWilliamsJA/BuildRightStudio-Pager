"""Client IP detection that works behind Render's proxy."""
from typing import Optional

from backend.core.config import TRUST_PROXY


def _header(scope_or_headers, name: bytes) -> Optional[str]:
    headers = scope_or_headers.get("headers", []) if isinstance(scope_or_headers, dict) else scope_or_headers
    for key, value in headers:
        if key == name:
            return value.decode("latin-1")
    return None


def client_ip_from_scope(scope: dict) -> str:
    if TRUST_PROXY:
        cf_ip = _header(scope, b"cf-connecting-ip")
        if cf_ip:
            return cf_ip.strip()
        forwarded = _header(scope, b"x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    client = scope.get("client")
    return client[0] if client else "unknown"


def client_ip(request_or_ws) -> str:
    return client_ip_from_scope(request_or_ws.scope)


def user_agent(request_or_ws) -> str:
    return (request_or_ws.headers.get("user-agent") or "Unknown")[:300]
