"""What the Sifter team can decide about an organisation, worked out from what is stored.

No reads and no writes here: ``routes/organisation_review_routes.py`` does those.

An organisation has one status (``schools.verification_status``) and each
document its own mark (pending, approved or rejected). A decision is made on one
person's documents and, where they speak for the organisation, sets its status.
"""

import hashlib
import json
from dataclasses import dataclass, field
from typing import Optional

SUSPENDED = "suspended"
OWNER_LEVEL = frozenset({"owner", "institution_admin", "admin"})


def _active(seat: dict) -> bool:
    return seat.get("seat_status") in (None, "active")


@dataclass(frozen=True)
class Case:
    """One person's documents, newest first, and what deciding on them would do."""

    sender: str
    documents: list
    speaks: bool  # False: a claim from outside while the organisation has its own owner or administrator
    approve: bool = False
    reject: bool = False
    after_approve: Optional[str] = None  # the organisation's status afterwards
    after_reject: Optional[str] = None

    def decided_on(self) -> list:
        """The documents one decision marks: all that wait, or else the last one."""
        return [d for d in self.documents if d["status"] == "pending"] or self.documents[:1]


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
        """Changes when the status, a document or its mark does: what the reviewer saw."""
        seen = [
            self.school.get("verification_status"),
            self.school.get("verification_proof_submitted_at"),
            sorted([d["id"], d["status"], d.get("reviewed_at")] for d in self.documents),
        ]
        return hashlib.sha256(json.dumps(seen, default=str).encode()).hexdigest()

    @property
    def own_seat(self) -> bool:
        """The reviewer belongs to this organisation, or claims to."""
        return any(s.get("user_id") == self.reviewer and s.get("seat_status") != "revoked" for s in self.seats)

    def seat_of(self, user_id: str) -> dict:
        return next((s for s in self.seats if s.get("user_id") == user_id), {})

    @property
    def record(self) -> Optional[dict]:
        """The document that carries who suspended or restored the organisation, and why."""
        return next((c.documents[0] for c in self.cases if c.speaks), None)

    @property
    def after_lift(self) -> str:
        """Lifting a suspension verifies nobody: the last document says where things stood."""
        if not self.record:
            return "unverified"
        return {"approved": "verified", "rejected": "rejected"}.get(self.record["status"], "pending")

    def _cases(self) -> list:
        has_team = any(_active(s) and s.get("role") in OWNER_LEVEL for s in self.seats)
        by_sender: dict = {}
        for document in self.documents:
            by_sender.setdefault(document["submitted_by"], []).append(document)
        speaks = {
            sender: not has_team or self.seat_of(sender).get("seat_status") != "invited" for sender in by_sender
        }
        waiting = {s for s, docs in by_sender.items() if any(d["status"] == "pending" for d in docs)}
        last = next((s for s in by_sender if speaks[s]), None)
        cases = []
        for sender, docs in by_sender.items():
            open_now = self.status != SUSPENDED and not self.own_seat and sender != self.reviewer
            others_wait = any(speaks[s] for s in waiting - {sender})
            after_approve = "verified" if speaks[sender] else self.status
            # A verified organisation is not closed over one document; that is what a suspension is for.
            closes = speaks[sender] and self.status != "verified" and not others_wait
            after_reject = "rejected" if closes else self.status
            # Nothing waits: the last document can still be decided again while that changes something.
            again = sender == last and not others_wait and self.status != "verified"
            cases.append(
                Case(
                    sender=sender,
                    documents=docs,
                    speaks=speaks[sender],
                    approve=open_now and (sender in waiting or again),
                    reject=open_now
                    and (sender in waiting or (again and (docs[0]["status"], self.status) != ("rejected", "rejected"))),
                    after_approve=after_approve,
                    after_reject=after_reject,
                )
            )
        return cases
