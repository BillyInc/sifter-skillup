"""Organisation reviews by the Sifter team, through the real app and the installed database client."""

import asyncio
import itertools
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import routes.class_subjects_routes as class_subjects
import routes.institutions_routes as ir
import routes.organisation_review_routes as reviews
from auth import Auth
from main import app
from services.organisation_review import DOCUMENT_ONLY
from services.organisation_status import refuse_if_closed, registration_hold, status_is_open
from tests.review_database import ReviewDatabase

ACME, OTHER = "00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"
SENT, SCHOOLS = "institution_verification_submissions", "schools"
PATH = "/api/staff/organisation-reviews"
WHY = "The name on the document is different."
T = [f"2026-12-0{day}T10:00:00+00:00" for day in range(1, 10)]


def _person(user_id, first="Ada", last="Obi", **more):
    return {"id": user_id, "first_name": first, "last_name": last, "account_type": "institution_admin",
            "email": f"{user_id}@example.test", "password_hash": "secret-hash", **more}


def _document(document_id, sender="owner", day=1, status="pending", school=ACME, **more):
    return {"id": document_id, "school_id": school, "submitted_by": sender, "status": status,
            "storage_path": f"{school}/{sender}/{document_id}.pdf", "file_name": f"{document_id}.pdf",
            "content_type": "application/pdf", "file_size": 10, "verification_method": "document_upload",
            "submitted_at": T[day], "reviewed_at": None, "reviewed_by": None, "review_note": None, **more}


def _seat(user_id, role="owner", status="active", school=ACME):
    return {"user_id": user_id, "school_id": school, "role": role, "seat_status": status}


@pytest.fixture
def base(mock_db, monkeypatch):
    made = ReviewDatabase(
        users=[
            _person("staff", "Sam", "Bello", account_type="student", is_internal_staff=True),
            _person("staff2", "Tolu", "Ade", account_type="student", is_internal_staff=True),
            _person("owner", is_internal_staff=False),
            _person("admin", "Bisi", "Eze"),
            _person("claimant", "Chi", "Uba", account_type="educator"),
            _person("teacher", account_type="educator"),
            _person("student", account_type="student"),
            _person("guest", account_type="student", auth_provider="guest"),
            _person("pending", account_type="pending"),
        ],
        schools=[
            {"id": ACME, "name": "Acme", "official_name": "Acme College", "institution_type": "secondary_school",
             "address": "1 Road", "city": "Ikeja", "state": "Lagos", "country": "Nigeria",
             "verification_status": "pending", "verification_method": "document_upload",
             "verification_proof_submitted_at": T[1]},
            {"id": OTHER, "name": "Other", "institution_type": "university", "verification_status": "verified"},
        ],
        institution_members=[_seat("owner"), _seat("teacher", "educator")],
        institution_verification_submissions=[_document("d1")],
        user_mfa_settings=[],
    )
    mock_db.get_service_client.return_value = mock_db.get_client.return_value = made.client
    for module in (reviews, ir, class_subjects):  # schema() would leave the in-memory server
        monkeypatch.setattr(module, "_svc", lambda: made.client)
    return made


http = TestClient(app, raise_server_exceptions=False)


def _as(user_id, **claims):
    return {"Authorization": f"Bearer {Auth.create_jwt(user_id, **claims)}"}


def _school(base):
    return base.tables[SCHOOLS][0]


def _doc(base, document_id="d1"):
    return next(d for d in base.tables[SENT] if d["id"] == document_id)


def _put(base, status, *documents, seats=None):
    _school(base)["verification_status"] = status
    base.tables[SENT][:] = documents
    if seats is not None:
        base.tables["institution_members"][:] = seats


def _open(who="staff", school=ACME):
    answer = http.get(f"{PATH}/{school}", headers=_as(who))
    assert answer.status_code == 200, answer.text
    return answer.json()["data"]


def _decide(action, seen=None, who="staff", document="d1", school=ACME, **more):
    seen = seen or _open(who, school)
    body = {"action": action, "version": seen["version"], "reason": WHY, "documentId": document, **more}
    return http.post(f"{PATH}/{school}/decision", json=body, headers=_as(who))


def _writes(base):
    return [(method, table) for method, table, _ in base.sent]


# ── Who gets in ──────────────────────────────────────────────────────────────

EVERY_ADDRESS = [
    ("GET", PATH), ("GET", f"{PATH}?status=nonsense"), ("GET", f"{PATH}/{ACME}"), ("GET", f"{PATH}/nonsense"),
    ("GET", f"{PATH}/{ACME}/documents/d1/link"), ("POST", f"{PATH}/{ACME}/decision"),
]


@pytest.mark.parametrize("who", ["owner", "admin", "claimant", "teacher", "student", "guest", "pending"])
@pytest.mark.parametrize("method, path", EVERY_ADDRESS)
def test_everyone_else_gets_the_answer_of_an_unknown_address(base, who, method, path):
    unknown = http.request(method, "/api/staff/nothing-here", headers=_as(who))
    for content in (b"", b"not json", b"{}"):
        answer = http.request(method, path, headers=_as(who), content=content)
        assert (answer.status_code, answer.json()) == (404, unknown.json())
    assert base.sent == [] and base.links == []


@pytest.mark.parametrize("flag", [None, False, "true", 1])
def test_only_the_stored_flag_opens_it(base, flag):
    base.tables["users"][0]["is_internal_staff"] = flag
    assert http.get(PATH, headers=_as("staff")).status_code == 404


@pytest.mark.parametrize("method, path", EVERY_ADDRESS)
def test_signed_out_is_asked_to_sign_in(base, method, path):
    assert http.request(method, path).status_code == 401


def test_an_extra_code_that_is_switched_on_is_asked_for(base):
    base.tables["user_mfa_settings"].append({"user_id": "staff", "status": "enabled"})
    assert http.get(PATH, headers=_as("staff")).status_code == 428
    assert http.get(PATH, headers=_as("staff", mfa_verified=True)).status_code == 200


def test_the_addresses_are_not_in_the_public_description():
    assert not [path for path in app.openapi()["paths"] if "organisation-reviews" in path]


# ── The list ─────────────────────────────────────────────────────────────────


def _names(query=""):
    answer = http.get(f"{PATH}{query}", headers=_as("staff"))
    assert answer.status_code == 200, answer.text
    return [o["name"] for o in answer.json()["data"]["organisations"]]


def _more_schools(base):
    base.tables[SCHOOLS] += [
        {"id": f"00000000-0000-4000-8000-0000000001{n:02}", "name": name, "institution_type": "secondary_school",
         "verification_status": status, "verification_proof_submitted_at": sent}
        for n, (name, status, sent) in enumerate([
            ("Early", "pending", T[0]), ("Late", "pending", T[5]), ("No", "rejected", T[0]), ("Stopped", "suspended", T[0]),
            ("Fresh", None, None), ("Claimed", "claimed", None), ("New", "unverified", None),
        ])
    ]


def test_the_list_opens_on_what_waits_the_longest_first(base):
    _more_schools(base)
    assert _names() == _names("?status=waiting") == ["Early", "Acme College", "Late"]


def test_an_organisation_with_an_undecided_document_waits_whatever_its_status(base):
    base.tables[SENT].append(_document("d9", "claimant", 3, school=OTHER))
    assert set(_names()) == {"Acme College", "Other"}


def test_status_filters(base):
    _more_schools(base)
    assert _names("?status=verified") == ["Other"]
    assert _names("?status=rejected") == ["No"]
    assert _names("?status=suspended") == ["Stopped"]
    assert _names("?status=unverified") == ["Claimed", "Fresh", "New"]
    assert len(_names("?status=all")) == 9
    assert http.get(f"{PATH}?status=x", headers=_as("staff")).status_code == 422


@pytest.mark.parametrize("search, found", [
    ("acme", ["Acme College"]), ("COLLEGE", ["Acme College"]), ("  other ", ["Other"]), ("zzz", []),
    ('x",id.not.is.null,name.ilike."', []), ("a),(b", []), ("%%%%%%%%%%%%%%%", []),
])
def test_search_by_name(base, search, found):
    answer = http.get(PATH, params={"status": "all", "q": search}, headers=_as("staff"))
    assert [o["name"] for o in answer.json()["data"]["organisations"]] == found


def _universities(base):
    """Universities as they are stored: under a short name."""
    base.tables[SCHOOLS] += [
        {"id": f"00000000-0000-4000-8000-0000000002{n:02}", "name": name, "institution_type": kind, "verification_status": status}
        for n, (name, kind, status) in enumerate([
            ("LAGOS", "university", "pending"), ("LASU", "university", "verified"), ("LASU", "secondary_school", "verified"),
        ])
    ]


def test_a_university_is_shown_by_its_full_name_with_the_short_one(base):
    _universities(base)
    assert _names("?status=all") == [
        "Acme College", "University of Lagos (UNILAG)", "Lagos State University, Ojo (LASU)", "LASU", "Other"]
    assert _open(school="00000000-0000-4000-8000-000000000201")["name"] == "Lagos State University, Ojo (LASU)"
    assert _open(school="00000000-0000-4000-8000-000000000202")["name"] == "LASU"


@pytest.mark.parametrize("query, found", [
    ("status=all&q=University of Lagos", ["University of Lagos (UNILAG)"]),
    ("status=all&q=unilag", ["University of Lagos (UNILAG)"]),
    ("status=all&q=Lagos State", ["Lagos State University, Ojo (LASU)"]),
    ("status=all&q=lasu", ["Lagos State University, Ojo (LASU)", "LASU"]),
    ("status=all&q=University of Lagos (UNILAG)", ["University of Lagos (UNILAG)"]),
    ("status=waiting&q=university of lagos (unilag)", ["University of Lagos (UNILAG)"]),
    ("status=all&q=Lagos State University, Ojo (LASU)", ["Lagos State University, Ojo (LASU)"]),
    ("status=verified&q=unilag", []),
    ("status=waiting&q=unilag", ["University of Lagos (UNILAG)"]),
    ("status=waiting&q=Lagos State", []),
])
def test_a_university_is_found_by_every_name_people_know(base, query, found):
    _universities(base)
    assert _names(f"?{query}") == found


def test_every_university_is_found_by_its_name_as_shown_here():
    """Pasted back whole, or without its end where the search takes no more than 100 characters."""
    from university_names import FULL_NAMES, SECOND_SPELLINGS

    names = [*FULL_NAMES, *SECOND_SPELLINGS]
    assert len(names) > 390
    for name in names:
        shown = reviews._shown_name({"name": name, "institution_type": "university"})
        for typed in (shown, shown.upper(), shown[:100].strip()):
            found = reviews._university_names(typed)
            assert name in found, typed
            if typed != shown[:100].strip():
                assert len({SECOND_SPELLINGS.get(value, value) for value in found}) == 1, typed


def test_a_name_that_ends_in_another_schools_short_name_finds_nothing():
    assert reviews._university_names("University of Lagos (LASU)") == []


def test_a_search_by_full_name_has_pages_too(base):
    from university_names import FULL_NAMES
    names = sorted(name for name, full in FULL_NAMES.items() if "University" in full)[:60]
    base.tables[SCHOOLS] = [{"id": f"{n:03}", "name": name, "institution_type": "university", "verification_status": "verified"}
                            for n, name in enumerate(names)]
    pages = [http.get(f"{PATH}?status=all&q=university&page={n}", headers=_as("staff")).json()["data"] for n in (0, 1)]
    assert [(len(p["organisations"]), p["more"]) for p in pages] == [(50, True), (10, False)]
    assert len({o["id"] for p in pages for o in p["organisations"]}) == 60


def test_pages(base):
    base.tables[SCHOOLS] = [{"id": f"{n:03}", "name": f"School {n:03}", "verification_status": "verified"} for n in range(60)]
    first = http.get(f"{PATH}?status=all", headers=_as("staff")).json()["data"]
    second = http.get(f"{PATH}?status=all&page=1", headers=_as("staff")).json()["data"]
    assert (len(first["organisations"]), first["more"], len(second["organisations"]), second["more"]) == (50, True, 10, False)
    assert len({o["id"] for o in first["organisations"] + second["organisations"]}) == 60


def test_any_number_of_waiting_documents_is_read_in_parts(base):
    ids = [f"00000000-0000-4000-8000-{n:012}" for n in range(1, 1121)]
    base.tables[SCHOOLS][:] = [{"id": i, "name": f"School {i[-4:]}", "verification_status": "verified"} for i in ids]
    base.tables[SENT][:] = [_document(f"{i[-4:]}-{n}", day=1 + n, school=i) for i in ids for n in (0, 1)]
    first, last = (http.get(f"{PATH}?page={page}", headers=_as("staff")).json()["data"] for page in (0, 22))
    assert ([o["name"][-4:] for o in first["organisations"]], first["more"]) == ([i[-4:] for i in ids[:50]], True)
    assert ([o["name"][-4:] for o in last["organisations"]], last["more"]) == ([i[-4:] for i in ids[1100:]], False)
    assert {o["waitingSince"] for o in first["organisations"] + last["organisations"]} == {T[1]}
    assert base.longest < 5000


def test_any_number_of_documents_from_one_person_is_decided_on(base):
    base.tables[SENT][:] = [
        _document(f"00000000-0000-4000-8000-{n:012}", day=1, submitted_at=f"2026-12-01T10:00:00.{n:06}+00:00") for n in range(1, 1121)]
    seen = _open()
    assert (len(seen["cases"][0]["documents"]), seen["cases"][0]["deciding"]) == (1120, 100)
    assert _decide("approve", seen, document=seen["cases"][0]["decideOn"]).status_code == 200
    assert [d["status"] for d in base.tables[SENT]] == ["pending"] * 1020 + ["approved"] * 100
    assert _school(base)["verification_status"] == "verified"
    assert base.longest < 5000


def test_any_number_of_people(base):
    people = [f"p{n:04}" for n in range(1010)]
    base.tables["users"] += [_person(p, first=p) for p in people]
    base.tables["institution_members"][:0] = [_seat(p, "admin") for p in people]
    base.tables[SENT][:] = [_document(p, p) for p in people]
    seen = _open()
    assert {c["sender"] for c in seen["cases"]} == {f"{p} Obi" for p in people} and seen["cases"][0]["role"] == "admin"


def test_a_row_says_only_what_the_list_needs(base):
    (row,) = http.get(PATH, headers=_as("staff")).json()["data"]["organisations"]
    assert row == {"id": ACME, "name": "Acme College", "type": "secondary_school", "place": "Ikeja, Lagos",
                   "status": "pending", "waitingSince": T[1]}


@pytest.mark.parametrize("path, table", [("", SCHOOLS), ("", SENT), (f"/{ACME}", SCHOOLS), (f"/{ACME}", SENT),
                                         (f"/{ACME}", "institution_members"), (f"/{ACME}", "users")])
def test_what_cannot_be_read_is_said(base, path, table):
    headers = _as("staff")
    staff = base.tables["users"][0]
    app.dependency_overrides[Auth.get_current_user] = lambda: staff
    try:
        base.broken.add(("GET", table))
        answer = http.get(f"{PATH}{path}", headers=headers)
    finally:
        app.dependency_overrides.pop(Auth.get_current_user)
    assert (answer.status_code, answer.json()["detail"]) == (503, reviews.NOT_READ)


# ── One organisation ─────────────────────────────────────────────────────────


def test_the_details_of_an_organisation(base):
    _doc(base).update(status="rejected", reviewed_at=T[2], reviewed_by="staff2", review_note=WHY)
    base.tables[SENT].append(_document("d2", day=3))
    seen = _open()
    assert (seen["name"], seen["type"], seen["address"], seen["status"]) == (
        "Acme College", "secondary_school", "1 Road, Ikeja, Lagos, Nigeria", "pending")
    waits, decided = seen["cases"]  # what waits comes first
    for case, document, waiting in ((waits, "d2", True), (decided, "d1", False)):
        assert (case["sender"], case["role"], case["seat"], case["deciding"]) == ("Ada Obi", "owner", "active", 1)
        assert [d["id"] for d in case["documents"]] == [case["decideOn"]] == [document]
        assert (case["waits"], case["last"]) == (waiting, not waiting)
    (earlier,) = decided["documents"]
    assert (earlier["mark"], earlier["decidedBy"], earlier["decidedAt"], earlier["reason"]) == ("rejected", "Tolu Ade", T[2], WHY)
    assert "example.test" not in str(seen) and "secret-hash" not in str(seen) and "storage" not in str(seen)


@pytest.mark.parametrize("school", ["nonsense", "00000000-0000-4000-8000-0000000000ff"])
def test_an_organisation_that_is_not_there(base, school):
    answer = http.get(f"{PATH}/{school}", headers=_as("staff"))
    assert (answer.status_code, answer.json()["detail"]) == (404, reviews.NOT_FOUND)


def test_a_document_opens_through_a_private_link_for_a_minute(base):
    answer = http.get(f"{PATH}/{ACME}/documents/d1/link", headers=_as("staff"))
    assert answer.json()["data"]["url"].endswith(f"/object/sign/verification-proofs/{ACME}/owner/d1.pdf?token=t")
    assert answer.headers["cache-control"] == "no-store"
    assert base.links == [(f"verification-proofs/{ACME}/owner/d1.pdf", 60)]


def test_the_document_that_is_asked_for_opens(base):
    base.tables[SENT].append(_document("d2", "admin", 2))
    for document, sender in (("d1", "owner"), ("d2", "admin")):
        assert http.get(f"{PATH}/{ACME}/documents/{document}/link", headers=_as("staff")).status_code == 200
        assert base.links.pop() == (f"verification-proofs/{ACME}/{sender}/{document}.pdf", 60)
    answer = http.get(f"{PATH}/{ACME}/documents/d3/link", headers=_as("staff"))
    assert (answer.status_code, answer.json()["detail"], base.links) == (404, "We could not find this document.", [])


def test_a_document_opens_only_from_its_own_organisation(base):
    assert http.get(f"{PATH}/{OTHER}/documents/d1/link", headers=_as("staff")).status_code == 404
    assert base.links == []


def test_a_document_that_cannot_be_opened(base):
    base.no_storage = True
    answer = http.get(f"{PATH}/{ACME}/documents/d1/link", headers=_as("staff"))
    assert (answer.status_code, answer.json()["detail"]) == (503, "We could not open this document. Please try again.")


# ── Decisions, and what the rest of the app does afterwards ──────────────────


def _trail(document):
    return document["reviewed_by"], document["review_note"], document["reviewed_at"]


def test_approve(base):
    answer = _decide("approve", reason="")
    assert answer.json()["message"] == "The document is marked approved. The organisation is now verified."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("verified", "approved")
    assert _trail(_doc(base))[:2] == ("staff", None) and _doc(base)["reviewed_at"]
    assert answer.json()["data"]["organisation"]["status"] == "verified"
    assert class_subjects._is_verified(ACME)
    refuse_if_closed(_school(base))


def test_reject(base):
    answer = _decide("reject")
    assert answer.json()["message"] == "The document is marked rejected. The organisation is now rejected."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("rejected", "rejected")
    assert _trail(_doc(base))[:2] == ("staff", WHY) and _doc(base)["reviewed_at"]
    assert not status_is_open(_school(base)["verification_status"])
    # What the organisation's own page reads: the reason, and nobody's name.
    theirs = asyncio.run(ir.get_verification_proof({"id": "owner"})).data
    assert (theirs["status"], theirs["review_note"]) == ("rejected", WHY)
    assert "reviewed_by" not in theirs


def test_a_new_document_after_a_rejection_waits_again(base):
    _decide("reject")
    assert ir._start_review(ACME, "document_upload", T[4], pending_seat=False)
    base.tables[SENT].append(_document("d2", day=4))
    assert _names() == ["Acme College"]
    assert _decide("approve", document="d2").status_code == 200
    assert (_school(base)["verification_status"], _doc(base)["status"], _doc(base, "d2")["status"]) == (
        "verified", "rejected", "approved")


@pytest.mark.parametrize("status", ["pending", "verified", "unverified", "claimed", "rejected", "revoked", None])
def test_suspend(base, status):
    _put(base, status, _document("d1", status="approved", reviewed_at=T[2], reviewed_by="staff2"))
    answer = _decide("suspend")
    assert answer.json()["message"] == "The organisation is suspended. Your reason is saved."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("suspended", "approved")
    assert _trail(_doc(base)) == ("staff", WHY, T[2])  # the decision keeps its time, so the order stays
    assert not status_is_open("suspended") and not class_subjects._is_verified(ACME)
    assert not ir._start_review(ACME, "document_upload", T[5], pending_seat=False)


def test_suspend_without_a_document_says_what_is_not_stored(base):
    _put(base, "claimed")
    assert _open()["canRecord"] is False
    answer = _decide("suspend", document=None)
    assert answer.json()["message"].endswith("There is no document to save them with, so your name and reason could not be stored.")
    assert _school(base)["verification_status"] == "suspended"
    assert _decide("suspend", document=None).status_code == 409  # nothing left to finish


@pytest.mark.parametrize("mark, after", [("approved", "verified"), ("rejected", "rejected"), ("pending", "pending")])
def test_lift_returns_to_what_the_last_document_says(base, mark, after):
    decided = None if mark == "pending" else T[5]
    _put(base, "suspended", _document("d1", day=4, status=mark, reviewed_at=decided, reviewed_by="staff2", review_note=WHY))
    assert _open()["afterLift"] == after
    answer = _decide("lift", reason="")
    assert answer.status_code == 200
    assert (_school(base)["verification_status"], _doc(base)["status"]) == (after, mark)
    assert _trail(_doc(base)) == ("staff", None, decided)
    # The organisation's page reads Under review only with the date of the document.
    assert _school(base)["verification_proof_submitted_at"] == (T[4] if after == "pending" else T[1])


def test_lift_without_a_document(base):
    _put(base, "suspended")
    assert _open()["canRecord"] is False
    assert _decide("lift", document=None).json()["message"].endswith(
        "now unverified. There is no document to save it with, so your name could not be stored.")
    assert _school(base)["verification_status"] == "unverified"


@pytest.mark.parametrize("action", ["reject", "suspend"])
@pytest.mark.parametrize("reason", ["", "   \n"])
def test_reject_and_suspend_need_a_reason(base, action, reason):
    answer = _decide(action, reason=reason)
    assert (answer.status_code, answer.json()["detail"]) == (422, reviews.NO_REASON)
    assert base.sent == []


@pytest.mark.parametrize("action, more", [
    ("delete", {}), ("reject", {"reason": "x" * 1001}), ("reject", {"status": "verified"}), ("reject", {"version": None}),
])
def test_a_decision_that_cannot_be_read(base, action, more):
    assert _decide(action, **more).status_code == 422
    assert base.sent == []


@pytest.mark.parametrize("status, documents, action", [
    ("pending", ["pending"], "lift"), ("suspended", ["pending"], "approve"), ("suspended", ["pending"], "reject"),
    ("verified", ["approved"], "approve"), ("verified", ["approved"], "reject"), ("rejected", ["rejected"], "reject"),
    ("claimed", [], "approve"), ("claimed", [], "reject"),
])
def test_decisions_that_are_not_offered(base, status, documents, action):
    _put(base, status, *[_document("d1", status=mark) for mark in documents])
    seen = _open()
    offered = {"approve": any(c["canApprove"] for c in seen["cases"]), "reject": any(c["canReject"] for c in seen["cases"]),
               "lift": seen["canLift"]}
    assert not offered[action]
    answer = _decide(action, seen)
    assert (answer.status_code, answer.json()["detail"]) == (409, reviews.NOT_OFFERED)
    assert base.sent == []


def test_a_rejection_can_be_corrected(base):
    _put(base, "rejected", _document("d1", status="rejected", reviewed_at=T[2]))
    assert _decide("approve").status_code == 200
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("verified", "approved")


def test_one_decision_covers_all_that_one_person_sent(base):
    base.tables[SENT] += [_document("d2", day=2), _document("d3", day=3), _document("x", day=3, school=OTHER)]
    assert _open()["cases"][0]["deciding"] == 3
    answer = _decide("reject", document="d3")
    assert answer.json()["message"].startswith("The documents are marked rejected.")
    assert [d["status"] for d in base.tables[SENT]] == ["rejected"] * 3 + ["pending"]


# ── Whose document it is ─────────────────────────────────────────────────────


@pytest.mark.parametrize("status", ["verified", "pending", "rejected"])
@pytest.mark.parametrize("action, mark", [("approve", "approved"), ("reject", "rejected")])
def test_a_claim_from_outside_never_changes_an_organisation_with_an_owner(base, status, action, mark):
    _put(base, status, _document("d1", status="approved"), _document("c1", "claimant", 3),
         seats=[_seat("owner"), _seat("claimant", "educator", "invited")])
    case = _open()["cases"][0]
    assert (case["sender"], case["seat"], case["afterApprove"], case["afterReject"]) == ("Chi Uba", "invited", status, status)
    assert _decide(action, document="c1").json()["message"] == (
        f"The document is marked {mark}. This decision does not change the organisation's status.")
    assert (_school(base)["verification_status"], _doc(base, "c1")["status"]) == (status, mark)


def test_a_suspension_is_recorded_with_the_organisations_own_document(base):
    _put(base, "verified", _document("d1", status="approved"), _document("c1", "claimant", 3),
         seats=[_seat("owner"), _seat("claimant", "educator", "invited")])
    _decide("suspend")
    assert _trail(_doc(base)) == ("staff", WHY, None)
    assert _trail(_doc(base, "c1")) == (None, None, None)
    assert _open()["afterLift"] == "verified"


def test_a_claim_on_an_organisation_nobody_runs_decides_its_status(base):
    _put(base, "pending", _document("c1", "claimant"), seats=[_seat("claimant", "educator", "invited"), _seat("teacher", "educator")])
    assert _decide("approve", document="c1").status_code == 200
    assert _school(base)["verification_status"] == "verified"
    assert base.tables["institution_members"][0]["seat_status"] == "invited"  # the seat is a separate step


# ── The rule: the status follows the last decision ───────────────────────────

SAYS = {"approved": "verified", "rejected": "rejected"}
MARK = {"approve": "approved", "reject": "rejected"}


def _two(base, status="pending", first="pending", second="pending", **more):
    """Two people who speak for the organisation: d1 from the owner, d2 sent later by an administrator."""
    _put(base, status, _document("d1", status=first, **more), _document("d2", "admin", 2, status=second),
         seats=[_seat("owner"), _seat("admin", "admin")])


def _on_offer(seen):
    """Every decision the page offers, with the document it names and what it says the status becomes."""
    offers = []
    for case in seen["cases"]:
        if case["canApprove"]:
            offers.append(("approve", case["decideOn"], case["afterApprove"]))
        if case["canReject"]:
            offers.append(("reject", case["decideOn"], case["afterReject"]))
    if seen["canSuspend"]:
        offers.append(("suspend", None, "suspended"))
    if seen["canLift"]:
        offers.append(("lift", None, seen["afterLift"]))
    return offers


@pytest.mark.parametrize("last", ["approve", "reject"])
@pytest.mark.parametrize("order", [("d1", "d2"), ("d2", "d1")])
def test_the_last_decision_counts_whoever_sent_the_document(base, order, last):
    first = "reject" if last == "approve" else "approve"
    _two(base)
    for action, document in zip((first, last), order):
        (offered,) = [after for name, on, after in _on_offer(_open()) if (name, on) == (action, document)]
        assert _decide(action, document=document).status_code == 200
        assert _school(base)["verification_status"] == offered == SAYS[MARK[action]]
    # A suspension and its lifting leave it there, however often.
    for _ in range(2):
        assert _decide("suspend").status_code == 200
        assert _open()["afterLift"] == SAYS[MARK[last]]
        assert _decide("lift").status_code == 200
        assert _school(base)["verification_status"] == SAYS[MARK[last]]


A1, R1, A2, R2 = ("approve", "d1"), ("reject", "d1"), ("approve", "d2"), ("reject", "d2")


@pytest.mark.parametrize("status, first, second, offered", [
    # The mark and the hour of each decision: d1 from the owner, d2 from an administrator.
    ("verified", ("approved", 5), ("rejected", 4), []),
    ("rejected", ("approved", 4), ("rejected", 5), [A2, A1]),
    # The status does not follow the last decision: only that one can be rejected again.
    ("verified", ("approved", 4), ("rejected", 5), [A2, R2, A1]),
    ("rejected", ("approved", 5), ("rejected", 4), [A1, R1, A2]),
    ("pending", ("rejected", 5), ("approved", 4), [A1, R1, A2]),
    # What waits comes first and can always be decided on.
    ("verified", ("pending", None), ("approved", 5), [A1, R1]),
    ("pending", ("approved", 1), ("pending", None), [A2, R2, A1, R1]),
    # Nothing was sent since the last decision and the status does not follow it: that one comes first.
    ("pending", ("pending", None), ("approved", 5), [A2, R2, A1, R1]),
    ("suspended", ("pending", None), ("approved", 5), []),
])
def test_what_can_be_decided(base, status, first, second, offered):
    _two(base, status)
    for document, (mark, hour) in (("d1", first), ("d2", second)):
        _doc(base, document).update(status=mark, reviewed_at=hour and T[hour])
    assert [(action, on) for action, on, _ in _on_offer(_open()) if action in MARK] == offered


def test_what_waits_comes_before_a_decision_that_stands(base):
    _two(base, "verified", second="approved")
    _doc(base, "d2")["reviewed_at"] = T[5]
    assert [c["decideOn"] for c in _open()["cases"]] == ["d1", "d2"]


def test_a_decided_claim_from_outside_is_not_decided_again(base):
    _put(base, "rejected", _document("d1", status="rejected", reviewed_at=T[3]), _document("c1", "claimant", 2, "rejected", reviewed_at=T[4]),
         seats=[_seat("owner"), _seat("claimant", "educator", "invited")])
    assert [on for _, on, _ in _on_offer(_open()) if on] == ["d1"]


def test_a_mark_without_a_time_counts_from_the_day_the_document_was_sent(base):
    _two(base, "suspended", first="rejected")
    _doc(base, "d2")["status"] = "approved"
    _doc(base)["reviewed_at"] = T[1]
    assert _open()["afterLift"] == "verified"
    _doc(base)["reviewed_at"] = T[3]
    assert _open()["afterLift"] == "rejected"


def test_an_approval_can_be_made_again_after_another_document_is_rejected(base):
    _two(base)
    _decide("approve")
    _decide("reject", document="d2")
    assert _school(base)["verification_status"] == "rejected"
    assert _decide("approve").status_code == 200
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == ("verified", "rejected")


@pytest.mark.parametrize("mark", ["approved", "rejected"])
@pytest.mark.parametrize("status", ["pending", "suspended"])
def test_a_document_that_waits_does_not_undo_the_last_decision(base, status, mark):
    _two(base, status, first=mark, reviewed_at=T[1])
    assert _open()["afterLift"] == SAYS[mark]
    if status == "pending":  # a new review: the last decision can still be made again
        assert _decide("approve" if mark == "approved" else "reject").status_code == 200
    else:
        assert _decide("lift").status_code == 200
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == (SAYS[mark], "pending")
    assert "d2" in [on for _, on, _ in _on_offer(_open())]


@pytest.mark.parametrize("role, seat_status, said, speaks", [
    ("admin", "active", "both", True), ("admin", "revoked", "both", True), ("admin", "suspended", "both", True),
    ("counsellor", "active", "both", True), ("counsellor", "revoked", "both", True), ("data_viewer", "revoked", "both", True),
    ("educator", "active", "both", True), ("educator", "suspended", "both", True), (None, None, "both", True),
    ("educator", "invited", "none", False), ("admin", "invited", "none", False),
    # A claim that ended, or a colleague whose role was changed first: only what was approved before counts.
    ("educator", "revoked", "approved", False),
])
@pytest.mark.parametrize("last", ["approved", "rejected"])
def test_whose_decisions_count_for_an_organisation_with_an_owner(base, role, seat_status, said, speaks, last):
    before = "rejected" if last == "approved" else "approved"
    _put(base, "suspended", _document("d1", status=before, reviewed_at=T[3]), _document("d2", "admin", 2, status=last, reviewed_at=T[4]),
         seats=[_seat("owner"), *([_seat("admin", role, seat_status)] if role else [])])
    follows = last if said in ("both", last) else before
    assert _open()["afterLift"] == SAYS[follows]
    # The owner may set up another organisation by the same last decision.
    _school(base)["verification_status"] = "pending"
    assert (registration_hold(base.client, "owner") is None) == (follows == "approved")
    _doc(base, "d2")["status"] = "pending"
    ((_, _, after),) = [o for o in _on_offer(_open()) if o[:2] == ("reject", "d2")]
    assert after == ("rejected" if speaks else "pending")


OWNER_AND_CLAIM = [_seat("owner"), _seat("claimant", "educator", "invited")]


@pytest.mark.parametrize("action", ["approve", "reject"])
def test_a_decision_about_a_document_only_stays_one(base, action):
    """The claim ends afterwards, or nobody runs the organisation any more: its status was never decided by it."""
    _put(base, "verified" if action == "reject" else "rejected",
         _document("d1", status="rejected" if action == "approve" else "approved", reviewed_at=T[3]), _document("c1", "claimant", 2),
         seats=[dict(seat) for seat in OWNER_AND_CLAIM])
    before = _school(base)["verification_status"]
    assert _open()["cases"][0]["documentOnly"] is True
    assert _decide(action, document="c1", reason="").status_code == (422 if action == "reject" else 200)
    if action == "reject":
        _decide(action, document="c1")
    (shown,) = [c["documents"][0] for c in _open()["cases"] if c["decideOn"] == "c1"]
    assert (shown["documentOnly"], shown["reason"]) == (True, WHY if action == "reject" else None)
    # Its sender reads the same, and that it is not about the organisation.
    theirs = asyncio.run(ir.get_verification_proof({"id": "claimant"})).data["review_note"]
    assert theirs == (f"{WHY} {DOCUMENT_ONLY}" if action == "reject" else DOCUMENT_ONLY)
    owner, claim = base.tables["institution_members"]
    for owner["seat_status"], claim["seat_status"] in (("active", "revoked"), ("revoked", "invited"), ("revoked", "revoked")):
        _school(base)["verification_status"] = before
        assert [c["decideOn"] for c in _open()["cases"] if c["last"]] == ["d1"]
        assert _decide("suspend").status_code == 200
        assert _open()["afterLift"] == before
        assert _decide("lift").status_code == 200


def _decided_before_joining(base, action, status):
    """The owner's document gave this status; the document of a claim that waits is decided the other way."""
    before = next(mark for mark, says in SAYS.items() if says == status)
    _put(base, status, _document("d1", status=before, reviewed_at=T[3]), _document("c1", "claimant", 2),
         seats=[dict(seat) for seat in OWNER_AND_CLAIM])
    return _decide(action, document="c1")


def _joins(base, role="counsellor"):
    base.tables["institution_members"][1].update(role=role, seat_status="active")


@pytest.mark.parametrize("role", ["counsellor", "educator", "admin", "data_viewer", "owner"])
@pytest.mark.parametrize("action, status", [("reject", "verified"), ("approve", "rejected")])
def test_it_stays_one_after_its_sender_has_a_seat(base, action, status, role):
    assert _decided_before_joining(base, action, status).status_code == 200
    _joins(base, role)
    seen = _open()
    assert (seen["status"], [c["decideOn"] for c in seen["cases"] if c["last"]]) == (status, ["d1"])
    assert [c["documents"][0]["documentOnly"] for c in seen["cases"] if c["decideOn"] == "c1"] == [True]
    assert _decide("suspend").status_code == 200
    assert _decide("lift").json()["message"] == f"The suspension is lifted. The organisation is now {status}."
    assert (_doc(base, "c1")["review_note"] or "").endswith(DOCUMENT_ONLY)  # the record went with the owner's document
    # The owner sends a new document: the owner's own last decision still answers for them.
    base.tables[SENT].append(_document("d3", day=6))
    _school(base).update(verification_status="pending", verification_proof_submitted_at=T[6])
    assert (registration_hold(base.client, "owner") is None) == (status == "verified")


@pytest.mark.parametrize("action", ["approve", "reject"])
@pytest.mark.parametrize("status", ["rejected", "pending"])
def test_it_counts_once_staff_approve_the_document_again(base, action, status):
    _decided_before_joining(base, action, "rejected")
    _school(base)["verification_status"] = status
    assert [o for o in _on_offer(_open()) if o[1] == "c1"] == []  # not while the claim waits
    _joins(base)
    assert [o for o in _on_offer(_open()) if o[1] == "c1"] == [("approve", "c1", "verified")]
    answer = _decide("approve", document="c1", reason="").json()
    assert answer["message"] == "The document is marked approved. The organisation is now verified."
    ((shown, last),) = [(c["documents"][0], c["last"]) for c in answer["data"]["organisation"]["cases"] if c["decideOn"] == "c1"]
    assert (shown["documentOnly"], last, _doc(base, "c1")["review_note"]) == (False, True, None)
    assert _decide("suspend").status_code == 200
    assert _open()["afterLift"] == "verified"


@pytest.mark.parametrize("when", ["before", "after"])
@pytest.mark.parametrize("action, status", [("reject", "verified"), ("approve", "rejected")])
def test_a_claim_that_gets_a_seat_during_the_decision(base, action, status, when):
    getattr(base, when)[("PATCH", SENT)] = lambda: _joins(base)
    answer = _decided_before_joining(base, action, status).json()
    assert answer["message"] == f"The document is marked {MARK[action]}. This decision does not change the organisation's status."
    assert _school(base)["verification_status"] == answer["data"]["organisation"]["status"] == status
    assert [c["decideOn"] for c in answer["data"]["organisation"]["cases"] if c["last"]] == ["d1"]
    assert _writes(base) == [("PATCH", SENT)]


@pytest.mark.parametrize("typed", [f"{WHY} {DOCUMENT_ONLY}", f"{WHY} {DOCUMENT_ONLY}\n{DOCUMENT_ONLY} "])
def test_a_typed_reason_never_makes_a_decision_one_about_a_document_only(base, typed):
    assert _decide("reject", reason=typed).json()["message"].endswith("The organisation is now rejected.")
    assert _doc(base)["review_note"] == WHY
    for action in ("suspend", "lift"):
        assert _decide(action, reason=typed).status_code == 200
        assert (_doc(base)["review_note"], _open()["afterLift"]) == (WHY, "rejected")
    assert _decide("suspend", reason=DOCUMENT_ONLY).json()["detail"] == reviews.NO_REASON
    _put(base, "verified", _document("c1", "claimant"), seats=[dict(seat) for seat in OWNER_AND_CLAIM])
    assert _decide("reject", document="c1", reason=typed).status_code == 200
    assert _doc(base, "c1")["review_note"] == f"{WHY} {DOCUMENT_ONLY}"


def test_a_claim_that_ended_since_the_page_was_opened(base):
    """An approval without the note counts from then on, so the page is out of date."""
    _put(base, "pending", _document("d1"), _document("c1", "claimant", 2, "approved", reviewed_at=T[3]),
         seats=[dict(seat) for seat in OWNER_AND_CLAIM])
    seen = _open()
    base.tables["institution_members"][1]["seat_status"] = "revoked"
    assert _decide("approve", seen).json()["detail"] == reviews.CHANGED


def test_the_approval_of_an_ended_claim_can_be_made_again_but_not_turned_into_a_rejection(base):
    ended = [OWNER_AND_CLAIM[0], {**OWNER_AND_CLAIM[1], "seat_status": "revoked"}]
    _put(base, "pending", _document("c1", "claimant", status="approved", reviewed_at=T[3]), seats=[dict(s) for s in ended])
    [case] = _open()["cases"]
    assert (case["last"], case["canApprove"], case["canReject"], case["afterApprove"]) == (True, True, False, "verified")


def test_a_suspension_is_not_recorded_with_a_document_that_is_not_about_the_organisation(base):
    _put(base, "claimed", _document("c1", "claimant"), seats=[dict(seat) for seat in OWNER_AND_CLAIM])
    assert (_open()["canRecord"], _open()["afterLift"]) == (False, "unverified")
    assert _decide("approve", document="c1").status_code == 200
    before = (_doc(base, "c1")["review_note"], _doc(base, "c1")["reviewed_by"])
    base.tables["institution_members"][0]["seat_status"] = "revoked"
    assert (_open()["canRecord"], _open()["afterLift"]) == (False, "unverified")
    assert "could not be stored" in _decide("suspend").json()["message"]
    assert (_doc(base, "c1")["review_note"], _doc(base, "c1")["reviewed_by"]) == before


def test_the_document_of_a_claim_that_ended_is_marked_only(base):
    for action, mark in MARK.items():
        _put(base, "pending", _document("c1", "claimant"), seats=[_seat("owner"), _seat("claimant", "educator", "revoked")])
        assert _decide(action, document="c1").status_code == 200
        assert (_school(base)["verification_status"], _doc(base, "c1")["status"]) == ("pending", mark)
        assert _open()["cases"][0]["last"] is False


@pytest.mark.parametrize("role, seat_status", [("counsellor", "revoked"), ("educator", "revoked"), ("educator", "active"), ("admin", "revoked")])
def test_an_approval_still_counts_after_its_sender_changed_role_and_left(base, role, seat_status):
    _two(base, first="rejected", reviewed_at=T[3])
    assert _decide("approve", document="d2").status_code == 200
    base.tables["institution_members"][1].update(role=role, seat_status=seat_status)
    assert [c["decideOn"] for c in _open()["cases"] if c["last"]] == ["d2"]
    assert _decide("suspend").status_code == 200
    assert _open()["afterLift"] == "verified"
    assert _decide("lift").json()["message"] == "The suspension is lifted. The organisation is now verified."
    _school(base)["verification_status"] = "pending"  # a new document since
    assert registration_hold(base.client, "owner") is None
    _school(base)["verification_status"] = "rejected"  # and the approval can be made again
    assert _decide("approve", document="d2").status_code == 200
    assert _school(base)["verification_status"] == "verified"


def test_a_later_rejection_of_the_same_person_does_not_hide_an_approval_that_counts(base):
    _put(base, "suspended", _document("d1", status="approved", reviewed_at=T[3]), _document("d2", status="rejected", reviewed_at=T[4]),
         _document("d3", "admin", status="rejected", reviewed_at=T[2]),
         seats=[_seat("owner", "educator", "revoked"), _seat("admin", "admin")])
    seen = _open()
    assert (seen["afterLift"], [c["decideOn"] for c in seen["cases"] if c["last"]]) == ("verified", ["d1"])


@pytest.mark.parametrize("claims", [[], [_seat("claimant", "educator", "invited")]])
def test_an_organisation_whose_only_owner_left(base, claims):
    """Nobody runs it, so the documents of a claim decide about it, and so do those of the owner who left."""
    _put(base, "pending", _document("d1", status="rejected", reviewed_at=T[3]), _document("c1", "claimant", 2),
         seats=[_seat("owner", "owner", "revoked"), *claims])
    assert ("reject", "d1", "rejected") in _on_offer(_open())
    assert ("approve", "c1", "verified") in _on_offer(_open())
    assert _decide("approve", document="c1").json()["message"].endswith("The organisation is now verified.")
    _decide("suspend")
    assert (_open()["afterLift"], _trail(_doc(base, "c1"))[:2]) == ("verified", ("staff", WHY))


def test_a_seat_that_changed_since_the_page_was_opened(base):
    _put(base, "pending", _document("c1", "claimant"), seats=[_seat("claimant", "educator", "invited")])
    seen = _open()
    base.tables["institution_members"].append(_seat("owner"))
    assert _decide("approve", seen, document="c1").json()["detail"] == reviews.CHANGED
    assert base.sent == []


def test_a_decision_is_always_later_than_the_one_before(base):
    ahead = "2999-01-01T00:00:00.500001+00:00"  # stored by a clock that runs ahead
    _two(base, "rejected", second="rejected")
    _doc(base, "d2")["reviewed_at"] = ahead
    assert _decide("approve").status_code == 200
    assert _doc(base)["reviewed_at"] > ahead
    assert [c["decideOn"] for c in _open()["cases"] if c["last"]] == ["d1"]


@pytest.mark.parametrize("action, first, document", [("approve", None, "d1"), ("approve", None, "d2"), ("reject", None, "d2"),
                                                     ("reject", "d2", "d1"), ("reject", "d1", "d2")])
def test_a_half_saved_decision_is_repeated_whoever_else_sent_one(base, action, first, document):
    _two(base)
    if first:
        _decide(action, document=first)
        _school(base)["verification_status"] = "pending"  # a new document since
    base.broken.add(("PATCH", SCHOOLS))
    assert _decide(action, document=document).json()["detail"].endswith("decide again to finish.")
    base.broken.clear()
    first = _open()["cases"][0]
    assert (first["decideOn"], first["waits"], first["last"]) == (document, False, True)
    assert _decide(action, document=document).status_code == 200
    assert _school(base)["verification_status"] == SAYS[MARK[action]]


def test_a_half_saved_decision_is_repeated_after_the_same_person_sends_another(base):
    base.broken.add(("PATCH", SCHOOLS))
    _decide("approve")
    base.broken.clear()
    base.tables[SENT].append(_document("d2", day=4))
    assert _decide("approve").status_code == 200
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == ("verified", "pending")


# ── The same rule over generated organisations ───────────────────────────────

SENDERS = {"owner": _seat("owner"), "admin": _seat("admin", "admin"), "claimant": _seat("claimant", "educator", "invited")}


def _follows(base, senders):
    """The rule, written out again without the code under test."""
    outsiders = {"claimant"} if {"owner", "admin"} & set(senders) else set()
    ours = [d for d in base.tables[SENT] if d["submitted_by"] not in outsiders]
    decided = sorted((d for d in ours if d["status"] != "pending"), key=lambda d: (d["reviewed_at"], d["submitted_at"]))
    return SAYS[decided[-1]["status"]] if decided else "pending" if ours else "unverified"


def _open_to(document, senders):
    """Whether the sender of this document speaks for the organisation."""
    return senders[int(document[1:])] != "claimant" or not {"owner", "admin"} & set(senders)


def _generated():
    for senders in itertools.combinations_with_replacement(SENDERS, 2):
        for marks in itertools.product(["pending", "approved", "rejected"], repeat=2):
            for times in ((T[4], T[5]), (T[5], T[4])) if "pending" not in marks else ((T[4], T[5]),):
                for status in ("pending", "verified", "rejected", "suspended"):
                    yield senders, marks, times, status


@pytest.mark.parametrize("status", ["pending", "verified", "rejected", "suspended"])
def test_every_decision_ends_where_the_rule_says_whatever_fails_on_the_way(base, monkeypatch, status):
    monkeypatch.setattr(reviews, "log", MagicMock())
    staff = {"id": "staff"}
    checked = 0

    def look():
        return reviews.get_organisation(ACME, staff).data

    def send(action, document, seen):
        try:
            decision = reviews.Decision(action=action, version=seen["version"], documentId=document, reason=WHY)
            reviews.decide_on_organisation(ACME, staff, decision)
            return True
        except HTTPException:
            return False

    for senders, marks, times, start in _generated():
        if start != status:
            continue

        def put():
            base.sent.clear()
            _put(base, status, *[
                _document(f"d{n}", sender, n + 1, mark, reviewed_at=None if mark == "pending" else time)
                for n, (sender, mark, time) in enumerate(zip(senders, marks, times))
            ], seats=[SENDERS[s] for s in sorted(set(senders))])

        def state():
            return _school(base)["verification_status"], [d["status"] for d in base.tables[SENT]], _follows(base, senders)

        put()
        for action, document, after in _on_offer(look()):
            put()
            case = (senders, marks, times, status, action, document)
            assert send(action, document, look()), case
            steps, ends = _writes(base), state()
            assert ends[0] == after, case
            if action == "lift" or (action in MARK and _open_to(document, senders)):
                assert after == ends[2], case
            for step, way in itertools.product(steps, (base.broken, base.lost)):
                put()
                was = state()
                way.add(step)
                assert not send(action, document, look()), (case, step)
                way.clear()
                if action not in MARK:  # a suspension leaves the last decision the last one
                    assert state()[1:] == was[1:], (case, step)
                if state() != ends:
                    seen = look()
                    assert (action, document, after) in _on_offer(seen), (case, step)
                    assert send(action, document, seen), (case, step)
                assert state() == ends, (case, step)
                checked += 1
    assert checked > 200


@pytest.mark.parametrize("seat_status", ["active", "invited", "suspended", None])
@pytest.mark.parametrize("role", ["owner", "educator", "data_viewer"])
@pytest.mark.parametrize("action", ["approve", "reject", "suspend", "lift"])
def test_staff_do_not_decide_on_their_own_organisation(base, seat_status, role, action):
    base.tables["institution_members"].append(_seat("staff", role, seat_status))
    if action == "lift":
        _school(base)["verification_status"] = "suspended"
    seen = _open()
    assert seen["ownSeat"] and not (seen["canSuspend"] or seen["canLift"] or seen["cases"][0]["canApprove"] or seen["cases"][0]["canReject"])
    answer = _decide(action, seen)
    assert (answer.status_code, answer.json()["detail"]) == (403, reviews.OWN_SEAT)
    assert base.sent == []


def test_a_seat_that_ended_or_is_elsewhere_does_not_count(base):
    base.tables["institution_members"] += [_seat("staff", status="revoked"), _seat("staff", school=OTHER)]
    assert _decide("approve").status_code == 200


def test_staff_do_not_decide_on_a_document_they_sent(base):
    base.tables[SENT].append(_document("d2", "staff", 2))
    assert _decide("approve", document="d2").status_code == 409
    assert base.sent == []


# ── Two at once, and what fails half way ─────────────────────────────────────


@pytest.mark.parametrize("action, status", [("approve", "pending"), ("reject", "pending"), ("suspend", "pending"), ("lift", "suspended")])
@pytest.mark.parametrize("change", ["status", "document", "mark", "record", "sent"])
def test_what_changed_since_the_page_was_opened_is_never_overwritten(base, action, status, change):
    _school(base)["verification_status"] = status
    seen = _open()
    if change == "status":
        _school(base)["verification_status"] = "verified"
    elif change == "document":
        base.tables[SENT].append(_document("d2", day=2))
    elif change == "mark":
        _doc(base)["status"] = "rejected"
    elif change == "record":
        _doc(base)["reviewed_at"] = T[3]
    else:
        _school(base)["verification_proof_submitted_at"] = T[3]
    answer = _decide(action, seen)
    assert (answer.status_code, answer.json()["detail"]) == (409, reviews.CHANGED)
    assert base.sent == []


@pytest.mark.parametrize("first, second", [("approve", "reject"), ("reject", "approve"), ("approve", "suspend"), ("suspend", "reject")])
def test_the_second_of_two_reviewers_is_told(base, first, second):
    seen, theirs = _open("staff"), _open("staff2")
    assert _decide(first, seen).status_code == 200
    after = (_school(base)["verification_status"], dict(_doc(base)))
    assert _decide(second, theirs, "staff2").status_code == 409
    assert (_school(base)["verification_status"], _doc(base)) == after


@pytest.mark.parametrize("action", ["approve", "reject"])
def test_two_reviewers_in_the_same_moment_do_not_mix(base, action):
    other = "reject" if action == "approve" else "approve"
    seen = _open("staff2")
    base.before[("PATCH", SENT)] = lambda: _decide(other, seen, "staff2")
    assert _decide(action).status_code == 409
    want = ("rejected", "rejected") if other == "reject" else ("verified", "approved")
    assert (_school(base)["verification_status"], _doc(base)["status"]) == want
    assert _doc(base)["reviewed_by"] == "staff2"


@pytest.mark.parametrize("action, mark", [("approve", "approved"), ("reject", "rejected")])
def test_a_suspension_in_the_same_moment_stays(base, action, mark):
    base.before[("PATCH", SCHOOLS)] = lambda: _school(base).update(verification_status="suspended")
    answer = _decide(action)
    assert answer.status_code == 409
    assert answer.json()["detail"].startswith(f"The document is marked {mark}. Someone else or a new document changed")
    assert _school(base)["verification_status"] == "suspended"


def test_a_document_in_the_same_moment_keeps_the_review_open(base):
    def arrives():
        base.tables[SENT].append(_document("d2", day=5))
        _school(base).update(verification_proof_submitted_at=T[5])
    base.before[("PATCH", SCHOOLS)] = arrives
    assert _decide("approve").status_code == 409
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == ("pending", "pending")
    assert _decide("approve").status_code == 200  # the same decision again
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == ("verified", "pending")


def test_an_earlier_decision_on_a_document_that_arrived_meanwhile_does_not_stay(base):
    def arrives_and_is_rejected():
        base.tables[SENT].append(_document("d2", day=5, status="rejected", reviewed_at=T[5]))
        _school(base).update(verification_status="rejected", verification_proof_submitted_at=T[5])
    base.before[("PATCH", SCHOOLS)] = arrives_and_is_rejected
    assert _decide("approve").status_code == 200
    assert _school(base)["verification_status"] == "verified"


@pytest.mark.parametrize("action", ["suspend", "lift"])
def test_a_reason_written_in_the_same_moment_is_not_replaced(base, action):
    _put(base, "suspended", _document("d1", status="approved"))
    seen = _open("staff2")
    base.before[("PATCH", SENT)] = lambda: _decide("suspend", seen, "staff2", reason="Theirs")
    assert _decide(action).status_code == 409
    assert _trail(_doc(base)) == ("staff2", "Theirs", None)
    assert _school(base)["verification_status"] == "suspended"


@pytest.mark.parametrize("change", [{"reviewed_by": "staff2"}, {"reviewed_at": T[5]}, {"review_note": "Theirs"}])
def test_any_change_of_a_decision_in_the_same_moment_is_kept(base, change):
    _put(base, "verified", _document("d1", status="approved", reviewed_at=T[4]))
    base.before[("PATCH", SENT)] = lambda: _doc(base).update(change)
    answer = _decide("suspend")
    assert answer.status_code == 409
    assert _doc(base) == {**_document("d1", status="approved", reviewed_at=T[4]), **change}
    assert _school(base)["verification_status"] == "suspended"


def test_documents_that_two_reviewers_shared_in_the_same_moment(base):
    base.tables[SENT].append(_document("d2", day=2))
    base.before[("PATCH", SENT)] = lambda: _doc(base).update(status="rejected", reviewed_at=T[3], reviewed_by="staff2")
    answer = _decide("approve", document="d2")
    assert answer.status_code == 409 and answer.json()["detail"].startswith("1 of 2 documents is marked approved. Someone else")
    assert (_school(base)["verification_status"], _doc(base)["reviewed_by"], _doc(base, "d2")["status"]) == ("pending", "staff2", "approved")
    assert _decide("approve", document="d2").status_code == 200
    assert _school(base)["verification_status"] == "verified"


def test_a_reason_saved_meanwhile_with_a_document_that_waits_is_kept(base):
    base.tables[SENT].append(_document("d2", day=2))
    base.before[("PATCH", SENT)] = lambda: _doc(base, "d2").update(reviewed_by="staff2", review_note="Theirs")
    assert _decide("approve", document="d2").status_code == 409
    assert _trail(_doc(base, "d2")) == ("staff2", "Theirs", None)


def test_a_correction_that_someone_else_made_first_is_fine(base):
    def rejected():
        _school(base).update(verification_status="rejected")
        base.before[("PATCH", SCHOOLS)] = lambda: _school(base).update(verification_status="verified")
    base.before[("PATCH", SCHOOLS)] = rejected
    answer = _decide("approve")
    assert (answer.status_code, answer.json()["message"]) == (200, "The document is marked approved. The organisation is now verified.")
    assert ("PATCH", SCHOOLS) not in base.before


def test_a_status_that_keeps_changing_is_not_announced_as_saved(base):
    def changes():
        status = _school(base)["verification_status"]
        _school(base).update(verification_status="unverified" if status == "rejected" else "rejected")
        base.before[("PATCH", SCHOOLS)] = changes
    base.after[("PATCH", SCHOOLS)] = changes
    answer = _decide("approve")
    assert answer.status_code == 409 and answer.json()["detail"].startswith("The document is marked approved. Someone else")


def test_a_status_that_was_not_saved_is_not_announced_when_it_cannot_be_read(base):
    def changes():
        _school(base).update(verification_status="rejected")
        base.broken.add(("GET", SCHOOLS))
    base.before[("PATCH", SCHOOLS)] = changes
    answer = _decide("approve")
    assert answer.status_code == 409 and "new status could not be saved" in answer.json()["detail"]


def test_a_document_decided_on_while_a_suspension_is_lifted(base):
    _put(base, "suspended", _document("d1"))
    _school(base)["verification_proof_submitted_at"] = None
    base.after[("PATCH", SCHOOLS)] = lambda: _doc(base).update(status="approved", reviewed_at=T[5], reviewed_by="staff2")
    assert _decide("lift").json()["message"].endswith("It is now verified.")
    assert _school(base)["verification_status"] == "verified"


def _at_once(base, step, first, second):
    """``second`` is decided whole just before ``step`` of ``first``. Both reviewers opened the page before."""
    seen, answers = _open("staff2"), []
    base.before[step] = lambda: answers.append(_decide(second[0], seen, "staff2", second[1], reason="Theirs"))
    mine = _decide(first[0], document=first[1])
    return mine, answers[0]


def test_a_rejection_stays_the_last_decision_when_a_suspension_is_first(base):
    _two(base, "verified", first="approved", reviewed_at=T[4])
    mine, theirs = _at_once(base, ("PATCH", SENT), ("reject", "d2"), ("suspend", None))
    assert theirs.json()["message"] == "The organisation is suspended. Your reason is saved."
    assert mine.status_code == 409 and mine.json()["detail"].startswith("The document is marked rejected. Someone else or a new")
    assert mine.json()["detail"].endswith("so the organisation's new status could not be saved. Read the latest details before you decide again.")
    assert (_open()["afterLift"], _doc(base)["reviewed_at"], _doc(base)["review_note"]) == ("rejected", T[4], "Theirs")
    assert _decide("lift").json()["message"] == "The suspension is lifted. The organisation is now rejected."


def test_a_suspension_is_recorded_with_what_was_decided_last_meanwhile(base):
    _two(base, "verified", first="approved", reviewed_at=T[4])
    base.after[("PATCH", SCHOOLS)] = lambda: _doc(base, "d2").update(status="rejected", reviewed_at=T[5], reviewed_by="staff2")
    assert _decide("suspend").json()["message"].endswith("Your reason is saved.")
    assert (_trail(_doc(base)), _trail(_doc(base, "d2"))) == ((None, None, T[4]), ("staff", WHY, T[5]))


def test_a_suspension_that_is_lifted_at_once_is_not_recorded_or_called_one(base):
    _put(base, "verified", _document("d1", status="approved", reviewed_at=T[4], review_note="Before"))
    base.after[("PATCH", SCHOOLS)] = lambda: _school(base).update(verification_status="verified")
    answer = _decide("suspend")
    assert answer.status_code == 409 and answer.json()["detail"].startswith("The suspension is saved. Someone else")
    assert _doc(base)["review_note"] == "Before"


@pytest.mark.parametrize("note", ["Theirs", "x" * 1000])
def test_a_decision_does_not_replace_a_suspension_recorded_meanwhile(base, note):
    base.before[("PATCH", SENT)] = lambda: (_school(base).update(verification_status="suspended"),
                                            _doc(base).update(reviewed_by="staff2", review_note=note))
    answer = _decide("reject")
    assert (answer.status_code, answer.json()["detail"]) == (409, reviews.CHANGED)
    assert _trail(_doc(base)) == ("staff2", note, None)


def test_a_new_reason_does_not_replace_one_of_the_same_person(base):
    """The time stays, and so does who, so the reason itself is compared. A long one would not fit in the address."""
    _put(base, "suspended", _document("d1", status="approved", reviewed_at=T[4], reviewed_by="staff", review_note="First & last, 100%"))
    base.before[("PATCH", SENT)] = lambda: _doc(base).update(review_note="Second")
    assert _decide("suspend").status_code == 409
    assert _doc(base)["review_note"] == "Second"
    _doc(base)["review_note"] = "\u1ecd" * 1000
    assert _decide("suspend").status_code == 200
    assert base.longest < 5000


def test_the_status_is_corrected_when_someone_else_decided_last(base):
    _two(base, "rejected", first="rejected", reviewed_at=T[4])
    later = {"status": "rejected", "reviewed_at": "2999-01-01T00:00:00+00:00", "reviewed_by": "staff2"}
    base.after[("PATCH", SCHOOLS)] = lambda: _doc(base, "d2").update(later)
    answer = _decide("approve").json()
    assert answer["message"] == ("The document is marked approved. Someone else or a new document changed the organisation "
                                 "in the same moment. It is now rejected.")
    assert _school(base)["verification_status"] == answer["data"]["organisation"]["status"] == "rejected"


@pytest.mark.parametrize("way", ["broken", "lost"])
def test_a_correction_that_is_not_confirmed_is_said_and_can_be_made(base, way):
    """The status needs no write of its own here, and changes just before the organisation is read again."""
    _two(base, "verified", first="approved", reviewed_at=T[4])

    def meanwhile():
        _school(base)["verification_status"] = "rejected"
        getattr(base, way).add(("PATCH", SCHOOLS))

    base.after[("PATCH", SENT)] = meanwhile
    answer = _decide("approve", document="d2")
    assert answer.status_code == 503 and answer.json()["detail"].endswith("decide again to finish.")
    getattr(base, way).clear()
    if way == "broken":
        assert ("approve", "d2", "verified") in _on_offer(_open())
        assert _decide("approve", document="d2").status_code == 200
    assert _open()["status"] == "verified"


def test_someone_who_is_always_ahead_is_not_waited_for(base, monkeypatch):
    monkeypatch.setattr(reviews, "_set_status", lambda *_: False)
    answer = _decide("approve")
    assert answer.status_code == 409 and "could not be saved" in answer.json()["detail"]
    assert _school(base)["verification_status"] == "pending"
    assert ("approve", "d1", "verified") in _on_offer(_open())


def test_the_status_is_corrected_although_others_are_ahead_several_times(base, monkeypatch):
    real, ahead = reviews._set_status, [False] * 4  # the decision's own write and three corrections
    monkeypatch.setattr(reviews, "_set_status", lambda *args: ahead.pop() if ahead else real(*args))
    answer = _decide("approve")
    assert (answer.status_code, ahead) == (200, [])
    assert answer.json()["message"] == "The document is marked approved. The organisation is now verified."
    assert _school(base)["verification_status"] == "verified"


def test_a_status_that_changes_right_after_is_not_called_the_old_one(base):
    base.after[("PATCH", SCHOOLS)] = lambda: _school(base).update(verification_status="suspended")
    assert _decide("approve").json()["message"].endswith("in the same moment. It is now suspended.")


def test_a_document_that_arrives_just_after_is_mentioned(base):
    base.after[("PATCH", SCHOOLS)] = lambda: base.tables[SENT].append(_document("d2", day=5))
    assert _decide("approve").json()["message"].endswith("Another document arrived while you were deciding. It is still waiting.")


def test_a_document_that_arrives_and_is_decided_on_meanwhile_is_not_called_waiting(base):
    decided = _document("d2", "admin", 5, "approved", reviewed_at=T[5])
    base.after[("PATCH", SCHOOLS)] = lambda: base.tables[SENT].append(decided)
    assert _decide("approve").json()["message"] == "The document is marked approved. The organisation is now verified."


def test_a_suspension_is_recorded_with_a_document_that_arrives_meanwhile(base):
    _put(base, "claimed")
    base.after[("PATCH", SCHOOLS)] = lambda: base.tables[SENT].append(_document("d1"))
    assert _decide("suspend", document=None).json()["message"] == (
        "The organisation is suspended. Your reason is saved. Another document arrived while you were deciding. It is still waiting."
    )
    assert _trail(_doc(base)) == ("staff", WHY, None)


@pytest.mark.parametrize("action, status, first, order", [
    ("approve", "pending", "pending", [SENT, SCHOOLS]), ("reject", "pending", "pending", [SENT, SCHOOLS]),
    ("suspend", "verified", "suspended", [SCHOOLS, SENT]), ("lift", "suspended", "suspended", [SENT, SCHOOLS]),
])
def test_a_failure_between_the_two_writes_is_safe_and_can_be_finished(base, action, status, first, order):
    mark = "pending" if status == "pending" else "approved"
    _put(base, status, _document("d1", status=mark))
    base.broken.add(("PATCH", order[1]))
    answer = _decide(action)
    assert answer.status_code == 503 and answer.json()["detail"].endswith("decide again to finish.")
    assert [table for _, table in _writes(base)] == order
    assert _school(base)["verification_status"] == first  # never more open than before
    base.broken.clear()
    assert _decide(action, who="staff2").status_code == 200
    want = {"approve": "verified", "reject": "rejected", "suspend": "suspended", "lift": "verified"}[action]
    assert _school(base)["verification_status"] == want
    assert _doc(base)["status"] == {"approve": "approved", "reject": "rejected"}.get(action, mark)
    assert _trail(_doc(base))[:2] == ("staff2", WHY)


@pytest.mark.parametrize("action, status", [("approve", "pending"), ("reject", "pending"), ("suspend", "verified"), ("lift", "suspended")])
def test_a_failed_first_write_changes_nothing_else(base, action, status):
    _school(base)["verification_status"] = status
    table = SCHOOLS if action == "suspend" else SENT
    base.broken.add(("PATCH", table))
    answer = _decide(action)
    assert (answer.status_code, answer.json()["detail"]) == (503, reviews.FIRST_UNCLEAR)
    assert _writes(base) == [("PATCH", table)]
    assert (_school(base)["verification_status"], _doc(base)["status"]) == (status, "pending")


def test_a_lost_answer_is_not_called_a_failure(base):
    base.lost.add(("PATCH", SCHOOLS))
    answer = _decide("approve")
    assert answer.status_code == 503
    assert "We could not confirm the organisation's new status." in answer.json()["detail"]
    assert _open()["status"] == "verified"


def test_a_decision_that_is_saved_is_reported_even_if_the_page_cannot_be_read_again(base):
    base.after[("PATCH", SCHOOLS)] = lambda: base.broken.add(("GET", SENT))
    answer = _decide("approve").json()
    assert answer["success"] and answer["data"]["organisation"] is None and "now verified" in answer["data"]["message"]


def test_only_the_two_known_tables_are_written_and_only_their_review_columns(base):
    _decide("reject")
    _decide("suspend")
    _decide("lift")
    assert {table for _, table in _writes(base)} == {SENT, SCHOOLS}
    assert {key for _, _, body in base.sent for key in body} == {
        "status", "reviewed_at", "reviewed_by", "review_note", "verification_status"}
