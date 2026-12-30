"""Setting up or claiming another organisation follows the status of the ones a person has.

Requests go through the router and the installed database client.
"""

import ast
import copy
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

import routes.institutions_routes as ir
import routes.organisation_registration_routes as org
import tests.client_over_http as over_http
from auth import Auth
from services.organisation_review import DOCUMENT_ONLY
from services.organisation_status import REGISTRATION_NOT_CHECKED

ADDRESS = "1 Main Street, Lagos"
NEW = {"organizationName": "New School", "organizationType": "secondary_school", "address": ADDRESS, "role": "owner"}
SENT = "institution_verification_submissions"
SEATS = "institution_members"
INVITES = "institution_member_invites"
OWNER_LEVEL = ["owner", "institution_admin", "admin"]
STAFF = ["educator", "counsellor", "provisioning_manager", "data_viewer", "dean", "hod", "course_advisor"]


def _school(school_id, name, status, **more):
    return {
        "id": school_id, "name": name, "institution_type": "secondary_school", "address": ADDRESS,
        "school_code": f"{school_id}-code", "verification_status": status, **more,
    }


def _seat(user_id, school_id, role="owner", seat_status="active", **more):
    return {
        "id": f"{user_id}-{school_id}", "user_id": user_id, "school_id": school_id,
        "role": role, "seat_status": seat_status, "verified": True, "created_at": "2026-01-01", **more,
    }


@pytest.fixture
def world(monkeypatch):
    holds = over_http._holds
    monkeypatch.setattr(
        over_http, "_holds",
        lambda row, column, rule: str(row.get(column) or "").lower() == rule[6:].lower()
        if rule.startswith("ilike.") else holds(row, column, rule),
    )
    me = {
        "id": "u1", "account_type": "pending", "email": "me@example.test", "token_version": 0,
        "session_version": 0, "admin_access_granted_at": "2026-01-01T00:00:00Z",
    }
    server = over_http.Server(
        users=[me],
        schools=[
            _school("s1", "First School", "claimed"),
            _school("listed", "Listed School", "unverified"),
            _school("good", "Good School", "verified"),
        ],
        institution_members=[_seat("u1", "s1"), _seat("boss", "good")],
    )
    monkeypatch.setattr(ir, "_svc", lambda: server.client)
    monkeypatch.setattr(ir, "db", SimpleNamespace(get_service_client=lambda: server.client))
    monkeypatch.setattr(ir, "_clear_work_stack", lambda _user: None)
    monkeypatch.setattr(ir, "forget_devices", lambda *_a, **_k: None)
    monkeypatch.setattr(ir, "confirmed_email", lambda user, proof: user["email"] if proof else None)
    app = FastAPI()
    app.include_router(ir.router, dependencies=[Depends(org.registration_gate)])
    app.include_router(org.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: dict(me)
    server.api = TestClient(app)
    return server


def _status(world, status, role="owner", seat_status="active"):
    world.tables["schools"][0]["verification_status"] = status
    world.tables[SEATS][0].update(role=role, seat_status=seat_status)


def _verify(world, **claim):
    return world.api.post("/api/institutions/verify", json={**NEW, **claim})


def _refused(world, answer_of, code=409):
    before = copy.deepcopy(world.tables)
    answer = answer_of()
    assert answer.status_code == code, answer.text
    world.tables.setdefault(INVITES, [])
    before.setdefault(INVITES, [])
    before.setdefault(SENT, [])
    world.tables.setdefault(SENT, [])
    assert world.tables == before
    return answer.json()["detail"]


def _registration(world):
    return world.api.get("/api/institutions/me/registration").json()["data"]


TARGETS = {
    "a new organisation": NEW,
    "a listed organisation, by id": {"organizationId": "listed", "city": "Ikeja"},
    "a listed organisation, by name": {"organizationName": "Listed School"},
}


@pytest.mark.parametrize("claim", TARGETS.values(), ids=TARGETS)
@pytest.mark.parametrize("role", OWNER_LEVEL)
@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_an_owner_waits_until_the_first_organisation_is_cleared(world, status, role, claim):
    _status(world, status, role)
    detail = _refused(world, lambda: _verify(world, **claim))
    assert "First School" in detail and "until the Sifter team clears it" in detail
    assert ("Send another document in Verification" in detail) == (status == "rejected")
    assert "essage the Sifter team" in detail
    assert _registration(world) == {"allowed": False, "reason": detail, "canSendDocument": status == "rejected"}


@pytest.mark.parametrize("asked", ["owner", "counsellor", None])
def test_the_role_asked_for_does_not_matter(world, asked):
    _status(world, "rejected")
    _refused(world, lambda: _verify(world, role=asked))


@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_a_waiting_claim_counts_whatever_its_role(world, status):
    _status(world, status, "educator", "invited")
    detail = _refused(world, lambda: _verify(world))
    assert "Verification," not in detail and "Message the Sifter team" in detail
    assert _registration(world)["canSendDocument"] is False


@pytest.mark.parametrize("claim", TARGETS.values(), ids=TARGETS)
@pytest.mark.parametrize("status", [None, "unverified", "claimed", "pending", "verified", "revoked"])
def test_owners_of_open_organisations_register_as_before(world, status, claim):
    _status(world, status)
    assert _registration(world) == {"allowed": True, "reason": None, "canSendDocument": False}
    assert _verify(world, **claim).json()["success"] is True
    assert len([s for s in world.tables[SEATS] if s["user_id"] == "u1"]) == 2


@pytest.mark.parametrize("role", STAFF)
@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_staff_are_not_held(world, status, role):
    _status(world, status, role)
    assert _verify(world).json()["success"] is True


@pytest.mark.parametrize("seat_status", ["revoked", "suspended"])
def test_a_seat_that_ended_does_not_hold(world, seat_status):
    _status(world, "rejected", seat_status=seat_status)
    assert _verify(world).json()["success"] is True


def test_someone_without_a_seat_registers(world):
    world.tables[SEATS].pop(0)
    assert _verify(world).json()["success"] is True


def test_every_organisation_of_the_person_counts(world):
    world.tables["schools"].insert(0, _school("s0", "Second School", "suspended"))
    world.tables[SEATS].insert(0, _seat("u1", "s0"))
    _status(world, "claimed")
    world.tables["schools"][1]["verification_status"] = "verified"
    world.tables["schools"][0]["verification_status"] = "suspended"
    assert "Second School is suspended" in _refused(world, lambda: _verify(world))


def test_only_the_organisation_verification_opens_is_offered_a_document(world):
    _status(world, "rejected")
    world.tables[SEATS].insert(0, _seat("u1", "good"))  # the server answers rows in order: this one opens
    detail = _refused(world, lambda: _verify(world))
    assert "Send another document" not in detail
    assert _registration(world)["canSendDocument"] is False


def test_a_seat_without_a_status_counts_as_active(world):
    _status(world, "rejected", seat_status=None)
    _refused(world, lambda: _verify(world))


@pytest.mark.parametrize("statuses, named", [
    (("pending", "rejected", "suspended"), "Third School is suspended"),
    (("suspended", "rejected", "pending"), "First School is suspended"),
    (("pending", "rejected", "verified"), "The verification of Second School was not accepted"),
    (("rejected", "verified", "rejected"), "The verification of First School was not accepted"),
])
def test_one_organisation_is_named_whatever_order_they_are_read_in(world, statuses, named):
    names = ["First School", "Second School", "Third School"]
    world.tables["schools"] = [_school(f"s{i}", names[i], status) for i, status in enumerate(statuses)]
    world.tables[SEATS] = [_seat("u1", f"s{i}") for i in range(3)]
    _sent(world, ("u1", "rejected"))
    world.tables[SENT][0]["school_id"] = "s0"
    for _ in range(2):
        assert named in _refused(world, lambda: _verify(world))
        world.tables["schools"].reverse()
        world.tables[SEATS].reverse()


def test_organisations_with_one_status_are_named_in_alphabetical_order(world):
    world.tables["schools"] = [_school("s0", "Zenith School", "rejected"), _school("s1", "Alpha School", "rejected")]
    world.tables[SEATS] = [_seat("u1", "s0"), _seat("u1", "s1")]
    assert "The verification of Alpha School was" in _refused(world, lambda: _verify(world))


def test_the_official_name_is_used_where_there_is_one(world):
    _status(world, "rejected")
    world.tables["schools"][0]["official_name"] = "First School of Lagos"
    assert "The verification of First School of Lagos was" in _refused(world, lambda: _verify(world))


def test_an_unknown_organisation_id_is_looked_up_by_name(world):
    _status(world, "rejected")
    assert _verify(world, organizationId="gone", organizationName="First School").json()["success"] is True
    _refused(world, lambda: _verify(world, organizationId="gone", organizationName="Listed School"))


def test_an_old_document_matters_only_while_the_organisation_is_under_review(world):
    _status(world, "claimed")
    _sent(world, ("u1", "rejected"))
    assert _verify(world).json()["success"] is True


def _sent(world, *rows):
    world.tables[SENT] = [
        {"id": f"d{i}", "school_id": "s1", "submitted_by": by, "status": status, "submitted_at": f"2026-01-0{i + 1}"}
        for i, (by, status) in enumerate(rows)
    ]


@pytest.mark.parametrize(
    "rows, allowed",
    [
        ([("u1", "pending")], True),
        ([("u1", "pending"), ("u1", "pending")], True),
        ([("u1", "rejected"), ("u1", "pending")], False),
        ([("u1", "rejected")], False),
        ([("u1", "rejected"), ("u1", "approved"), ("u1", "pending")], True),
        ([("u1", "approved"), ("u1", "rejected"), ("u1", "pending")], False),
        ([("partner", "rejected"), ("u1", "pending")], False),
        ([("claimant", "rejected"), ("u1", "pending")], True),
        ([("teacher", "rejected"), ("u1", "pending")], False),  # has a seat, and may have been an administrator
    ],
)
def test_a_new_document_does_not_clear_a_rejection(world, rows, allowed):
    _status(world, "pending")
    world.tables[SEATS] += [
        _seat("partner", "s1"), _seat("teacher", "s1", "educator"), _seat("claimant", "s1", "educator", "invited")
    ]
    _sent(world, *rows)
    assert _registration(world)["allowed"] is allowed
    if allowed:
        assert _verify(world).json()["success"] is True
    else:
        assert "was not accepted, and First School is under review" in _refused(world, lambda: _verify(world))
        world.tables["schools"][0]["verification_status"] = "verified"
        assert _verify(world).json()["success"] is True


@pytest.mark.parametrize("by, allowed", [("u1", False), ("partner", True)])
def test_a_waiting_claim_answers_for_its_own_documents(world, by, allowed):
    _status(world, "pending", "educator", "invited")
    world.tables[SEATS].append(_seat("partner", "s1"))
    _sent(world, (by, "rejected"), ("u1", "pending"))
    assert _registration(world)["allowed"] is allowed


COLLEAGUES = {
    "still an owner": ("owner", "active"), "an administrator": ("admin", "active"), "left": ("owner", "revoked"),
    "another role now": ("counsellor", "active"), "another role, then left": ("counsellor", "revoked"),
    "educator, then left": ("educator", "revoked"),
    "paused": ("owner", "suspended"), "no seat": None,
}
MINE = {"owner": ("owner", "active"), "administrator": ("admin", "active"), "waiting claim": ("educator", "invited")}


@pytest.mark.parametrize("mine", MINE.values(), ids=MINE)
@pytest.mark.parametrize("seat", COLLEAGUES.values(), ids=COLLEAGUES)
def test_an_approved_document_counts_whatever_the_seat_of_its_sender_is_now(world, seat, mine):
    _status(world, "pending", *mine)
    if seat:
        world.tables[SEATS].append(_seat("colleague", "s1", *seat))
    _sent(world, ("u1", "rejected"), ("colleague", "approved"), ("u1", "pending"))
    assert _registration(world) == {"allowed": True, "reason": None, "canSendDocument": False}
    assert _verify(world).json()["success"] is True


@pytest.mark.parametrize("seat", COLLEAGUES.values(), ids=COLLEAGUES)
def test_a_rejected_document_counts_like_an_approved_one(world, seat):
    """Except of an ended educator seat, which may have been only a claim."""
    _status(world, "pending")
    if seat:
        world.tables[SEATS].append(_seat("colleague", "s1", *seat))
    _sent(world, ("u1", "approved"), ("colleague", "rejected"), ("u1", "pending"))
    assert _registration(world)["allowed"] is (seat == ("educator", "revoked"))


@pytest.mark.parametrize("seat", COLLEAGUES.values(), ids=COLLEAGUES)
def test_a_decision_about_a_document_only_never_answers_for_an_owner(world, seat):
    """Whatever seat its sender has now."""
    _status(world, "pending")
    if seat:
        world.tables[SEATS].append(_seat("colleague", "s1", *seat))
    _sent(world, ("u1", "rejected"), ("colleague", "approved"), ("u1", "pending"))
    assert _registration(world)["allowed"] is True
    world.tables[SENT][1]["review_note"] = DOCUMENT_ONLY
    assert _registration(world)["allowed"] is False
    _sent(world, ("u1", "approved"), ("colleague", "rejected"), ("u1", "pending"))
    world.tables[SENT][1]["review_note"] = f"No stamp {DOCUMENT_ONLY}"
    assert _registration(world)["allowed"] is True


@pytest.mark.parametrize("claim", ["educator", "owner"])
@pytest.mark.parametrize("mine", [("owner", "active"), ("admin", "active"), ("owner", None)], ids=str)
def test_a_decision_on_a_waiting_claim_is_not_one_on_the_organisation(world, mine, claim):
    _status(world, "pending", *mine)
    world.tables[SEATS].append(_seat("claimant", "s1", claim, "invited"))
    _sent(world, ("claimant", "rejected"), ("u1", "pending"))
    assert _registration(world)["allowed"] is True
    _sent(world, ("u1", "rejected"), ("claimant", "approved"), ("u1", "pending"))
    assert _refused(world, lambda: _verify(world)).startswith("The last document from First School's own team")
    _sent(world, ("u1", "rejected"), ("u1", "approved"), ("claimant", "rejected"), ("u1", "pending"))
    assert _registration(world)["allowed"] is True
    world.tables[SENT][1]["status"] = "rejected"
    world.tables["schools"][0]["verification_status"] = "verified"
    assert _verify(world).json()["success"] is True


@pytest.mark.parametrize("decided, allowed", [(("rejected", "approved"), True), (("approved", "rejected"), False)])
def test_a_waiting_claim_is_cleared_by_its_own_approval(world, decided, allowed):
    _status(world, "pending", "educator", "invited")
    world.tables[SEATS].append(_seat("partner", "s1"))
    _sent(world, ("u1", decided[0]), ("u1", decided[1]), ("partner", "pending"))
    assert _registration(world)["allowed"] is allowed


@pytest.mark.parametrize("seat", COLLEAGUES.values(), ids=COLLEAGUES)
def test_a_rejection_after_an_approval_still_holds(world, seat):
    _status(world, "pending")
    if seat:
        world.tables[SEATS].append(_seat("colleague", "s1", *seat))
    _sent(world, ("colleague", "approved"), ("u1", "rejected"), ("colleague", "pending"))
    _refused(world, lambda: _verify(world))
    world.tables["schools"][0]["verification_status"] = "verified"
    assert _verify(world).json()["success"] is True


@pytest.mark.parametrize("first, second, decided, allowed", [
    ("approved", "rejected", ("2026-03-05", "2026-03-01"), True),
    ("approved", "rejected", ("2026-03-01", "2026-03-05"), False),
    ("rejected", "approved", ("2026-03-05", "2026-03-01"), False),
    ("rejected", "approved", ("2026-03-05", None), False),  # without its own time, the day it was sent
    ("approved", "rejected", (None, None), False),
])
def test_the_last_document_is_the_one_decided_last(world, first, second, decided, allowed):
    _status(world, "pending")
    _sent(world, ("u1", first), ("u1", second), ("u1", "pending"))
    for row, day in zip(world.tables[SENT], decided):
        row["reviewed_at"] = day
    for _ in range(2):
        assert _registration(world)["allowed"] is allowed
        world.tables[SENT].reverse()  # the order they are read in
        for i, row in enumerate(world.tables[SENT]):
            row["id"] = f"d{i}"


def test_the_decision_and_its_day_are_asked_for(world, monkeypatch):
    """The in-memory server answers with whole rows, so the columns are checked here."""
    asked, matches = [], over_http._matches

    def noting(row, params):
        if "submitted_by" in row:
            asked.append(set(dict(params)["select"].split(",")))
        return matches(row, params)

    monkeypatch.setattr(over_http, "_matches", noting)
    _status(world, "pending")
    _sent(world, ("u1", "rejected"))
    _registration(world)
    assert asked == [{"submitted_by", "status", "submitted_at", "reviewed_at", "review_note"}]


@pytest.mark.parametrize("sent, allowed", [(("approved", "rejected"), True), (("rejected", "approved"), False)])
def test_only_this_organisations_documents_are_read(world, sent, allowed):
    _status(world, "pending")
    _sent(world, ("u1", sent[0]), ("u1", sent[1]))
    world.tables[SENT][1]["school_id"] = "good"
    assert _registration(world)["allowed"] is allowed


@pytest.mark.parametrize("mine, said", [
    (("owner", "active"), "The last document from First School's own team that the Sifter team decided on was not accepted"),
    (("educator", "invited"),
     "The last document you sent that the Sifter team decided on for First School was not accepted"),
])
def test_the_reason_says_which_documents_were_looked_at(world, mine, said):
    _status(world, "pending", *mine)
    _sent(world, ("u1", "rejected"), ("u1", "pending"))
    assert _refused(world, lambda: _verify(world)).startswith(said)


def test_a_document_can_still_be_sent_for_the_first_organisation(world):
    _status(world, "rejected")
    proof = {"proof": ("cac.pdf", b"%PDF-1.7", "application/pdf")}
    assert world.api.post("/api/institutions/verification-proof", files=proof).status_code == 200
    assert world.tables["schools"][0]["verification_status"] == "pending"


@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_opening_the_same_organisation_again_is_not_a_new_one(world, status):
    _status(world, status)
    for claim in ({"organizationId": "s1"}, {"organizationName": "First School"}):
        assert _verify(world, **claim).json()["success"] is True
    assert len(world.tables[SEATS]) == 2


def test_the_same_name_at_another_address_is_a_new_one(world):
    _status(world, "rejected")
    _refused(world, lambda: _verify(world, organizationName="First School", address="99 Other Road, Kano"))


@pytest.mark.parametrize("table", [SEATS, "schools", SENT])
def test_an_unread_status_saves_nothing(world, table):
    _status(world, "pending")
    real = org.registration_hold

    def with_table_down(*args, **kwargs):
        world.broken.add(("GET", table))
        try:
            return real(*args, **kwargs)
        finally:
            world.broken.clear()

    org.registration_hold = with_table_down
    try:
        assert _refused(world, lambda: _verify(world), 503) == REGISTRATION_NOT_CHECKED
        assert world.api.get("/api/institutions/me/registration").status_code == 503
    finally:
        org.registration_hold = real


def test_an_unread_verification_target_saves_nothing(world, monkeypatch):
    _status(world, "rejected")
    real = org.registration_hold

    def then_seats_go_down(*args, **kwargs):
        hold = real(*args, **kwargs)
        world.broken.add(("GET", SEATS))
        return hold

    monkeypatch.setattr(org, "registration_hold", then_seats_go_down)
    assert _refused(world, lambda: _verify(world), 503) == REGISTRATION_NOT_CHECKED


def test_an_organisation_that_is_not_there_counts_as_unread(world):
    world.tables["schools"].pop(0)
    assert _refused(world, lambda: _verify(world), 503) == REGISTRATION_NOT_CHECKED


def _invite(world, role, school_id="good", by="boss"):
    world.tables[INVITES] = [{
        "id": "00000000-0000-4000-8000-000000000001", "school_id": school_id, "invited_email": "me@example.test",
        "role": role, "status": "pending", "invited_by": by, "expires_at": "2999-01-01T00:00:00+00:00",
    }]


JOINS = {
    "accept": lambda world: world.api.post(
        "/api/institutions/me/invitations/00000000-0000-4000-8000-000000000001/accept", json={"emailProof": "yes"}
    ),
    "claim": lambda world: _verify(world, organizationId=_inviting(world), emailProof="yes"),
    "claim by name": lambda world: _verify(
        world, organizationName=next(s["name"] for s in world.tables["schools"] if s["id"] == _inviting(world)),
        emailProof="yes",
    ),
}
EARLIER = [
    (None, None), ("educator", "active"), ("counsellor", "active"), ("admin", "active"), ("institution_admin", "active"),
    ("educator", None), ("owner", "revoked"), ("educator", "revoked"), ("owner", "suspended"), ("admin", "suspended"),
    ("educator", "invited"), ("owner", "invited"),
]


def _inviting(world):
    return world.tables[INVITES][0]["school_id"]


def _in_good_school(world):
    return next(
        ((s["role"], s["seat_status"]) for s in world.tables[SEATS] if (s["user_id"], s["school_id"]) == ("u1", "good")),
        None,
    )


@pytest.mark.parametrize("join", JOINS.values(), ids=JOINS)
@pytest.mark.parametrize("earlier", EARLIER, ids=str)
@pytest.mark.parametrize("status", ["rejected", "suspended"])
def test_an_invitation_to_own_another_organisation_waits(world, status, earlier, join):
    """Whatever seat the person has or had there."""
    _status(world, status)
    if earlier[0]:
        world.tables[SEATS].append(_seat("u1", "good", *earlier))
    _invite(world, "owner")
    assert "become an owner of one" in _refused(world, lambda: join(world))
    world.tables["schools"][0]["verification_status"] = "verified"
    assert join(world).json()["success"] is True  # the invitation was kept
    assert _in_good_school(world) == ("owner", "active")


@pytest.mark.parametrize("join", JOINS.values(), ids=JOINS)
@pytest.mark.parametrize("earlier", [None, "active", "revoked", "invited"])
@pytest.mark.parametrize("role", ["institution_admin", "admin", *STAFF])
def test_an_invitation_to_another_role_still_works(world, role, earlier, join):
    _status(world, "rejected")
    if earlier:
        world.tables[SEATS].append(_seat("u1", "good", "data_viewer", earlier))
    _invite(world, role)
    assert join(world).json()["success"] is True
    assert _in_good_school(world) == (role, "active")


@pytest.mark.parametrize("join", JOINS.values(), ids=JOINS)
@pytest.mark.parametrize("earlier", EARLIER[1:], ids=str)
def test_an_invitation_that_cannot_be_read_saves_nothing(world, earlier, join):
    _status(world, "rejected")
    world.tables[SEATS].append(_seat("u1", "good", *earlier))
    _invite(world, "owner")
    world.broken.add(("GET", INVITES))
    assert _refused(world, lambda: join(world), 503) == REGISTRATION_NOT_CHECKED


@pytest.mark.parametrize("invited", [None, "expired", "revoked", "no proof"])
@pytest.mark.parametrize(
    "earlier, code", [(("educator", "active"), 200), (("educator", "invited"), 409), (("owner", "revoked"), 409)]
)
def test_without_an_open_invitation_an_earlier_seat_stays_as_it_is(world, earlier, code, invited):
    _status(world, "rejected")
    world.tables[SEATS].append(_seat("u1", "good", *earlier))
    if invited:
        _invite(world, "owner")
    if invited == "expired":
        world.tables[INVITES][0]["expires_at"] = "2020-01-01T00:00:00+00:00"
    if invited == "revoked":
        world.tables[INVITES][0]["status"] = "revoked"
    proof = {} if invited == "no proof" else {"emailProof": "yes"}
    answer = _verify(world, organizationId="good", **proof)
    assert answer.status_code == code
    if code == 409:  # what the route tells anyone in that place
        assert "already has administrators" in answer.json()["detail"]
    assert _in_good_school(world) == earlier


@pytest.mark.parametrize("join", JOINS.values(), ids=JOINS)
def test_owning_the_organisation_that_invites_is_not_another_one(world, join):
    _status(world, "pending", "educator", "invited")
    _sent(world, ("u1", "rejected"))
    world.tables[SEATS].append(_seat("partner", "s1"))
    _invite(world, "owner", "s1", "partner")
    assert join(world).json()["success"] is True


@pytest.mark.parametrize("join", JOINS.values(), ids=JOINS)
@pytest.mark.parametrize("seat_status", ["active", None])
def test_an_owner_who_is_invited_again_keeps_the_seat(world, seat_status, join):
    _status(world, "rejected")
    world.tables[SEATS].append(_seat("u1", "good", seat_status=seat_status))
    _invite(world, "owner")
    assert join(world).json()["success"] is True


def test_someone_elses_invitation_is_not_described(world):
    _status(world, "rejected")
    _invite(world, "owner")
    world.tables[INVITES][0]["invited_email"] = "other@example.test"
    assert _refused(world, lambda: JOINS["accept"](world), 404) == ir.NOT_YOUR_INVITATION
    no_proof = "/api/institutions/me/invitations/00000000-0000-4000-8000-000000000001/accept"
    world.tables[INVITES][0]["invited_email"] = "me@example.test"
    assert _refused(world, lambda: world.api.post(no_proof), 403) == ir.CONFIRM_EMAIL_FIRST


def test_a_request_the_route_cannot_read_is_answered_by_the_route(world):
    _status(world, "rejected")
    assert world.api.post("/api/institutions/verify", json={"organizationName": ["x"]}).status_code == 422
    assert world.api.post("/api/institutions/me/invitations/not-an-id/accept", json={"emailProof": "yes"}).status_code == 404
    _refused(world, lambda: world.api.post("/api/institutions/verify"))


def test_the_app_itself_checks_first(world, monkeypatch):
    from main import app

    me = dict(world.tables["users"][0])
    monkeypatch.setitem(app.dependency_overrides, Auth.get_current_user, lambda: me)
    world.api = TestClient(app)
    _status(world, "rejected")
    _refused(world, lambda: _verify(world))
    _invite(world, "owner")
    _refused(world, lambda: JOINS["accept"](world))
    assert _registration(world)["allowed"] is False


def test_every_route_behind_the_check_already_asks_who_is_calling():
    def asks(dependant):
        return dependant.call is Auth.get_current_user or any(map(asks, dependant.dependencies))

    assert [r.path for r in ir.router.routes if not asks(r.dependant)] == []


def test_only_the_two_checked_routes_give_a_seat():
    """A new way to a seat needs the same check."""
    source = Path(ir.__file__).read_text(encoding="utf-8")
    callers = {
        node.name
        for node in ast.walk(ast.parse(source))
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        and any(
            isinstance(call, ast.Call) and getattr(call.func, "id", "") in {"_attach_member", "_seat_from_invite"}
            for call in ast.walk(node)
        )
    }
    assert callers == {"_seat_from_invite", "submit_verification", "accept_invitation"}
    backend = Path(ir.__file__).parents[1]
    writes = re.compile(r'table\("institution_members"\)\s*\.(insert|upsert|update)\(')
    files = [p for folder in (backend, backend / "routes", backend / "services") for p in folder.glob("*.py")]
    assert [p.name for p in files if writes.search(p.read_text(encoding="utf-8"))] == ["institutions_routes.py"]


def _between(world, monkeypatch, step, change):
    """Run ``change`` right after ``step`` of joining, as another request could."""
    real, invitation = getattr(ir, step), world.tables[INVITES][0]

    def then(*args, **kwargs):
        answer = real(*args, **kwargs)
        if change:
            invitation.update(change)
            change.clear()
        return answer

    monkeypatch.setattr(ir, step, then)


@pytest.mark.parametrize("join", [JOINS["accept"], JOINS["claim"]], ids=["accept", "claim"])
@pytest.mark.parametrize("step", ["_org_from_school", "_check_other_organisations"])
@pytest.mark.parametrize("change", [{"role": "owner"}, {"role": "admin"}, {"status": "revoked"}], ids=str)
def test_an_invitation_is_taken_as_it_was_checked(world, monkeypatch, change, step, join):
    if step == "_org_from_school" and change != {"role": "owner"}:
        pytest.skip("read again before it is checked")
    _status(world, "rejected")
    _invite(world, "counsellor")
    wanted = {**world.tables[INVITES][0], **change}
    seats, users = copy.deepcopy(world.tables[SEATS]), copy.deepcopy(world.tables["users"])
    _between(world, monkeypatch, step, dict(change))
    answer = join(world)
    assert answer.status_code == 409, answer.text
    assert (world.tables[INVITES], world.tables[SEATS], world.tables["users"]) == ([wanted], seats, users)
