"""Which organisations may bring in people: invite staff, add students, issue claim codes.

``schools.verification_status`` is unverified, claimed, pending, verified,
rejected or suspended. A reviewer turned the last two away, so they are closed.
Every other value, and a row from before the column existed, is open.
"""

from typing import Optional

from fastapi import HTTPException

NOT_ADDED = "no students can be added and no new claim codes can be made"
CLOSED_REASONS = {
    "rejected": (
        f"Your organisation's verification was not accepted, so {NOT_ADDED}. "
        "An owner or administrator can send another document in Verification. That starts a new review, "
        "and students can be added while it runs. You can also contact the Sifter team."
    ),
    "suspended": (
        f"Your organisation is suspended, so {NOT_ADDED}. Contact the Sifter team to ask about it. "
        "Sending another document does not lift the suspension."
    ),
}
STATUS_NOT_CHECKED = "We could not check your organisation's status, so nothing was added. Please try again."


def status_is_open(status: Optional[str]) -> bool:
    return status not in CLOSED_REASONS


def refuse_if_closed(school: Optional[dict]) -> None:
    """Raise unless this ``schools`` row says the organisation may add students."""
    if not school:
        raise HTTPException(status_code=503, detail=STATUS_NOT_CHECKED)
    status = school.get("verification_status")
    if not status_is_open(status):
        raise HTTPException(status_code=409, detail=CLOSED_REASONS[status])
