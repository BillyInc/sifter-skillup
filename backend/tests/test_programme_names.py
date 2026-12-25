"""Curriculum names are shown without the page codes of their source."""

from unittest.mock import MagicMock

import pytest

from programme_names import plain_programme_name


@pytest.mark.parametrize("stored, shown", [
    ("MASS COMMUNICATION — P12, P13, P14", "MASS COMMUNICATION"),
    ("Law - P3", "Law"),
    ("Education - Primary", "Education - Primary"),
    ("P12 Studies", "P12 Studies"),
    ("Science — P2P Media", "Science — P2P Media"),
    ("", ""),
    (None, None),
])
def test_only_the_page_codes_go(stored, shown):
    assert plain_programme_name(stored) == shown


def test_a_printed_report_names_the_course_without_page_codes(monkeypatch):
    import routes.provisioning_routes as provisioning

    row = {"student_id": "s1", "path": {}}
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = [row]
    monkeypatch.setattr(provisioning, "_svc", lambda: client)
    monkeypatch.setattr(provisioning, "resolve_guidance_report_context",
                        lambda *_: {"programme": {"name": "MASS COMMUNICATION — P12, P13, P14"}})
    context = provisioning._resolve_report_context({"id": "s1"}, "School", "2026-12-25")
    assert context.programme_name == "MASS COMMUNICATION"
