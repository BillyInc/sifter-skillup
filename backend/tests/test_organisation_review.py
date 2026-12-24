"""Organisation reviews by the Sifter team, through the real app and the installed database client."""

import asyncio

import pytest
from fastapi.testclient import TestClient

import routes.class_subjects_routes as class_subjects
import routes.institutions_routes as ir
import routes.organisation_review_routes as reviews
from auth import Auth
from main import app
from services.organisation_status import refuse_if_closed, status_is_open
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


def test_pages(base):
    base.tables[SCHOOLS] = [{"id": f"{n:03}", "name": f"School {n:03}", "verification_status": "verified"} for n in range(60)]
    first = http.get(f"{PATH}?status=all", headers=_as("staff")).json()["data"]
    second = http.get(f"{PATH}?status=all&page=1", headers=_as("staff")).json()["data"]
    assert (len(first["organisations"]), first["more"], len(second["organisations"]), second["more"]) == (50, True, 10, False)
    assert len({o["id"] for o in first["organisations"] + second["organisations"]}) == 60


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
    (case,) = seen["cases"]
    assert (case["sender"], case["role"], case["seat"], case["deciding"]) == ("Ada Obi", "owner", "active", 1)
    assert [d["id"] for d in case["documents"]] == ["d2", "d1"]
    earlier = case["documents"][1]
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


def test_a_document_opens_only_from_its_own_organisation(base):
    assert http.get(f"{PATH}/{OTHER}/documents/d1/link", headers=_as("staff")).status_code == 404
    assert base.links == []


def test_a_document_that_cannot_be_opened(base):
    base.no_storage = True
    answer = http.get(f"{PATH}/{ACME}/documents/d1/link", headers=_as("staff"))
    assert (answer.status_code, answer.json()["detail"]) == (503, "We could not open this document. Please try again.")


# ── Decisions, and what the rest of the app does afterwards ──────────────────


def _trail(document):
    return document["reviewed_by"], document["review_note"], bool(document["reviewed_at"])


def test_approve(base):
    answer = _decide("approve", reason="")
    assert answer.json()["message"] == "The document is marked approved. The organisation is now verified."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("verified", "approved")
    assert _trail(_doc(base)) == ("staff", None, True)
    assert answer.json()["data"]["organisation"]["status"] == "verified"
    assert class_subjects._is_verified(ACME)
    refuse_if_closed(_school(base))


def test_reject(base):
    answer = _decide("reject")
    assert answer.json()["message"] == "The document is marked rejected. The organisation is now rejected."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("rejected", "rejected")
    assert _trail(_doc(base)) == ("staff", WHY, True)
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
    _put(base, status, _document("d1", status="approved"))
    answer = _decide("suspend")
    assert answer.json()["message"] == "The organisation is suspended. Your reason is saved."
    assert (_school(base)["verification_status"], _doc(base)["status"]) == ("suspended", "approved")
    assert _trail(_doc(base)) == ("staff", WHY, True)
    assert not status_is_open("suspended") and not class_subjects._is_verified(ACME)
    assert not ir._start_review(ACME, "document_upload", T[5], pending_seat=False)


def test_suspend_without_a_document_says_what_is_not_stored(base):
    _put(base, "claimed")
    assert _open()["canRecord"] is False
    answer = _decide("suspend", document=None)
    assert answer.json()["message"].endswith("It has no document, so your name and reason could not be stored.")
    assert _school(base)["verification_status"] == "suspended"
    assert _decide("suspend", document=None).status_code == 409  # nothing left to finish


@pytest.mark.parametrize("mark, after", [("approved", "verified"), ("rejected", "rejected"), ("pending", "pending")])
def test_lift_returns_to_what_the_last_document_says(base, mark, after):
    _put(base, "suspended", _document("d1", day=4, status=mark))
    assert _open()["afterLift"] == after
    answer = _decide("lift", reason="")
    assert answer.status_code == 200
    assert (_school(base)["verification_status"], _doc(base)["status"]) == (after, mark)
    assert _trail(_doc(base)) == ("staff", None, True)
    # The organisation's page reads Under review only with the date of the document.
    assert _school(base)["verification_proof_submitted_at"] == (T[4] if after == "pending" else T[1])


def test_lift_without_a_document(base):
    _put(base, "suspended")
    assert _decide("lift", document=None).status_code == 200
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
    assert _decide(action, document="c1").json()["message"] == f"The document is marked {mark}. The organisation's status did not change."
    assert (_school(base)["verification_status"], _doc(base, "c1")["status"]) == (status, mark)


def test_a_suspension_is_recorded_with_the_organisations_own_document(base):
    _put(base, "verified", _document("d1", status="approved"), _document("c1", "claimant", 3),
         seats=[_seat("owner"), _seat("claimant", "educator", "invited")])
    _decide("suspend")
    assert _trail(_doc(base)) == ("staff", WHY, True)
    assert _trail(_doc(base, "c1")) == (None, None, False)
    assert _open()["afterLift"] == "verified"


def test_a_claim_on_an_organisation_nobody_runs_decides_its_status(base):
    _put(base, "pending", _document("c1", "claimant"), seats=[_seat("claimant", "educator", "invited"), _seat("teacher", "educator")])
    assert _decide("approve", document="c1").status_code == 200
    assert _school(base)["verification_status"] == "verified"
    assert base.tables["institution_members"][0]["seat_status"] == "invited"  # the seat is a separate step


def test_a_verified_organisation_stays_verified_when_another_document_is_rejected(base):
    _put(base, "verified", _document("d1", status="approved"), _document("d2", day=2))
    assert _decide("reject", document="d2").json()["message"].endswith("The organisation's status did not change.")
    assert (_school(base)["verification_status"], _doc(base, "d2")["status"]) == ("verified", "rejected")


def test_a_rejection_while_another_persons_document_waits_keeps_the_review_open(base):
    _put(base, "pending", _document("d1"), _document("d2", "admin", 2), seats=[_seat("owner"), _seat("admin", "admin")])
    assert _decide("reject", document="d2").json()["message"].endswith("The organisation's status did not change.")
    assert _school(base)["verification_status"] == "pending"
    _decide("reject")
    assert _school(base)["verification_status"] == "rejected"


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
    assert _decide("reject", document="d2").status_code == 200


@pytest.mark.parametrize("action", ["suspend", "lift"])
def test_a_reason_written_in_the_same_moment_is_not_replaced(base, action):
    _put(base, "suspended", _document("d1", status="approved"))
    seen = _open("staff2")
    base.before[("PATCH", SENT)] = lambda: _decide("suspend", seen, "staff2", reason="Theirs")
    assert _decide(action).status_code == 409
    assert _trail(_doc(base)) == ("staff2", "Theirs", True)
    assert _school(base)["verification_status"] == "suspended"


def test_documents_that_two_reviewers_shared_in_the_same_moment(base):
    base.tables[SENT].append(_document("d2", day=2))
    base.before[("PATCH", SENT)] = lambda: _doc(base).update(status="rejected", reviewed_at=T[3], reviewed_by="staff2")
    answer = _decide("approve", document="d2")
    assert answer.status_code == 409 and answer.json()["detail"].startswith("1 of 2 documents is marked approved. Someone else")
    assert (_school(base)["verification_status"], _doc(base)["reviewed_by"], _doc(base, "d2")["status"]) == ("pending", "staff2", "approved")
    assert _decide("approve", document="d2").status_code == 200
    assert _school(base)["verification_status"] == "verified"


def test_a_document_that_arrives_just_after_is_mentioned(base):
    base.after[("PATCH", SCHOOLS)] = lambda: base.tables[SENT].append(_document("d2", day=5))
    assert _decide("approve").json()["message"].endswith("Another document arrived while you were deciding. It is still waiting.")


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
    assert _trail(_doc(base)) == ("staff2", WHY, True)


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
