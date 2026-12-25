"""Curriculum names are shown without the page codes of their source."""

from unittest.mock import MagicMock

import pytest

from programme_names import plain_programme_name, with_plain_programme_names


@pytest.mark.parametrize("stored, shown", [
    ("MASS COMMUNICATION — P12, P13, P14", "MASS COMMUNICATION"),
    ("Law - P3", "Law"),
    ("Education - Primary", "Education - Primary"),
    ("P12 Studies", "P12 Studies"),
    ("Science — P2P Media", "Science — P2P Media"),
    ("Science — P2-Media", "Science — P2-Media"),
    ("Law — P3, P4 at Example University", "Law at Example University"),
    ("", ""),
    (None, None),
])
def test_only_the_page_codes_go(stored, shown):
    assert plain_programme_name(stored) == shown


def test_a_saved_choice_is_copied_with_plain_names_and_keeps_its_sources():
    saved = {
        "programme": {"id": "Law — P3", "name": "Law — P3", "sourceLocator": "Law — P3"},
        "programmes": [{"name": "Law — P3"}, "Law — P3", 3, None],
        "notes": [{"title": "Law — P3", "body": "Read Law — P3"}],
    }
    assert with_plain_programme_names(saved) == {
        "programme": {"id": "Law — P3", "name": "Law", "sourceLocator": "Law — P3"},
        "programmes": [{"name": "Law"}, "Law", 3, None],
        "notes": [{"title": "Law", "body": "Read Law — P3"}],
    }
    assert saved["programme"]["name"] == "Law — P3"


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
