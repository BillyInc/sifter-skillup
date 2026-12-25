"""A person's own rows are read and saved by the server, limited to that person.

The public client here follows the database rules: LevelUp's sign-in is its own, so to
the database the caller is nobody and every "own rows" rule leaves nothing to read or change.
"""
import copy
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

import main  # noqa: F401  (every route module is loaded before its database is replaced)
from config import settings
from legal_versions import CURRENT_PRIVACY_VERSION, CURRENT_TERMS_VERSION

PREFS = {"push": False, "email": False, "hourLocal": 8}
ME, OTHER = "test-user-123", "someone-else"


class _Query:
    def __init__(self, tables, name, blocked):
        self.rows, self.name, self.blocked = tables.setdefault(name, []), name, blocked
        self.since = None
        self.filters, self.action, self.payload, self.key, self.one = [], "select", None, None, False

    def select(self, *_a, **_k):
        return self

    def gte(self, column, value):
        self.since = (column, value)
        return self

    def limit(self, *_a):
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def single(self):
        self.one = True
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def insert(self, payload):
        self.action, self.payload = "insert", payload
        return self

    def upsert(self, payload, on_conflict=None):
        self.action, self.payload, self.key = "upsert", payload, on_conflict
        return self

    def execute(self):
        if self.blocked:
            if self.action in {"insert", "upsert"}:
                raise RuntimeError(f'new row violates row-level security policy for table "{self.name}"')
            return SimpleNamespace(data=None if self.one else [])
        if self.action == "upsert":
            columns = self.key.split(",")
            self.filters = [(column, self.payload[column]) for column in columns]
        found = [row for row in self.rows if all(row.get(c) == v for c, v in self.filters)
                 and (self.since is None or row[self.since[0]] >= self.since[1])]
        if self.action in {"update", "upsert"}:
            for row in found:
                row.update(self.payload)
        if self.action == "insert" or (self.action == "upsert" and not found):
            self.rows.append({"created_at": datetime.now(timezone.utc).isoformat(), **self.payload})
            found = [self.payload]
        found = copy.deepcopy(found)
        return SimpleNamespace(data=(found or [None])[0] if self.one else found)


class _Client:
    def __init__(self, tables, blocked):
        self.tables, self.blocked = tables, blocked

    def schema(self, _name):
        return self

    def table(self, name):
        return _Query(self.tables, name, self.blocked)


def _person(user_id):
    return {
        "id": user_id, "username": user_id, "auth_provider": "email", "account_type": "student",
        "points": 100, "streak": 4, "last_played": "2026-01-01", "current_level": 1, "completed_levels": [],
        "perfect_levels": [], "python_chapters_completed": [], "achievements": [],
        "settings": {"legalAcceptance": {"analyticsConsent": False}, "sound": True},
        "password_hash": "hash", "token_version": 0, "is_deleted": False,
    }


@pytest.fixture
def tables(mock_db, monkeypatch):
    # The streak write and paid levels are checked here too, so both are switched on (they are paused by default).
    monkeypatch.setattr(settings, "STREAKS_ENABLED", True)
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    data = {
        "users": [_person(ME), _person(OTHER)],
        "game_states": [{"user_id": OTHER, "state": {"board": "theirs"}}],
        "level_scores": [{"user_id": OTHER, "level": 1, "score": 5}],
    }
    mock_db.get_client.return_value = _Client(data, blocked=True)
    mock_db.get_service_client.return_value = _Client(data, blocked=False)
    return data


def _mine(tables, name="users", key="id"):
    return [row for row in tables[name] if row[key] == ME]


WRITES = [
    ("put", "/api/users/me", {"display_name": "Ada"}, {"display_name": "Ada"}),
    ("put", "/api/users/me", {"active_field_id": "law"}, {"active_field_id": "law"}),
    ("post", "/api/users/streak", None, {"streak": 1}),
    ("post", "/api/game/complete-level", {"level_id": 1, "score": 200, "track": "crypto"}, {"completed_levels": ["1"]}),
    ("post", "/api/reviews", {"rating": 5, "context": "settings"}, {"has_reviewed": True, "review_rating": 5}),
]


@pytest.mark.parametrize("method, path, body, saved", WRITES)
def test_a_change_is_saved_for_the_signed_in_person_only(client, auth_header, tables, method, path, body, saved):
    other = copy.deepcopy(tables["users"][1])
    answer = client.request(method, path, headers=auth_header, json=body)
    assert answer.status_code == 200, answer.text
    [me] = _mine(tables)
    assert {key: me.get(key) for key in saved} == saved
    assert tables["users"][1] == other
    assert "hash" not in answer.text and "token_version" not in answer.text


@pytest.mark.parametrize("method, path, body", [
    *(write[:3] for write in WRITES[:4]),
    ("post", "/api/users/legal-acceptance",
     {"terms_version": CURRENT_TERMS_VERSION, "privacy_version": CURRENT_PRIVACY_VERSION}),
    ("put", "/api/notifications/prefs", PREFS),
])
def test_a_write_that_changed_no_row_is_not_reported_as_saved(client, auth_header, tables, mock_db, method, path, body):
    real = mock_db.get_service_client.return_value

    class NothingChanged(_Client):
        def table(self, name):
            query = real.table(name)
            update = query.update
            query.update = lambda payload: update(payload).eq("id", "a row that is gone")
            return query

    mock_db.get_service_client.return_value = NothingChanged(tables, False)
    answer = client.request(method, path, headers=auth_header, json=body)
    assert answer.status_code == 503
    assert "not saved" in answer.json()["detail"]


def test_game_progress_is_kept_per_person(client, auth_header, tables):
    assert client.get("/api/game/state", headers=auth_header).json()["data"] == {}
    for board in ("first", "second"):
        assert client.post("/api/game/state", headers=auth_header, json={"state": {"board": board}}).status_code == 200
        assert client.get("/api/game/state", headers=auth_header).json()["data"] == {"board": board}
    assert len(_mine(tables, "game_states", "user_id")) == 1
    assert tables["game_states"][0]["state"] == {"board": "theirs"}


def test_playing_a_level_again_replaces_its_score(client, auth_header, tables):
    for score in (90, 180):
        body = {"level_id": 1, "score": score, "track": "crypto"}
        assert client.post("/api/game/complete-level", headers=auth_header, json=body).status_code == 200
    [mine] = _mine(tables, "level_scores", "user_id")
    assert (mine["score"], mine["stars"]) == (180, 2)
    assert tables["level_scores"][0]["score"] == 5
    assert "first_level" in _mine(tables)[0]["achievements"]


def test_a_replay_is_paid_once_a_day(client, auth_header, tables):
    body = {"level_id": 1, "score": 90, "track": "crypto"}

    def play():
        return client.post("/api/game/complete-level", headers=auth_header, json=body).json()["data"]["xp_earned"]

    assert [play() for _ in range(3)] == [100, 50, 0]
    assert _mine(tables)[0]["points"] == 250
    assert [row["amount"] for row in tables["transactions"]] == [100, 50]
    for row in tables["transactions"]:
        row["created_at"] = "2026-01-01T00:00:00+00:00"
    assert play() == 50


def test_a_level_is_paid_in_full_when_saving_its_score_is_tried_again(client, auth_header, tables, mock_db):
    body = {"level_id": 1, "score": 90, "track": "crypto"}
    real = mock_db.get_service_client.return_value

    class NoScores(_Client):
        def table(self, name):
            return _Query(self.tables, name, blocked=name == "level_scores")

    mock_db.get_service_client.return_value = NoScores(tables, False)
    with pytest.raises(RuntimeError):
        client.post("/api/game/complete-level", headers=auth_header, json=body)
    assert (_mine(tables)[0]["points"], _mine(tables)[0]["completed_levels"]) == (100, [])
    mock_db.get_service_client.return_value = real
    assert client.post("/api/game/complete-level", headers=auth_header, json=body).json()["data"]["xp_earned"] == 100
    assert _mine(tables)[0]["points"] == 200


def test_a_day_is_counted_once_however_often_the_app_opens(client, auth_header, tables):
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    _mine(tables)[0]["last_played"] = yesterday
    first, again = (client.post("/api/users/streak", headers=auth_header).json()["data"] for _ in range(2))
    assert first["streak"] == again["streak"] == 5
    assert first["bonus_earned"] > 0 and again["bonus_earned"] == 0
    me = _mine(tables)[0]
    assert (me["streak"], me["points"]) == (5, 100 + first["bonus_earned"])


def test_notification_choices_reach_the_account(client, auth_header, tables):
    answer = client.put("/api/notifications/prefs", headers=auth_header, json=PREFS)
    assert answer.status_code == 200, answer.text
    assert _mine(tables)[0]["settings"]["notifications"] is False
    assert tables["users"][1]["settings"] == {"legalAcceptance": {"analyticsConsent": False}, "sound": True}


def test_a_profile_update_keeps_what_only_the_server_records(client, auth_header, tables):
    _mine(tables)[0]["settings"].update({"provisionedUserType": "js2", "account_type_selected_at": "2026-01-01"})
    sent = {"sound": False, "legalAcceptance": {"analyticsConsent": True}, "provisionedUserType": "ss3"}
    assert client.put("/api/users/me", headers=auth_header, json={"settings": sent}).status_code == 200
    assert _mine(tables)[0]["settings"] == {
        "sound": False, "legalAcceptance": {"analyticsConsent": False},
        "provisionedUserType": "js2", "account_type_selected_at": "2026-01-01",
    }


def test_a_setting_only_the_server_records_cannot_be_added(client, auth_header, tables):
    _mine(tables)[0]["settings"] = None
    sent = {"legalAcceptance": {"analyticsConsent": True}, "sound": True}
    assert client.put("/api/users/me", headers=auth_header, json={"settings": sent}).status_code == 200
    assert _mine(tables)[0]["settings"] == {"sound": True}
