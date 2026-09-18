"""
Simple in-memory rate limiter (single-process).
For production multi-worker deployments replace with Redis / SlowAPI.
"""
from collections import defaultdict
from datetime import datetime, timedelta
from threading import Lock
from typing import Tuple

_lock = Lock()
_attempts: dict[str, list[datetime]] = defaultdict(list)


def is_rate_limited(key: str, max_attempts: int, window_seconds: int) -> Tuple[bool, int]:
    """
    Returns (is_limited, remaining_seconds).
    """
    now = datetime.utcnow()
    window_start = now - timedelta(seconds=window_seconds)

    with _lock:
        # prune old entries
        _attempts[key] = [t for t in _attempts[key] if t > window_start]
        if len(_attempts[key]) >= max_attempts:
            oldest = min(_attempts[key])
            retry_after = int((oldest + timedelta(seconds=window_seconds) - now).total_seconds())
            return True, max(retry_after, 1)
        return False, 0


def record_attempt(key: str) -> None:
    with _lock:
        _attempts[key].append(datetime.utcnow())


def clear_attempts(key: str) -> None:
    with _lock:
        _attempts.pop(key, None)
