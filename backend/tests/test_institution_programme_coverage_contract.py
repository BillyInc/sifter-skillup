"""Focused contract checks for the admin programme downstream ledger."""

import asyncio

import pytest
from fastapi import HTTPException

import routes.institutions_routes as ir
from routes.institutions_routes import (
    ProgrammeCurriculumEvidence,
    ProgrammeResourceEvidence,
    _admin_evidence_state,
    _optional_rows,
)


def test_optional_evidence_layer_is_unavailable_not_fatal():
    def missing_table():
        raise RuntimeError("relation does not exist")

    assert _optional_rows(missing_table) == []


def test_admin_evidence_states_keep_relationship_and_link_gates_explicit():
    assert _admin_evidence_state(
        {
            "item_type": "relationship",
            "guidance_owner": "domain",
            "context_level": "domain",
            "relationship_status": "source_backed",
            "data_state": "source_backed",
        },
        "domain",
    ) == "verified"
    assert _admin_evidence_state(
        {"guidance_owner": "domain", "link_state": "no_link"}, "domain"
    ) == "no_link"
    assert _admin_evidence_state(
        {"guidance_owner": "role_aggregated"}, "role"
    ) == "audit_only"
    assert _admin_evidence_state(
        {"guidance_owner": "role", "data_state": "review_required"}, "role"
    ) == "review_required"


@pytest.mark.parametrize("excluded", [{"claim_review_state": "excluded"}, {"data_state": "excluded"}])
def test_a_record_that_a_reviewer_set_aside_is_kept_for_the_record_only(excluded):
    row = {"guidance_owner": "role", "link_state": "linked", "data_state": "source_backed"}
    assert _admin_evidence_state(row, "role") == "verified"
    for link_state in ("linked", "no_link"):
        assert _admin_evidence_state({**row, "link_state": link_state, **excluded}, "role") == "audit_only"


def test_a_report_that_cannot_be_read_is_not_an_institution_without_programmes(monkeypatch):
    def down(*_args, **_kwargs):
        raise RuntimeError("connection lost")

    monkeypatch.setattr(ir, "_svc", down)
    monkeypatch.setattr(ir, "_assert_own_institution", lambda *_args: "s1")
    with pytest.raises(HTTPException) as failure:
        asyncio.run(ir.get_programme_skill_coverage("me", None, {"id": "admin"}))
    assert failure.value.status_code == 503 and "connection lost" not in failure.value.detail


def test_admin_models_preserve_structured_provenance_and_traceability():
    resource = ProgrammeResourceEvidence(
        name="builds_on",
        kind="relationship",
        source="domain",
        state="bridge",
        context_key="D078",
        programme_key="programme-1",
        guidance_owner="domain",
        evidence_state="verified",
        source_locator={"document": "ccmas.pdf", "page": 12},
        source_references=[{"url": "https://example.test/source"}],
        source_locators=[{"page": 12}],
        link_state="no_link",
        no_link_reason="No item-specific learning link is recorded.",
        relationship_type="builds_on",
        relationship_status="source_backed",
        from_item_type="skill",
        to_item_type="tool",
        to_item_key="tool:survey-tool",
        to_name="Survey tool",
    )
    assert resource.source_locator["page"] == 12
    assert resource.relationship_status == "source_backed"
    assert resource.link_state == "no_link"

    curriculum = ProgrammeCurriculumEvidence(
        course_code="SOC 101",
        course_title="Introduction to Sociology",
        source_text="Original CCMAS outcome",
        student_text="Understand social institutions",
        source_locator={"file": "ccmas.pdf", "page": 4},
        student_display=True,
        data_state="source_backed",
    )
    assert curriculum.source_locator["file"] == "ccmas.pdf"
    assert curriculum.student_display is True
