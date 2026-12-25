"""Saved items and notes survive soft delete and are purged only on hard delete."""
import account_purge as ap
from tests.test_collections_routes import FakeDB, ME, OTHER


def _db(monkeypatch, tables=("collections", "collection_items", "saved_items", "user_notes")):
    f = FakeDB(tables=tables)
    monkeypatch.setattr(ap, "db", f)
    for u in (ME, OTHER):
        f.tables.get("saved_items", []).append({"id": f"s-{u}", "user_id": u})
        f.tables.get("user_notes", []).append({"id": f"n-{u}", "user_id": u})
        f.tables.get("collections", []).append({"id": f"c-{u}", "user_id": u})
        f.tables.get("collection_items", []).append({"id": f"ci-{u}", "collection_id": f"c-{u}"})
    return f


def test_hard_delete_removes_only_that_users_content(monkeypatch):
    f = _db(monkeypatch)
    out = ap.hard_delete_learner_content(ME)
    assert {k: out[k] for k in ("collections", "saved_items", "user_notes")} == {
        "collections": "deleted", "saved_items": "deleted", "user_notes": "deleted"}
    # tables this fake schema does not have are reported, never an error
    assert out["user_feedback"] == "missing_table" and out["guilds"] == "missing_table"
    assert "error" not in out.values() and "blocked" not in out.values()
    assert [r["user_id"] for r in f.tables["saved_items"]] == [OTHER]
    assert [r["user_id"] for r in f.tables["user_notes"]] == [OTHER]
    assert [r["user_id"] for r in f.tables["collections"]] == [OTHER]
    assert [r["collection_id"] for r in f.tables["collection_items"]] == [f"c-{OTHER}"]


def test_missing_table_is_skipped_and_others_still_purged(monkeypatch):
    f = _db(monkeypatch, tables=("saved_items",))
    out = ap.hard_delete_learner_content(ME)
    assert out["user_notes"] == "missing_table" and out["collections"] == "missing_table"
    assert [r["user_id"] for r in f.tables["saved_items"]] == [OTHER]


def test_soft_delete_path_does_not_purge_saved_items_or_notes():
    import inspect
    import main
    src = inspect.getsource(main.delete_me)
    assert "hard_delete_learner_content" not in src
    assert "user_notes" not in src and "saved_items" not in src


def test_unclaimed_student_hard_delete_purges_content(monkeypatch):
    import routes.provisioning_routes as pr
    calls = []
    monkeypatch.setattr(pr, "hard_delete_learner_content", lambda uid: calls.append(("purge", uid)))

    class _Q:
        def __getattr__(self, _n):
            return lambda *a, **k: self
        def execute(self):
            calls.append(("db",))
    monkeypatch.setattr(pr, "_users", lambda: _Q())
    pr._delete_unclaimed_student(_Q(), "stu-1")
    assert ("purge", "stu-1") in calls
    assert calls.index(("purge", "stu-1")) < len(calls) - 1  # before the user row delete


def _plans_db(monkeypatch):
    import career_plans as cp
    f = _db(monkeypatch)
    monkeypatch.setattr(cp, "db", f)
    for u in (ME, OTHER):
        f.tables["user_notes"].append({"id": f"p-{u}", "user_id": u, "entity_type": "career_plan"})
    return cp, f


def test_plan_purge_removes_only_that_users_plans_and_keeps_notes(monkeypatch):
    cp, f = _plans_db(monkeypatch)
    cp.purge_user_plans(ME)
    assert [r["id"] for r in f.tables["user_notes"]] == [f"n-{ME}", f"n-{OTHER}", f"p-{OTHER}"]


def test_hard_delete_removes_plans_left_behind(monkeypatch):
    _cp, f = _plans_db(monkeypatch)
    ap.hard_delete_learner_content(ME)
    assert {r["user_id"] for r in f.tables["user_notes"]} == {OTHER}


def test_plan_purge_failure_never_fails_deletion(monkeypatch):
    cp, f = _plans_db(monkeypatch)
    del f.tables["user_notes"]
    cp.purge_user_plans(ME)


def test_account_deletion_purges_plans(monkeypatch, mock_db, login_as, sample_user):
    from fastapi.testclient import TestClient
    import career_plans as cp
    import main
    from auth import Auth
    purged = []
    monkeypatch.setattr(cp, "purge_user_plans", purged.append)
    main.app.dependency_overrides[Auth.get_current_user] = lambda: dict(sample_user)
    try:
        r = TestClient(main.app).delete("/api/users/me")
    finally:
        main.app.dependency_overrides.pop(Auth.get_current_user, None)
    assert r.status_code == 200, r.text
    assert purged == [sample_user["id"]]
