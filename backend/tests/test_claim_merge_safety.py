"""Claim merge safety: a claimed account is never merged away, a mid-redeem
account is never reissued a code, and a reopened code never sits next to a new one."""
import asyncio
import copy
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import routes.provisioning_routes as pr
import services.provisioning_reconcile as rec
from routes.provisioning_routes import ClaimRequest, claim_account
from routes.student_pipeline_routes import _path_with_selected_learning_snapshot
from services import guidance_path

FUTURE = "2999-01-01T00:00:00+00:00"


def _ts(**delta):
    """A timestamp relative to now (no hardcoded calendar dates)."""
    return (datetime.now(UTC) + timedelta(**delta)).isoformat()


class _Q:
    def __init__(self, db, name):
        self.db, self.name = db, name
        self.filters, self.op, self.values = [], "select", None
        self.orders, self.max = [], None

    def order(self, col, desc=False):
        self.orders.append((col, desc))
        return self

    def select(self, *_a):
        self.op = "select"
        return self

    def update(self, values):
        self.op, self.values = "update", values
        return self

    def insert(self, values):
        self.op, self.values = "insert", values
        return self

    def delete(self):
        self.op = "delete"
        return self

    def upsert(self, values, **_kw):
        self.op, self.values = "upsert", values
        return self

    def eq(self, col, val):
        self.filters.append((col, "eq", val))
        return self

    def is_(self, col, val):
        self.filters.append((col, "is", val))
        return self

    def limit(self, n):
        self.max = n
        return self

    def _match(self, row):
        for col, kind, val in self.filters:
            cur = row.get(col)
            if kind == "is" and val == "null" and cur is not None:
                return False
            if kind == "eq" and cur != val:
                return False
        return True

    def execute(self):
        rows = self.db.tables.setdefault(self.name, [])
        hook = self.db.hooks.get((self.name, self.op))
        if hook:
            hook(self)
        if self.op == "insert":
            rows.append(dict(self.values))
            return SimpleNamespace(data=[dict(self.values)])
        if self.op == "upsert":
            same = [r for r in rows if r.get("student_id") == self.values.get("student_id")
                    and r.get("school_id") == self.values.get("school_id")]
            if same:
                same[0].update(self.values)
            else:
                rows.append(dict(self.values))
            return SimpleNamespace(data=[dict(self.values)])
        hit = [r for r in rows if self._match(r)]
        if self.op == "select":
            for col, desc in reversed(self.orders):  # stable multi-key sort
                hit.sort(key=lambda r, c=col: str(r.get(c) or ""), reverse=desc)
            if self.max is not None:
                hit = hit[: self.max]
        if self.op == "update":
            for r in hit:
                r.update(self.values)
        elif self.op == "delete":
            self.db.tables[self.name] = [r for r in rows if r not in hit]
            if self.name == "users":  # guidance_report_paths.student_id ON DELETE CASCADE
                gone = {r["id"] for r in hit}
                self.db.tables["guidance_report_paths"] = [
                    r for r in self.db.tables.get("guidance_report_paths", []) if r["student_id"] not in gone]
        return SimpleNamespace(data=[dict(r) for r in hit])


class _DB:
    def __init__(self):
        self.tables = {}
        self.hooks = {}

    def table(self, name):
        return _Q(self, name)

    def schema(self, _n):
        return self


def _user(**over):
    row = {"id": "prov-1", "claim_state": "unclaimed", "provisioning_school_id": "school-1",
           "student_class": "SS1", "stream": None, "chosen_direction": None,
           "guardian_consent_at": None, "settings": {}}
    row.update(over)
    return row


def _code(**over):
    row = {"id": "cc-1", "code": "ACME-SS1-ABCDEF12", "student_id": "prov-1",
           "school_id": "school-1", "expires_at": FUTURE,
           "redeemed_at": None, "revoked_at": None}
    row.update(over)
    return row


@pytest.fixture
def db(monkeypatch):
    d = _DB()
    d.tables = {"users": [_user(), {"id": "guest-1", "claim_state": None}],
                "claim_codes": [_code()], "student_affiliations": [],
                "schools": [{"id": "school-1", "name": "Acme"}]}
    for mod in (pr, rec):
        monkeypatch.setattr(mod, "_svc", lambda d=d: d)
        monkeypatch.setattr(mod, "_users", lambda d=d: d.table("users"))
    pr.claim_limiter.reset()
    pr.claim_ip_limiter.reset()
    yield d
    pr.claim_limiter.reset()
    pr.claim_ip_limiter.reset()


def _users(d):
    return {r["id"]: r for r in d.tables["users"]}


def _redeem(code="ACME-SS1-ABCDEF12", uid="guest-1", **extra):
    return asyncio.run(claim_account(
        payload=ClaimRequest(code=code, **extra), request=None, current_user={"id": uid, "email": f"{uid}@example.com"}))


def _regen(d, uid="prov-1"):
    return asyncio.run(pr.regenerate_code(
        user_id=uid, current_user={"id": "admin", "school_id": "school-1"}))


@pytest.fixture(autouse=True)
def _admin_school(monkeypatch):
    monkeypatch.setattr(pr, "_require_school_role", lambda *_a, **_k: "school-1")


# -- merge guard --------------------------------------------------------------
def test_merge_refuses_a_claimed_target_and_deletes_nothing(db):
    _users(db)["prov-1"]["claim_state"] = "claimed"
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "prov-1" in _users(db)


@pytest.mark.parametrize("own", [
    {"email": "ada@example.com", "phone": "0700"}, {"email": None, "phone": None},
])
def test_a_claim_leaves_the_students_own_address_and_phone_as_they_are(db, own):
    _users(db)["guest-1"].update(own)
    _users(db)["prov-1"].update(email="school@example.com", phone="0999")
    assert _redeem(phone="0801", email="Typed@example.com").data["claimed"] is True
    student = _users(db)["guest-1"]
    assert {k: student[k] for k in own} == own
    assert student["student_class"] == "SS1"


def test_an_in_place_claim_leaves_the_address_and_phone_as_they_are(db):
    _users(db)["prov-1"].update(email="ada@example.com", phone=None)
    assert _redeem(uid="prov-1", phone="0801", email="typed@example.com").data["claimed"] is True
    assert (_users(db)["prov-1"]["email"], _users(db)["prov-1"]["phone"]) == ("ada@example.com", None)


def test_merge_refused_after_writes_rolls_the_real_user_back(db):
    # The shell is claimed AFTER the pre-write checks, while the real user's
    # writes are being applied: the guarded delete then removes nothing.
    _users(db)["prov-1"].update(student_class="SS2", stream="Science",
                                guardian_consent_at="2026-02-02T00:00:00+00:00")
    _users(db)["guest-1"].update(student_class="JSS3", stream=None, phone="0700")
    db.tables["student_affiliations"] = [
        {"id": "a-shell", "student_id": "prov-1", "school_id": "school-1", "source": "provisioned"}]

    def claim_now(_q):
        _users(db)["prov-1"]["claim_state"] = "claimed"
        db.hooks.pop(("student_affiliations", "upsert"))

    db.hooks[("student_affiliations", "upsert")] = claim_now  # the affiliation upsert
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1",
            school_id="school-1")
    assert "prov-1" in _users(db)
    guest = _users(db)["guest-1"]
    assert (guest["student_class"], guest["stream"], guest["phone"]) == ("JSS3", None, "0700")
    assert guest.get("guardian_consent_at") is None
    # the shell keeps its own affiliation; nothing was left on the guest
    assert [a["student_id"] for a in db.tables["student_affiliations"]] == ["prov-1"]


def test_merge_does_not_write_the_real_user_when_the_shell_is_already_claimed(db):
    _users(db)["prov-1"].update(student_class="SS2")
    _users(db)["prov-1"]["claim_state"] = "claimed"
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "student_class" not in _users(db)["guest-1"]
    assert db.tables["student_affiliations"] == []


def test_merge_refuses_when_the_conditional_delete_removes_zero_rows(db):
    # Claimed between the last read and the delete: the delete matches nothing.
    def claim_now(_q):
        _users(db)["prov-1"]["claim_state"] = "claimed"

    db.hooks[("users", "delete")] = claim_now
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "prov-1" in _users(db)


def test_claim_route_does_not_say_claimed_when_the_shell_survives(db):
    def claim_now(_q):
        _users(db)["prov-1"]["claim_state"] = "claimed"

    db.hooks[("users", "delete")] = claim_now
    with pytest.raises(HTTPException) as err:
        _redeem()
    assert (err.value.status_code, err.value.detail) == (404, pr._CLAIM_REJECTED)
    assert "prov-1" in _users(db)


def test_merge_retires_the_shell_affiliation_and_codes_only_after_the_delete(db):
    db.tables["student_affiliations"] = [
        {"id": "a-shell", "student_id": "prov-1", "school_id": "school-1", "source": "provisioned"}]
    rec.merge_provisioned_into_student(
        provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "prov-1" not in _users(db)
    assert [a["student_id"] for a in db.tables["student_affiliations"]] == ["guest-1"]
    assert db.tables["claim_codes"][0]["revoked_at"] is not None


def test_merge_still_works_for_an_unclaimed_shell(db):
    rec.merge_provisioned_into_student(
        provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "prov-1" not in _users(db)


def test_redeem_of_a_claimed_accounts_code_by_another_user_is_the_uniform_404(db):
    _users(db)["prov-1"]["claim_state"] = "claimed"
    with pytest.raises(HTTPException) as claimed:
        _redeem()
    with pytest.raises(HTTPException) as unknown:
        _redeem(code="NOPE-SS1-00000000")
    assert (claimed.value.status_code, claimed.value.detail) == (404, pr._CLAIM_REJECTED)
    assert (unknown.value.status_code, unknown.value.detail) == (404, pr._CLAIM_REJECTED)
    assert "prov-1" in _users(db)  # the claimed user was not deleted
    assert db.tables["claim_codes"][0]["redeemed_at"] is not None  # code stays closed


def test_admin_confirm_of_a_claimed_shell_is_a_409_and_retires_the_candidate(db):
    _users(db)["prov-1"]["claim_state"] = "claimed"
    db.tables["student_merge_candidates"] = [{
        "id": "m1", "school_id": "school-1", "status": "pending",
        "provisioned_student_id": "prov-1", "real_student_id": "guest-1"}]
    with pytest.raises(HTTPException) as err:
        asyncio.run(pr.confirm_merge_candidate(
            candidate_id="m1", current_user={"id": "admin"}))
    assert err.value.status_code == 409
    assert "prov-1" in _users(db)
    assert db.tables["student_merge_candidates"][0]["status"] == "dismissed"


# -- regenerate during a redeem -----------------------------------------------
def test_regenerate_refuses_while_a_redeem_is_stamped(db):
    db.tables["claim_codes"][0]["redeemed_at"] = pr._now()  # stamped just now, not yet claimed
    with pytest.raises(HTTPException) as err:
        _regen(db)
    assert err.value.status_code == 409
    assert len(db.tables["claim_codes"]) == 1  # no new code issued


def test_regenerate_refuses_a_claimed_account(db):
    _users(db)["prov-1"]["claim_state"] = "claimed"
    with pytest.raises(HTTPException) as err:
        _regen(db)
    assert err.value.status_code == 409


def test_regenerate_takes_the_new_code_back_if_a_redeem_lands_mid_flight(db):
    def redeem_lands(_q):
        # The student's redeem stamps the old code after our pre-check, just
        # before our revoke (so the revoke skips it) and the insert.
        db.tables["claim_codes"][0]["redeemed_at"] = pr._now()
        db.hooks.pop(("claim_codes", "update"))

    db.hooks[("claim_codes", "update")] = redeem_lands
    with pytest.raises(HTTPException) as err:
        _regen(db)
    assert err.value.status_code == 409
    live = [c for c in db.tables["claim_codes"] if not c.get("redeemed_at") and not c.get("revoked_at")]
    assert live == []  # the new code was revoked again


def test_regenerate_still_issues_a_code_for_an_idle_unclaimed_account(db):
    res = _regen(db)
    assert res.data["claim_code"]
    live = [c for c in db.tables["claim_codes"] if not c.get("redeemed_at") and not c.get("revoked_at")]
    assert [c["code"] for c in live] == [res.data["claim_code"]]


# -- reopen atomicity ---------------------------------------------------------
def _failing_merge(monkeypatch):
    def boom(**_kw):
        raise RuntimeError("merge failed")

    monkeypatch.setattr(pr, "merge_provisioned_into_student", boom)


def test_reopen_revokes_itself_if_an_admin_regenerates_between_check_and_update(db, monkeypatch):
    _failing_merge(monkeypatch)

    def regenerate_between_check_and_reopen(q):
        # Only the reopen UPDATE (redeemed_at -> None) is interleaved.
        if q.values == {"redeemed_at": None}:
            db.tables["claim_codes"].append(_code(id="cc-2", code="ACME-SS1-NEWCODE12345"))
            db.hooks.pop(("claim_codes", "update"))

    db.hooks[("claim_codes", "update")] = regenerate_between_check_and_reopen
    with pytest.raises(HTTPException) as err:
        _redeem()
    assert err.value.status_code == 500
    old, new = db.tables["claim_codes"]
    live = [c for c in (old, new) if not c.get("redeemed_at") and not c.get("revoked_at")]
    assert [c["id"] for c in live] == ["cc-2"]  # exactly one live code: the newer one
    assert old["revoked_at"] is not None


def test_reopen_without_interleaving_leaves_the_code_live(db, monkeypatch):
    _failing_merge(monkeypatch)
    with pytest.raises(HTTPException):
        _redeem()
    c = db.tables["claim_codes"][0]
    assert c["redeemed_at"] is None and c["revoked_at"] is None


# -- stale stamps --------------------------------------------------------------
def _old_stamp(minutes=5):
    from datetime import datetime, timedelta, timezone
    return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()


def _live(d):
    return [c for c in d.tables["claim_codes"] if not c.get("revoked_at") and not c.get("redeemed_at")]


def test_a_stale_stamp_on_an_unclaimed_shell_is_not_a_claim_in_progress(db):
    # Worker killed between the stamp and the claim_state update.
    db.tables["claim_codes"][0]["redeemed_at"] = _old_stamp()
    assert pr._redeem_in_progress("prov-1") is False
    res = _regen(db)
    old = db.tables["claim_codes"][0]
    assert old["revoked_at"] is not None  # the dead stamped code is revoked
    assert [c["code"] for c in _live(db)] == [res.data["claim_code"]]


def test_a_stamp_just_inside_the_window_still_blocks_regenerate(db):
    db.tables["claim_codes"][0]["redeemed_at"] = _old_stamp(minutes=1)
    assert pr._redeem_in_progress("prov-1") is True
    with pytest.raises(HTTPException) as err:
        _regen(db)
    assert err.value.status_code == 409


def test_an_unparseable_stamp_fails_closed(db):
    db.tables["claim_codes"][0]["redeemed_at"] = "not-a-date"
    assert pr._redeem_in_progress("prov-1") is True


def test_crash_after_stamp_is_healed_by_regenerate_once_the_stamp_ages(db):
    db.tables["claim_codes"][0]["redeemed_at"] = pr._now()  # crash right after the stamp
    with pytest.raises(HTTPException):
        _regen(db)  # inside the window: 409, no new code
    assert len(db.tables["claim_codes"]) == 1
    db.tables["claim_codes"][0]["redeemed_at"] = _old_stamp()  # time passes
    _regen(db)
    assert len(_live(db)) == 1


def test_stamp_regenerate_then_merge_failure_ends_with_one_live_code(db, monkeypatch):
    """Scenario B: redeem stamps A, regenerate inserts B, the merge raises."""
    def merge_raises_after_regenerate(**_kw):
        db.tables["claim_codes"].append(_code(id="cc-2", code="ACME-SS1-NEWCODE12345"))
        # regenerate's recheck revokes B because the stamp is fresh
        db.tables["claim_codes"][1]["revoked_at"] = pr._now()
        raise RuntimeError("merge failed")

    monkeypatch.setattr(pr, "merge_provisioned_into_student", merge_raises_after_regenerate)
    with pytest.raises(HTTPException) as err:
        _redeem()
    assert err.value.status_code == 500
    # No newer LIVE code existed at reopen time, so A is reopened: one live code.
    assert [c["id"] for c in _live(db)] == ["cc-1"]


def test_stamp_regenerate_merge_failure_where_the_reopen_was_skipped_heals_after_the_window(db, monkeypatch):
    """The reopen saw B live and skipped; B was then revoked by regenerate's
    recheck: no live code and a stamped A. After the window it is reissuable."""
    def merge_raises(**_kw):
        db.tables["claim_codes"].append(_code(id="cc-2", code="ACME-SS1-NEWCODE12345"))
        raise RuntimeError("merge failed")

    monkeypatch.setattr(pr, "merge_provisioned_into_student", merge_raises)
    with pytest.raises(HTTPException):
        _redeem()
    old, new = db.tables["claim_codes"]
    new["revoked_at"] = pr._now()  # regenerate's recheck revokes B afterwards
    assert _live(db) == []
    with pytest.raises(HTTPException):
        _regen(db)  # stamp still fresh
    old["redeemed_at"] = _old_stamp()
    res = _regen(db)
    assert [c["code"] for c in _live(db)] == [res.data["claim_code"]]


def test_a_failed_reopen_update_is_logged_at_error_with_the_student_and_heals(db, monkeypatch):
    _failing_merge(monkeypatch)
    errors = []
    monkeypatch.setattr(pr, "log", SimpleNamespace(
        error=lambda msg, *a, **kw: errors.append((msg, kw)),
        warning=lambda *a, **kw: None, info=lambda *a, **kw: None))

    def reopen_fails(q):
        if q.values == {"redeemed_at": None}:
            raise RuntimeError("db down")

    db.hooks[("claim_codes", "update")] = reopen_fails
    with pytest.raises(HTTPException):
        _redeem()
    db.hooks.clear()
    assert db.tables["claim_codes"][0]["redeemed_at"] is not None
    reopen_logs = [kw for msg, kw in errors if "reopen failed" in msg]
    assert reopen_logs and reopen_logs[0]["student_id"] == "prov-1"
    db.tables["claim_codes"][0]["redeemed_at"] = _old_stamp()
    _regen(db)
    assert len(_live(db)) == 1


# -- regenerate ordering --------------------------------------------------------
def test_regenerate_keeps_the_old_code_live_if_the_insert_fails(db):
    def insert_fails(_q):
        raise RuntimeError("insert failed")

    db.hooks[("claim_codes", "insert")] = insert_fails
    with pytest.raises(HTTPException) as err:
        _regen(db)
    assert err.value.status_code == 500
    assert [c["id"] for c in _live(db)] == ["cc-1"]  # the student still has a code


# -- merge vs in-place claim --------------------------------------------------
def test_admin_merge_refuses_a_shell_with_a_fresh_redeem_stamp(db):
    db.tables["claim_codes"][0]["redeemed_at"] = pr._now()  # in-place claim mid-flight
    db.tables["users"].append({"id": "real-1", "claim_state": None})
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="real-1", school_id="school-1")
    assert "prov-1" in _users(db)
    assert "student_class" not in _users(db)["real-1"]  # nothing written to the real user


def test_a_stale_redeem_stamp_does_not_block_an_admin_merge(db):
    db.tables["claim_codes"][0]["redeemed_at"] = "2000-01-01T00:00:00+00:00"
    rec.merge_provisioned_into_student(
        provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert "prov-1" not in _users(db)


def test_a_merges_own_redeem_stamp_does_not_block_it(db):
    db.tables["claim_codes"][0]["redeemed_at"] = pr._now()
    rec.merge_provisioned_into_student(
        provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1",
        own_claim_code_id="cc-1")
    assert "prov-1" not in _users(db)


def test_in_place_claim_never_says_claimed_when_the_shell_vanished(db):
    # An admin merge deletes the shell between the stamp and the claim update.
    def merge_lands(_q):
        db.tables["users"][:] = [u for u in db.tables["users"] if u["id"] != "prov-1"]
        db.hooks.pop(("users", "update"))

    db.hooks[("users", "update")] = merge_lands
    with pytest.raises(HTTPException) as err:
        _redeem(uid="prov-1", phone="0801")
    assert (err.value.status_code, err.value.detail) == (404, pr._CLAIM_REJECTED)
    assert db.tables["claim_codes"][0]["redeemed_at"] is None  # code reopened
    assert len(pr.claim_limiter._events["user:prov-1"]) == 1  # counted like any rejection


def test_in_place_claim_still_succeeds_for_a_present_shell(db):
    res = _redeem(uid="prov-1", phone="0801")
    assert res.data == {"claimed": True, "school_id": "school-1"}
    assert _users(db)["prov-1"]["claim_state"] == "claimed"


# -- concurrent regenerates ---------------------------------------------------
def _live(db):
    return [c for c in db.tables["claim_codes"] if not c.get("redeemed_at") and not c.get("revoked_at")]


def test_concurrent_regenerates_leave_exactly_the_newest_code_live(db):
    # Another admin's regenerate inserts a NEWER code right after ours, and its
    # retire already ran: without a re-read both would stay live.
    def rival_inserts(q):
        if q.values and q.values.get("id") == "pending":
            return
        db.hooks.pop(("claim_codes", "insert"))
        db.tables["claim_codes"].append(_code(
            id="cc-rival", code="ACME-SS1-RIVAL000", created_at=_ts(seconds=30)))

    db.hooks[("claim_codes", "insert")] = rival_inserts
    with pytest.raises(HTTPException) as err:
        _regen(db)  # we lost: our code is revoked, so it is not returned
    assert err.value.status_code == 409
    assert [c["id"] for c in _live(db)] == ["cc-rival"]
    assert db.tables["claim_codes"][0]["revoked_at"] is not None


# -- affiliation rollback -------------------------------------------------------
def test_rollback_restores_a_pre_existing_affiliations_fields(db):
    db.tables["student_affiliations"] = [
        {"id": "a-real", "student_id": "guest-1", "school_id": "school-1",
         "source": "school_code", "self_reported": True}]

    def claim_now(_q):
        _users(db)["prov-1"]["claim_state"] = "claimed"

    db.hooks[("users", "delete")] = claim_now
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    aff = [a for a in db.tables["student_affiliations"] if a["student_id"] == "guest-1"]
    assert len(aff) == 1
    assert (aff[0]["source"], aff[0]["self_reported"]) == ("school_code", True)


# -- retire: insert-order inversion, ties, bad created_at, paging ---------------
def test_retire_winner_revokes_the_loser_that_missed_its_insert(db):
    # Racer B (older created_at) committed and retired before A's insert was
    # visible; A (newest) now retires and must not leave B live.
    db.tables["claim_codes"] = [
        _code(id="old", created_at=_ts(days=-2)),
        _code(id="b", code="B", created_at=_ts(seconds=-5)),
        _code(id="a", code="A", created_at=_ts(seconds=-1)),
    ]
    assert pr._retire_superseded_codes("prov-1", "a") is True
    assert [c["id"] for c in _live(db)] == ["a"]


def test_retire_loser_revokes_its_own_code(db):
    db.tables["claim_codes"] = [
        _code(id="old", created_at=_ts(days=-2)),
        _code(id="mine", code="MINE", created_at=_ts(seconds=-5)),
        _code(id="newer", code="NEWER", created_at=_ts(seconds=-1)),
    ]
    assert pr._retire_superseded_codes("prov-1", "mine") is False
    assert [c["id"] for c in _live(db)] == ["newer"]


def test_retire_ties_break_deterministically_by_id_from_either_racer(db):
    same = _ts(minutes=-1)
    for runner in ("a", "b"):
        db.tables["claim_codes"] = [
            _code(id="a", code="A", created_at=same), _code(id="b", code="B", created_at=same)]
        pr._retire_superseded_codes("prov-1", runner)
        assert [c["id"] for c in _live(db)] == ["b"]


def test_retire_known_older_codes_go_even_when_their_clock_is_ahead(db):
    # Skew: a pre-existing code carries a database timestamp later than ours.
    db.tables["claim_codes"] = [
        _code(id="old", created_at=_ts(minutes=10)),
        _code(id="mine", code="MINE", created_at=_ts()),
    ]
    assert pr._retire_superseded_codes("prov-1", "mine", {"old"}) is True
    assert [c["id"] for c in _live(db)] == ["mine"]


@pytest.mark.parametrize("a_first", [True, False])
def test_skewed_racers_with_both_snapshots_leave_exactly_one_live_code(db, a_first):
    # O is live. B (clock ~10s ahead) inserts first. A snapshots known_older
    # AFTER B's insert (so it contains O and B), inserts, and both retire.
    db.tables["claim_codes"] = [
        _code(id="o", code="O", created_at=_ts(days=-2)),
        _code(id="b", code="B", created_at=_ts(seconds=10)),
        _code(id="a", code="A", created_at=_ts()),
    ]
    a_snap, b_snap = {"o", "b"}, {"o"}

    def run_a():
        return pr._retire_superseded_codes("prov-1", "a", a_snap)

    def run_b():
        return pr._retire_superseded_codes("prov-1", "b", b_snap)

    if a_first:
        a_ok, b_ok = run_a(), run_b()
    else:
        b_ok, a_ok = run_b(), run_a()
    live = [c["id"] for c in _live(db)]
    assert len(live) == 1
    # Exactly one racer is told success and it owns the live code; the other
    # gets False (the route turns that into the 409 "reissued at the same time").
    assert (a_ok, b_ok).count(True) == 1
    assert live == ["a" if a_ok else "b"]


def test_retire_never_reopens_a_code_revoked_by_someone_else(db):
    # No live code and nothing revoked by this call: a code that was revoked
    # for a reason elsewhere must stay revoked.
    db.tables["claim_codes"] = [
        _code(id="x", code="X", created_at=_ts(days=-1), revoked_at=_ts(minutes=-5)),
        _code(id="mine", code="MINE", created_at=_ts(), revoked_at=_ts(minutes=-1)),
    ]
    assert pr._retire_superseded_codes("prov-1", "mine") is False
    assert _live(db) == []


def test_retire_never_reopens_the_lost_card_or_an_earlier_revoke(db):
    # keep was revoked by a racer/admin; this call revoked "old" (the lost card,
    # known_older, days old); "gone" was revoked earlier by someone else. Neither
    # may come back: the card the school meant to retire stays dead.
    db.tables["claim_codes"] = [
        _code(id="gone", code="G", created_at=_ts(days=-3), revoked_at=_ts(days=-1)),
        _code(id="old", code="OLD", created_at=_ts(days=-2)),
        _code(id="mine", code="MINE", created_at=_ts(), revoked_at=_ts(seconds=-1)),
    ]
    assert pr._retire_superseded_codes("prov-1", "mine", {"old"}) is False
    assert _live(db) == []


def test_retire_with_an_unparseable_keep_created_at_never_mass_revokes(db):
    for bad in (None, "not-a-date"):
        db.tables["claim_codes"] = [
            _code(id="n1", code="N1", created_at=_ts(days=-1)),
            _code(id="mine", code="MINE", created_at=bad),
            _code(id="n2", code="N2", created_at=_ts(days=-2)),
        ]
        pr._retire_superseded_codes("prov-1", "mine")
        # Exactly one live code remains and it is the newest parseable one,
        # not an empty set and not "everything but keep".
        assert [c["id"] for c in _live(db)] == ["n1"]


def test_retire_with_keep_outside_the_page_revokes_nothing(db, monkeypatch):
    db.tables["claim_codes"] = [
        _code(id="a", code="A", created_at=_ts(days=-1)),
        _code(id="b", code="B", created_at=_ts(days=-2)),
    ]
    warnings = []
    monkeypatch.setattr(pr, "log", SimpleNamespace(
        warning=lambda msg, *a, **kw: warnings.append(msg),
        error=lambda *a, **kw: None, info=lambda *a, **kw: None))
    assert pr._retire_superseded_codes("prov-1", "missing") is True
    assert {c["id"] for c in _live(db)} == {"a", "b"}
    assert warnings


def test_student_codes_are_read_newest_first(db):
    db.tables["claim_codes"] = [
        _code(id="a", created_at=_ts(days=-2)), _code(id="b", created_at=_ts(days=-1))]
    assert [r["id"] for r in pr._student_codes("prov-1")] == ["b", "a"]


# -- in-progress merge refusal is transient --------------------------------------
def test_admin_confirm_during_an_in_progress_claim_is_a_409_and_keeps_the_candidate(db):
    db.tables["claim_codes"][0]["redeemed_at"] = pr._now()  # student's claim mid-flight
    db.tables["student_merge_candidates"] = [{
        "id": "m1", "school_id": "school-1", "status": "pending",
        "provisioned_student_id": "prov-1", "real_student_id": "guest-1"}]
    with pytest.raises(HTTPException) as err:
        asyncio.run(pr.confirm_merge_candidate(
            candidate_id="m1", current_user={"id": "admin"}))
    assert err.value.status_code == 409
    assert "in progress" in err.value.detail
    assert db.tables["student_merge_candidates"][0]["status"] == "pending"
    assert "prov-1" in _users(db)


def test_merge_in_progress_is_a_merge_refused_subclass():
    assert issubclass(rec.MergeInProgress, rec.MergeRefused)


def test_claim_merge_blocked_by_another_fresh_stamp_reopens_own_code_and_is_not_counted(db):
    # The shell's other code is stamped by a different redeemer, mid-flight.
    db.tables["claim_codes"] = [
        _code(id="cc-1"),
        _code(id="cc-other", code="OTHER", redeemed_at=pr._now()),
    ]
    with pytest.raises(HTTPException) as err:
        _redeem()
    assert (err.value.status_code, err.value.detail) == (404, pr._CLAIM_REJECTED)
    assert db.tables["claim_codes"][0]["redeemed_at"] is None  # own code reopened
    assert db.tables["claim_codes"][1]["redeemed_at"] is not None  # theirs untouched
    assert pr.claim_limiter._events == {}  # not a failed guess
    assert "prov-1" in _users(db)


# -- the school's guidance path and the school's link --------------------------
PRIVATE = "said by the administrator, not chosen"
LAW = {"programme": {"id": "law", "name": "Law"}, "domains": [{"id": "D010", "name": "Law"}]}
SCHOOL_VERSION = {"snapshotId": "school-v1", "stacks": [], "keptAs": {"snapshotId": "school-v1", "kind": "deliberate"}}
SCHOOL_PATH = {
    "programme": {"id": "soc", "name": "Sociology"},
    "university": {"id": "u1", "name": "Testville University"},
    "academicContext": {"class": "SS1"},
    "resume": {"stage": "review", "status": "complete", "query": PRIVATE},
    "learningPlanSnapshot": {"snapshotId": "school-now", "stacks": [], "choice": "interviews"},
    "learningPlanSnapshots": [
        {"snapshotId": "school-auto", "stacks": [], "keptAs": {"snapshotId": "school-auto", "kind": "automatic"}},
        SCHOOL_VERSION,
    ],
}


def _path(student_id, path, **over):
    return {"id": f"row-{student_id}", "student_id": student_id, "path": path, "source": "admin_guidance",
            "created_by": "admin", "updated_at": _ts(days=-1), **over}


def _own_path(**over):
    return {**LAW, "learningPlanSnapshot": {"snapshotId": "mine", "stacks": []}, **over}


def _versions(n, kind, prefix="v"):
    return [{"snapshotId": f"{prefix}{i}", "stacks": [], "keptAs": {"snapshotId": f"{prefix}{i}", "kind": kind}}
            for i in range(n)]


def _give(d, *, school=SCHOOL_PATH, own=None):
    rows = [_path("prov-1", school)] if school is not None else []
    if own is not None:
        rows.append(_path("guest-1", own, source="self", created_by="guest-1"))
    d.tables["guidance_report_paths"] = copy.deepcopy(rows)


def _row(d, uid="guest-1"):
    return next((r for r in d.tables["guidance_report_paths"] if r["student_id"] == uid), None)


def _ids(path, name=guidance_path.VERSIONS):
    return [v["snapshotId"] for v in guidance_path.path_for_client(path).get(name, [])]


def _automatic(path):
    return _ids(path, guidance_path.AUTOMATIC_VIEW)


def _claim_in_place(d, table="users", op="delete"):
    """Another account claims the shell while this merge is under way."""
    d.hooks[(table, op)] = lambda _q: _users(d)["prov-1"].update(claim_state="claimed")


def test_a_claim_gives_a_student_without_a_path_the_schools(db):
    _give(db)
    _redeem()
    row = _row(db)
    assert (row["source"], row["created_by"]) == ("admin_guidance", "guest-1")
    assert row["path"]["programme"] == SCHOOL_PATH["programme"]
    assert row["path"]["learningPlanSnapshot"]["snapshotId"] == "school-now"
    # The school's versions are copies: the student did not press Save for them.
    assert _ids(row["path"]) == [] and _automatic(row["path"]) == ["school-auto", "school-v1"]
    assert row["path"]["resume"] == {"stage": "review", "status": "complete"}
    assert PRIVATE not in str(row)  # the administrator's unfinished conversation stays behind
    assert "prov-1" not in _users(db) and _row(db, "prov-1") is None


def test_a_claim_keeps_the_students_own_answers_when_they_have_no_route_yet(db):
    own = {"academicContext": {"class": "SS2"}, "subjects": {"utme": ["Biology"]}, "domains": [],
           "resume": {"stage": "programmes", "status": "in_progress"}}
    _give(db, own=own)
    _redeem()
    path = _row(db)["path"]
    assert (path["academicContext"], path["subjects"]) == (own["academicContext"], own["subjects"])
    assert path["programme"] == SCHOOL_PATH["programme"]
    assert path["resume"]["status"] == "complete"  # it belongs to the route that arrived


def test_a_claim_never_changes_a_path_the_student_has(db):
    own = _own_path(notes=["mine"], learningPlanSnapshots=[*_versions(1, "automatic", "a"), *_versions(2, "deliberate")])
    _give(db, own=own)
    _redeem()
    row = _row(db)
    versions = row["path"][guidance_path.VERSIONS]
    assert {**row["path"], guidance_path.VERSIONS: own[guidance_path.VERSIONS]} == own
    assert all(v in versions for v in own[guidance_path.VERSIONS])
    assert _ids(row["path"]) == ["v0", "v1"]  # only the student's own are versions
    assert _automatic(row["path"]) == ["a0", "school-auto", "school-v1", "school-now"]
    assert row["source"] == "self"
    # A report of the school's copy never mixes in the student's programme or fields.
    shown = _path_with_selected_learning_snapshot(
        {**row["path"], "university": {"id": "u9"}, "requirements": {"x": 1}}, "school-now")
    assert shown["programme"] == SCHOOL_PATH["programme"] and shown["university"] == SCHOOL_PATH["university"]
    assert not shown["domains"] and not shown["requirements"]


def test_the_copy_shows_what_the_schools_path_showed_last(db):
    school = {"programme": SCHOOL_PATH["programme"], "learningPlanSnapshot": {"reportPathContext": {"roles": [{"id": "older"}]}}, "roles": [{"id": "r1", "name": "Researcher"}]}
    _give(db, school=school, own=_own_path())
    _redeem()
    path = _row(db)["path"]
    assert path["programme"] == LAW["programme"]
    copy_id = _automatic(path)[0]
    shown = _path_with_selected_learning_snapshot(path, copy_id)
    assert (shown["programme"], shown["roles"]) == (school["programme"], school["roles"])


def _my_world_states(path):
    """MyWorldScreen: the current route, else the path's own choices (None). Never a version."""
    return guidance_path.path_for_client(path).get(guidance_path.CURRENT)


OWN_CHOICES = {
    "programme only": {"programme": LAW["programme"]},
    "programme and university": {"programme": LAW["programme"], "university": {"id": "u9", "name": "Own University"}},
    "choices without a programme": {"domains": LAW["domains"], "notes": ["mine"]},
    "a cleared route": {**LAW, "learningPlanSnapshot": None, "learningPlanSnapshots": []},
    "ten automatic copies": {**LAW, "learningPlanSnapshots": _versions(10, "automatic", "a")},
}
SCHOOL_PATHS = {
    "current route kept as a version": {
        **SCHOOL_PATH, "learningPlanSnapshot": SCHOOL_VERSION,
        "learningPlanSnapshots": [*_versions(2, "deliberate", "s"), SCHOOL_VERSION, *_versions(1, "deliberate", "later")]},
    "versions of unknown kind, no current route": {
        "programme": SCHOOL_PATH["programme"], "university": SCHOOL_PATH["university"],
        "learningPlanSnapshots": _versions(1, "unknown", "school-u")},
    "a current route, no version": {k: v for k, v in SCHOOL_PATH.items() if k != "learningPlanSnapshots"},
    "choices only": {"programme": SCHOOL_PATH["programme"], "university": SCHOOL_PATH["university"]},
}
SCHOOL_NOW = ["school-v1", "school-row-prov-1", "school-now", "school-row-prov-1"]


@pytest.mark.parametrize("own", OWN_CHOICES.values(), ids=OWN_CHOICES)
@pytest.mark.parametrize("school, school_now", list(zip(SCHOOL_PATHS.values(), SCHOOL_NOW, strict=True)), ids=SCHOOL_PATHS)
def test_the_schools_route_is_never_stated_as_the_students_choice(db, own, school, school_now):
    _give(db, school=school, own=own)
    _redeem()
    path = _row(db)["path"]
    assert _my_world_states(path) is None and _ids(path) == []
    for name in ("programme", "university", "domains", "notes"):  # what is stated and printed instead
        assert path.get(name) == own.get(name)
    # The school's route is still there, last, and opens and prints as the school's.
    assert _automatic(path)[-1] == school_now and len(_automatic(path)) <= 10
    shown = _path_with_selected_learning_snapshot(path, school_now)
    assert (shown["programme"], shown["university"]) == (SCHOOL_PATH["programme"], SCHOOL_PATH["university"])
    assert not shown["domains"] and not shown["notes"]


def test_the_schools_route_is_not_stated_after_a_later_change_either(db):
    """The student's own route goes away after the claim: a new programme, or the version is deleted."""
    mine = {"snapshotId": "mine", "stacks": []}
    kept = {**mine, "keptAs": {"snapshotId": "mine", "kind": "deliberate"}}
    _give(db, own=_own_path())
    _redeem()
    changed = guidance_path.merge_paths(
        _row(db)["path"], {"programme": {"id": "med", "name": "Medicine"}, "learningPlanSnapshot": None})
    assert _my_world_states(changed) is None and "school-now" in _automatic(changed)

    own = _own_path(learningPlanSnapshot=kept, learningPlanSnapshots=[kept])
    deleted = guidance_path.delete_version(rec.with_school_path(own, _path("prov-1", SCHOOL_PATH)), "mine")
    assert _my_world_states(deleted) is None and "school-now" in _automatic(deleted)


@pytest.mark.parametrize("mine, expected", [
    (6, [*(f"a{i}" for i in range(6)), "s1", "s2", "s3", "school-now"]),
    (9, [*(f"a{i}" for i in range(9)), "school-now"]),
    (10, [*(f"a{i}" for i in range(1, 10)), "school-now"]),  # the oldest copy makes way
])
def test_when_room_is_short_the_schools_current_route_is_the_one_kept(db, mine, expected):
    school = {**SCHOOL_PATH, "learningPlanSnapshots": _versions(4, "deliberate", "s")}
    own = _own_path(learningPlanSnapshots=[*_versions(mine, "automatic", "a"), *_versions(20, "unknown")])
    _give(db, school=school, own=own)
    assert rec._move_school_path("prov-1", "guest-1")
    path = copy.deepcopy(_row(db)["path"])
    assert _automatic(path) == expected and _ids(path) == [f"v{i}" for i in range(20)]
    # The copy that made way is remembered, so a stale device cannot bring it back.
    assert path.get(guidance_path.EVICTED, []) == (["a0"] if mine == 10 else [])
    # Trying the claim again takes no second place.
    assert rec._move_school_path("prov-1", "guest-1") is None and _row(db)["path"] == path


def test_a_school_route_kept_twice_is_added_once_as_the_school_saved_it(db):
    for versions in ([{**SCHOOL_VERSION, "choice": "as saved"}], _versions(1, "automatic", "school-now")):
        current = versions[0]
        _give(db, school={**SCHOOL_PATH, "learningPlanSnapshot": current, "learningPlanSnapshots": versions}, own=_own_path())
        assert rec._move_school_path("prov-1", "guest-1")
        path = _row(db)["path"]
        assert _automatic(path) == [current["snapshotId"]]
        shown = _path_with_selected_learning_snapshot(path, current["snapshotId"])
        assert shown["programme"] == SCHOOL_PATH["programme"]
        assert shown["learningPlanSnapshot"].get("choice") == current.get("choice")


@pytest.mark.parametrize("own", [None, _own_path()])
@pytest.mark.parametrize("also_a_version", [True, False])
def test_a_route_an_older_app_left_beside_other_choices_stays_apart_from_them(db, own, also_a_version):
    left = {**SCHOOL_VERSION, "reportPathContext": {"programme": {"id": "saved", "name": "As saved"}}}
    school = {**SCHOOL_PATH, "learningPlanSnapshot": left, "learningPlanSnapshots": [left] if also_a_version else []}
    _give(db, school=school, own=own)
    assert rec._move_school_path("prov-1", "guest-1")
    path = _row(db)["path"]
    shown = _path_with_selected_learning_snapshot(path, "school-v1")
    assert shown["programme"]["name"] == "As saved" and not shown["university"]
    if own is None:
        assert (path["programme"], path["university"]) == (SCHOOL_PATH["programme"], SCHOOL_PATH["university"])
    else:
        assert _automatic(path) == ["school-v1", "school-row-prov-1"]
        shown = _path_with_selected_learning_snapshot(path, "school-row-prov-1")
        assert (shown["programme"], shown["university"]) == (SCHOOL_PATH["programme"], SCHOOL_PATH["university"])
        assert shown["learningPlanSnapshot"]["stacks"] == []


def test_a_student_without_a_route_gets_the_current_route_once(db):
    """The school's current route is usually also its last version."""
    now = {**SCHOOL_VERSION, "reportPathContext": {"programme": SCHOOL_PATH["programme"]}}
    older = {"snapshotId": "older", "stacks": [], "reportPathContext": {"programme": LAW["programme"]}}
    _give(db, school={**SCHOOL_PATH, "learningPlanSnapshot": now, "learningPlanSnapshots": [older, now]})
    _redeem()
    path = _row(db)["path"]
    assert path["learningPlanSnapshot"] == now
    assert _ids(path) == [] and _automatic(path) == ["older"]
    # The version did not record a university: the current route's is not put in.
    shown = _path_with_selected_learning_snapshot(path, "older")
    assert shown["programme"] == LAW["programme"] and not shown["university"]
    # The student picks another programme: the school's route is still there, whole, and only as itself.
    path = guidance_path.merge_paths(path, {"programme": LAW["programme"], "learningPlanSnapshot": None})
    assert _my_world_states(path) is None and _automatic(path) == ["older", "school-v1"]
    shown = _path_with_selected_learning_snapshot(path, "school-v1")
    assert (shown["programme"], shown["university"]) == (SCHOOL_PATH["programme"], SCHOOL_PATH["university"])


@pytest.mark.parametrize("current", [None, {"snapshotId": "bare"}, {"choice": "no id"}, {"snapshotId": ["not text"]}])
def test_the_schools_copy_is_always_usable_and_survives_a_later_save(db, current):
    """A route without its own list of stacks would be dropped by the next save."""
    school = {k: v for k, v in SCHOOL_PATH.items() if not k.startswith("learningPlan")}
    _give(db, school={**school, **({"learningPlanSnapshot": current} if current else {})}, own=_own_path())
    _redeem()
    path = _row(db)["path"]
    copy_id = "bare" if current == {"snapshotId": "bare"} else "school-row-prov-1"
    assert _automatic(path) == [copy_id]
    copied = path[guidance_path.VERSIONS][0]
    assert copied["stacks"] == [] and copied["createdAt"]
    path = guidance_path.merge_paths(path, {**LAW, "notes": ["saved later"]})
    assert _automatic(path) == [copy_id]
    assert _path_with_selected_learning_snapshot(path, copy_id)["programme"] == SCHOOL_PATH["programme"]


@pytest.mark.parametrize("own", [_own_path(), {"subjects": {"utme": ["Biology"]}}])
def test_a_copy_that_was_already_pushed_out_does_not_come_back(db, own):
    _give(db, own={**own, guidance_path.EVICTED: ["school-v1"]})
    _redeem()
    path = _row(db)["path"]
    assert "school-v1" not in _automatic(path) and "school-auto" in _automatic(path)
    assert path[guidance_path.EVICTED] == ["school-v1"]
    # Nor from a stale device afterwards.
    path = guidance_path.merge_paths(path, {**LAW, "learningPlanSnapshots": [SCHOOL_VERSION]})
    assert "school-v1" not in [*_ids(path), *_automatic(path)]


def test_the_same_choices_as_the_school_add_nothing(db):
    own = {**SCHOOL_PATHS["choices only"], "learningPlanSnapshots": _versions(10, "automatic", "a")}
    _give(db, school=SCHOOL_PATHS["choices only"], own=own)
    _redeem()
    assert _row(db)["path"] == own


@pytest.mark.parametrize("school", [None, {}, {"subjects": {"utme": ["Biology"]}, "resume": {"status": "in_progress"}}])
def test_a_claim_without_a_school_route_leaves_the_students_row_untouched(db, school):
    _give(db, school=school, own=_own_path())
    before = copy.deepcopy(_row(db))
    _redeem()
    assert _row(db) == before


def test_malformed_school_data_cannot_block_a_claim(db):
    _give(db, school={"programme": "Law", "learningPlanSnapshot": "x", "learningPlanSnapshots": [{"snapshotId": "s", "stacks": [], "reportPathContext": 3}]}, own=_own_path())
    _redeem()
    assert "prov-1" not in _users(db) and _row(db)["path"]["programme"] == LAW["programme"]


def test_a_second_claim_adds_the_second_schools_path_and_keeps_the_first_school(db):
    _give(db)
    _redeem()
    first = copy.deepcopy(_row(db)["path"])
    db.tables["users"].append(_user(id="prov-2", provisioning_school_id="school-2", chosen_direction={"programme_id": "law"}))
    db.tables["claim_codes"].append(_code(id="cc-2", code="B", student_id="prov-2", school_id="school-2"))
    db.tables["guidance_report_paths"].append(_path("prov-2", {**LAW, "learningPlanSnapshot": {"snapshotId": "second", "stacks": []}}))
    _users(db)["guest-1"]["chosen_direction"] = {"programme_id": "soc"}
    _redeem("B")
    path = _row(db)["path"]
    assert path["programme"] == first["programme"] and path["learningPlanSnapshot"] == first["learningPlanSnapshot"]
    assert _automatic(path) == ["school-auto", "school-v1", "second"] and _ids(path) == []
    guest = _users(db)["guest-1"]
    assert (guest["provisioning_school_id"], guest["claim_state"]) == ("school-1", "claimed")
    assert guest["chosen_direction"] == {"programme_id": "soc"}
    assert {a["school_id"] for a in db.tables["student_affiliations"]} == {"school-1", "school-2"}


@pytest.mark.parametrize("own", [None, {"subjects": {"utme": ["Biology"]}}, _own_path(notes=["mine"])])
@pytest.mark.parametrize("why", ["refused", "delete fails", "affiliation fails"])
def test_a_claim_that_does_not_finish_undoes_everything_and_can_be_tried_again(db, own, why):
    _give(db, own=own)
    before = copy.deepcopy(db.tables)

    def fails(_q):
        raise RuntimeError("db down")

    if why == "refused":
        _claim_in_place(db)
    else:
        db.hooks[("users", "delete") if why == "delete fails" else ("student_affiliations", "upsert")] = fails
    with pytest.raises(HTTPException):
        _redeem()
    db.hooks.clear()
    for name in ("path", "source", "created_by"):
        assert (_row(db) or {}).get(name) == next(
            (r[name] for r in before["guidance_report_paths"] if r["student_id"] == "guest-1"), None)
    guest = _users(db)["guest-1"]
    assert all(not guest.get(k) for k in ("claim_state", "provenance", "provisioning_school_id", "student_class"))
    assert _row(db, "prov-1")["path"] == SCHOOL_PATH  # the school's own is still there
    assert db.tables["student_affiliations"] == []
    if why != "refused":
        _redeem()
        assert "prov-1" not in _users(db)
        assert "school-now" in str(_row(db)["path"])


def test_a_failed_path_write_never_deletes_the_shell(db):
    _give(db)

    def fails(_q):
        raise RuntimeError("db down")

    db.hooks[("guidance_report_paths", "insert")] = fails
    with pytest.raises(HTTPException) as err:
        _redeem()
    assert err.value.status_code == 500
    assert "prov-1" in _users(db) and _row(db, "prov-1")
    assert db.tables["claim_codes"][0]["redeemed_at"] is None
    assert not _users(db)["guest-1"].get("claim_state")


def test_a_failed_undo_step_does_not_stop_the_others(db):
    _give(db)

    def fails(_q):
        raise RuntimeError("db down")

    db.hooks[("guidance_report_paths", "delete")] = fails
    _claim_in_place(db)
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert _users(db)["guest-1"]["claim_state"] is None and db.tables["student_affiliations"] == []


@pytest.mark.parametrize("own", [None, _own_path()])
def test_repeating_a_move_that_could_not_be_undone_adds_nothing(db, own):
    for school in (SCHOOL_PATH, {"programme": SCHOOL_PATH["programme"]}):
        _give(db, school=school, own=own)
        assert rec._move_school_path("prov-1", "guest-1")
        once = copy.deepcopy(_row(db))
        assert rec._move_school_path("prov-1", "guest-1") is None
        assert _row(db) == once


def test_a_copy_the_student_deleted_does_not_come_back(db):
    _give(db, own=_own_path(deletedLearningPlanSnapshotIds=["school-now", "school-v1"]))
    _redeem()
    path = _row(db)["path"]
    assert _ids(path) == [] and _automatic(path) == ["school-auto"]


def test_undo_keeps_what_the_student_saved_during_the_claim(db):
    _give(db, own=_own_path())
    saved_since = {**LAW, "notes": ["saved a moment ago"]}

    # Between our first read and our write: the undo must put this back, not the older path.
    def student_saves(_q):
        db.hooks.pop(("guidance_report_paths", "update"))
        _row(db).update(path=saved_since, updated_at=_ts())

    db.hooks[("guidance_report_paths", "update")] = student_saves
    _claim_in_place(db)
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert _row(db)["path"] == saved_since

    # After our write: their save stands.
    _users(db)["prov-1"]["claim_state"] = "unclaimed"

    def saves_then_claimed(_q):
        _row(db).update(path={**saved_since, "notes": ["even later"]}, updated_at="2999-01-01T00:00:00+00:00")
        _users(db)["prov-1"]["claim_state"] = "claimed"

    db.hooks[("users", "delete")] = saves_then_claimed
    with pytest.raises(rec.MergeRefused):
        rec.merge_provisioned_into_student(
            provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    assert _row(db)["path"]["notes"] == ["even later"]


def test_a_delete_that_worked_but_did_not_answer_keeps_the_students_copy(db):
    _give(db)

    def applied_then_lost(_q):
        db.hooks.clear()
        db.table("users").delete().eq("id", "prov-1").execute()
        raise RuntimeError("connection lost")

    db.hooks[("users", "delete")] = applied_then_lost
    assert _redeem().data["claimed"] is True
    assert _row(db)["path"]["programme"] == SCHOOL_PATH["programme"]
    assert _users(db)["guest-1"]["claim_state"] == "claimed"


def _school_sees(d):
    """What the school may open for guest-1 under the real visibility rule."""
    user = _users(d)["guest-1"]
    return pr._guidance_visibility_is_allowed(
        user.get("provenance"), user.get("claim_state"), user.get("provisioning_school_id"), "school-1", False)


def test_a_claimed_student_is_the_schools_but_not_visible_before_consent(db):
    _users(db)["guest-1"].update(provenance="self", chosen_direction={"programme_id": "mine"})
    _users(db)["prov-1"]["chosen_direction"] = {"programme_id": "soc"}
    _give(db, own=_own_path())
    result = rec.merge_provisioned_into_student(
        provisioned_student_id="prov-1", real_student_id="guest-1", school_id="school-1")
    guest = _users(db)["guest-1"]
    assert (guest["provenance"], guest["claim_state"], guest["provisioning_school_id"]) == (
        "provisioned", "claimed", "school-1")
    assert guest["chosen_direction"] == {"programme_id": "mine"}
    assert _school_sees(db) is False
    # The administrator's answer names only what was on the school's own card.
    assert result["transferred_fields"] == ["chosen_direction", "student_class"]
