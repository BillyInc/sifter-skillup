"""A rejected or suspended organisation adds no students and makes no claim codes.

It is told why. Every other organisation works as before, students already added
keep their accounts and codes, and reading stays open.
"""

import ast
import asyncio
import inspect
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import routes.institutions_routes as ir
import routes.provisioning_routes as pr
import services.provisioning_reconcile as rec
from services.organisation_status import CLOSED_REASONS, STATUS_NOT_CHECKED
from tests.test_claim_merge_safety import _DB, _Q, _code, _user

CLOSED = ["rejected", "suspended"]
OPEN = ["unverified", "claimed", "pending", "verified", None]
KINDS = ["secondary_school", "tutorial_centre", "jamb_cafe"]
ADMIN = {"id": "admin", "account_type": "institution_admin"}


class _Rows(_Q):
    def in_(self, col, values):
        self.filters.append((col, "in", values))
        return self

    def _match(self, row):
        return super()._match(row) and all(
            row.get(c) in v for c, kind, v in self.filters if kind == "in"
        )

    def execute(self):
        if self.db.schools_down and self.name == "schools":
            raise RuntimeError("connection reset by peer")
        if self.op == "insert" and isinstance(self.values, list):
            self.db.tables.setdefault(self.name, []).extend(
                dict(v) for v in self.values
            )
            return SimpleNamespace(data=[dict(v) for v in self.values])
        return super().execute()


class _World(_DB):
    schools_down = False

    def table(self, name):
        return _Rows(self, name)


@pytest.fixture
def db(monkeypatch):
    world = _World()
    world.tables = {
        "schools": [
            {
                "id": "school-1",
                "name": "Acme",
                "institution_type": "secondary_school",
                "verification_status": "verified",
            }
        ],
        "institution_members": [
            {
                "user_id": "admin",
                "school_id": "school-1",
                "seat_status": "active",
                "role": "owner",
            }
        ],
        "users": [
            _user(
                username="Bola",
                provenance="provisioned",
                stream="science",
                settings={"provisionedUserType": "ss1"},
            ),
            {"id": "guest-1", "claim_state": None},
        ],
        "claim_codes": [_code()],
        "student_affiliations": [],
        "student_provision_drafts": [
            {
                "id": "draft-1",
                "school_id": "school-1",
                "full_name": "Ada",
                "status": "draft",
            }
        ],
    }
    for module in (pr, rec):
        monkeypatch.setattr(module, "_svc", lambda: world)
        monkeypatch.setattr(module, "_users", lambda: world.table("users"))
    monkeypatch.setattr(ir, "_svc", lambda: world)

    async def read_photo(images):
        world.photos_read = len(images)
        return []

    world.photos_read = 0
    monkeypatch.setattr(pr, "extract_rows", read_photo)
    pr.claim_limiter.reset()
    pr.claim_ip_limiter.reset()
    yield world
    pr.claim_limiter.reset()
    pr.claim_ip_limiter.reset()


def _set(db, status, kind="secondary_school"):
    db.tables["schools"][0].update(verification_status=status, institution_type=kind)
    return "ss1" if kind == "secondary_school" else "jamb"


def _type_students(stage="ss1"):
    rows = [
        pr.DraftInput(full_name="Chidi", student_type=stage),
        pr.DraftInput(full_name="Dayo", student_type=stage),
    ]
    return asyncio.run(pr.create_drafts(pr.DraftImportRequest(manual_rows=rows), ADMIN))


def _upload(_stage=None):
    return asyncio.run(
        pr.create_drafts(
            pr.DraftImportRequest(
                images=[{"media_type": "application/pdf", "data": "AAAA"}]
            ),
            ADMIN,
        )
    )


def _create_accounts(stage="ss1"):
    return asyncio.run(
        pr.generate_accounts(
            pr.GenerateRequest(
                items=[pr.GenerateItem(draft_id="draft-1", student_type=stage)]
            ),
            ADMIN,
        )
    )


def _new_code(_stage=None):
    return asyncio.run(pr.regenerate_code("prov-1", ADMIN))


ADDING = [_type_students, _upload, _create_accounts, _new_code]


def _held(db):
    return {
        name: [dict(row) for row in db.tables[name]]
        for name in (
            "users",
            "claim_codes",
            "student_affiliations",
            "student_provision_drafts",
        )
    }


@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("status", CLOSED)
@pytest.mark.parametrize("add", ADDING)
def test_a_closed_organisation_is_told_why_and_nothing_is_written(
    db, add, status, kind
):
    stage = _set(db, status, kind)
    before = _held(db)
    with pytest.raises(HTTPException) as refused:
        add(stage)
    assert (refused.value.status_code, refused.value.detail) == (
        409,
        CLOSED_REASONS[status],
    )
    assert _held(db) == before
    assert db.photos_read == 0  # an uploaded class list is not sent to be read


@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("status", OPEN)
@pytest.mark.parametrize("add", ADDING)
def test_every_other_organisation_adds_students_as_before(db, add, status, kind):
    assert add(_set(db, status, kind)).success is True


def test_a_database_without_the_status_column_adds_students_as_before(db):
    del db.tables["schools"][0]["verification_status"]
    for add in ADDING:
        assert add().success is True


@pytest.mark.parametrize("add", ADDING)
def test_a_status_that_cannot_be_read_adds_nothing_and_says_so(db, add):
    before = _held(db)
    db.schools_down = True
    with pytest.raises(HTTPException) as refused:
        add()
    assert (refused.value.status_code, refused.value.detail) == (
        503,
        STATUS_NOT_CHECKED,
    )
    assert _held(db) == before


@pytest.mark.parametrize("add", ADDING)
def test_a_school_that_is_not_there_adds_nothing(db, add):
    db.tables["schools"].clear()
    with pytest.raises(HTTPException) as refused:
        add()
    assert (refused.value.status_code, refused.value.detail) == (
        503,
        STATUS_NOT_CHECKED,
    )


def test_a_seat_that_may_not_add_students_hears_about_its_role_not_the_status(db):
    _set(db, "suspended")
    db.tables["institution_members"][0]["role"] = "data_viewer"
    for add in ADDING:
        with pytest.raises(HTTPException) as refused:
            add()
        assert refused.value.status_code == 403


@pytest.mark.parametrize("status", CLOSED)
def test_students_already_added_and_their_codes_are_untouched(db, status):
    _set(db, status)
    listed = asyncio.run(pr.list_drafts(None, ADMIN)).data
    assert [row["full_name"] for row in listed] == ["Ada"]
    card = asyncio.run(pr.get_login_card("prov-1", ADMIN))
    assert _code()["code"] in card.body.decode()
    claimed = asyncio.run(
        pr.claim_account(
            pr.ClaimRequest(code=_code()["code"]),
            None,
            {"id": "guest-1", "email": "guest@example.com"},
        )
    )
    assert claimed.data["claimed"] is True


@pytest.mark.parametrize("status", CLOSED)
def test_waiting_rows_can_still_be_corrected_and_removed(db, status):
    _set(db, status)
    fixed = asyncio.run(
        pr.update_draft("draft-1", pr.DraftInput(full_name="Ada Obi"), ADMIN)
    )
    assert fixed.data["full_name"] == "Ada Obi"
    asyncio.run(pr.clear_drafts(pr.ClearDraftsRequest(draft_ids=["draft-1"]), ADMIN))
    assert db.tables["student_provision_drafts"] == []


@pytest.mark.parametrize("status", CLOSED + OPEN + ["revoked"])
def test_invitations_and_students_follow_one_rule(db, status):
    _set(db, status)
    invites = ir._organisation_is_open(ir._org_from_school("school-1"))
    try:
        pr._require_open_organisation("school-1")
        adds = True
    except HTTPException:
        adds = False
    assert invites is adds is (status not in CLOSED)


def test_every_route_that_writes_a_draft_or_a_code_checks_the_organisation():
    def writes(function):
        text = ast.unparse(function)
        return any(
            f"table('{name}').insert" in text
            for name in ("claim_codes", "student_provision_drafts")
        )

    functions = [
        node
        for node in ast.parse(inspect.getsource(pr)).body
        if isinstance(node, ast.AsyncFunctionDef)
    ]
    writers = {node.name: ast.unparse(node) for node in functions if writes(node)}
    assert set(writers) == {"create_drafts", "generate_accounts", "regenerate_code"}
    assert "_require_open_organisation(school_id)" in writers.pop("regenerate_code")
    assert all("adding=True" in text for text in writers.values())
