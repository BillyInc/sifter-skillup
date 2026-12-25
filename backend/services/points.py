"""The one place where points are paid (settings.POINTS_ENABLED, off by default).

Every route and worker that gives points goes through this module, so the pause
holds for all of them; tests/test_points_paused.py fails when another file pays
points itself. While paused every award is 0 and stored balances are not written.
What the person did (a level, a share, a referral) is still recorded by the caller.
"""
from typing import Any

from config import settings


def points_enabled() -> bool:
    return settings.POINTS_ENABLED is True


def payable(amount: int) -> int:
    """What an award pays now: the amount, or 0 while points are paused."""
    return amount if points_enabled() else 0


def starting_points() -> int:
    """The balance a new account starts with."""
    return payable(settings.WELCOME_BONUS)


def points_change(balance: int, amount: int) -> dict[str, int]:
    """The part of a users update that pays `amount`. Empty while points are paused."""
    return {"points": balance + amount} if points_enabled() else {}


def add_points(service: Any, user_id: str, amount: int) -> bool:
    """Pay `amount` on top of the balance stored now. True when it was paid."""
    if not payable(amount):
        return False
    fresh = service.table("users").select("points").eq("id", user_id).single().execute().data
    if not fresh:
        return False
    service.table("users").update(points_change(fresh["points"], amount)).eq("id", user_id).execute()
    return True


def increment_points(service: Any, user_id: str, amount: int, balance: int) -> int:
    """Pay `amount` in one database step and return the new balance (`balance` while paused)."""
    if not payable(amount):
        return balance
    return service.rpc("increment_user_points", {"p_user_id": user_id, "p_delta": amount}).execute().data


def award_once(service: Any, user_id: str, key: str, endpoint: str, amount: int, daily_max: int) -> Any:
    """Pay `amount` at most once for `key`, within the daily allowance.

    While points are paused the function is asked for 0: it still records the key,
    so the same item or level is not paid later, and leaves the allowance alone.
    """
    return service.rpc("try_award_offline_xp_idem", {
        "p_user_id": user_id, "p_item_id": key, "p_endpoint": endpoint,
        "p_request": payable(amount), "p_max": daily_max,
    }).execute().data
