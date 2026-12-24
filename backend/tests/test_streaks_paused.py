"""Daily streaks are paused by default (STREAKS_ENABLED): coming back pays nothing and changes nothing."""
import importlib.util
from datetime import date, datetime, timedelta, timezone

import pytest

import config
import services.offline_sync as offline_sync
from config import settings
from tests.test_notification_dm_aggregate_authz import ME as PERSON, _capture_push, _client, _trigger
from tests.test_notification_dm_aggregate_authz import fake  # noqa: F401  (fixture)
from tests.test_own_rows_server_client import _mine, tables  # noqa: F401  (fixture)

@pytest.fixture
def paused(tables, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "STREAKS_ENABLED", False)
    return tables


def _days_ago(days):
    return (date.today() - timedelta(days=days)).isoformat()


def _drain(client, headers, endpoint, body):
    now = datetime.now(timezone.utc).isoformat()
    answer = client.post("/api/sync/drain", headers=headers, json={"device_id": "d", "client_time": now, "items": [{
        "id": f"old-{endpoint}", "priority": "normal", "endpoint": endpoint, "method": "POST", "body": body,
        "created_at": now, "attempts": 0, "device_id": "d",
    }]})
    assert answer.status_code == 200, answer.text
    return answer.json()["results"][0]


@pytest.mark.parametrize("value, expected", [
    (None, False), ("", False), ("false", False), ("0", False), ("true", True), (" TRUE ", True), ("1", True),
])
def test_the_setting_is_off_unless_it_is_turned_on(monkeypatch, value, expected):
    if value is None:
        monkeypatch.delenv("STREAKS_ENABLED", raising=False)
    else:
        monkeypatch.setenv("STREAKS_ENABLED", value)
    fresh = importlib.util.module_from_spec(importlib.util.find_spec("config"))
    fresh.__spec__.loader.exec_module(fresh)
    assert fresh.settings.STREAKS_ENABLED is expected
    assert config.settings is settings


@pytest.mark.parametrize("days", [0, 1, 2, 40])
def test_coming_back_pays_nothing_and_changes_nothing(client, auth_header, paused, days):
    _mine(paused)[0].update(streak=6, last_played=_days_ago(days), achievements=["streak_7"])
    before = dict(_mine(paused)[0])
    answer = client.post("/api/users/streak", headers=auth_header)
    assert answer.status_code == 200
    assert answer.json()["data"] == {"streak": 6, "bonus_earned": 0}
    assert _mine(paused)[0] == before
    assert "transactions" not in paused


@pytest.mark.parametrize("body", [{}, {"date": "2026-01-02"}, {"date": "not a day"}])
def test_a_queued_streak_is_accepted_and_forgotten(client, auth_header, paused, monkeypatch, body):
    """However old the item is: the app must not keep it, and the streak function is not called."""
    before = dict(_mine(paused)[0])
    monkeypatch.setattr(offline_sync, "_already_applied", lambda *_: False)
    monkeypatch.setattr(offline_sync, "_mark_applied", lambda *_a, **_k: None)
    # The fake database has no rpc(): calling any function would fail the item.
    result = _drain(client, auth_header, "/api/users/streak", body)
    assert result["status"] == "applied", result
    assert result["response"] == {"streak": 4, "bonus_earned": 0, "advanced": False, "capped": False}
    assert _mine(paused)[0] == before


@pytest.mark.parametrize("event_type", ["streak", "streak_7", "daily_streak_bonus", "STREAK_7", "Daily_Streak"])
def test_streak_points_sent_by_an_older_app_are_not_paid(client, auth_header, paused, monkeypatch, event_type):
    monkeypatch.setattr(offline_sync, "_already_applied", lambda *_: False)
    monkeypatch.setattr(offline_sync, "_mark_applied", lambda *_a, **_k: None)
    body = {"event_type": event_type, "xp_amount": 200}
    result = _drain(client, auth_header, "/api/game/xp-event", body)
    assert (result["status"], result["response"]) == ("applied", {"awarded": 0})
    answer = client.post("/api/v2/xp/event", headers=auth_header, json={**body, "metadata": {}})
    assert answer.status_code == 200, answer.text
    assert answer.json()["data"] == {"xp_earned": 0, "new_points": 100}
    assert _mine(paused)[0]["points"] == 100
    assert not {"xp_events", "user_badges", "transactions"} & set(paused)


def test_paused_streak_points_leave_the_batch_allowance_to_the_rest(client, auth_header, paused, monkeypatch):
    monkeypatch.setattr(offline_sync, "_already_applied", lambda *_: False)
    monkeypatch.setattr(offline_sync, "_mark_applied", lambda *_a, **_k: None)

    async def level(*_):
        return {"xp_earned": 100}

    monkeypatch.setitem(offline_sync._ENDPOINT_MAP, "/api/game/complete-level", level)
    now = datetime.now(timezone.utc).isoformat()

    def item(name, endpoint, body):
        return {"id": name, "priority": "normal", "endpoint": endpoint, "method": "POST", "body": body,
                "created_at": now, "attempts": 0, "device_id": "d"}

    streaks = offline_sync.MAX_XP_PER_BATCH // offline_sync.MAX_XP_PER_ITEM + 1
    items = [item(f"s{n}", "/api/game/xp-event", {"event_type": "streak_7", "xp_amount": offline_sync.MAX_XP_PER_ITEM})
             for n in range(streaks)] + [item("level", "/api/game/complete-level", {"level_id": 1})]
    answer = client.post("/api/sync/drain", headers=auth_header, json={"device_id": "d", "client_time": now, "items": items})
    assert [r["status"] for r in answer.json()["results"]] == ["applied"] * (streaks + 1)


def test_a_level_still_pays_but_gives_no_streak_badge(client, auth_header, paused):
    _mine(paused)[0].update(streak=30, last_played=_days_ago(0))
    body = {"level_id": 1, "score": 90, "track": "crypto"}
    assert client.post("/api/game/complete-level", headers=auth_header, json=body).json()["data"]["xp_earned"] == 100
    assert _mine(paused)[0]["achievements"] == ["first_level"]
    assert _mine(paused)[0]["streak"] == 30


@pytest.mark.parametrize("kind, sent", [("streak_reminder", False), ("streak_urgent", False), ("weekly_progress", True)])
def test_no_streak_reminder_is_sent_or_listed(fake, monkeypatch, kind, sent):  # noqa: F811
    monkeypatch.setattr(settings, "STREAKS_ENABLED", False)
    fake.tables["push_tokens"] = [{"user_id": PERSON["id"], "token": "ExponentPushToken[x]", "platform": "expo"}]
    pushed = _capture_push(monkeypatch)
    answer = _trigger(_client(PERSON), PERSON["id"], type=kind)
    assert answer.status_code == 200
    assert answer.json()["data"]["channels"] == ["push"]
    assert bool(answer.json()["data"]["sent"]) is bool(pushed) is ("notifications" in fake.tables) is sent


def test_a_streak_starts_again_after_the_pause(client, auth_header, tables):  # noqa: F811
    """The pause is not one long streak and there is no backlog: one first-day bonus, then a normal second day."""
    _mine(tables)[0].update(streak=30, last_played=_days_ago(90))
    body = {"level_id": 1, "score": 90, "track": "crypto"}
    client.post("/api/game/complete-level", headers=auth_header, json=body)
    assert _mine(tables)[0]["achievements"] == ["first_level"], "a streak the pause ended earns no late badge"
    _mine(tables)[0]["points"] = 100

    def ask():
        return client.post("/api/users/streak", headers=auth_header).json()["data"]

    assert [ask(), ask()] == [{"streak": 1, "bonus_earned": 100}, {"streak": 1, "bonus_earned": 0}]
    _mine(tables)[0]["last_played"] = _days_ago(1)
    assert ask() == {"streak": 2, "bonus_earned": 200}
    assert _mine(tables)[0]["points"] == 400


@pytest.mark.parametrize("last, streak, badge", [(0, 7, True), (1, 7, True), (2, 7, False), (0, 6, False)])
def test_a_running_streak_earns_its_badge_when_streaks_are_on(client, auth_header, tables, last, streak, badge):  # noqa: F811
    _mine(tables)[0].update(streak=streak, last_played=_days_ago(last))
    body = {"level_id": 1, "score": 90, "track": "crypto"}
    client.post("/api/game/complete-level", headers=auth_header, json=body)
    assert ("streak_7" in _mine(tables)[0]["achievements"]) is badge
