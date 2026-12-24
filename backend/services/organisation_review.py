"""What the Sifter team can decide about an organisation, worked out from what is stored.

No reads and no writes here: ``routes/organisation_review_routes.py`` does those.

An organisation has one status (``schools.verification_status``) and each
document its own mark (pending, approved or rejected).

The rule, in ``last_decision``: the status follows the last decision, by the
time it was made, on any of the organisation's documents. Approved is verified,
rejected is rejected. Only a decision about the document of a claim that is not
a seat is left out, see ``counts``. A document that waits changes nothing, and
neither does a suspension: it never touches a mark or its time. What is offered,
what the page says a decision does, what is written, what lifting a suspension
gives and who may set up another organisation
(``services/organisation_status.py``) all come from this rule, so a decision of
which only the mark was saved shows as one the status does not follow.
"""

import hashlib
import json
from dataclasses import dataclass, field
from typing import Optional

SUSPENDED = "suspended"
OWNER_LEVEL = frozenset({"owner", "institution_admin", "admin"})
STATUS_AFTER = {"approved": "verified", "rejected": "rejected"}
CLAIM_ROLE = "educator"  # every claim starts with this role
# Stored with a decision that is not one on the organisation. Its sender can read it.
DOCUMENT_ONLY = "This decision is about this document only, not about the organisation."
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


def _claim_only(seats: list, sender: str) -> Optional[str]:
    """"waiting" or "ended" when this person has a claim and, as far as is stored, never had a seat.

    A seat that has or had another role was more than a claim. An ended
    ``educator`` seat can be either: a claim that ended, or a colleague whose
    role was changed before they left.
    """
    seat = next((s for s in seats if s.get("user_id") == sender), {})
    if seat.get("seat_status") == "invited":
        return "waiting"
    return "ended" if seat.get("seat_status") == "revoked" and seat.get("role") == CLAIM_ROLE else None


def speaks_for(seats: list, sender: str) -> bool:
    """Whether a new decision on this person's document is one on the organisation.

    A claim decides about an organisation only while that has no owner or
    administrator of its own.
    """
    return _claim_only(seats, sender) is None or not any(_active(s) and s.get("role") in OWNER_LEVEL for s in seats)


def about_document_only(document: dict) -> bool:
    return str(document.get("review_note") or "").endswith(DOCUMENT_ONLY)


def reason_in(note: Optional[str]) -> str:
    """What staff wrote, without the sentence that only a decision itself adds or leaves out."""
    text = (note or "").strip()
    while text.endswith(DOCUMENT_ONLY):
        text = text.removesuffix(DOCUMENT_ONLY).strip()
    return text


def counts(document: dict, seats: list) -> bool:
    """Whether the decision on this document is one on the organisation.

    One that was stored as about the document only never is, whatever seat its
    sender has now, until staff decide on the document again. Any other always
    is, unless its sender only has a claim. Of an ended claim, an approval
    verified the organisation when it was made, so it still counts; a rejection
    counts for nothing, because it cannot be told whose it was.
    """
    if about_document_only(document):
        return False
    sender = document["submitted_by"]
    return speaks_for(seats, sender) or (document["status"] == "approved" and _claim_only(seats, sender) == "ended")


def last_decision(documents: list, seats: list) -> Optional[dict]:
    """The document with the last decision on the organisation."""
    return last_decided([d for d in documents if counts(d, seats)])


@dataclass(frozen=True)
class Case:
    """One person's documents that wait, or the ones already decided, newest first."""

    sender: str
    documents: list
    marks: list  # the documents a decision here marks: those that wait, or the one decided on last
    speaks: bool  # False: a decision here is about the documents only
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
        """Changes when the status, a document, its decision or its sender's say does: what the reviewer saw."""
        seen = [
            self.school.get("verification_status"),
            self.school.get("verification_proof_submitted_at"),
            sorted(
                [d["id"], *(d.get(k) for k in ("status", "reviewed_at", "reviewed_by", "review_note")),
                 self.speaks(d["submitted_by"]), counts(d, self.seats)]
                for d in self.documents
            ),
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
    def follows(self) -> bool:
        """Whether the status is what the last decision says."""
        return self.last is not None and STATUS_AFTER[self.last["status"]] == self.status

    @property
    def record(self) -> Optional[dict]:
        """The document that carries who suspended or restored the organisation, and why."""
        return self.last or next(
            (d for d in self.documents if d["status"] == "pending" and self.speaks(d["submitted_by"])), None
        )

    @property
    def after_lift(self) -> str:
        """Lifting a suspension verifies nobody: it returns to what the rule says."""
        if not self.record:
            return "unverified"
        return STATUS_AFTER.get(self.record["status"], "pending")

    def to_correct(self, before: "Review") -> Optional[str]:
        """The status to write when a decision made since ``before`` was read is not followed, or None.

        A suspension stays, and so does a review that a new document started.
        """
        last = self.last
        if last is None or any((d["id"], d.get("reviewed_at")) == (last["id"], last.get("reviewed_at")) for d in before.documents):
            return None
        started = [r.school.get("verification_proof_submitted_at") for r in (before, self)]
        if self.status == SUSPENDED or (self.status == "pending" and started[0] != started[1]):
            return None
        status = STATUS_AFTER[last["status"]]
        return status if status != self.status else None

    def _cases(self) -> list:
        last, follows = self.last, self.follows
        groups: dict = {}
        for document in self.documents:
            groups.setdefault((document["submitted_by"], document["status"] == "pending"), []).append(document)
        cases = []
        for (sender, waits), documents in groups.items():
            may_reject = self.speaks(sender)
            decided = [d for d in documents if counts(d, self.seats)] or documents
            marks = documents[:MOST_AT_ONCE] if waits else [last_decided(decided)]
            speaks = may_reject or (not waits and counts(marks[0], self.seats))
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
                    reject=may and (waits or (may_reject and holds_last and not follows)),
                    after_approve=STATUS_AFTER["approved"] if speaks else self.status,
                    after_reject=STATUS_AFTER["rejected"] if speaks else self.status,
                )
            )
        # What waits comes first, except when nothing was sent since a last decision the status does not follow.
        sent = max((str(c.marks[0]["submitted_at"]) for c in cases if c.waits), default="")
        unfinished = last is not None and not follows and decided_at(last) > sent
        return sorted(cases, key=lambda c: (not (unfinished and c.last), not c.waits))
