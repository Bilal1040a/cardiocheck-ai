from datetime import datetime, timezone


def iso(dt: datetime | None) -> str | None:
    """ISO string that always carries a timezone (SQLite returns naive UTC datetimes)."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()
