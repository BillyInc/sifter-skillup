"""A professional's self-described work stack and goal, saved to their account.

Stored in ``student_starting_points.raw_profile`` and returned only by the
signed-in user's own starting-point endpoint. It is free text in the person's
own words: never return it to school or admin endpoints, rosters, reports,
analytics or exports, and never log it.

The limits mirror ``src/lib/professionalStack.ts`` and the contact-detail rule is
in ``services/contact_details.py``. Keep them equal to the client's: the client only says "saved to your account" when the server returns exactly
what was sent.
"""
from __future__ import annotations

import re
from typing import Any

from services.contact_details import looks_like_professional_contact_detail

USER_TYPE = "professional"
FIELDS = ("professionalStack", "professionalGoal")
GOALS = frozenset({"grow_current_role", "explore_transition"})
MAX_ROLE_LENGTH = 60
MAX_STACK_ITEMS = 12
MAX_STACK_ITEM_LENGTH = 40

CONTACT_MESSAGE = (
    "Please do not add names, phone numbers, email addresses or links to your role or stack."
)
GOAL_MESSAGE = "Choose one of the listed goals."

_CONTROL = re.compile(r"[\x00-\x1f\x7f]+")
# Exactly JavaScript's \s, so both sides clean text to the same result.
_SPACE = re.compile("[\t\n\x0b\x0c\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")


def _clean(value: Any, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    text = _SPACE.sub(" ", _CONTROL.sub(" ", value)).strip(" ")
    # Lengths count UTF-16 units, as in the client; broken halves are dropped.
    units = text.encode("utf-16-le", "surrogatepass")[: limit * 2]
    return units.decode("utf-16-le", "ignore").strip(" ")


def _clean_stack(role: Any, items: Any, *, refuse_contact: bool) -> dict | None:
    def allowed(text: str) -> bool:
        if not text:
            return False
        if looks_like_professional_contact_detail(text):
            if refuse_contact:
                raise ValueError(CONTACT_MESSAGE)
            return False
        return True

    out: dict = {}
    role_text = _clean(role, MAX_ROLE_LENGTH)
    if allowed(role_text):
        out["role"] = role_text
    seen: set[str] = set()
    kept: list[str] = []
    for item in items if isinstance(items, list) else []:
        text = _clean(item, MAX_STACK_ITEM_LENGTH)
        if allowed(text) and text.lower() not in seen:
            seen.add(text.lower())
            kept.append(text)
    out["items"] = kept[:MAX_STACK_ITEMS]
    return out if out.get("role") or out["items"] else None


def clean_payload(payload: Any) -> dict:
    """The fields this save sets. Omitted fields are absent, so they are kept.

    Raises ``ValueError`` (with a message that never repeats the input) for
    contact details or an unknown goal.
    """
    if payload.userType != USER_TYPE:
        return {}
    out: dict = {}
    if "professionalStack" in payload.model_fields_set:
        stack = payload.professionalStack
        out["professionalStack"] = (
            _clean_stack(stack.role, stack.items, refuse_contact=True) if stack else None
        )
    if "professionalGoal" in payload.model_fields_set:
        goal = payload.professionalGoal
        if goal is not None and goal not in GOALS:
            raise ValueError(GOAL_MESSAGE)
        out["professionalGoal"] = goal
    return out


def stored_fields(row: dict) -> dict:
    """The stored fields of one row; nothing unless the row is a professional's."""
    if row.get("user_type") != USER_TYPE:
        return {}
    raw = row.get("raw_profile")
    raw = raw if isinstance(raw, dict) else {}
    stack = raw.get("professionalStack")
    goal = raw.get("professionalGoal")
    return {
        "professionalStack": (
            _clean_stack(stack.get("role"), stack.get("items"), refuse_contact=False)
            if isinstance(stack, dict)
            else None
        ),
        "professionalGoal": goal if isinstance(goal, str) and goal in GOALS else None,
    }


class NotRemovedError(Exception):
    """The account does hold a stack or goal and it could not be removed."""


def erase(starting_points: Any, user_id: str) -> None:
    """Remove the fields: at account deletion (the row itself outlives a soft
    delete until the hard delete removes it) and when the account becomes an
    educator's. ``NotRemovedError`` means they are known to be there; any other
    exception means the row could not be read."""
    rows = starting_points().select("id, raw_profile").eq("user_id", user_id).limit(1).execute().data or []
    for row in rows:
        raw = row.get("raw_profile")
        if isinstance(raw, dict) and any(raw.get(field) for field in FIELDS):
            try:
                starting_points().update(
                    {"raw_profile": {k: v for k, v in raw.items() if k not in FIELDS}}
                ).eq("id", row["id"]).execute()
            except Exception as exc:  # noqa: BLE001
                raise NotRemovedError(type(exc).__name__) from None
