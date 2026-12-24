"""Route functions called from Python get real values, not FastAPI's parameter markers."""
import ast
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
MARKERS = {"Query", "Body", "Header", "Path", "Depends", "Form", "File", "Cookie"}


def _name(node):
    return getattr(node, "id", getattr(node, "attr", None))


def _marked_parameters(function):
    names = [arg.arg for arg in function.args.args]
    defaults = dict(zip(names[len(names) - len(function.args.defaults):], function.args.defaults))
    defaults |= {arg.arg: value for arg, value in zip(function.args.kwonlyargs, function.args.kw_defaults) if value}
    return names, {k for k, v in defaults.items() if isinstance(v, ast.Call) and _name(v.func) in MARKERS}


def _missing(trees):
    routes = {}
    for tree in trees.values():
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                names, marked = _marked_parameters(node)
                if marked:
                    routes.setdefault(node.name, []).append((names, marked))
    return [
        (path, call.lineno, sorted(left_out))
        for path, tree in trees.items()
        for call in ast.walk(tree) if isinstance(call, ast.Call) and not any(k.arg is None for k in call.keywords)
        for names, marked in routes.get(_name(call.func), [])
        if (left_out := marked - set(names[:len(call.args)]) - {k.arg for k in call.keywords})
    ]


def test_every_direct_call_of_a_route_passes_its_marked_parameters():
    files = [p for p in BACKEND.rglob("*.py") if not {".venv", "tests"} & set(p.relative_to(BACKEND).parts)]
    assert _missing({str(p.relative_to(BACKEND)): ast.parse(p.read_text(encoding="utf-8")) for p in files}) == []


def test_the_check_sees_a_parameter_that_was_left_out():
    source = "def route(a=Query(None), b: str = Query(None)): ...\ndef other(): return route(a=1)\n"
    assert _missing({"x.py": ast.parse(source)}) == [("x.py", 2, ["b"])]


@pytest.mark.parametrize("body, item_type", [
    ({"skills": ["Python"]}, None), ({"skills": "Python", "itemType": "tool"}, "tool"),
    ({"skills": ["Python"], "item_type": "tool"}, "tool"),
])
def test_posting_skills_gives_the_same_answer_as_asking_by_address(client, monkeypatch, body, item_type):
    from routes import career_routes

    seen = []
    monkeypatch.setattr(career_routes, "_svc", lambda: seen.append("read") or (_ for _ in ()).throw(RuntimeError("no data")))
    posted = client.post("/api/career/skills/discover", json=body)
    asked = client.get("/api/career/skills/discover", params={"skills": "Python", **({"item_type": item_type} if item_type else {})})
    assert posted.status_code == 200, posted.text
    assert posted.json() == asked.json() and seen


def test_posting_an_unknown_item_type_is_explained(client):
    answer = client.post("/api/career/skills/discover", json={"skills": ["Python"], "itemType": "planet"})
    assert answer.json()["message"].startswith("Item type must be")
