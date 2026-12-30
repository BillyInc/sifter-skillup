"""Two members of the Sifter team decide on one organisation in the same moment.

Every pair of decisions that is on offer, on the same and on different
documents, in every order of their database calls. The rule is written out
again here, without the code under test.
"""

import copy
import itertools
from datetime import datetime
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import routes.institutions_routes as ir
import routes.organisation_review_routes as reviews
from tests.test_organisation_review import ACME, MARK, SAYS, SCHOOLS, SENT, T, _document, _on_offer, _person, _seat
from tests.turns_database import Turns

SEATS = [_seat("owner"), _seat("admin", "admin"), _seat("claimant", "educator", "invited")]
PEOPLE = [_person(name) for name in ("owner", "admin", "claimant", "one", "two")]
# Whose decision is the later one is part of every pair: each pair is also tried the other way round.
CLOCK = {"one": "2026-12-20T10:00:00.000001+00:00", "two": "2026-12-20T10:00:00.000002+00:00"}

NEW = "2026-12-20T10:00:00+00:00"
WORDS = {"verified": "verified", "rejected": "rejected", "suspended": "suspended", "pending": "under review", "unverified": "unverified"}


def _was(document_id, sender, day, mark="pending"):
    decided = {} if mark == "pending" else {"reviewed_at": T[day + 3], "reviewed_by": "earlier"}
    return _document(document_id, sender, day, mark, **decided)


# status, documents
ORGANISATIONS = {
    "two people wait": ("pending", [_was("d1", "owner", 1), _was("d2", "admin", 2)]),
    "verified, two wait": ("verified", [_was("d1", "owner", 1, "approved"), _was("d2", "admin", 2), _was("d3", "owner", 3)]),
    "rejected, one waits": ("rejected", [_was("d1", "owner", 1, "rejected"), _was("d2", "admin", 2)]),
    "a new review": ("pending", [_was("d1", "owner", 1, "approved"), _was("d2", "admin", 2)]),
    "approved, then rejected": ("rejected", [_was("d1", "owner", 1, "approved"), _was("d2", "admin", 2, "rejected")]),
    "two of one person": ("pending", [_was("d1", "owner", 1), _was("d2", "owner", 2)]),
    "a claim waits too": ("pending", [_was("d1", "owner", 1), _was("d2", "claimant", 2)]),
    "suspended, verified before": ("suspended", [_was("d1", "owner", 1, "approved"), _was("d2", "admin", 2)]),
    "suspended, rejected before": ("suspended", [_was("d1", "owner", 1, "rejected")]),
    "suspended during a review": ("suspended", [_was("d1", "owner", 1)]),
    "no document": ("claimed", []),
    "suspended, no document": ("suspended", []),
}


@pytest.fixture
def turns(monkeypatch):
    made = Turns(fixed={"institution_members", "users"})
    asking = []

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat(CLOCK[asking[-1]])

    real = reviews._now
    for module in (reviews, ir):
        monkeypatch.setattr(module, "_svc", lambda: made)
    monkeypatch.setattr(reviews, "log", MagicMock())
    monkeypatch.setattr(reviews, "datetime", Clock)
    monkeypatch.setattr(reviews, "_now", lambda review: asking.append(review.reviewer) or real(review))
    return made


def _look(who="one"):
    return reviews.get_organisation(ACME, {"id": who}).data


def _send(who, action, document, version):
    decision = reviews.Decision(action=action, version=version, documentId=document, reason=f"By {who}")
    try:
        answer = reviews.decide_on_organisation(ACME, {"id": who}, decision)
        return 200, answer.message, answer.data["organisation"]
    except HTTPException as exc:
        return exc.status_code, exc.detail, None


def _rows(status, documents):
    school = {"id": ACME, "name": "Acme", "verification_status": status, "verification_method": "document_upload",
              "verification_proof_submitted_at": max((d["submitted_at"] for d in documents), default=None)}
    newest_first = sorted(copy.deepcopy(documents), key=lambda d: d["submitted_at"], reverse=True)
    return {SCHOOLS: [school], SENT: newest_first, "institution_members": SEATS, "users": PEOPLE}


def _last(turns):
    """The mark of the last decision by time. The claim in these organisations is never one on the organisation."""
    decided = [d for d in turns.tables[SENT] if d["status"] != "pending" and d["submitted_by"] != "claimant"]
    return max(decided, key=lambda d: d["reviewed_at"], default=None)


def _suspend_and_lift(who, version):
    """Two decisions of one person, one after the other."""
    first = _send(who, "suspend", None, version)
    return _send(who, "lift", None, first[2]["version"]) if first[0] == 200 and first[2]["canLift"] else first


def _arrives(turns):
    """A document, as the upload stores it."""
    turns.table(SENT).insert(_document("new", "admin", submitted_at=NEW)).execute()
    ir._start_review(ACME, "document_upload", NEW, pending_seat=False)
    return 200, "", None


def _check(turns, offers, answers, case):
    status, last = turns.tables[SCHOOLS][0]["verification_status"], _last(turns)
    documents = {d["id"]: d for d in turns.tables[SENT]}
    seen = _look()
    wrong = [answer for answer in answers if not isinstance(answer, tuple) or answer[0] not in (200, 409)]
    assert not wrong, (case, wrong)
    if status == "suspended":
        # Whatever was marked stays the last decision, and lifting gives it.
        assert seen["afterLift"] == (SAYS[last["status"]] if last else "pending" if documents else "unverified"), case
    elif last and status != SAYS[last["status"]]:
        # Only when a new document started a review, or when somebody was told that others got ahead on some documents.
        # Either way that decision can be made again.
        assert "new" in documents or any(code == 409 and "of 2 documents" in said for code, said, _ in answers), case
        assert ("approve" if last["status"] == "approved" else "reject", last["id"], SAYS[last["status"]]) in _on_offer(seen), case
    for who, (action, document, _), (code, message, after) in zip(CLOCK, offers, answers):
        if code == 200 and after:  # the answer says what the page shows with it
            assert WORDS[after["status"]] in message or "does not change the organisation's status" in message, case
        if action not in MARK:
            continue
        row = documents[document]
        if code == 409 and message in (reviews.CHANGED, reviews.NOT_OFFERED):  # nothing was saved, and it can be tried again
            assert row["reviewed_at"] != CLOCK[who], case
            if status != "suspended" and row["status"] == "pending":
                names = [document, "new"]  # one decision covers all that one person sent
                assert {(action, name) for name in names} & {offer[:2] for offer in _on_offer(seen)}, case
        elif row["reviewed_at"] == CLOCK[who]:
            assert row["status"] == MARK[action], case


def _every_pair(turns, name, second=None):
    status, documents = ORGANISATIONS[name]
    tables = turns.tables = _rows(status, documents)
    seen = {who: _look(who) for who in CLOCK}
    offers = _on_offer(seen["one"])
    ends = 0
    for mine, theirs in itertools.product(offers, [("other", None, None)] if second else offers):
        actions = [lambda: _send("one", *mine[:2], seen["one"]["version"]),
                   (lambda: second(seen["two"]["version"])) if second else lambda: _send("two", *theirs[:2], seen["two"]["version"])]
        for answers in turns.every_order(tables, *actions):
            _check(turns, (mine, theirs), answers, (name, mine, theirs, answers))
            ends += 1
    return ends


@pytest.mark.parametrize("name", ORGANISATIONS)
def test_two_decisions_at_once_end_where_the_rule_says(turns, name):
    assert _every_pair(turns, name) >= 1


@pytest.mark.parametrize("name", [name for name, (status, _) in ORGANISATIONS.items() if status != "suspended"])
def test_a_suspension_that_is_lifted_during_a_decision(turns, name):
    assert _every_pair(turns, name, lambda version: _suspend_and_lift("two", version)) >= 1


@pytest.mark.parametrize("name", ORGANISATIONS)
def test_a_document_that_arrives_during_a_decision(turns, name):
    assert _every_pair(turns, name, lambda version: _arrives(turns)) >= 1
