"""What the Sifter team can decide about an organisation, worked out from what is stored.

No reads and no writes here: ``routes/organisation_review_routes.py`` does those.

An organisation has one status (``schools.verification_status``) and each
document its own mark (pending, approved or rejected).

The rule: the status follows the last decision, by the time it was made, on a
document from someone who speaks for the organisation, whoever that is.
Approved is verified, rejected is rejected. A document that waits changes
nothing. What is offered, what the page says a decision does, what is written
and what lifting a suspension gives all come from this rule, so a decision of
which only the mark was saved shows as one the status does not follow.
``services/organisation_status.py`` reads the last decision here too.
"""

import hashlib
import json
from dataclasses import dataclass, field
from typing import Optional

SUSPENDED = "suspended"
OWNER_LEVEL = frozenset({"owner", "institution_admin", "admin"})
STATUS_AFTER = {"approved": "verified", "rejected": "rejected"}
# The ids of the marked documents go into one address, so one decision marks this many at most.
MOST_AT_ONCE = 100


def _active(seat: dict) -> bool:
    return seat.get("seat_status") in (None, "active")


def decided_at(document: dict) -> str:
    return str(document.get("reviewed_at") or document.get("submitted_at") or "")


def last_decided(documents: list) -> Optional[dict]:
    """The document decided on last; of several marked together, the one sent last."""
    return max(
        (d for d in documents if d["status"] in STATUS_AFTER),
        key=lambda d: (decided_at(d), str(d["submitted_at"]), str(d.get("id"))),
        default=None,
    )


def speaks_for(seats: list, sender: str) -> bool:
    """Whether a decision on this person's documents is one on the organisation.

    Not for a claim, waiting or ended, while the organisation has its own
    owner or administrator. A colleague who left or has another role now
    spoke for it when they sent the document.
    """
    if not any(_active(s) and s.get("role") in OWNER_LEVEL for s in seats):
        return True
    seat = next((s for s in seats if s.get("user_id") == sender), None)
    if not seat:
        return True
    if seat.get("seat_status") == "invited":
        return False
    return _active(seat) or seat.get("role") in OWNER_LEVEL


def last_decision(documents: list, seats: list) -> Optional[dict]:
    """The document with the last decision that counts for the organisation."""
    return last_decided([d for d in documents if speaks_for(seats, d["submitted_by"])])


@dataclass(frozen=True)
class Case:
    """One person's documents that wait, or the ones already decided, newest first."""

    sender: str
    documents: list
    marks: list  # the documents a decision here marks: those that wait, or the one decided on last
    speaks: bool  # False: a claim from outside while the organisation has its own owner or administrator
    last: bool  # holds the last decision, which the organisation's status follows
    approve: bool
    reject: bool
    after_approve: str  # the organisation's status afterwards
    after_reject: str

    @property
    def waits(self) -> bool:
        return self.marks[0]["status"] == "pending"


@dataclass(frozen=True)
class Review:
    school: dict
    documents: list  # newest first
    seats: list
    reviewer: str
    cases: list = field(init=False)

    def __post_init__(self):
        object.__setattr__(self, "cases", self._cases())

    @property
    def status(self) -> str:
        return self.school.get("verification_status") or "unverified"

    @property
    def version(self) -> str:
        """Changes when the status, a document, its mark or its sender's say does: what the reviewer saw."""
        seen = [
            self.school.get("verification_status"),
            self.school.get("verification_proof_submitted_at"),
            sorted([d["id"], d["status"], d.get("reviewed_at"), self.speaks(d["submitted_by"])] for d in self.documents),
        ]
        return hashlib.sha256(json.dumps(seen, default=str).encode()).hexdigest()

    @property
    def own_seat(self) -> bool:
        """The reviewer belongs to this organisation, or claims to."""
        return any(s.get("user_id") == self.reviewer and s.get("seat_status") != "revoked" for s in self.seats)

    def seat_of(self, user_id: str) -> dict:
        return next((s for s in self.seats if s.get("user_id") == user_id), {})

    def speaks(self, sender: str) -> bool:
        return speaks_for(self.seats, sender)

    @property
    def last(self) -> Optional[dict]:
        return last_decision(self.documents, self.seats)

    @property
    def record(self) -> Optional[dict]:
        """The document that carries who suspended or restored the organisation, when and why.

        The one decided on last, so that the new time leaves it the last one.
        """
        return self.last or next((d for d in self.documents if self.speaks(d["submitted_by"])), None)

    @property
    def after_lift(self) -> str:
        """Lifting a suspension verifies nobody: it returns to what the rule says."""
        if not self.record:
            return "unverified"
        return STATUS_AFTER.get(self.record["status"], "pending")

    def _cases(self) -> list:
        last = self.last
        follows = last is not None and STATUS_AFTER[last["status"]] == self.status
        groups: dict = {}
        for document in self.documents:
            groups.setdefault((document["submitted_by"], document["status"] == "pending"), []).append(document)
        cases = []
        for (sender, waits), documents in groups.items():
            speaks = self.speaks(sender)
            marks = documents[:MOST_AT_ONCE] if waits else [last_decided(documents)]
            holds_last = last is not None and marks[0]["id"] == last["id"]
            may = self.status != SUSPENDED and not self.own_seat and sender != self.reviewer
            # Decided already: approve again unless that stands, and decide the last one again while
            # the status does not follow it. A verified organisation is closed by a suspension.
            cases.append(
                Case(
                    sender=sender,
                    documents=documents,
                    marks=marks,
                    speaks=speaks,
                    last=holds_last,
                    approve=may and (waits or (speaks and not (follows and self.status == "verified"))),
                    reject=may and (waits or (holds_last and not follows)),
                    after_approve=STATUS_AFTER["approved"] if speaks else self.status,
                    after_reject=STATUS_AFTER["rejected"] if speaks else self.status,
                )
            )
        # What waits comes first, except when nothing was sent since a last decision the status does not follow.
        sent = max((str(c.marks[0]["submitted_at"]) for c in cases if c.waits), default="")
        unfinished = last is not None and not follows and decided_at(last) > sent
        return sorted(cases, key=lambda c: (not (unfinished and c.last), not c.waits))
