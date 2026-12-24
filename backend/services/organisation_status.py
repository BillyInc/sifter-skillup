"""Which organisations may bring in people, and who may set up another organisation.

Bringing in people: invite staff, add students, issue claim codes.

``schools.verification_status`` is unverified, claimed, pending, verified,
rejected or suspended. A reviewer turned the last two away, so they are closed.
Every other value, and a row from before the column existed, is open.
"""

from dataclasses import dataclass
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


# ── Who may set up or claim another organisation ─────────────────────────────

# The seats that speak for an organisation.
OWNER_LEVEL_ROLES = frozenset({"owner", "institution_admin", "admin"})
UNTIL_CLEARED = (
    "so this account cannot set up or claim another organisation, or become an owner of one, "
    "until the Sifter team clears it"
)
REGISTRATION_NOT_CHECKED = "We could not check your organisations, so nothing was saved. Please try again."


@dataclass(frozen=True)
class RegistrationHold:
    """Why this person cannot set up another organisation yet."""

    school_id: str
    status: str  # rejected | suspended | pending (under review after a rejection)
    organisation: str
    speaks_for_it: bool  # an active owner-level seat, not a claim that waits

    def message(self, *, can_send_document: bool) -> str:
        name = self.organisation or "your organisation"
        if self.status == "suspended":
            return f"{name} is suspended, {UNTIL_CLEARED}. Message the Sifter team to ask what to do next."
        if self.status == "pending":
            document = (
                f"The last document from {name}'s own team that the Sifter team decided on" if self.speaks_for_it
                else f"The last document you sent that the Sifter team decided on for {name}"
            )
            return (
                f"{document} was not accepted, and {name} is under review, "
                f"{UNTIL_CLEARED}. You can message the Sifter team to ask about it."
            )
        following = (
            "Send another document in Verification, or message the Sifter team."
            if can_send_document
            else "Message the Sifter team to ask what to do next."
        )
        return f"The verification of {name} was not accepted, {UNTIL_CLEARED}. {following}"


def _owner_level(seat: dict) -> bool:
    """An active owner-level seat, or a claim that waits (staff never have a waiting seat)."""
    status = seat.get("seat_status")
    if status == "invited":
        return True
    return status in (None, "active") and seat.get("role") in OWNER_LEVEL_ROLES


def _rejected_before(svc, school_id: str, user_id: str, claimant: bool) -> bool:
    """Whether the last document the Sifter team decided on for this organisation was rejected.

    Read for an organisation under review. A rejection counts when it was sent
    by someone who speaks for the organisation now, or for a waiting claim, by
    that person. An approval counts also when the sender has left or has another
    role now, since they may have been an owner when they sent it. For an owner
    or administrator, one sent by somebody whose claim still waits is about that
    claim and does not count. The last one is the one decided last.
    """
    senders = {user_id}
    waiting = set()
    if not claimant:
        members = svc.table("institution_members").select("*").eq("school_id", school_id).execute().data or []
        waiting = {m["user_id"] for m in members if m.get("seat_status") == "invited"}
        senders |= {m["user_id"] for m in members if _owner_level(m)} - waiting
    sent = (
        svc.table("institution_verification_submissions")
        .select("submitted_by, status, submitted_at, reviewed_at")
        .eq("school_id", school_id)
        .in_("status", ["approved", "rejected"])
        .execute()
        .data
        or []
    )
    counted = [
        s for s in sent
        if s.get("submitted_by") in senders or (s["status"] == "approved" and s.get("submitted_by") not in waiting)
    ]
    last = max(counted, key=lambda s: str(s.get("reviewed_at") or s.get("submitted_at") or ""), default=None)
    return last is not None and last["status"] == "rejected"


def registration_hold(svc, user_id: str, *, apart_from: Optional[str] = None) -> Optional[RegistrationHold]:
    """The organisation that keeps this person from setting up another one, or None.

    Decided by the person's own seats, never by their account type. A new
    document does not clear a rejection; the Sifter team's approval does.
    ``apart_from`` leaves one organisation out: the one being joined. Raises
    when something could not be read.
    """
    seats = svc.table("institution_members").select("*").eq("user_id", user_id).execute().data or []
    held = {s["school_id"]: s for s in seats if _owner_level(s) and s.get("school_id") != apart_from}
    if not held:
        return None
    rows = svc.table("schools").select("*").in_("id", list(held)).execute().data or []
    schools = {row["id"]: row for row in rows}
    if set(held) - set(schools):
        raise LookupError("an organisation row could not be read")
    holds = []
    for school_id, seat in held.items():
        status = schools[school_id].get("verification_status")
        claimant = seat.get("seat_status") == "invited"
        if not status_is_open(status) or (
            status == "pending" and _rejected_before(svc, school_id, user_id, claimant)
        ):
            name = (schools[school_id].get("official_name") or schools[school_id].get("name") or "").strip()
            holds.append(RegistrationHold(school_id, status, name, speaks_for_it=not claimant))
    # Name first the one a new document cannot help, and always the same one of several.
    return min(
        holds,
        key=lambda h: (("suspended", "rejected", "pending").index(h.status), h.organisation, h.school_id),
        default=None,
    )
