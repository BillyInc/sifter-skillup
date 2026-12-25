"""Saving a guidance path never loses a route (docs/GUIDANCE_PATH_SAVING.md).

Everything goes through the real endpoints with the payloads the app sends. The
in-memory table applies real filters, so ownership and the updated_at check run
for real, and hooks put another save between a read and its write.
"""

import copy
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import routes.provisioning_routes as provisioning
import routes.student_pipeline_routes as student
from auth import Auth
from tests.test_collections_routes import FakeDB, _Query, _Result

TABLE = "guidance_report_paths"
ME, OTHER, ADMIN, SCHOOL = "student-1", "student-2", "admin-1", "school-1"
URL = "/api/student/guidance-path"
ADMIN_URL = f"/api/provisioning/students/{ME}/guidance-path"
SUBJECTS = {"olevel": ["English Language"], "utme": ["Government"]}
SOCIOLOGY = {"id": "jamb-sociology", "name": "Sociology"}
AUTOMATIC = "automaticLearningPlanSnapshots"


class Duplicate(Exception):
    code = "23505"


class PathQuery(_Query):
    @property
    def not_(self):
        return self

    def eq(self, col, val):
        if col != "chosen_direction":
            return super().eq(col, val)
        # jsonb: compared by value with the text that is sent
        self.filters.append(lambda row: row.get(col) == json.loads(val))
        return self

    def upsert(self, payload, on_conflict=None):
        self.op, self.payload = "upsert", payload
        return self

    def execute(self):
        if self.name != TABLE or self.op == "select":
            return super().execute()
        self.db.write_attempts += 1
        if self.db.before_write:
            hook = self.db.before_write
            if not self.db.every_time:
                self.db.before_write = None
            hook()
        rows = self.db.tables[TABLE]
        payload = copy.deepcopy(self.payload)
        if self.op in ("insert", "upsert"):
            same = [row for row in rows if row["student_id"] == payload["student_id"]]
            if same and self.op == "insert":
                raise Duplicate("duplicate key")
            if same:
                same[0].update(payload)
                return _Result([dict(same[0])])
            self.op = "insert"
        self.payload = payload
        return super().execute()


class PathDB(FakeDB):
    def __init__(self):
        super().__init__(
            (TABLE, "users", "schools", "institution_members")
            + ("student_affiliations", "student_consents")
        )
        self.before_write, self.every_time, self.write_attempts = None, False, 0

    def table(self, name):
        return PathQuery(self, name)

    def store(self, path, student_id=ME, updated_at="2026-12-01T10:00:00.123456+00:00"):
        self.tables[TABLE] = [
            row for row in self.tables[TABLE] if row["student_id"] != student_id
        ] + [
            {
                "id": f"row-{student_id}",
                "student_id": student_id,
                "source": "explore",
                "path": copy.deepcopy(path),
                "updated_at": updated_at,
            }
        ]

    def stored(self, student_id=ME):
        return next(
            row for row in self.tables[TABLE] if row["student_id"] == student_id
        )["path"]


@pytest.fixture
def fake(monkeypatch):
    db = PathDB()
    db.tables["users"] += [
        {
            "id": ME,
            "provenance": "provisioned",
            "claim_state": "unclaimed",
            "provisioning_school_id": SCHOOL,
            "provisioned_user_type": "ss2",
            "student_class": "SS2",
            "stream": "art",
        }
    ]
    db.tables["schools"] += [
        {"id": SCHOOL, "institution_type": "secondary_school"},
        {"id": "school-2", "institution_type": "secondary_school"},
    ]
    db.tables["institution_members"] += [
        {
            "user_id": user,
            "school_id": school,
            "role": "owner",
            "seat_status": "active",
            "verified": True,
        }
        for user, school in ((ADMIN, SCHOOL), ("admin-2", "school-2"))
    ]
    monkeypatch.setattr(student, "db", db)
    monkeypatch.setattr(provisioning, "db", db)
    return db


@pytest.fixture
def client(fake):
    app = FastAPI()
    app.include_router(student.router)
    app.include_router(provisioning.router)
    who = {"student": ME, "admin": ADMIN}
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": who["student"]}
    app.dependency_overrides[Auth.require_admin] = lambda: {"id": who["admin"]}
    out = TestClient(app)
    out.who = who
    return out


def route(snapshot_id, choice=None, **extra):
    """A Social Sciences snapshot as buildD078SnapshotForSave makes it."""
    return {
        "snapshotId": snapshot_id,
        "stacks": [],
        "routeWarnings": [],
        "d078SelectionsByRoute": {
            "jamb-sociology::D078": {
                "methodIds": [choice or f"method-of-{snapshot_id}"],
                "combinationIds": [],
                "componentMethodIds": {},
                "addedItemIds": [],
            }
        },
        "d078RouteStackIds": ["d078-route-1"],
        "d078ActiveStackId": "d078-route-1",
        "d078RouteKey": "jamb-sociology::D078",
        "dataVersion": "guided-experience-d078-v1",
        "createdAt": f"at-{snapshot_id}",
        "updatedAt": f"at-{snapshot_id}",
        "share": {"visibility": "private"},
        "reportPathContext": {
            "programme": SOCIOLOGY,
            "domains": [{"id": "D078", "name": "Social Sciences"}],
        },
        **extra,
    }


def saved(snapshot_id, choice=None):
    """A version the student pressed Save for, as the new app marks it."""
    mark = {"snapshotId": snapshot_id, "kind": "deliberate"}
    return route(snapshot_id, choice, keptAs=mark)


def ids(path, key="learningPlanSnapshots"):
    return [item["snapshotId"] for item in path.get(key, [])]


def current(path):
    return path.get("learningPlanSnapshot", {}).get("snapshotId")


def put(client, path, **options):
    answer = client.put(URL, json={"source": "explore", "path": path, **options})
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert body["success"], body
    return body["data"]["data"]["path"]


def admin_put(client, path, **options):
    answer = client.put(
        ADMIN_URL, json={"source": "admin_guidance", "path": path, **options}
    )
    assert answer.status_code == 200, answer.text
    return answer.json()["data"]["path"]


def old_choice(path, snapshot_id, **extra):
    """saveD078Selection in today's app: a choice adds a version and resends everything."""
    new = {**path.get("learningPlanSnapshot", {}), **route(snapshot_id), **extra}
    history = [*path.get("learningPlanSnapshots", []), new][-20:]
    return {
        **path,
        "learningPlanSnapshot": new,
        "learningPlanSnapshots": history,
        "resume": {**path.get("resume", {}), "status": "in_progress", "stage": "roles"},
    }


def choose(client, path, snapshot_id, continues=(), **options):
    """An automatic save in the new app: only the current route changes."""
    return put(
        client,
        {**path, "learningPlanSnapshot": route(snapshot_id)},
        continuesSnapshotIds=list(continues),
        **options,
    )


def autosave():
    """AdmissionBrowseScreen's resumePath: four fields, 350 ms after the screen opens."""
    return {
        "academicContext": {"class": "ss2", "stream": "art"},
        "subjects": {"olevel": [], "utme": []},
        "discoveryDoor": "programme",
        "resume": {
            "status": "in_progress",
            "stage": "context",
            "mode": "programme",
            "query": "",
            "candidates": [],
            "selected": None,
        },
    }


FULL = {
    "academicContext": {"class": "ss2"},
    "subjects": SUBJECTS,
    "programme": SOCIOLOGY,
    "university": {"id": "u1", "name": "Example University"},
    "universityRequirements": {"note": "kept"},
    "domains": [{"id": "D078", "name": "Social Sciences"}],
}


# --- 1. Automatic saves and saved versions ---------------------------------


def test_choices_never_push_out_a_deliberate_version(client):
    path = put(
        client,
        {
            **FULL,
            "learningPlanSnapshot": saved("kept"),
            "learningPlanSnapshots": [saved("kept")],
        },
    )
    for number in range(25):  # today's app on another device
        path = put(client, old_choice(path, f"choice-{number}"))
    assert ids(path)[0] == "kept"
    assert len(ids(path)) == 20
    assert current(path) == "choice-24"


def test_thirty_automatic_saves_after_twenty_deliberate_ones(client, fake):
    deliberate = [saved(f"d{number}") for number in range(20)]
    fake.store(
        {
            **FULL,
            "learningPlanSnapshots": deliberate,
            "learningPlanSnapshot": deliberate[-1],
        }
    )
    path = client.get(URL).json()["data"]["data"]["path"]
    for number in range(30):  # none says what it continues: worst case
        path = choose(client, path, f"a{number}")
    assert ids(path) == [f"d{number}" for number in range(20)]
    assert ids(path, AUTOMATIC) == [f"a{number}" for number in range(19, 29)]
    # Stored first, because older code keeps the last 20 of the one list.
    assert ids(fake.stored())[-20:] == ids(path)


def test_a_new_deliberate_version_pushes_out_an_unknown_one_first(client, fake):
    fake.store(
        {
            "learningPlanSnapshots": [
                saved("d-oldest"),
                *[route(f"u{number}") for number in range(19)],
            ]
        }
    )
    path = put(client, {"learningPlanSnapshots": [saved("d-new")]})
    assert ids(path)[0] == "d-oldest" and ids(path)[-1] == "d-new"
    assert "u0" not in ids(path) and "u1" in ids(path)


@pytest.mark.parametrize(
    "mark",
    [
        {"snapshotId": "older", "kind": "deliberate"},  # copied with its snapshot
        {"snapshotId": "x", "kind": "automatic"},  # only the server sets this
        {"snapshotId": "x", "kind": "forever"},
        "deliberate",
        {"kind": "deliberate"},
    ],
)
def test_a_mark_that_is_not_the_versions_own_does_not_count(client, fake, mark):
    fake.store({"learningPlanSnapshots": [saved(f"d{number}") for number in range(19)]})
    put(client, {"learningPlanSnapshots": [route("x", keptAs=mark)]})
    assert "keptAs" not in fake.stored()["learningPlanSnapshots"][-1]
    path = put(client, {"learningPlanSnapshots": [saved("d19")]})
    assert ids(path) == [f"d{number}" for number in range(20)]


def test_a_mark_is_stored_without_anything_extra(client, fake):
    big = saved("d1")
    big["keptAs"]["note"] = "x" * 100_000
    put(client, {"learningPlanSnapshot": big, "learningPlanSnapshots": [big]})
    path = fake.stored()
    assert path["learningPlanSnapshots"][0]["keptAs"] == {
        "snapshotId": "d1",
        "kind": "deliberate",
    }
    assert "keptAs" not in path["learningPlanSnapshot"]


def test_saving_an_automatic_copy_deliberately_protects_it(client):
    path = put(client, {"learningPlanSnapshot": route("a")})
    path = choose(client, path, "b")
    # Other choices under the same id are not what the mark protects.
    path = put(client, {**path, "learningPlanSnapshots": [saved("a", "changed")]})
    assert ids(path, AUTOMATIC) == ["a"] and ids(path) == []
    path = put(client, {**path, "learningPlanSnapshots": [saved("a")]})
    assert ids(path) == ["a"] and AUTOMATIC not in path
    # The stored choices still win over a client's copy.
    path = put(client, {**path, "learningPlanSnapshots": [saved("a", "changed")]})
    assert (
        path["learningPlanSnapshots"][0]["d078SelectionsByRoute"]
        == route("a")["d078SelectionsByRoute"]
    )


# --- 2. Versions that were pushed out ---------------------------------------


def test_a_stale_device_does_not_bring_back_versions_that_were_pushed_out(client):
    path = {}
    seen_by_stale_device = None
    for number in range(1, 31):
        path = put(client, old_choice(path, f"v{number}"))
        if number == 20:
            seen_by_stale_device = copy.deepcopy(path)
    assert ids(path) == [f"v{number}" for number in range(11, 31)]
    path = put(client, old_choice(seen_by_stale_device, "stale"))
    assert ids(path) == [*[f"v{number}" for number in range(12, 31)], "stale"]


def test_the_list_of_pushed_out_ids_belongs_to_the_server(client, fake):
    fake.store(
        {
            "learningPlanSnapshots": [route("v1")],
            "evictedLearningPlanSnapshotIds": ["gone"],
        }
    )
    path = put(
        client,
        {
            "learningPlanSnapshots": [route("v1"), route("gone"), route("new")],
            "evictedLearningPlanSnapshotIds": ["new", "v1"],
            AUTOMATIC: [route("made-up")],
        },
    )
    assert ids(path) == ["v1", "new"]
    assert fake.stored()["evictedLearningPlanSnapshotIds"] == ["gone"]
    assert "evictedLearningPlanSnapshotIds" not in path and AUTOMATIC not in path
    assert AUTOMATIC not in fake.stored()


def test_the_list_of_pushed_out_ids_is_bounded(client, fake):
    fake.store(
        {
            "learningPlanSnapshots": [route(f"v{number}") for number in range(20)],
            "evictedLearningPlanSnapshotIds": [f"e{number}" for number in range(500)],
        }
    )
    put(client, {"learningPlanSnapshots": [route("new")]})
    evicted = fake.stored()["evictedLearningPlanSnapshotIds"]
    assert len(evicted) == 500 and evicted[0] == "e1" and evicted[-1] == "v0"


# --- 4. A replaced or omitted current route ----------------------------------


def test_an_unversioned_route_survives_a_save_after_a_failed_load(client, fake):
    """Today's app sends almost nothing when it could not read the path."""
    fake.store({**FULL, "learningPlanSnapshot": route("draft")})
    path = put(client, old_choice({}, "after-failed-load"))
    assert ids(path, AUTOMATIC) == ["draft"]
    assert (
        path[AUTOMATIC][0]["d078SelectionsByRoute"]
        == route("draft")["d078SelectionsByRoute"]
    )
    assert current(path) == "after-failed-load"


def test_a_route_kept_by_the_server_does_not_become_what_todays_app_opens(client):
    """My World opens and prints the last of learningPlanSnapshots, else the current route."""
    path = put(client, {**FULL, "learningPlanSnapshot": route("draft-1")})
    path = put(client, {**path, "learningPlanSnapshot": route("draft-2")})
    assert ids(path) == [] and current(path) == "draft-2"
    path = client.get(URL).json()["data"]["data"]["path"]
    assert ids(path) == [] and current(path) == "draft-2"
    assert client.get(ADMIN_URL).json()["data"]["path"] == path


def test_continuing_a_route_does_not_copy_it(client):
    path = put(client, {"learningPlanSnapshot": route("a")})
    path = choose(client, path, "b", continues=["a"])
    # "c" and "d" were made offline and only "d" is sent.
    path = choose(client, path, "d", continues=["b", "c"])
    assert AUTOMATIC not in path and current(path) == "d"


@pytest.mark.parametrize("continues", [None, [], ["something-else"]])
def test_a_route_that_is_not_continued_is_kept(client, continues):
    path = put(client, {"learningPlanSnapshot": route("other-device")})
    path = put(
        client,
        {**path, "learningPlanSnapshot": route("mine")},
        **({} if continues is None else {"continuesSnapshotIds": continues}),
    )
    assert ids(path, AUTOMATIC) == ["other-device"]


def test_opening_an_older_version_keeps_the_route_it_replaces(client):
    first = {
        "learningPlanSnapshot": saved("v1"),
        "learningPlanSnapshots": [saved("v1")],
    }
    path = put(client, first)
    path = choose(client, path, "draft", continues=["v1"])
    path = put(
        client,
        {**path, "learningPlanSnapshot": saved("v1")},
        continuesSnapshotIds=["v1"],
    )
    assert current(path) == "v1" and ids(path, AUTOMATIC) == ["draft"]


def test_the_same_choices_or_a_version_are_not_copied(client):
    path = put(client, {"learningPlanSnapshot": route("a", "interviews")})
    path = put(client, {"learningPlanSnapshot": route("b", "interviews")})
    assert AUTOMATIC not in path
    path = put(client, {"learningPlanSnapshots": [route("b", "interviews")]})
    path = put(client, {"learningPlanSnapshot": route("c")})
    assert ids(path) == ["b"] and AUTOMATIC not in path


def test_the_title_of_a_route_is_not_a_choice(client):
    put(client, {"learningPlanSnapshot": route("a", "interviews")})
    titled = {**route("b", "interviews"), "d078RouteTitle": "social_sciences"}
    path = put(client, {"learningPlanSnapshot": titled})
    assert AUTOMATIC not in path
    assert path["learningPlanSnapshot"]["d078RouteTitle"] == "social_sciences"
    # The copy that is kept of a replaced route has the title too.
    path = put(client, {"learningPlanSnapshot": route("c", "surveys")})
    assert [
        (item["snapshotId"], item["d078RouteTitle"]) for item in path[AUTOMATIC]
    ] == [("b", "social_sciences")]


def test_a_route_whose_version_is_pushed_out_by_the_same_save_is_kept(client, fake):
    versions = [route(f"v{number}") for number in range(20)]
    fake.store({"learningPlanSnapshots": versions, "learningPlanSnapshot": versions[0]})
    path = put(
        client,
        {"learningPlanSnapshot": route("new"), "learningPlanSnapshots": [route("new")]},
    )
    assert "v0" not in ids(path) and ids(path, AUTOMATIC) == ["v0"]


def test_sending_the_same_save_again_changes_nothing(client, fake):
    put(client, {"learningPlanSnapshot": route("a")})
    sent = {
        "learningPlanSnapshot": saved("b"),
        "learningPlanSnapshots": [saved("b")],
    }
    once = put(client, sent, continuesSnapshotIds=[])
    assert put(client, sent, continuesSnapshotIds=[]) == once
    assert ids(once, AUTOMATIC) == ["a"] and ids(once) == ["b"]


def test_a_route_saved_without_an_id_is_kept_too(client):
    plain = route("x")
    del plain["snapshotId"], plain["stacks"]
    put(client, {"learningPlanSnapshot": plain})
    path = put(client, {"learningPlanSnapshot": route("b")})
    [copied] = path[AUTOMATIC]
    assert copied["snapshotId"].startswith("kept-") and copied["stacks"] == []
    assert copied["d078SelectionsByRoute"] == plain["d078SelectionsByRoute"]


def test_leaving_the_route_and_versions_out_keeps_them(client):
    path = put(
        client,
        {
            **FULL,
            "learningPlanSnapshot": route("a"),
            "learningPlanSnapshots": [route("v")],
        },
    )
    path = put(client, {"programme": SOCIOLOGY})
    assert current(path) == "a" and ids(path) == ["v"]
    path = put(client, {"programme": SOCIOLOGY, "learningPlanSnapshot": "broken"})
    assert current(path) == "a"


# --- Deliberate removal still works -------------------------------------------


def test_removing_a_programme_subjects_or_branches_still_works(client):
    """The app removes a field by sending the rest of the path without it, or with it empty."""
    path = put(client, {**FULL, "learningPlanSnapshot": route("a")})
    without = {
        key: value
        for key, value in path.items()
        if key not in ("programme", "university")
    }
    for save in (put, admin_put):
        put(client, path)
        after = save(
            client, {**without, "subjects": {"olevel": [], "utme": []}, "domains": []}
        )
        assert "programme" not in after and "university" not in after
        assert (
            after["subjects"] == {"olevel": [], "utme": []} and after["domains"] == []
        )
        assert current(after) == "a"


@pytest.mark.parametrize("save", [put, admin_put])
def test_an_explicit_null_clears_the_route_and_keeps_a_copy(client, save):
    put(client, {**FULL, "learningPlanSnapshot": route("a")})
    path = save(client, {**FULL, "learningPlanSnapshot": None})
    assert "learningPlanSnapshot" not in path
    assert ids(path, AUTOMATIC) == ["a"] and path["programme"] == SOCIOLOGY


def test_deleting_the_only_route_leaves_none(client, fake):
    put(client, {**FULL, "learningPlanSnapshot": route("a")})
    path = choose(client, client.get(URL).json()["data"]["data"]["path"], "b")
    answer = client.delete(f"{URL}/snapshots/b")
    path = answer.json()["data"]["data"]["path"]
    # The automatic copy is not put back in its place.
    assert "learningPlanSnapshot" not in path and ids(path, AUTOMATIC) == ["a"]
    assert path["programme"] == SOCIOLOGY
    answer = client.delete(f"{URL}/snapshots/a")
    assert AUTOMATIC not in answer.json()["data"]["data"]["path"]
    assert client.delete(f"{URL}/snapshots/a").status_code == 404
    assert client.delete(f"{URL}/snapshots/never").status_code == 404


def test_deleting_keeps_the_pushed_out_ids(client, fake):
    fake.store(
        {
            "learningPlanSnapshots": [route("v1"), route("v2")],
            "learningPlanSnapshot": route("v2"),
            "evictedLearningPlanSnapshotIds": ["gone"],
        }
    )
    path = client.delete(f"{URL}/snapshots/v2").json()["data"]["data"]["path"]
    assert current(path) == "v1" and ids(path) == ["v1"]
    path = put(client, {"learningPlanSnapshots": [route("gone"), route("v2")]})
    assert ids(path) == ["v1"]


@pytest.mark.parametrize("save", [put, admin_put])
def test_a_deleted_version_does_not_come_back_from_a_stale_device(client, save):
    stale = put(
        client,
        {
            **FULL,
            "learningPlanSnapshot": route("v2"),
            "learningPlanSnapshots": [route("v1"), route("v2")],
        },
    )
    client.delete(f"{URL}/snapshots/v2")
    path = save(client, stale)
    assert ids(path) == ["v1"]
    assert current(path) == "v1", "neither as the current route"


def test_only_delete_removes_what_is_stored(client):
    put(
        client,
        {"learningPlanSnapshot": route("a"), "learningPlanSnapshots": [route("v")]},
    )
    path = put(
        client,
        {
            "programme": SOCIOLOGY,
            "deletedLearningPlanSnapshotIds": ["a", "v", "deleted-elsewhere"],
        },
    )
    assert current(path) == "a" and ids(path) == ["v"]
    path = put(client, {"learningPlanSnapshots": [route("deleted-elsewhere")]})
    assert ids(path) == ["v"]


# --- 5. Two saves at once -------------------------------------------------------


def test_a_save_that_lost_the_race_is_built_again(client, fake):
    path = put(client, {**FULL, "learningPlanSnapshot": route("start")})

    def other_device():
        choose(client, path, "other-device", continues=["start"])

    fake.before_write = other_device
    after = choose(client, path, "mine", continues=["start"])
    assert current(after) == "mine" and ids(after, AUTOMATIC) == ["other-device"]


def test_two_first_saves_keep_both_routes(client, fake):
    fake.before_write = lambda: put(client, {"learningPlanSnapshot": route("first")})
    path = put(client, {"learningPlanSnapshot": route("second")})
    assert current(path) == "second" and ids(path, AUTOMATIC) == ["first"]
    assert len(fake.tables[TABLE]) == 1


def test_a_save_and_a_delete_at_once(client, fake):
    path = put(client, {"learningPlanSnapshots": [route("v1"), route("v2")]})
    fake.before_write = lambda: client.delete(f"{URL}/snapshots/v1")
    assert ids(put(client, {**path, "programme": SOCIOLOGY})) == ["v2"]
    fake.before_write = lambda: put(client, {"learningPlanSnapshots": [route("v3")]})
    path = client.delete(f"{URL}/snapshots/v2").json()["data"]["data"]["path"]
    assert ids(path) == ["v3"]


@pytest.mark.parametrize("method", ["put", "admin", "delete"])
def test_a_row_that_keeps_changing_is_reported_and_not_overwritten(
    client, fake, method
):
    fake.store({"learningPlanSnapshots": [route("v1")]})
    changes = iter(range(100))

    def change():
        fake.tables[TABLE][0]["updated_at"] = (
            f"2026-12-02T10:00:{next(changes):02d}+00:00"
        )

    fake.before_write, fake.every_time = change, True
    if method == "put":
        answer = client.put(URL, json={"path": {"programme": SOCIOLOGY}})
        assert answer.json()["success"] is False
    elif method == "admin":
        answer = client.put(ADMIN_URL, json={"path": {"programme": SOCIOLOGY}})
        assert answer.status_code == 500
    else:
        assert client.delete(f"{URL}/snapshots/v1").json()["success"] is False
    assert fake.stored() == {"learningPlanSnapshots": [route("v1")]}
    assert fake.write_attempts == 4


def test_another_students_row_is_never_touched(client, fake):
    fake.store({"learningPlanSnapshot": route("theirs")}, student_id=OTHER)
    fake.store({"learningPlanSnapshot": route("mine-before")})  # saved at the same time
    before = copy.deepcopy(fake.tables[TABLE][0])
    path = put(client, {"learningPlanSnapshot": route("mine")})
    client.delete(f"{URL}/snapshots/theirs")
    client.delete(f"{URL}/snapshots/mine")
    assert ids(path, AUTOMATIC) == ["mine-before"]
    assert fake.tables[TABLE][0] == before


# --- 6. Administrators ------------------------------------------------------------


def test_the_admin_autosave_changes_only_its_own_fields(client, fake):
    fake.store(
        {
            **FULL,
            "learningPlanSnapshot": route("a"),
            "learningPlanSnapshots": [route("v")],
            "deletedLearningPlanSnapshotIds": ["old"],
            "evictedLearningPlanSnapshotIds": ["gone"],
        }
    )
    sent = autosave()
    path = admin_put(client, sent)
    stored = fake.stored()
    for field, value in sent.items():
        assert stored[field] == value
    for field in ("programme", "university", "universityRequirements", "domains"):
        assert stored[field] == FULL[field]
    assert current(path) == "a" and ids(path) == ["v"]
    assert stored["deletedLearningPlanSnapshotIds"] == ["old"]
    assert stored["evictedLearningPlanSnapshotIds"] == ["gone"]
    # It did not choose a programme, so the student's direction is not touched.
    assert "chosen_direction" not in fake.tables["users"][0]


def test_the_admin_autosave_works_as_a_first_save(client, fake):
    admin_put(client, autosave())
    assert fake.stored() == autosave()


def test_a_student_save_with_the_same_four_fields_is_a_full_save(client):
    put(client, {**FULL, "learningPlanSnapshot": route("a")})
    path = put(client, autosave())
    assert "programme" not in path and current(path) == "a"


def test_an_admin_save_merges_like_the_students(client, fake):
    path = put(
        client,
        {
            **FULL,
            "learningPlanSnapshot": route("a"),
            "learningPlanSnapshots": [route("v1"), route("v2")],
        },
    )
    client.delete(f"{URL}/snapshots/v1")
    resume = {"status": "in_progress", "stage": "roles", "query": "socio"}
    after = admin_put(client, {**old_choice(path, "by-admin"), "resume": resume})
    assert ids(after) == ["v2", "by-admin"] and ids(after, AUTOMATIC) == ["a"]
    assert fake.stored()["deletedLearningPlanSnapshotIds"] == ["v1"]
    assert after["universityRequirements"] == FULL["universityRequirements"]
    assert after["resume"] == resume
    assert fake.tables["users"][0]["chosen_direction"] == {
        "programme_id": SOCIOLOGY["id"]
    }
    row = fake.tables[TABLE][0]
    assert (row["created_by"], row["source"]) == (ADMIN, "admin_guidance")


def test_a_school_still_reaches_only_its_own_students(client, fake):
    fake.store({"learningPlanSnapshot": route("a")})
    client.who["admin"] = "admin-2"
    for sent in (autosave(), {"programme": SOCIOLOGY}):
        assert client.put(ADMIN_URL, json={"path": sent}).status_code == 404
    client.who["admin"] = ADMIN
    fake.tables["users"][0]["claim_state"] = "claimed"  # and no consent
    assert client.put(ADMIN_URL, json={"path": autosave()}).status_code == 404
    assert (
        fake.stored() == {"learningPlanSnapshot": route("a")}
        and not fake.write_attempts
    )


# --- 7. expectedUpdatedAt and the new request fields ---------------------------------


def updated_at(client):
    return client.get(URL).json()["data"]["data"]["updatedAt"]


@pytest.mark.parametrize("url", [URL, ADMIN_URL])
def test_an_out_of_date_save_is_refused_and_writes_nothing(client, fake, url):
    put(client, FULL)
    seen = updated_at(client)
    put(client, {**FULL, "subjects": {"olevel": ["Biology"], "utme": []}})
    before = copy.deepcopy(fake.tables)
    sent = {"path": {"learningPlanSnapshot": route("x")}, "expectedUpdatedAt": seen}
    answer = client.put(url, json=sent)
    assert answer.status_code == 409 and "changed" in answer.json()["detail"]
    assert fake.tables == before
    answer = client.put(url, json={**sent, "expectedUpdatedAt": updated_at(client)})
    assert answer.status_code == 200
    # The reply carries the time for the next save.
    data = answer.json()["data"]
    assert (data.get("updated_at") or data["data"]["updatedAt"]) == updated_at(client)


def test_expected_is_compared_as_a_time_and_checked_again_after_a_lost_race(
    client, fake
):
    fake.store(FULL)
    same = "2026-12-01T10:00:00.123456Z"
    fake.before_write = lambda: put(client, {**FULL, "notes": "from another device"})
    sent = {"path": FULL, "expectedUpdatedAt": same}
    assert client.put(URL, json=sent).status_code == 409
    assert fake.stored()["notes"] == "from another device"
    fake.store(FULL)
    assert client.put(URL, json=sent).status_code == 200


def test_expected_with_no_saved_path_is_out_of_date(client, fake):
    sent = {"path": FULL, "expectedUpdatedAt": "2026-12-01T10:00:00Z"}
    assert client.put(URL, json=sent).status_code == 409
    assert fake.tables[TABLE] == []


@pytest.mark.parametrize("url", [URL, ADMIN_URL])
@pytest.mark.parametrize(
    "options",
    [
        {"continuesSnapshotIds": "a"},
        {"continuesSnapshotIds": [1]},
        {"continuesSnapshotIds": [" "]},
        {"continuesSnapshotIds": ["x" * 181]},
        {"continuesSnapshotIds": ["a"] * 201},
        {"expectedUpdatedAt": "yesterday"},
        {"expectedUpdatedAt": 1},
        {"expectedUpdatedAt": "2026-12-01T10:00:00Z" + " " * 100},
    ],
)
def test_malformed_options_are_refused_and_write_nothing(client, fake, url, options):
    answer = client.put(url, json={"path": FULL, **options})
    assert answer.status_code == 422 and isinstance(answer.json()["detail"], str)
    assert fake.tables[TABLE] == []


# --- What other code reads -----------------------------------------------------------


def test_reports_can_still_use_every_kind_of_version(client, fake):
    put(client, {**FULL, "learningPlanSnapshot": route("a")})
    put(
        client,
        {"learningPlanSnapshot": route("b"), "learningPlanSnapshots": [route("v")]},
    )
    for snapshot_id in ("a", "v"):
        picked = student._path_with_selected_learning_snapshot(
            fake.stored(), snapshot_id
        )
        assert current(picked) == snapshot_id and picked["programme"] == SOCIOLOGY


# --- Guidance is complete only while the plan has a programme ---------------------------

SCHOOL_URL = "/api/provisioning"
WITH_UNIVERSITY = {**FULL, "university": {"id": "uni-1", "name": "Example University"}}
EMPTIED = {key: value for key, value in FULL.items() if key != "programme"}


@pytest.fixture
def school(client, fake, monkeypatch):
    """The school's own student, with everything the roster and the removal read."""
    monkeypatch.setattr(provisioning, "hard_delete_learner_content", lambda _id: None)
    fake.tables["student_affiliations"].append(
        {"student_id": ME, "school_id": SCHOOL, "source": "provisioned"}
    )
    fake.tables.update(
        student_starting_points=[], claim_codes=[], student_provision_drafts=[]
    )
    return client


def direction(fake):
    return fake.tables["users"][0].get("chosen_direction")


def on_roster(client):
    answer = client.get(f"{SCHOOL_URL}/roster")
    assert answer.status_code == 200, answer.text
    return answer.json()["data"]["students"][0]["guidance_complete"]


def remove(client, batch):
    if batch:
        return client.request(
            "DELETE", f"{SCHOOL_URL}/students", json={"student_ids": [ME]}
        ).status_code
    return client.delete(f"{SCHOOL_URL}/students/{ME}").status_code


@pytest.mark.parametrize("batch", [True, False])
def test_taking_the_programme_out_ends_complete_guidance(school, fake, batch):
    admin_put(school, FULL)
    assert on_roster(school) is True and remove(school, batch) == 409
    path = admin_put(school, EMPTIED)
    assert "programme" not in path and direction(fake) is None
    assert on_roster(school) is False
    # Choosing again completes it again.
    admin_put(school, FULL)
    assert direction(fake) == {"programme_id": SOCIOLOGY["id"]}
    assert on_roster(school) is True and remove(school, batch) == 409
    admin_put(school, {**EMPTIED, "programme": {"id": "", "name": ""}})
    assert on_roster(school) is False and remove(school, batch) == 200
    assert fake.tables["users"] == []


@pytest.mark.parametrize(
    "elsewhere",
    [
        {"domain_key": "D078"},
        {"domain_key": "D078", "programme_id": SOCIOLOGY["id"]},
        {"role_key": "R1", "programme_id": SOCIOLOGY["id"]},
        {"programme_id": "another-programme"},
    ],
)
def test_a_direction_chosen_elsewhere_stays(school, fake, elsewhere):
    fake.store(FULL)
    saved = school.patch(
        f"{SCHOOL_URL}/students/{ME}/guidance", json={"chosen_direction": elsewhere}
    )
    assert saved.status_code == 200
    admin_put(school, EMPTIED)
    assert direction(fake) == elsewhere and on_roster(school) is True


def test_a_plan_that_never_had_a_programme_leaves_the_direction(school, fake):
    imported = {"programme_id": SOCIOLOGY["id"]}
    fake.tables["users"][0]["chosen_direction"] = dict(imported)
    admin_put(school, EMPTIED)
    admin_put(school, EMPTIED)
    assert direction(fake) == imported


def test_the_autosave_and_a_named_programme_leave_the_direction(school, fake):
    admin_put(school, FULL)
    admin_put(school, autosave())
    assert fake.stored()["programme"] == SOCIOLOGY
    assert direction(fake) == {"programme_id": SOCIOLOGY["id"]}
    admin_put(school, {**EMPTIED, "programme": {"name": "Law"}})
    assert on_roster(school) is True


def test_only_this_student_is_changed(school, fake):
    mine = {"programme_id": SOCIOLOGY["id"]}
    fake.tables["users"].append({"id": OTHER, "chosen_direction": dict(mine)})
    admin_put(school, FULL)
    admin_put(school, EMPTIED)
    assert direction(fake) is None
    assert fake.tables["users"][1]["chosen_direction"] == mine


def test_a_refused_save_leaves_the_direction(school, fake):
    admin_put(school, FULL)
    sent = {"path": EMPTIED, "expectedUpdatedAt": "2020-01-01T00:00:00Z"}
    assert school.put(ADMIN_URL, json=sent).status_code == 409
    assert direction(fake) == {"programme_id": SOCIOLOGY["id"]}


def test_the_path_the_save_really_replaced_decides(school, fake):
    """Another programme was chosen between the first read and the write."""
    admin_put(school, FULL)
    law = {"id": "jamb-law", "name": "Law"}
    fake.before_write = lambda: admin_put(school, {**FULL, "programme": law})
    admin_put(school, EMPTIED)
    assert "programme" not in fake.stored() and direction(fake) is None


def test_a_programme_chosen_just_after_the_save_is_kept(school, fake, monkeypatch):
    admin_put(school, FULL)
    write = provisioning.guidance_path.write_path

    def then_another_choice(*args, **kwargs):
        row = write(*args, **kwargs)
        fake.tables["users"][0]["chosen_direction"] = {"programme_id": "jamb-law"}
        return row

    monkeypatch.setattr(provisioning.guidance_path, "write_path", then_another_choice)
    admin_put(school, EMPTIED)
    assert direction(fake) == {"programme_id": "jamb-law"}


def test_a_saved_version_prints_after_the_plan_was_emptied(school, fake, monkeypatch):
    monkeypatch.setattr(provisioning, "CAREER_REPORT_EXPORTS_ENABLED", True)
    monkeypatch.setattr(
        provisioning,
        "_resolve_report_context",
        lambda user, *_a: provisioning.ReportContext(student_name="Ada"),
    )
    whole = {key: WITH_UNIVERSITY[key] for key in ("programme", "university")}
    admin_put(
        school,
        {
            **WITH_UNIVERSITY,
            "learningPlanSnapshots": [
                route("v1", reportPathContext=whole),
                route("bare", reportPathContext={}),
            ],
        },
    )
    admin_put(school, EMPTIED)
    assert direction(fake) is None
    for kind in ("html", "docx"):
        url = f"{SCHOOL_URL}/students/{ME}/report.{kind}"
        assert school.get(url, params={"snapshot_id": "v1"}).status_code == 200
        assert school.get(url, params={"snapshot_id": "bare"}).status_code == 409
        assert school.get(url).status_code == 409
