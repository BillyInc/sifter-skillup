"""Backend code and test stand-ins use only what the installed client offers."""

import ast
import asyncio
import importlib
from pathlib import Path

import pytest
from fastapi import HTTPException

import routes.provisioning_routes as pr
from tests.client_over_http import Server
from tests.client_rules import (
    WRITES,
    ClientMock,
    is_query_stand_in,
    like_the_client,
    scan,
)

BACKEND = Path(__file__).resolve().parents[1]
SOURCES = {
    str(path.relative_to(BACKEND)): path.read_text(encoding="utf-8-sig")
    for path in BACKEND.rglob("*.py")
    if not {"tests", ".venv", "venv"} & set(path.relative_to(BACKEND).parts)
}


def test_the_backend_calls_only_what_the_client_has():
    problems, followed = scan(SOURCES)
    assert problems == []
    assert followed > 2000  # the scan really followed the queries


@pytest.mark.parametrize(
    "body",
    [
        "return db().table('t').update({}).eq('id', 1).select('id').execute()",
        "return db().table('t').insert({}).select('id').execute()",
        "return db().table('t').upsert({}).select('id').execute()",
        "return db().table('t').delete().eq('id', 1).select('id').execute()",
        "return db().table('t').insert({}).single().execute()",
        "return db().table('t').update({}).eq('id', 1).limit(1).execute()",
        "return db().table('t').eq('id', 1).execute()",
        "return db().table('t').select('id').order('id', ascending=False).execute()",
        "q = db().table('t').update({})\n    q = q.eq('id', 1)\n    return q.select('id').execute()",
        "return users().update({}).eq('id', 1).select('id').execute()",
        "return mine(users().update({})).select('id').execute()",
        "return (lambda: users().delete().select('id'))()",
        "return db().storage.from_('b').put('a')",
    ],
)
def test_the_scan_finds_a_call_the_client_lacks(body):
    helpers = "def users():\n    return db().table('users')\ndef mine(q):\n    return q.eq('id', 1)\n"
    problems, _ = scan({"a.py": f"{helpers}def f():\n    {body}\n"})
    assert len(problems) == 1, problems


def test_the_scan_accepts_what_the_client_has():
    text = (
        "def f(ids):\n"
        "    q = db().table('t').select('id', count='exact').not_.is_('a', 'null')\n"
        "    q = q.in_('id', ids).order('id', desc=True).limit(1)\n"
        "    db().table('t').update({}, returning='minimal').eq('id', 1).or_('a.is.null').execute()\n"
        "    db().rpc('f', {}).execute()\n"
        "    return q.maybe_single().execute()\n"
    )
    assert scan({"a.py": text})[0] == []


def test_a_stand_in_refuses_what_the_client_refuses():
    class Lax:
        def __getattr__(self, name):
            return self if name == "not_" else lambda *a, **k: self

        def execute(self):
            return "rows"

    assert Lax().update({}).eq("id", 1).select("id").execute() == "rows"
    like_the_client(Lax)
    assert Lax().update({}).eq("id", 1).execute() == "rows"
    assert Lax().select("id").not_.is_("a", "null").limit(1).execute() == "rows"
    for write in WRITES - {"delete"}:
        with pytest.raises(AttributeError):
            getattr(Lax(), write)({}).select("id")
    with pytest.raises(AttributeError):
        Lax().delete().eq("id", 1).select("id")
    with pytest.raises(AttributeError):
        Lax().eq("id", 1)
    with pytest.raises(AttributeError):
        Lax().select("id").no_such_filter("id", 1)
    with pytest.raises(TypeError):
        Lax().select("id").order("id", ascending=False)


def test_the_shared_mock_refuses_what_the_client_refuses(mock_db):
    for client in (mock_db.get_client(), mock_db.get_service_client()):
        assert isinstance(client, ClientMock)
        client.table("t").select("id").eq("id", 1).single().execute.return_value = "row"
        assert client.table("t").select("id").eq("id", 2).single().execute() == "row"
        client.schema("s").table("t").select("id").not_.is_("a", "null").execute()
        with pytest.raises(AttributeError):
            client.table("t").update({}).eq("id", 1).select("id")
        with pytest.raises(AttributeError):
            client.schema("s").table("t").insert({}).select("id")


class _Undecorated:
    """Refuses nothing itself; conftest makes it follow the client."""

    def insert(self, _row):
        return self

    def select(self, _columns):
        return self

    def execute(self):
        return "rows"


def test_a_module_level_stand_in_needs_no_decorator():
    assert _Undecorated().insert({}).execute() == "rows"
    with pytest.raises(AttributeError):
        _Undecorated().insert({}).select("id")


def test_every_stand_in_that_writes_follows_the_client(request):
    """Module-level classes are covered by conftest; one inside a function needs the decorator."""
    names = {Path(item.fspath).stem for item in request.session.items}
    found = 0
    for path in sorted(Path(__file__).parent.glob("test_*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not isinstance(node, ast.ClassDef):
                continue
            methods = {n.name for n in node.body if isinstance(n, ast.FunctionDef)}
            if "execute" not in methods or "table" in methods or not methods & WRITES:
                continue
            found += 1
            if node in tree.body:
                if path.stem in names:
                    cls = getattr(importlib.import_module(f"tests.{path.stem}"), node.name)
                    assert is_query_stand_in(cls) and cls._follows_client, f"{path.name}:{node.name}"
            else:
                marks = {ast.unparse(d) for d in node.decorator_list}
                assert "like_the_client" in marks, f"{path.name}:{node.lineno} needs @like_the_client"
    assert found > 15


@pytest.mark.parametrize("student", ["u1", "gone"])
def test_a_students_direction_is_saved(monkeypatch, student):
    server = Server(users=[{"id": "u1"}, {"id": "u2"}])
    monkeypatch.setattr(pr, "_users", lambda: server.client.table("users"))
    monkeypatch.setattr(pr, "_require_school_role", lambda *_a: "s1")
    monkeypatch.setattr(pr, "_load_school_student", lambda *_a: None)
    choice = pr.GuidanceUpdate(chosen_direction={"programme_id": "p1"})
    save = pr.save_student_guidance(student, choice, {"id": "admin"})
    if student == "gone":
        with pytest.raises(HTTPException) as refused:
            asyncio.run(save)
        assert refused.value.status_code == 500
        assert server.tables["users"] == [{"id": "u1"}, {"id": "u2"}]
    else:
        assert asyncio.run(save).data["guidance_complete"] is True
        assert server.tables["users"] == [{"id": "u1", "chosen_direction": {"programme_id": "p1"}}, {"id": "u2"}]


@pytest.mark.parametrize("stored", [{"programme_id": 'p"1, é'}, {"domain_key": "d", "programme_id": 'p"1, é'}])
def test_only_the_removed_programmes_own_direction_is_cleared(monkeypatch, stored):
    server = Server(users=[{"id": "u1", "chosen_direction": stored}, {"id": "u2", "chosen_direction": stored}])
    monkeypatch.setattr(pr, "_users", lambda: server.client.table("users"))
    pr._clear_direction_of_removed_programme("u1", {"programme": {"id": 'p"1, é'}}, {})
    assert server.tables["users"] == [
        {"id": "u1", "chosen_direction": None if len(stored) == 1 else stored},
        {"id": "u2", "chosen_direction": stored},
    ]
