"""Imports every model, so migrations and relationships see the whole schema."""

from app.core.db import Base
from app.modules.admin import models as admin_models
from app.modules.auth import models as auth_models
from app.modules.boxes import models as box_models
from app.modules.clubs import models as club_models
from app.modules.exchanges import models as exchange_models
from app.modules.matching import models as matching_models
from app.modules.notifications import models as notification_models
from app.modules.sending import models as sending_models
from app.modules.trust import models as trust_models
from app.modules.users import models as user_models
from app.modules.wishlists import models as wishlist_models

__all__ = [
    "Base",
    "admin_models",
    "auth_models",
    "box_models",
    "club_models",
    "exchange_models",
    "matching_models",
    "notification_models",
    "sending_models",
    "trust_models",
    "user_models",
    "wishlist_models",
]
