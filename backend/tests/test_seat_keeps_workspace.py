"""An account with an active organisation seat stays a workspace account.

POST /api/users/onboarding-complete accepted "student" from anyone, so an owner
who opened student pages and finished setup became a student, and had no way
back. The seat in institution_members is the stored fact both ways.
"""
import pytest

import routes.institutions_routes as ir
from auth import Auth
from tests.test_institution_review_fixes import _FakeSvc

URL = "/api/users/onboarding-complete"


@pytest.fixture
def world(client, mock_db, monkeypatch):
    svc = _FakeSvc()
    monkeypatch.setattr(ir, "_svc", lambda: svc)
    mock_db.get_service_client.return_value = svc
    monkeypatch.setattr("routes.student_pipeline_routes.clear_professional_stack", lambda _uid: None)
    row = {"id": "u1", "email": "u1@example.test", "account_type": "student", "onboarding_completed": True}
    svc.store["users"] = [row]

    async def current():
        return dict(row)

    from main import app
    app.dependency_overrides[Auth.get_current_user] = current

    class World:
        store, user = svc.store, row

        def seat(self, role="owner", status="active"):
            svc.store["institution_members"] = [
                {"id": "m1", "user_id": "u1", "school_id": "s1", "role": role, "seat_status": status}]

        def break_seats(self, message):
            svc.fail = lambda table, _mode, _f: RuntimeError(message) if table == "institution_members" else None

        def finish(self, account_type):
            return client.post(URL, json={"account_type": account_type})

    yield World()
    app.dependency_overrides.pop(Auth.get_current_user, None)


@pytest.mark.parametrize("before, role", [
    ("institution_admin", "owner"), ("educator", "counsellor"), ("educator", "data_viewer"), ("student", "owner")])
def test_an_active_seat_refuses_a_student_account_and_says_what_to_do(world, before, role):
    world.user["account_type"] = before
    world.seat(role)
    answer = world.finish("student")
    assert answer.status_code == 409
    assert "Back to my workspace" in answer.json()["detail"]
    assert world.user["account_type"] == before
    assert "account_type_selected_at" not in world.user


@pytest.mark.parametrize("status", ["invited", "revoked", "suspended"])
def test_a_seat_that_is_not_active_changes_nothing_for_a_student(world, status):
    world.seat(status=status)
    world.user["account_type"] = "pending"
    assert world.finish("student").status_code == 200
    assert world.user["account_type"] == "student"


def test_someone_elses_seat_does_not_count(world):
    world.seat()
    world.store["institution_members"][0]["user_id"] = "u2"
    assert world.finish("student").status_code == 200
    assert world.finish("institution_admin").status_code == 403


@pytest.mark.parametrize("before, status", [("institution_admin", 503), ("educator", 503), ("student", 200), ("pending", 200)])
def test_seats_that_cannot_be_read_never_cost_a_workspace_nor_block_a_student(world, before, status):
    world.user["account_type"] = before
    world.break_seats("timeout")
    assert world.finish("student").status_code == status
    assert world.user["account_type"] == (before if status == 503 else "student")


def test_a_database_without_organisations_has_no_seats(world):
    world.user["account_type"] = "educator"
    world.break_seats("PGRST205 Could not find the table 'institution_members' in the schema cache")
    assert world.finish("student").status_code == 200


@pytest.mark.parametrize("role, gets", [("owner", "institution_admin"), ("dean", "institution_admin"), ("counsellor", "educator"), ("data_viewer", "educator")])
@pytest.mark.parametrize("asked", ["institution_admin", "educator"])
def test_a_switched_account_gets_back_the_type_of_its_own_seat(world, role, gets, asked):
    world.seat(role)
    answer = world.finish(asked)
    assert answer.status_code == 200, answer.text
    assert answer.json()["data"]["account_type"] == gets
    assert world.user["account_type"] == gets


@pytest.mark.parametrize("status", [None, "invited", "revoked", "suspended"])
def test_without_an_active_seat_there_is_no_way_into_the_admin_side(world, status):
    if status:
        world.seat(status=status)
    assert world.finish("institution_admin").status_code == 403
    assert world.user["account_type"] == "student"


def test_an_unreadable_seat_never_opens_the_admin_side(world):
    world.seat()
    world.break_seats("timeout")
    assert world.finish("institution_admin").status_code == 403
    assert world.user["account_type"] == "student"
