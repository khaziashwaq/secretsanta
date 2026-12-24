"""Imports every model, so migrations and relationships see the whole schema."""

from app.core.db import Base
from app.modules.auth import models as auth_models
from app.modules.exchanges import models as exchange_models
from app.modules.users import models as user_models

__all__ = ["Base", "auth_models", "exchange_models", "user_models"]
