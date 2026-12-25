"""Print / download gives the saved version that was asked for, for students and guided students."""
import io
import zipfile
from html import escape, unescape

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import routes.career_routes as career
import routes.provisioning_routes as prov
import routes.student_pipeline_routes as student
from auth import Auth
from tests.test_collections_routes import ME, OTHER, FakeDB
from tests.test_student_report_export_trust import Service

SOC = {"id": "soc", "name": "Sociology"}
UNI = {"id": "uni-1", "name": "Example University"}


def route(method):
    return {"methodIds": [f"domain-item:{method}"], "combinationIds": [], "componentMethodIds": {}, "addedItemIds": []}


INTERVIEWS = {"soc::D078": route("d078-interviews")}
MAPPING = {"programme-not-selected::D078": route("d078-spatial-social-analysis")}


def version(snapshot_id, key, selections, programme):
    return {
        "snapshotId": snapshot_id, "stacks": [], "dataVersion": "guided-experience-d078-v1",
        "d078RouteStackIds": ["d078-route-1"], "d078ActiveStackId": "d078-route-1",
        "d078RouteKey": key, "d078SelectionsByRoute": selections,
        "reportPathContext": {"programme": programme},
    }


FIRST = version("v-interviews", "soc::D078", INTERVIEWS, SOC)
# Then opened from Explore, outside the programme: a second key in the same version.
SECOND = version("v-mapping", "programme-not-selected::D078", {**INTERVIEWS, **MAPPING}, {"name": "Sociology"})


def make_service(path, start=None):
    return Service({
        "guidance_report_paths": [{"student_id": "s1", "path": path}],
        "student_starting_points": [{"user_id": "s1", **start}] if start else [],
        "users": [{"id": "s1", "username": "Ada", "chosen_direction": {"programme_id": "soc"}}],
    })


@pytest.fixture
def api(monkeypatch):
    app = FastAPI()
    app.include_router(student.router)
    app.include_router(prov.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": "s1"}
    app.dependency_overrides[Auth.require_admin] = lambda: {"id": "admin-1"}
    state = {}

    def use(path, start=None):
        svc = state["svc"] = make_service(path, start)
        monkeypatch.setattr(student, "_svc", lambda: svc)
        monkeypatch.setattr(student, "_users", lambda: svc.table("users"))
        monkeypatch.setattr(prov, "_svc", lambda: svc)
        monkeypatch.setattr(prov, "_require_school", lambda _user: "school-1")
        monkeypatch.setattr(prov, "_load_school_student", lambda user_id, _school: svc.tables["users"][0])

    use({"programme": SOC, "university": UNI, "learningPlanSnapshot": SECOND, "learningPlanSnapshots": [FIRST, SECOND]})
    client = TestClient(app)
    client.use = use
    return client


def word(response):
    assert response.status_code == 200, response.text
    with zipfile.ZipFile(io.BytesIO(response.content)) as docx:
        return docx.read("word/document.xml").decode("utf-8")


STUDENT = "/api/student/report.docx"
ADMIN = "/api/provisioning/students/s1/report.docx"


@pytest.mark.parametrize("url", [STUDENT, ADMIN])
def test_the_word_report_prints_the_version_asked_for(api, url):
    mapping = word(api.get(url, params={"snapshot_id": "v-mapping"}))
    assert "Spatial analysis and mapping" in mapping and "Interviews" not in mapping
    interviews = word(api.get(url, params={"snapshot_id": "v-interviews"}))
    assert "Interviews" in interviews and "Spatial analysis and mapping" not in interviews


@pytest.mark.parametrize("url", [STUDENT, ADMIN])
def test_the_latest_report_follows_the_route_that_was_saved_last(api, url):
    text = word(api.get(url))
    assert "Spatial analysis and mapping" in text and "Interviews" not in text


@pytest.mark.parametrize("url", [STUDENT, ADMIN, ADMIN.replace("docx", "html")])
def test_a_version_that_is_not_saved_is_refused_not_replaced(api, url):
    assert api.get(url, params={"snapshot_id": "gone"}).status_code == 404


def test_a_guided_version_is_checked_on_its_own_programme_and_university(api):
    whole = {**FIRST, "reportPathContext": {"programme": SOC, "university": UNI}}
    api.use({"learningPlanSnapshot": whole, "learningPlanSnapshots": [whole]})
    assert "Interviews" in word(api.get(ADMIN, params={"snapshot_id": "v-interviews"}))


def test_a_failed_read_of_one_version_never_prints_the_fallback_report(api, monkeypatch):
    def broken(*_args, **_kwargs):
        raise RuntimeError("down")

    monkeypatch.setattr(prov, "resolve_guidance_report_context", broken)
    assert api.get(ADMIN, params={"snapshot_id": "v-mapping"}).status_code == 503


# ── The page and the report use one rule ─────────────────────

UNIVERSITY_ON_PROFILE = {
    "preferred_institution_type": "university", "preferred_school_id": "uni-1",
    "preferred_school_name": "Example University",
}


@pytest.mark.parametrize("path, start", [
    ({"programme": SOC, "learningPlanSnapshot": FIRST, "learningPlanSnapshots": [FIRST]}, UNIVERSITY_ON_PROFILE),
    ({"programme": SOC, "learningPlanSnapshot": FIRST, "learningPlanSnapshots": [FIRST]}, None),
    ({"programme": SOC}, UNIVERSITY_ON_PROFILE),
    ({"programme": SOC}, None),
    ({"university": UNI}, None),
])
@pytest.mark.parametrize("snapshot_id", [None, "v-interviews"])
def test_status_agrees_with_the_report(api, path, start, snapshot_id):
    api.use(path, start)
    params = {"snapshot_id": snapshot_id} if snapshot_id else {}
    status = api.get("/api/student/report-status", params=params).json()["data"]["data"]
    report = api.get(STUDENT, params=params)
    assert status["ready"] is (report.status_code == 200)
    if not snapshot_id:
        assert status["ready"] is bool(start and path.get("programme"))
    if status["ready"]:
        # Nothing here was chosen in set-up with Sociology, so its university is only named as the one there.
        kind = "University" if path.get("university") else "University in your set-up"
        assert (status["institutionTypeLabel"], status["institutionName"]) == (kind, "Example University")
        assert status["programmeName"] == "Sociology"
    else:
        assert status["reason"] == report.json()["detail"]


# ── Editing a note ───────────────────────────────────────────

@pytest.fixture
def notes(monkeypatch):
    db = FakeDB(tables=("user_notes",))
    db.tables["user_notes"] += [
        {"id": "n1", "user_id": ME, "entity_type": "role", "entity_id": "D001|analyst", "entity_label": "Analyst",
         "category": "Work", "body": "one"},
        {"id": "n2", "user_id": OTHER, "entity_type": "role", "entity_id": "x", "body": "theirs"},
    ]
    monkeypatch.setattr(career, "_svc", lambda: db)
    app = FastAPI()
    app.include_router(career.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": ME}
    client = TestClient(app)
    client.rows = db.tables["user_notes"]
    return client


def test_editing_a_note_keeps_what_the_edit_leaves_out(notes):
    out = notes.post("/api/career/notes", json={"id": "n1", "body": "two"}).json()["data"]["data"]
    assert (out["body"], out["entityType"], out["entityId"], out["entityLabel"], out["category"]) == (
        "two", "role", "D001|analyst", "Analyst", "Work")


def test_a_cleared_folder_is_cleared(notes):
    notes.post("/api/career/notes", json={"id": "n1", "body": "two", "category": ""})
    assert notes.rows[0]["category"] is None and notes.rows[0]["entity_type"] == "role"


def test_editing_does_not_reach_another_persons_note(notes):
    notes.post("/api/career/notes", json={"id": "n2", "body": "mine now"})
    assert notes.rows[1]["body"] == "theirs"


def test_a_new_quick_note_keeps_its_type(notes):
    out = notes.post("/api/career/notes", json={"entityType": "global", "body": "hello"}).json()["data"]["data"]
    assert out["entityType"] == "global" and out["entityId"] is None


# The title of a route


@pytest.mark.parametrize("saved_title, printed", [
    # Saved before titles were kept: the plan keeps the title it has.
    (None, "Sociology to Social Sciences & Behavioural Research"),
    ("sociology", "Sociology to Social Sciences & Behavioural Research"),
    ("social_sciences", "Social Sciences & Behavioural Research"),
    # Only the two known titles are ever printed.
    ("<b>Other</b>", "Sociology to Social Sciences & Behavioural Research"),
])
def test_both_reports_print_the_title_a_route_was_saved_with(api, saved_title, printed):
    saved = {**FIRST, "d078RouteTitle": saved_title} if saved_title else FIRST
    api.use({"programme": SOC, "university": UNI, "learningPlanSnapshot": saved, "learningPlanSnapshots": [saved]})

    document = word(api.get("/api/student/report.docx"))
    assert f"Saved route 1: {printed}" in unescape(document)
    page = api.get("/api/student/report.html")
    assert page.status_code == 200, page.text
    assert f"<h3>{escape(printed)}</h3>" in page.text
