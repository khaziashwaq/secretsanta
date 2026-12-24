import hmac

from fastapi import Request

from app.core.config import get_settings


def client_ip(request: Request) -> str:
    """The visitor's IP. The forwarded value counts only when our own web proxy vouches for it."""
    secret = get_settings().proxy_secret.get_secret_value()
    offered = request.headers.get("x-proxy-secret", "")
    forwarded = request.headers.get("x-client-ip")
    if forwarded and hmac.compare_digest(offered.encode(), secret.encode()):
        return forwarded[:64]
    return request.client.host if request.client else "unknown"
