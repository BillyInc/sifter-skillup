"""Sending a verification document, through the installed database client.

The document is always kept for the Sifter team. Whether it also starts a review
depends on the organisation's status and on who sends it.
"""

import asyncio
import io
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

import routes.institutions_routes as ir
from services.organisation_status import refuse_if_closed
from tests.client_over_http import Server

ME = {"id": "u1"}
SENT = "institution_verification_submissions"
IN_REVIEW = "Proof submitted. Your organisation is now under review."
KEPT = "Proof stored for the Sifter team. Your organisation's status has not changed."


@pytest.fixture
def server(monkeypatch):
    made = Server(
        schools=[
            {"id": "s1", "name": "Acme", "institution_type": "secondary_school", "verification_status": "claimed"},
            {"id": "s2", "name": "Other", "institution_type": "secondary_school", "verification_status": "rejected"},
        ],
        institution_members=[{"user_id": "u1", "school_id": "s1", "seat_status": "active", "role": "owner"}],
    )
    monkeypatch.setattr(ir, "_svc", lambda: made.client)
    monkeypatch.setattr(ir, "db", SimpleNamespace(get_service_client=lambda: made.client))
    return made


def _send():
    proof = UploadFile(
        io.BytesIO(b"%PDF-1.7"), filename="cac.pdf", headers=Headers({"content-type": "application/pdf"})
    )
    return asyncio.run(ir.submit_verification_proof(proof, "cac_registration", ME))


def _school(server, status):
    school = server.tables["schools"][0]
    school["verification_status"] = status
    return school


@pytest.mark.parametrize("status", [None, "unverified", "claimed", "pending", "verified", "rejected", "revoked"])
@pytest.mark.parametrize("role", ["owner", "institution_admin", "admin"])
def test_a_document_starts_a_review(server, status, role):
    school = _school(server, status)
    server.tables["institution_members"][0]["role"] = role
    answer = _send()
    assert answer.message == IN_REVIEW
    assert school["verification_status"] == "pending"
    assert school["verification_method"] == "cac_registration"
    assert school["verification_proof_submitted_at"] == answer.data["submitted_at"]
    refuse_if_closed(school)  # an organisation under review adds students
    assert server.tables["schools"][1]["verification_status"] == "rejected"


def test_a_suspended_organisations_document_is_kept_and_its_status_stays(server):
    school = _school(server, "suspended")
    before = dict(school)
    assert _send().message == KEPT
    assert school == before
    (sent,) = server.tables[SENT]
    assert (sent["school_id"], sent["submitted_by"], sent["status"]) == ("s1", "u1", "pending")
    assert list(server.files) == [f"verification-proofs/{sent['storage_path']}"]
    assert asyncio.run(ir.get_verification_proof(ME)).data["file_name"] == "cac.pdf"


def test_a_suspension_during_the_upload_stays(server, monkeypatch):
    school = _school(server, "verified")
    real = server._file

    def suspended_meanwhile(request, path):
        school["verification_status"] = "suspended"
        return real(request, path)

    monkeypatch.setattr(server, "_file", suspended_meanwhile)
    assert _send().message == KEPT
    assert school["verification_status"] == "suspended"


@pytest.mark.parametrize(
    ("status", "then"),
    [(None, "pending"), ("unverified", "pending"), ("claimed", "pending")]
    + [(s, s) for s in ("pending", "verified", "rejected", "suspended", "revoked")],
)
def test_a_waiting_claimant_never_changes_a_decided_status(server, status, then):
    school = _school(server, status)
    server.tables["institution_members"][0].update(seat_status="invited", role="educator")
    assert _send().message == (KEPT if status == then else IN_REVIEW)
    assert school["verification_status"] == then
    assert len(server.tables[SENT]) == len(server.files) == 1


@pytest.mark.parametrize("table", ["schools", SENT])
def test_a_failed_write_leaves_no_record_and_no_file(server, table):
    school = _school(server, "rejected")
    server.broken = {("PATCH", table), ("POST", table)}
    with pytest.raises(HTTPException) as refused:
        _send()
    assert refused.value.status_code == 503
    assert school["verification_status"] == "rejected"
    assert not server.tables.get(SENT) and server.files == {}


def test_a_status_update_whose_reply_is_lost_keeps_the_document(server):
    school = _school(server, "verified")
    server.unanswered = {("PATCH", "schools")}
    answer = _send()
    assert answer.message == IN_REVIEW
    assert school["verification_proof_submitted_at"] == answer.data["submitted_at"]
    assert len(server.tables[SENT]) == len(server.files) == 1


def test_a_status_that_cannot_be_read_back_keeps_the_document(server, monkeypatch):
    real = ir._start_review

    def update(*args, **kwargs):
        server.unanswered = {("PATCH", "schools")}
        server.broken = {("GET", "schools")}
        return real(*args, **kwargs)

    monkeypatch.setattr(ir, "_start_review", update)
    with pytest.raises(HTTPException) as unsure:
        _send()
    assert unsure.value.status_code == 503
    assert "was stored" in unsure.value.detail
    assert len(server.tables[SENT]) == len(server.files) == 1


def test_an_earlier_document_does_not_stand_in_for_this_one(server):
    school = _school(server, "pending")
    school["verification_proof_submitted_at"] = "2026-01-02T03:04:05.1Z"
    server.broken = {("PATCH", "schools")}
    with pytest.raises(HTTPException):
        _send()
    assert not server.tables[SENT] and server.files == {}


def test_a_record_that_cannot_be_removed_keeps_its_file(server):
    server.broken = {("PATCH", "schools"), ("DELETE", SENT)}
    with pytest.raises(HTTPException):
        _send()
    assert len(server.tables[SENT]) == len(server.files) == 1
