"""The pause switch for daily streaks (settings.STREAKS_ENABLED, off by default)."""
from datetime import date
from typing import Any

from config import settings


def streaks_enabled() -> bool:
    return settings.STREAKS_ENABLED is True


def is_paused_streak_event(event_type: Any) -> bool:
    """A points event, badge trigger or reminder about a streak, while streaks are paused."""
    return not streaks_enabled() and "streak" in str(event_type or "").lower()


def paused_streak_answer(user: dict) -> dict:
    """What an app that still asks is told: its stored streak, and no bonus."""
    return {"streak": user.get("streak", 1), "bonus_earned": 0}


def streak_for_badges(user: dict) -> int:
    """The streak that may earn a badge now.

    0 while streaks are paused. Afterwards a streak whose last day is older than
    yesterday is over, so one left standing by the pause earns nothing either.
    """
    if not streaks_enabled():
        return 0
    try:
        last = date.fromisoformat(str(user.get("last_played"))[:10])
    except ValueError:
        return 0
    return (user.get("streak") or 0) if (date.today() - last).days <= 1 else 0
