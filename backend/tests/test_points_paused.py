"""Points are paused by default (POINTS_ENABLED): progress is stored, every award is 0."""
import ast
import asyncio
import copy
import importlib.util
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

import config
import main
import routes.boss_routes as boss_routes
import routes.interview_routes as interview_routes
import routes.phase5_routes as phase5
import services.offline_sync as offline_sync
from config import settings
from routes import starknet_routes
from services import points
from tests.test_own_rows_server_client import ME, OTHER, _Client, _mine, tables  # noqa: F401  (fixture)
from tests.test_starknet_routes import VALID_PRIVY_TOKEN, _FakeService

BACKEND = Path(__file__).resolve().parents[1]


class _Database(_Client):
    """The in-memory tables plus the three functions the server calls."""

    def rpc(self, name, params):
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=getattr(self, name)(**params)))

    def _user(self, user_id):
        return next(row for row in self.tables["users"] if row["id"] == user_id)

    def increment_user_points(self, p_user_id, p_delta):
        self._user(p_user_id)["points"] += p_delta
        return self._user(p_user_id)["points"]

    def try_award_offline_xp_idem(self, p_user_id, p_item_id, p_endpoint, p_request, p_max):
        user, log = self._user(p_user_id), self.tables.setdefault("sync_log", [])
        answer = {"granted": 0, "already_applied": False, "capped": False, "new_points": user["points"]}
        if any(row["item_id"] == p_item_id for row in log):
            return {**answer, "already_applied": True}
        log.append({"item_id": p_item_id, "user_id": p_user_id, "endpoint": p_endpoint})
        if p_request <= 0:
            return answer
        cap = self.tables.setdefault("daily_xp_caps", [{"xp_offline": 0}])[0]
        granted = min(p_request, max(p_max - cap["xp_offline"], 0))
        cap["xp_offline"] += granted
        user["points"] += granted
        return {**answer, "granted": granted, "capped": granted == 0, "new_points": user["points"]}

    def append_user_level_progress(self, p_user_id, p_level, p_perfect, p_next_level, p_track):
        user = self._user(p_user_id)
        user["completed_levels"] = [*dict.fromkeys([*user["completed_levels"], p_level])]
        if p_perfect:
            user["perfect_levels"] = [*dict.fromkeys([*user["perfect_levels"], p_level])]
        return {"new_points": user["points"], "current_level": p_next_level}

    def touch_user_streak_v2(self, p_user_id):
        user = self._user(p_user_id)
        user["streak"], user["last_played"] = user["streak"] + 1, date.today().isoformat()
        return {"streak": user["streak"], "advanced": True, "last_played": user["last_played"]}


@pytest.fixture
def rows(tables, mock_db, monkeypatch):  # noqa: F811
    tables["users"][1]["referral_code"] = "FRIEND"
    tables["badges"] = [{"id": "social_sharer", "xp_reward": 75}]
    tables["challenges"] = [{"id": "c1", "xp_reward": 500, "status": "active"}]
    tables["challenge_participants"] = [{"id": "p1", "challenge_id": "c1", "user_id": ME}]
    mock_db.get_service_client.return_value = _Database(tables, blocked=False)
    monkeypatch.setattr(offline_sync, "_mark_applied", lambda item_id, user_id, endpoint: None)
    monkeypatch.setattr(settings, "POINTS_ENABLED", False)
    monkeypatch.setattr(settings, "STREAKS_ENABLED", False)
    return tables


def _points(rows):
    return [row["points"] for row in rows["users"]]


def _item(item_id, endpoint, body):
    now = datetime.now(timezone.utc).isoformat()
    return {"id": item_id, "priority": "normal", "endpoint": endpoint, "method": "POST", "body": body,
            "created_at": now, "attempts": 0, "device_id": "d"}


def _drain(client, headers, *items):
    now = datetime.now(timezone.utc).isoformat()
    answer = client.post("/api/sync/drain", headers=headers,
                         json={"device_id": "d", "client_time": now, "items": list(items)})
    assert answer.status_code == 200, answer.text
    return answer.json()["results"]


LEVEL = {"level_id": 1, "score": 200, "is_perfect": True, "track": "crypto"}
EVENT = {"event_type": "first_share", "xp_amount": 100, "metadata": {}}

# path, body, what the app is told while paused, the points paid when on (to me, to the other person)
PAYS = [
    ("/api/game/complete-level", LEVEL, {"xp_earned": 0, "new_points": 100}, (350, 0)),
    ("/api/game/navigator-lab-complete", {"lab_number": 11}, {"xp_awarded": 0, "new_points": 100}, (1000, 0)),
    ("/api/game/cairo-lab-complete", {"lab": 1}, {"xp_awarded": 0, "new_points": 100}, (250, 0)),
    ("/api/game/ecosystem-lab-complete", {"lab": 1}, {"xp_awarded": 0, "new_points": 100}, (200, 0)),
    ("/api/v2/xp/event", EVENT, {"xp_earned": 0, "new_points": 100}, (175, 0)),
    ("/api/v2/challenges/submit", {"challenge_id": "c1", "submission": {}}, {"submitted": True}, (500, 0)),
    ("/api/social/share", {"platform": "linkedin", "content_type": "level", "content_id": "1"},
     {"xp_awarded": 0, "capped": False}, (100, 0)),
    ("/api/social/blast", {"platforms": ["twitter", "github"]}, {"xp_awarded": 0}, (125, 0)),
    ("/api/social/portfolio/attribution", {"platform": "github"}, {"xp_awarded": 0, "first_push": True}, (200, 0)),
    ("/api/social/referral/apply", {"code": "friend"},
     {"referral_applied": True, "xp_awarded": 0, "referrer_xp": 0}, (250, 500)),
]


@pytest.mark.parametrize("path, body, told, paid", PAYS, ids=[row[0] for row in PAYS])
def test_everything_that_pays_points_pays_0_while_paused(client, auth_header, rows, monkeypatch, path, body, told, paid):
    start = copy.deepcopy(rows)
    answer = client.post(path, headers=auth_header, json=body)
    assert answer.status_code == 200, answer.text
    paused = answer.json()["data"]
    assert {key: paused.get(key) for key in told} == told
    assert _points(rows) == [100, 100]
    assert "transactions" not in rows
    assert not any(row.get(key) for name in ("xp_events", "social_shares") for row in rows.get(name, [])
                   for key in ("xp_amount", "xp_awarded"))
    stored = {name: len(found) for name, found in rows.items()}

    # The same request on the same starting data pays, answers in the same shape and stores the same rows.
    rows.clear()
    rows.update(start)
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    answer = client.post(path, headers=auth_header, json=body)
    assert set(answer.json()["data"]) == set(paused)
    assert _points(rows) == [100 + paid[0], 100 + paid[1]]
    only_when_paid = {"transactions"} | ({"xp_events"} if "/social/" in path else set())
    # A level finished in the pause leaves two entries in sync_log instead of points.
    assert {k: v for k, v in stored.items() if k != "sync_log"} == {
        name: len(found) for name, found in rows.items() if name not in only_when_paid}


def test_progress_is_stored_while_paused(client, auth_header, rows):
    client.post("/api/game/complete-level", headers=auth_header, json=LEVEL)
    me = _mine(rows)[0]
    assert (me["completed_levels"], me["perfect_levels"], me["current_level"]) == (["1"], ["1"], 2)
    assert me["achievements"] == ["first_level"]
    assert _mine(rows, "level_scores", "user_id")[0]["score"] == 200


def test_the_points_module_pays_only_when_points_are_on(rows, mock_db, monkeypatch):
    """Whatever a caller asks for. A stored balance is neither read nor written while paused."""
    service = mock_db.get_service_client.return_value
    assert points.payable(50) == points.starting_points() == 0
    assert points.points_change(100, 50) == {}
    assert points.add_points(None, ME, 50) is False
    assert points.increment_points(None, ME, 50, 100) == 100
    assert points.award_once(service, ME, "k", "/x", 50, 5000)["granted"] == 0
    assert _points(rows) == [100, 100]
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    assert (points.payable(50), points.starting_points()) == (50, settings.WELCOME_BONUS)
    assert points.points_change(100, 50) == {"points": 150}
    assert points.add_points(service, ME, 50) is True
    assert points.increment_points(service, ME, 50, 100) == 200
    assert points.award_once(service, ME, "k", "/x", 50, 5000)["already_applied"] is True
    assert points.award_once(service, ME, "k2", "/x", 50, 5000)["granted"] == 50
    assert _points(rows) == [250, 100]


@pytest.mark.parametrize("enabled, start", [(False, 0), (True, settings.WELCOME_BONUS)])
def test_a_new_account_starts_with_the_welcome_bonus_only_when_points_are_on(rows, monkeypatch, enabled, start):
    monkeypatch.setattr(settings, "POINTS_ENABLED", enabled)
    assert main._create_user(username="Ada")["points"] == start
    users = []

    async def later(value):
        return value

    service = _FakeService(users)
    monkeypatch.setattr(starknet_routes.db, "get_service_client", lambda: service)
    monkeypatch.setattr(settings, "PRIVY_APP_ID", "app", raising=False)
    monkeypatch.setattr(settings, "PRIVY_APP_SECRET", "secret", raising=False)
    monkeypatch.setattr(starknet_routes, "_verify_privy_token", lambda _token: {"sub": "did:privy:new"})
    monkeypatch.setattr(starknet_routes, "get_user_email", lambda _did: later("new@example.com"))
    monkeypatch.setattr(starknet_routes, "_ensure_privy_starknet_wallet", lambda _did: later(
        ({"address": "0x1", "id": "w", "public_key": "p"}, True)))
    monkeypatch.setattr(starknet_routes.Auth, "create_jwt", lambda *_a, **_k: "token")
    asyncio.run(starknet_routes.starknet_auth_email(
        starknet_routes.StarknetAuthRequest(email="new@example.com", privy_token=VALID_PRIVY_TOKEN),
        starknet_routes.BackgroundTasks(), None))
    assert users[0]["points"] == start


# ── Offline items ───────────────────────────────────────────────────────────


@pytest.mark.parametrize("event_type", ["first_share", "daily_login", "", "anything at all"])
def test_a_queued_points_event_is_accepted_and_pays_0(client, auth_header, rows, event_type):
    body = {"event_type": event_type, "xp_amount": 999999}
    [result] = _drain(client, auth_header, _item("e1", "/api/game/xp-event", body))
    assert (result["status"], result["response"]) == ("applied", {"awarded": 0})
    assert _points(rows) == [100, 100]
    assert [(row["event_type"], row["xp_amount"]) for row in rows["xp_events"]] == [(event_type, 0)]


def test_a_queued_level_is_accepted_and_never_paid_later(client, auth_header, rows, monkeypatch):
    path = "/api/game/complete-level"
    results = _drain(client, auth_header, _item("l1", path, LEVEL), _item("l2", path, LEVEL))
    assert [r["status"] for r in results] == ["applied", "applied"]
    assert results[0]["response"]["xp_earned"] == 0 and results[0]["response"]["new_points"] == 100
    assert (_mine(rows)[0]["completed_levels"], _mine(rows)[0]["perfect_levels"]) == (["1"], ["1"])
    assert "daily_xp_caps" not in rows and "transactions" not in rows

    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    [again] = _drain(client, auth_header, _item("l3", path, LEVEL))
    assert (again["status"], again["response"]["xp_earned"]) == ("applied", 0), "a replay is paid once a day"
    [new] = _drain(client, auth_header, _item("l4", path, {**LEVEL, "level_id": 2}))
    assert new["response"]["xp_earned"] == 350
    assert _points(rows) == [450, 100]


@pytest.mark.parametrize("perfect", [False, True])
def test_a_level_finished_online_in_the_pause_is_only_ever_a_replay(client, auth_header, rows, monkeypatch, perfect):
    path, body = "/api/game/complete-level", {**LEVEL, "is_perfect": perfect}
    client.post(path, headers=auth_header, json=body)
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    [queued] = _drain(client, auth_header, _item("l1", path, body))
    assert queued["response"]["xp_earned"] == settings.LEVEL_REPLAY_XP
    online = client.post(path, headers=auth_header, json=body).json()["data"]
    assert online["xp_earned"] == settings.LEVEL_REPLAY_XP
    # Finishing it perfectly for the first time is a new achievement, and is paid as such.
    if not perfect:
        [queued] = _drain(client, auth_header, _item("l2", path, LEVEL))
        assert queued["response"]["xp_earned"] == 250


def test_a_level_is_saved_when_the_offline_record_cannot_be_written(client, auth_header, rows, mock_db):
    mock_db.get_service_client.return_value = _Client(rows, blocked=False)  # has no functions
    assert client.post("/api/game/complete-level", headers=auth_header, json=LEVEL).status_code == 200
    assert _mine(rows)[0]["completed_levels"] == ["1"]


def test_daily_allowances_are_not_used_up_while_paused(client, auth_header, rows, monkeypatch):
    events = [_item(f"e{n}", "/api/game/xp-event", {"event_type": "x", "xp_amount": 500}) for n in range(12)]
    assert {r["status"] for r in _drain(client, auth_header, *events)} == {"applied"}
    share = {"platform": "linkedin", "content_type": "level", "content_id": "1"}
    for _ in range(5):
        client.post("/api/social/share", headers=auth_header, json=share)
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    more = [_item(f"m{n}", "/api/game/xp-event", {"event_type": "x", "xp_amount": 500}) for n in range(11)]
    assert [r["status"] for r in _drain(client, auth_header, *more)].count("applied") == 10
    shares = [client.post("/api/social/share", headers=auth_header, json=share).json()["data"] for _ in range(4)]
    assert [s["xp_awarded"] for s in shares] == [100, 100, 100, 0]
    assert [s["capped"] for s in shares] == [False, False, False, True]
    assert _points(rows)[0] == 100 + 5000 + 300


def test_a_referral_and_a_badge_from_the_pause_are_not_paid_later(client, auth_header, rows, monkeypatch):
    apply = {"code": "FRIEND"}
    client.post("/api/social/referral/apply", headers=auth_header, json=apply)
    assert [(r["referrer_id"], r["referee_id"]) for r in rows["referrals"]] == [(OTHER, ME)]
    asyncio.run(phase5.award_badge(ME, "social_sharer"))
    assert [row["badge_id"] for row in rows["user_badges"]] == ["social_sharer"]
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    assert client.post("/api/social/referral/apply", headers=auth_header, json=apply).status_code == 409
    asyncio.run(phase5.award_badge(ME, "social_sharer"))
    assert _points(rows) == [100, 100]


# ── Streaks ─────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("streaks, points, streak, bonus", [
    (False, False, 1, 0), (False, True, 1, 0), (True, False, 2, 0), (True, True, 2, 200),
])
@pytest.mark.parametrize("queued", [False, True])
def test_a_streak_pays_only_when_both_settings_are_on(
        client, auth_header, rows, monkeypatch, streaks, points, streak, bonus, queued):
    monkeypatch.setattr(settings, "STREAKS_ENABLED", streaks)
    monkeypatch.setattr(settings, "POINTS_ENABLED", points)
    _mine(rows)[0].update(streak=1, last_played=(date.today() - timedelta(days=1)).isoformat())
    if queued:
        [result] = _drain(client, auth_header, _item("s1", "/api/users/streak", {}))
        assert result["status"] == "applied"
        told = result["response"]
    else:
        told = client.post("/api/users/streak", headers=auth_header).json()["data"]
    assert (told["streak"], told["bonus_earned"]) == (streak, bonus)
    assert (_mine(rows)[0]["streak"], _mine(rows)[0]["points"]) == (streak, 100 + bonus)
    # The day counted without points is not paid once they are back.
    monkeypatch.setattr(settings, "STREAKS_ENABLED", True)
    monkeypatch.setattr(settings, "POINTS_ENABLED", True)
    if streaks and not queued:
        assert client.post("/api/users/streak", headers=auth_header).json()["data"]["bonus_earned"] == 0


# ── Boss and interview results, which record points without paying them ──────


def _boss(earned=None):
    return {"id": "b1", "user_id": ME, "status": "completed", "phase": 1, "lab_id": "l", "track_id": "t",
            "tasks": [1], "answers": [{"passed": True}], **({} if earned is None else {"xp_earned": earned})}


@pytest.mark.parametrize("enabled, stored, shown, kept", [
    (False, None, 0, None), (False, 200, 200, 200), (True, None, 200, None), (True, 50, 200, 50),
])
def test_a_boss_result_shows_what_was_recorded(rows, monkeypatch, enabled, stored, shown, kept):
    monkeypatch.setattr(settings, "POINTS_ENABLED", enabled)
    rows["boss_sessions"] = [_boss(stored)]
    answer = asyncio.run(boss_routes.get_boss_session("b1", {"id": ME})).data
    assert answer["overall_passed"] is True and answer["xp_earned"] == shown
    done = asyncio.run(boss_routes.complete_boss_session("b1", {"id": ME})).data
    assert done["overall_passed"] is True and done["phase2_unlocked"] is True
    assert done["xp_earned"] == (200 if enabled else 0)
    assert rows["boss_sessions"][0].get("xp_earned") == (200 if enabled else kept)
    assert [row["xp_delta"] for row in rows.get("xp_events", [])] == ([200] if enabled else [])


@pytest.mark.parametrize("enabled, stored, shown", [(False, None, 0), (False, 300, 300), (True, None, 500)])
def test_an_interview_result_keeps_what_was_recorded(rows, monkeypatch, enabled, stored, shown):
    monkeypatch.setattr(settings, "POINTS_ENABLED", enabled)
    rows["interview_sessions"] = [{
        "id": "i1", "user_id": ME, "track_id": "t", "level": "junior", "status": "completed",
        "questions": [{"id": "q", "question": "?"}], "xp_earned": stored,
        "answers": [{"answer": "a", "passed": True, "score": 1, "total": 1}],
    }]
    answer = asyncio.run(interview_routes.get_result("i1", {"id": ME})).data
    assert answer["overall_passed"] is True and answer["xp_earned"] == shown
    assert rows["interview_sessions"][0]["xp_earned"] == (500 if enabled else stored)


# ── The setting, and the one place that pays ────────────────────────────────


@pytest.mark.parametrize("value, expected", [
    (None, False), ("", False), ("false", False), ("0", False), ("true", True), (" TRUE ", True), ("1", True),
])
def test_the_setting_is_off_unless_it_is_turned_on(monkeypatch, value, expected):
    if value is None:
        monkeypatch.delenv("POINTS_ENABLED", raising=False)
    else:
        monkeypatch.setenv("POINTS_ENABLED", value)
    fresh = importlib.util.module_from_spec(importlib.util.find_spec("config"))
    fresh.__spec__.loader.exec_module(fresh)
    assert fresh.settings.POINTS_ENABLED is expected
    assert config.settings is settings


PAYING_FUNCTIONS = {
    "increment_user_points", "try_award_offline_xp", "try_award_offline_xp_idem", "try_award_social_xp",
    "touch_user_streak",
}


def _is_points(target) -> bool:
    """`row["points"]` or `row.points`."""
    if isinstance(target, ast.Subscript):
        return isinstance(target.slice, ast.Constant) and target.slice.value == "points"
    return isinstance(target, ast.Attribute) and target.attr == "points"


def _assigned(target, value) -> list:
    """(target, value) for each name an assignment sets; a tuple is split where both sides match."""
    if not isinstance(target, (ast.Tuple, ast.List)):
        return [(target, value)]
    values = value.elts if isinstance(value, (ast.Tuple, ast.List)) else []
    starred = any(isinstance(part, ast.Starred) for part in [*target.elts, *values])
    if starred or len(values) != len(target.elts):
        values = [value] * len(target.elts)
    return [pair for t, v in zip(target.elts, values) for pair in _assigned(t, v)]


def _pays_itself(source: str) -> list[int]:
    """Lines that write a points balance, call a function that does, or read the welcome bonus."""
    found = []
    for node in ast.walk(ast.parse(source)):
        keys = []
        if isinstance(node, ast.Dict):
            keys = [(k.value, v) for k, v in zip(node.keys, node.values) if isinstance(k, ast.Constant)]
        elif isinstance(node, ast.Call):
            keys = [(k.arg, k.value) for k in node.keywords]
            called = getattr(node.func, "attr", getattr(node.func, "id", ""))
            # row.setdefault("points", value) and setattr(row, "points", value)
            given = {"setdefault": node.args, "setattr": node.args[1:], "__setattr__": node.args[-2:],
                     "__setitem__": node.args[-2:]}.get(called, [])
            if len(given) == 2 and isinstance(given[0], ast.Constant):
                keys.append((given[0].value, given[1]))
        elif isinstance(node, (ast.Assign, ast.AnnAssign)) and node.value is not None:
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            each = [pair for target in targets for pair in _assigned(target, node.value)]
            keys = [("points", value) for target, value in each if _is_points(target)]
        elif isinstance(node, ast.AugAssign) and _is_points(node.target):
            found.append(node.lineno)
        starts_at_0 = lambda v: isinstance(v, ast.Constant) and v.value == 0  # noqa: E731
        shared = lambda v: isinstance(v, ast.Call) and getattr(v.func, "id", "") == "starting_points"  # noqa: E731
        if any(key == "points" and not starts_at_0(value) and not shared(value) for key, value in keys):
            found.append(node.lineno)
        if isinstance(node, ast.Constant) and node.value in PAYING_FUNCTIONS:
            found.append(node.lineno)
        if isinstance(node, ast.Attribute) and node.attr == "WELCOME_BONUS":
            found.append(node.lineno)
    return found


def test_only_the_points_module_pays_points():
    files = [path for path in BACKEND.rglob("*.py")
             if not {".venv", "tests"} & set(path.relative_to(BACKEND).parts)]
    assert len(files) > 50
    paying = {str(path.relative_to(BACKEND)) for path in files if _pays_itself(path.read_text(encoding="utf-8"))}
    assert paying == {"services/points.py"}


@pytest.mark.parametrize("line", [
    'service.table("users").update({"points": balance + 5})', 'change["points"] = 5', "service.update(points=5)",
    'service.rpc("increment_user_points", {})', 'service.rpc("try_award_social_xp", {})', 'x = settings.WELCOME_BONUS',
    'user["points"] += 50', "user.points += 50", 'user["points"] -= -50', "user.points = 5",
    'user["points"]: int = 5', 'user["points"], x = 5, 1', 'x, user["points"] = 0, 5', 'x, (y, user.points) = 0, (0, 5)',
    '[user["points"], x] = [5, 0]', 'user["points"], x = values()', 'user["points"], *x = 5, 0, 0',
    'user["points"], x = *values, 0', 'x, user["points"], *y = *values, 0, 5',
    'user.setdefault("points", 1000)', 'setattr(user, "points", 5)', 'user.__setitem__("points", 5)',
    'object.__setattr__(user, "points", 5)',
])
def test_a_new_place_that_pays_points_is_noticed(line):
    assert _pays_itself(line) == [1]


@pytest.mark.parametrize("line", [
    'user["points"] = 0', 'user.setdefault("points", 0)', 'user.setdefault("points", starting_points())',
    'user["score"] += 50', "points += 50", 'setattr(user, "score", 5)', 'shown = user["points"]',
    'user["points"]: int', 'user.setdefault("points")', 'user["points"], x = 0, 1', 'x, user["points"] = 5, 0',
    'user["points"], x = starting_points(), 1', 'x, (y, user.points) = 1, (2, 0)', '[user["points"], x] = [0, 5]',
])
def test_other_lines_are_left_alone(line):
    assert _pays_itself(line) == []
