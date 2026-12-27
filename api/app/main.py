from fastapi import APIRouter, FastAPI
from sqlalchemy import text

from app import models as _models  # noqa: F401 - registers every table
from app.core.config import get_settings
from app.core.db import SessionDep
from app.core.errors import install_error_handlers
from app.core.logging import RequestLogMiddleware, configure_logging
from app.jobs.tick import router as tick_router
from app.modules.admin.router import router as admin_router
from app.modules.auth.router import router as auth_router
from app.modules.boxes.router import router as boxes_router
from app.modules.clubs.router import owner_router as my_club_router
from app.modules.clubs.router import router as clubs_router
from app.modules.exchanges.router import router as exchanges_router
from app.modules.notifications.router import router as notifications_router
from app.modules.trust.router import router as trust_router
from app.modules.users.router import router as users_router
from app.modules.wishlists.router import router as wishlists_router


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging()
    app = FastAPI(
        title=f"{settings.brand_name} API",
        version="0.1.0",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(RequestLogMiddleware)
    install_error_handlers(app)

    v1 = APIRouter(prefix="/api/v1")
    v1.include_router(auth_router)
    v1.include_router(wishlists_router)  # before users, whose /{username} would catch /me/...
    v1.include_router(trust_router)
    v1.include_router(users_router)
    v1.include_router(notifications_router)
    v1.include_router(admin_router)
    v1.include_router(exchanges_router)
    v1.include_router(boxes_router)
    v1.include_router(clubs_router)
    v1.include_router(my_club_router)
    v1.include_router(tick_router)

    @v1.get("/health", tags=["System"])
    def health(session: SessionDep) -> dict[str, str]:
        session.execute(text("SELECT 1"))
        return {"status": "ok"}

    app.include_router(v1)
    return app


app = create_app()
