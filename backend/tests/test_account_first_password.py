"""The first password of an account becomes the only way into it.

A row can exist without a password: a guest who added an email address, a
wallet or Telegram account, or an interrupted sign-up. Whoever then proves the
address and sets the first password owns the account from that moment.
"""
import pytest

import main
import routes.institutions_routes as ir
from auth import Auth
from legal_versions import CURRENT_PRIVACY_VERSION, CURRENT_TERMS_VERSION
from tests.test_institution_review_fixes import _FakeSvc
from tests.test_invitation_join import LINKS, ME

EMAIL = "ada@school.test"
SIGNUP = {"email": EMAIL, "password": "Password123!", "email_code": "123456", "first_name": "Ada",
          "last_name": "Obi", "date_of_birth": "1990-01-01", "terms_version": CURRENT_TERMS_VERSION,
          "privacy_version": CURRENT_PRIVACY_VERSION}


@pytest.fixture
def account(client, mock_db, monkeypatch):
    svc = _FakeSvc()
    mock_db.get_service_client.return_value = mock_db.get_client.return_value = svc
    row = {"id": "u1", "email": EMAIL, "auth_provider": "guest", "account_type": "student", "token_version": 0,
           **LINKS, "starknet_auth": True, "settings": {}}
    svc.store.update(
        users=[row], push_tokens=[{"user_id": "u1", "token": "a"}],
        active_sessions=[{"id": "s1", "user_id": "u1", "device_id": "old", "is_active": True}])

    async def code_ok(*_a, **_k):
        return main.email_codes.OK

    monkeypatch.setattr(main.email_codes, "verify_code", code_ok)
    monkeypatch.setattr(main.db_email_codes, "verify_code", code_ok)
    return row, svc.store


def _status(client, token):
    return client.get(ME, headers={"Authorization": f"Bearer {token}"}).status_code


def _reset(client):
    return client.post("/api/auth/password-reset/confirm",
                       json={"email": EMAIL, "code": "123456", "password": "Password123!"})


def test_signing_up_on_the_row_ends_what_opened_it_before(client, account):
    row, store = account
    earlier = Auth.create_jwt("u1")
    assert _status(client, earlier) == 200
    answer = client.post("/api/auth/signup", json=SIGNUP)
    assert answer.status_code == 200, answer.text
    assert [_status(client, t) for t in (earlier, answer.json()["data"]["token"])] == [401, 200]
    assert {key: row[key] for key in LINKS} == dict.fromkeys(LINKS) and row["starknet_auth"] is False
    assert store["active_sessions"][0]["is_active"] is False and store["push_tokens"] == []


def test_setting_the_first_password_by_reset_does_the_same(client, account):
    row, _ = account
    earlier = Auth.create_jwt("u1")
    assert _reset(client).status_code == 200
    assert _status(client, earlier) == 401
    assert {key: row[key] for key in LINKS} == dict.fromkeys(LINKS)


def test_a_reset_of_an_existing_password_keeps_the_owners_links(client, account):
    row, _ = account
    row["password_hash"] = "$2b$04$" + "x" * 53
    earlier = Auth.create_jwt("u1")
    assert _reset(client).status_code == 200
    assert _status(client, earlier) == 401
    assert {key: row[key] for key in LINKS} == LINKS


@pytest.mark.parametrize("how", ["signup", "reset"])
def test_without_the_counter_the_links_still_go_and_the_account_opens(client, account, how):
    """Sessions cannot be ended before the counter exists; joining a team is closed until then."""
    row, _ = account
    del row["token_version"]
    answer = client.post("/api/auth/signup", json=SIGNUP) if how == "signup" else _reset(client)
    assert answer.status_code == 200, answer.text
    assert row["password_hash"] and "token_version" not in row
    assert {key: row[key] for key in LINKS} == dict.fromkeys(LINKS)
    assert not ir.can_end_sessions(row)
