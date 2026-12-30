"""GET /api/institutions/me/team says "no organisation" only when that is true.

The admin app decides which pages exist from this answer, so a lookup that fails
must be a 503, never an empty team. The shared helpers keep returning None on a
failed read for every other caller, where None means "no access".
"""
import asyncio

import pytest
from fastapi import HTTPException

import routes.institutions_routes as ir
from tests.test_institution_review_fixes import _FakeSvc

ME = {"id": "u1", "account_type": "institution_admin"}
SEAT = {"id": "m1", "user_id": "u1", "school_id": "s1", "role": "owner", "seat_status": "active", "verified": True}


@pytest.fixture
def svc(monkeypatch):
    fake = _FakeSvc()
    fake.store.update({
        "institution_members": [dict(SEAT)],
        "schools": [{"id": "s1", "name": "Testville", "institution_type": "secondary_school", "verification_status": "verified"}],
        "users": [{"id": "u1", "username": "Ada", "email": "ada@example.test"}],
        "institution_member_invites": [],
    })
    monkeypatch.setattr(ir, "_svc", lambda: fake)
    return fake


def _team():
    return asyncio.run(ir.get_my_team(current_user=ME)).data


def _break(svc, table, error=None, when=lambda filters: True):
    svc.fail = lambda t, mode, filters: (
        (error or RuntimeError("Server disconnected")) if t == table and mode == "select" and when(filters) else None
    )


def _by(column):
    return lambda filters: any(c == column for _op, c, _v in filters)


def test_a_working_read_keeps_the_shape(svc):
    data = _team()
    assert set(data) == {"organization", "members", "invites", "canInvite"}
    assert data["organization"]["type"] == "secondary_school"
    assert [(m["userId"], m["role"]) for m in data["members"]] == [("u1", "owner")]


@pytest.mark.parametrize("table,when", [
    ("institution_members", _by("user_id")),    # which seat is mine
    ("institution_members", _by("school_id")),  # who else is in the team
    ("schools", lambda filters: True),
    ("users", lambda filters: True),
], ids=["my-seat", "team-seats", "schools", "users"])
def test_a_failed_read_is_a_503_and_not_an_empty_team(svc, table, when):
    _break(svc, table, when=when)
    with pytest.raises(HTTPException) as error:
        _team()
    assert error.value.status_code == 503
    assert "Server disconnected" not in error.value.detail


def test_a_schema_without_seat_status_still_answers_and_its_failed_retry_is_a_503(svc):
    missing = RuntimeError("column institution_members.seat_status does not exist")
    _break(svc, "institution_members", missing, when=_by("seat_status"))
    assert _team()["organization"]["id"] == "s1"
    _break(svc, "institution_members", missing)
    with pytest.raises(HTTPException) as error:
        _team()
    assert error.value.status_code == 503


@pytest.mark.parametrize("seat", [None, "invited", "revoked", "suspended"])
def test_no_active_seat_is_a_true_empty_answer(svc, seat):
    svc.store["institution_members"] = [dict(SEAT, seat_status=seat)] if seat else []
    assert _team() == {"organization": None, "members": [], "invites": [], "canInvite": False}


def test_a_school_that_is_gone_is_not_a_failure(svc):
    svc.store["schools"] = []
    data = _team()
    assert data["organization"] is None and len(data["members"]) == 1


def test_a_failed_invitation_list_does_not_close_the_workspace(svc):
    _break(svc, "institution_member_invites")
    assert _team()["organization"]["id"] == "s1"


def test_every_other_caller_still_reads_a_failure_as_no_access(svc):
    _break(svc, "institution_members")
    assert ir._membership_for_user(ME) is None
    assert ir._membership_for_user(ME, include_pending=True) is None
    assert ir._resolve_org(ME) is None
    with pytest.raises(HTTPException) as error:
        ir._assert_own_institution("me", ME)
    assert error.value.status_code == 403
    with pytest.raises(HTTPException) as error:
        ir._proof_org_for_user(ME)
    assert error.value.status_code == 409
    assert asyncio.run(ir.get_my_organization(current_user=ME)).data is None
    _break(svc, "schools")
    assert ir._org_from_school("s1") is None
