"""Signing in with an address the provider confirmed ends what opened a password-less account before."""
import asyncio

import pytest
from fastapi import BackgroundTasks

import routes.starknet_routes as starknet_routes
from auth import Auth
from models import StarknetAuthRequest

TOKEN = "a" * 60 + "." + "b" * 60 + "." + "c" * 60
ADDRESS = "ada@example.com"
NEW_WALLET = {"address": "0xnew", "id": "w-new", "public_key": "p-new"}


class _Query:
    def __init__(self, db, name):
        self.db, self.name, self.op, self.values = db, name, "select", None
        self.wanted, self.unwanted, self.one = [], [], False

    def select(self, *_a):
        return self

    def limit(self, _n):
        return self

    def single(self):
        self.one = True
        return self

    def eq(self, column, value):
        self.wanted.append((column, value))
        return self

    def neq(self, column, value):
        self.unwanted.append((column, value))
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

    def execute(self):
        rows = self.db.tables[self.name]
        if self.op == "insert":
            raise RuntimeError("duplicate key value violates unique constraint")
        found = [r for r in rows if all(r.get(c) == v for c, v in self.wanted)
                 and all(r.get(c) != v for c, v in self.unwanted)]
        if self.op == "select" and ("email", ADDRESS) in self.wanted and self.db.hidden_reads:
            self.db.hidden_reads -= 1
            found = []
        if self.op == "update":
            for row in found:
                row.update(self.values)
        if self.op == "delete":
            rows[:] = [r for r in rows if r not in found]
        data = [dict(r) for r in found]
        return type("Answer", (), {"data": (data[0] if data else None) if self.one else data})()


class _DB:
    hidden_reads = 0  # email lookups that miss, as when the row is saved a moment later

    def __init__(self, user):
        self.user = {"id": "u1", "email": ADDRESS, "token_version": 3, "auth_provider": "guest", **user}
        self.tables = {
            "users": [self.user],
            "active_sessions": [
                {"user_id": "u1", "device_id": "this", "is_active": True},
                {"user_id": "u1", "device_id": "other", "is_active": True},
                {"user_id": "u2", "device_id": "x", "is_active": True},
            ],
            "push_tokens": [{"user_id": "u1"}, {"user_id": "u2"}],
        }

    def table(self, name):
        return _Query(self, name)

    @property
    def active(self):
        return [r["device_id"] for r in self.tables["active_sessions"] if r["is_active"]]


@pytest.fixture
def account(monkeypatch):
    def make(**user):
        db = _DB(user)
        monkeypatch.setattr(starknet_routes.settings, "PRIVY_APP_ID", "app", raising=False)
        monkeypatch.setattr(starknet_routes.settings, "PRIVY_APP_SECRET", "secret", raising=False)
        monkeypatch.setattr(starknet_routes.db, "get_service_client", lambda: db)
        monkeypatch.setattr(starknet_routes, "_verify_privy_token", lambda _t: {"sub": "did:privy:me"})

        async def address(_did):
            return ADDRESS

        async def wallet(_did):
            return NEW_WALLET, False

        monkeypatch.setattr(starknet_routes, "get_user_email", address)
        monkeypatch.setattr(starknet_routes, "_ensure_privy_starknet_wallet", wallet)
        return db

    return make


def _sign_in(session=None):
    answer = asyncio.run(starknet_routes.starknet_auth_email(
        StarknetAuthRequest(email=ADDRESS, privy_token=TOKEN), BackgroundTasks(), session, "this"))
    return answer.data["token"]


def _opens(token, user):
    return Auth.token_matches_user(Auth.decode_jwt(token), user)


@pytest.mark.parametrize("hidden_reads", [0, 1], ids=["found at once", "saved a moment later"])
def test_only_the_new_session_and_link_open_an_account_without_a_password(account, hidden_reads):
    db = account(
        telegram_id=7, wallet_address="0x1", privy_did="did:privy:unfinished",
        starknet_address="0xold", starknet_public_key="p-old", starknet_email="old@example.com",
    )
    db.hidden_reads = hidden_reads
    earlier = Auth.create_jwt("u1", token_version=3)
    assert _opens(earlier, db.user)

    token = _sign_in()

    assert _opens(token, db.user) and not _opens(earlier, db.user)
    kept = {k: db.user[k] for k in ("email", "telegram_id", "wallet_address", "privy_did", "starknet_address",
                                    "starknet_wallet_id", "starknet_public_key", "starknet_email", "auth_provider")}
    assert kept == {
        "email": ADDRESS, "telegram_id": None, "wallet_address": None, "privy_did": "did:privy:me",
        "starknet_address": "0xnew", "starknet_wallet_id": "w-new", "starknet_public_key": "p-new",
        "starknet_email": ADDRESS, "auth_provider": "privy_starknet",
    }
    assert db.active == ["this", "x"]  # the device signing in stays, and so do other people's
    assert db.tables["push_tokens"] == [{"user_id": "u2"}]


@pytest.mark.parametrize("case", ["has a password", "already linked", "signed in"])
def test_other_sign_ins_keep_the_sessions_and_links(account, case):
    db = account(telegram_id=7, **{
        "has a password": {"password_hash": "hash", "auth_provider": "email"},
        "already linked": {"privy_did": "did:privy:me"},
        "signed in": {},
    }[case])
    earlier = Auth.create_jwt("u1", token_version=3)

    token = _sign_in(dict(db.user) if case == "signed in" else None)

    assert _opens(token, db.user) and _opens(earlier, db.user)
    assert db.user["telegram_id"] == 7
    assert db.active == ["this", "other", "x"]
    assert len(db.tables["push_tokens"]) == 2


def test_an_account_finished_with_another_provider_identity_is_left_as_it_is(account):
    db = account(privy_did="did:privy:other", starknet_auth=True, starknet_address="0xold",
                 starknet_wallet_id="w-old", auth_provider="privy_starknet")
    before = dict(db.user)
    with pytest.raises(starknet_routes.HTTPException) as refused:
        _sign_in()
    assert refused.value.status_code == 409
    assert db.user == before
    assert db.active == ["this", "other", "x"]


def test_sign_in_works_before_the_session_counter_exists(account):
    db = account(telegram_id=7)
    del db.user["token_version"]
    token = _sign_in()
    assert _opens(token, db.user)
    assert "token_version" not in db.user and db.user["telegram_id"] is None
