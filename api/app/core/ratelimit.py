import hashlib
from datetime import timedelta

from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.errors import AppError

_HIT = text("""
    INSERT INTO rate_limits (bucket, window_start, hits)
    VALUES (:bucket, date_bin(make_interval(secs => :seconds), now(), 'epoch'), 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET hits = rate_limits.hits + 1
    RETURNING hits, ceil(extract(epoch FROM window_start + make_interval(secs => :seconds) - now()))::int
""")
_PRUNE = text("DELETE FROM rate_limits WHERE bucket = :bucket AND window_start < now() - interval '1 day'")


def enforce(factory: sessionmaker[Session], bucket: str, limit: int, window: timedelta) -> None:
    """Count one hit in a fixed window and refuse once over the limit.

    Runs in its own transaction, so attempts count even when the request itself fails.
    The bucket is hashed because it can contain an email address or IP.
    """
    kind = bucket.split(":", 1)[0]
    key = f"{kind}:{hashlib.sha256(bucket.encode()).hexdigest()[:32]}"
    with factory.begin() as session:
        hits, retry_after = session.execute(
            _HIT, {"bucket": key, "seconds": int(window.total_seconds())}
        ).one()
        if hits == 1:
            session.execute(_PRUNE, {"bucket": key})
    if hits > limit:
        minutes = max(1, round(retry_after / 60))
        wait = "a minute" if minutes == 1 else f"{minutes} minutes"
        raise AppError(
            429,
            "too_many_attempts",
            f"That's a lot of attempts. Try again in {wait}.",
            headers={"Retry-After": str(max(1, retry_after))},
        )
