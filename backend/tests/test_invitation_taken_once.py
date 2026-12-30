"""An invitation gives one seat, whatever happens around the request that uses it.

Every database request of joining is tried in turn: another request runs just
before it, it is not answered, or it is refused. The answer has to match what is
stored, and an invitation that gave no seat stays open.
"""

import copy
import json

import httpx
import pytest
from fastapi import Request

import routes.institutions_routes as ir
import routes.organisation_registration_routes as registration
from auth import Auth
from services.organisation_status import REGISTRATION_NOT_CHECKED
from tests.test_organisation_registration import (  # noqa: F401 - world is a fixture
    INVITES, JOINS, SEATS, _invite, _seat, _status, world,
)

WAYS = pytest.mark.parametrize("join", [JOINS["accept"], JOINS["claim"]], ids=["accept", "claim"])
DOWN = {"message": "down", "code": "XX000", "hint": None, "details": None}
DUPLICATE = {**DOWN, "message": "duplicate key value violates unique constraint", "code": "23505"}


class Database:
    """The in-memory server with the two uniqueness rules, one request at a time."""

    def __init__(self, world, monkeypatch):  # noqa: F811
        self.world, self.asked, self.before, self.instead = world, [], {}, {}
        transport = httpx.MockTransport(self._answer)
        monkeypatch.setattr(world.client.postgrest.session, "_transport", transport)

    def _taken(self, request, table):
        """Whether the write would break UNIQUE (school, address, status) or (person, school)."""
        rows = self.world.tables.get(table, [])
        sent = json.loads(request.content) if request.method in ("POST", "PATCH") else {}
        if table == SEATS and request.method == "POST":
            return any((r["user_id"], r["school_id"]) == (sent["user_id"], sent["school_id"]) for r in rows)
        if table == INVITES and request.method == "PATCH":
            copies = copy.deepcopy(rows)
            self.world._answer(request)
            keys = [(r["school_id"], r["invited_email"], r["status"]) for r in rows]
            for row, was in zip(rows, copies):
                row.clear()
                row.update(was)
            return len(set(keys)) < len(keys)
        return False

    def _answer(self, request):
        table, number = request.url.path.rsplit("/", 1)[-1], len(self.asked)
        self.asked.append((request.method, table))
        if number in self.before:
            self.before.pop(number)()
        how = self.instead.get(number)
        if how == "refused":
            return httpx.Response(500, json=DOWN)
        if self._taken(request, table):
            return httpx.Response(409, json=DUPLICATE)
        answer = self.world._answer(request)
        if how == "lost":
            raise httpx.ReadTimeout("no reply", request=request)
        return answer


@pytest.fixture
def database(world, monkeypatch):  # noqa: F811
    _status(world, "verified")
    _invite(world, "counsellor")
    _signed_in_as_the_caller(world)
    return Database(world, monkeypatch)


def _seats(world, *people):  # noqa: F811
    return [(s["user_id"], s["role"]) for s in world.tables[SEATS]
            if s["school_id"] == "good" and s["user_id"] in (people or ("u1",)) and s["seat_status"] == "active"]


def _joined(answer):
    return answer.status_code == 200 and answer.json()["success"]


def _asked(world, database, join):  # noqa: F811
    """What one undisturbed join asks the database; everything is put back afterwards."""
    before = copy.deepcopy(world.tables)
    assert _joined(join(world))
    asked, database.asked = database.asked, []
    _put_back(world, before)
    return asked


def _put_back(world, tables):  # noqa: F811
    world.tables.clear()
    world.tables.update(copy.deepcopy(tables))


def _signed_in_as_the_caller(world):  # noqa: F811
    """Each request is the account named in X-Person, as it is stored now."""
    def current(request: Request):
        wanted = request.headers.get("X-Person", "u1")
        return dict(next(u for u in world.tables["users"] if u["id"] == wanted))

    world.api.app.dependency_overrides[Auth.get_current_user] = current


@WAYS
@pytest.mark.parametrize("other", ["u1", "u2"], ids=["the same person", "somebody else"])
def test_two_requests_for_one_invitation_give_one_seat(world, database, join, other):  # noqa: F811
    world.tables["users"].append({**world.tables["users"][0], "id": "u2"})
    start, answers = copy.deepcopy(world.tables), []
    steps = len(_asked(world, database, join))

    def second():
        world.api.headers["X-Person"] = other
        answers.append(join(world))
        world.api.headers["X-Person"] = "u1"

    for number in range(steps):
        _put_back(world, start)
        database.asked, database.before, answers[:] = [], {number: second}, []
        first = join(world)
        [second_answer] = answers
        winner = world.tables[INVITES][0]["accepted_by"]
        assert _seats(world, "u1", "u2") == [(winner, "counsellor")], number
        for person, answer in (("u1", first), (other, second_answer)):
            if person != winner:
                assert not _joined(answer), number
                assert answer.status_code in (403, 409), answer.text
        assert _joined(first) or _joined(second_answer), number


@WAYS
@pytest.mark.parametrize("how", ["lost", "refused"])
@pytest.mark.parametrize("earlier", [None, "revoked", "used one"])
def test_one_request_that_fails_never_costs_the_invitation(world, database, join, how, earlier):  # noqa: F811
    if earlier:
        world.tables[SEATS].append(_seat("u1", "good", "data_viewer", "revoked", verified=False))
    if earlier == "used one":
        used = {**world.tables[INVITES][0], "id": "used", "status": "accepted", "accepted_by": "u1"}
        world.tables[INVITES].append(used)
    start = copy.deepcopy(world.tables)
    asked = _asked(world, database, join)
    for number, step in enumerate(asked):
        _put_back(world, start)
        database.asked, database.instead = [], {number: how}
        answer = join(world)
        invitation = world.tables[INVITES][0]
        if _joined(answer):
            assert (_seats(world), invitation["status"]) == ([("u1", "counsellor")], "accepted"), step
        else:
            assert _seats(world) == [] and invitation["status"] == "pending", (number, step)
            assert answer.status_code in (200, 503), answer.text
        database.instead = {}
        assert _joined(join(world)), (number, step)
        assert _seats(world) == [("u1", "counsellor")], (number, step)
        assert len([s for s in world.tables[SEATS] if s["user_id"] == "u1" and s["school_id"] == "good"]) == 1


@WAYS
def test_a_taken_invitation_or_seat_whose_answer_is_lost_is_still_an_answer(world, database, join):  # noqa: F811
    start, asked = copy.deepcopy(world.tables), _asked(world, database, join)
    for step in (("PATCH", INVITES), ("POST", SEATS)):
        _put_back(world, start)
        database.asked, database.instead = [], {asked.index(step): "lost"}
        assert _joined(join(world)), step
        assert _seats(world) == [("u1", "counsellor")]
        assert world.tables["users"][0]["token_version"] == 1


@WAYS
@pytest.mark.parametrize("role, verified", [("data_viewer", True), ("counsellor", False)])
def test_a_seat_that_was_not_raised_is_not_reported_as_raised(world, database, join, role, verified):  # noqa: F811
    world.tables[SEATS].append(_seat("u1", "good", role, "active", verified=verified))
    start = copy.deepcopy(world.tables)
    number = _asked(world, database, join).index(("PATCH", SEATS))
    database.instead = {number: "refused"}
    assert not _joined(join(world))
    assert (world.tables[SEATS], world.tables[INVITES][0]["status"]) == (start[SEATS], "pending")
    database.instead = {}
    assert _joined(join(world))
    assert (world.tables[SEATS][-1]["role"], world.tables[SEATS][-1]["verified"]) == ("counsellor", True)


@WAYS
def test_what_another_tab_took_is_not_put_back(world, database, join):  # noqa: F811
    """This request's own write is refused just after the other tab finished."""
    number = _asked(world, database, join).index(("PATCH", INVITES))
    answers = []
    database.before, database.instead = {number: lambda: answers.append(join(world))}, {number: "refused"}
    assert join(world).status_code == 503
    assert _joined(answers[0])
    assert (_seats(world), world.tables[INVITES][0]["status"]) == ([("u1", "counsellor")], "accepted")


@WAYS
def test_a_seat_that_cannot_be_read_again_is_not_left_with_the_earlier_sign_ins(world, database, join):  # noqa: F811
    number = _asked(world, database, join).index(("POST", SEATS))
    database.instead = {number: "lost", number + 1: "refused"}
    assert not _joined(join(world))
    assert world.tables["users"][0]["token_version"] == 1
    assert world.tables[INVITES][0]["status"] == "pending"
    database.instead = {}
    assert _joined(join(world))
    assert _seats(world) == [("u1", "counsellor")]


@WAYS
def test_a_database_that_stays_away_gives_at_most_one_seat_and_a_way_back(world, database, join):  # noqa: F811
    """From each step on nothing works. Afterwards the person can join, if need be with a new invitation."""
    start = copy.deepcopy(world.tables)
    steps = len(_asked(world, database, join))
    for number in range(steps):
        _put_back(world, start)
        database.asked, database.instead = [], dict.fromkeys(range(number, steps * 2), "refused")
        answer = join(world)
        assert not _joined(answer) or _seats(world) == [("u1", "counsellor")], number
        database.instead = {}
        if not _joined(join(world)):
            taken = world.tables[INVITES][0]
            assert (taken["status"], taken["accepted_by"], _seats(world)) == ("accepted", "u1", []), number
            refused = JOINS["accept"](world)
            assert refused.status_code == 409 and "invite" in refused.json()["detail"]
            world.tables[INVITES].insert(0, {
                **start[INVITES][0], "id": "00000000-0000-4000-8000-000000000001"})
            taken["id"] = "earlier"
            assert _joined(join(world)), number
        assert _seats(world) == [("u1", "counsellor")], number


@WAYS
def test_an_inviter_who_cannot_be_read_is_not_an_inviter_who_left(world, monkeypatch, join):  # noqa: F811
    _status(world, "verified")
    _invite(world, "counsellor")
    real = ir._existing_member_row

    def unread(user_id, school_id):
        if user_id == "boss":
            raise RuntimeError("down")
        return real(user_id, school_id)

    monkeypatch.setattr(ir, "_existing_member_row", unread)
    answer = join(world)
    assert (answer.status_code, answer.json()["detail"]) == (503, ir.TRY_JOINING_AGAIN)
    assert world.tables[INVITES][0]["status"] == "pending"


@WAYS
def test_organisations_that_cannot_be_read_at_the_last_check_give_no_seat(world, monkeypatch, join):  # noqa: F811
    _status(world, "rejected")
    _invite(world, "counsellor")
    real, asked = registration._reason_against_invite, []

    def unread_later(*args):
        asked.append(args)
        if len(asked) > 1:
            raise RuntimeError("down")
        return real(*args)

    monkeypatch.setattr(registration, "_reason_against_invite", unread_later)
    answer = join(world)
    assert (answer.status_code, answer.json()["detail"]) == (503, REGISTRATION_NOT_CHECKED)
    assert (_seats(world), world.tables[INVITES][0]["status"]) == ([], "pending")


def test_an_invitation_renewed_by_someone_else_is_not_closed_with_the_old_one(world, monkeypatch):  # noqa: F811
    _status(world, "verified")
    _invite(world, "counsellor")
    world.tables[SEATS][1]["seat_status"] = "revoked"
    real = ir._void_invite

    def renewed_first(invite):
        world.tables[INVITES][0]["expires_at"] = "2999-02-02T00:00:00+00:00"
        real(invite)

    monkeypatch.setattr(ir, "_void_invite", renewed_first)
    assert JOINS["accept"](world).status_code == 403
    assert world.tables[INVITES][0]["status"] == "pending"


def test_a_missing_invitations_table_is_no_invitation(world, monkeypatch):  # noqa: F811
    def missing(*_a):
        raise RuntimeError('relation "institution_member_invites" does not exist (42P01)')

    monkeypatch.setattr(ir, "_pending_invite", missing)
    assert ir._invite_for_user(world.tables["users"][0], "good", "yes") is None
