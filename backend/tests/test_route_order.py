"""No route hides another one.

Routes are tried in the order they are declared, and the first one that fits
answers. ``DELETE /students/{user_id}`` above ``DELETE /students/consent`` took
every request to stop sharing and refused it, and no test noticed because none
called that address.
"""

import re
from pathlib import Path

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.routing import iter_route_contexts
from starlette.routing import compile_path

BACKEND = Path(__file__).resolve().parents[1]
# An older copy of routes/feed_routes.py that nothing imports.
UNUSED = {"feed_routes.py"}


def _parts(path):
    return [None if part.startswith("{") else part for part in path.split("/")]


def _hides(earlier: str, later: str) -> bool:
    """Whether ``earlier`` answers an address that ``later`` was written for.

    A fixed address before a general one ("/me" before "/{id}") is the right
    order. Anything else that fits the same address is not.
    """
    if ":path}" in earlier or ":path}" in later:
        # "{name:path}" also takes slashes, so ask the real pattern.
        return bool(compile_path(earlier)[0].match(re.sub(r"\{[^}]*\}", "anything", later)))
    first, second = _parts(earlier), _parts(later)
    # A placeholder needs at least one character, so it never fits an empty part.
    if len(first) != len(second) or any(a != b and (None not in (a, b) or "" in (a, b)) for a, b in zip(first, second)):
        return False
    more_specific = any(a and not b for a, b in zip(first, second))
    less_specific = any(b and not a for a, b in zip(first, second))
    return less_specific or not more_specific


def _hidden(app) -> list[str]:
    seen, problems = [], []
    for route in iter_route_contexts(app.routes):
        for method in sorted(getattr(route, "methods", None) or ()):
            problems += [
                f"{method} {earlier} comes before {route.path}"
                for other, earlier in seen if other == method and _hides(earlier, route.path)
            ]
            seen.append((method, route.path))
    return problems


def test_no_address_is_answered_by_an_earlier_route():
    import main

    assert _hidden(main.app) == []


def test_every_route_file_is_part_of_that_check():
    """A router that main.py does not include would be skipped above."""
    import main

    checked = {
        getattr(route.endpoint, "__module__", None) for route in iter_route_contexts(main.app.routes)
        if getattr(route, "endpoint", None)
    }
    files = [
        path.relative_to(BACKEND) for folder in (".", "routes", "services", "middleware")
        for path in (BACKEND / folder).glob("*.py") if "APIRouter(" in path.read_text(encoding="utf-8")
    ]
    assert len(files) > 20
    missing = {str(path) for path in files if ".".join(path.with_suffix("").parts) not in checked}
    assert missing == UNUSED


@pytest.mark.parametrize("earlier, later, hidden", [
    ("/students/{user_id}", "/students/consent", True),
    ("/students/consent", "/students/{user_id}", False),
    ("/students/{user_id}", "/students/{student_id}", True),
    ("/{school_id}/peers", "/me/{page}", True),
    ("/students/{user_id}", "/students/{user_id}/report", False),
    ("/students/{user_id}/report", "/students/{user_id}/card", False),
    ("/feed/", "/feed/{item_id}", False),
    ("/jamb/{name:path}/domains", "/jamb/{id}/domains", True),
    ("/jamb/{name:path}", "/jamb/subjects", True),
    ("/jamb/{name:path}/domains", "/jamb/subjects", False),
])
def test_the_check_finds_a_hidden_route(earlier, later, hidden):
    router = APIRouter(prefix="/api/test")
    for path in (earlier, later):
        router.add_api_route(path, lambda: None, methods=["DELETE"])
    app = FastAPI()
    app.include_router(router)
    assert bool(_hidden(app)) is hidden
