"""A cap on Gemini calls per UTC day (GEMINI_DAILY_LIMIT, default 100), shared by every Gemini caller.

The count lives in this process: the backend runs one uvicorn worker, and a restart starts the day's count
again. Callers already fall back to offline rules when a Gemini call raises, so hitting the cap is safe.
"""

import threading
from datetime import date, datetime, timezone

from app.core.config import settings


class GeminiLimitReached(RuntimeError):
    pass


_lock = threading.Lock()
_day: date | None = None
_calls = 0


def _today() -> date:
    return datetime.now(timezone.utc).date()


def take_call() -> None:
    """Count one Gemini call, or raise GeminiLimitReached when today's calls are used up."""
    global _day, _calls
    with _lock:
        today = _today()
        if _day != today:
            _day, _calls = today, 0
        if _calls >= settings.gemini_daily_limit:
            raise GeminiLimitReached("Gemini daily limit reached")
        _calls += 1


def calls_today() -> int:
    with _lock:
        return _calls if _day == _today() else 0


def reset() -> None:
    global _day, _calls
    with _lock:
        _day, _calls = None, 0
