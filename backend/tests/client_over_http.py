"""The installed Supabase client over an in-memory server: real calls, no network.

It answers only the filters these tests need, with SQL's rule for NULL (only
``is.null`` matches it), and fails on any other.
"""

import json
import re
from urllib.parse import parse_qsl, unquote

import httpx
from supabase import create_client
from supabase.lib.client_options import SyncClientOptions


def _holds(row: dict, column: str, rule: str) -> bool:
    operator, _, wanted = rule.partition(".")
    value = row.get(column)
    if operator == "is":
        assert wanted == "null", rule
        return value is None
    if value is None:
        return False
    if isinstance(value, dict) and operator == "eq":
        return value == json.loads(wanted)  # a jsonb column compares by value
    if operator in ("eq", "neq"):
        return (str(value) == wanted) == (operator == "eq")
    assert operator == "in", rule
    return str(value) in [w.strip('"') for w in wanted.strip("()").split(",")]


def _matches(row: dict, params: list) -> bool:
    for key, rule in params:
        if key == "or":
            parts = re.split(r",(?![^(]*\))", rule[1:-1])
            if not any(_holds(row, *part.split(".", 1)) for part in parts):
                return False
        elif key not in {"select", "order", "limit", "columns"} and not _holds(row, key, rule):
            return False
    return True


class Server:
    def __init__(self, **tables):
        self.tables, self.files = tables, {}
        self.broken = set()  # (method, table)
        self.unanswered = set()  # (method, table): done, but the reply is lost
        http = httpx.Client(transport=httpx.MockTransport(self._answer))
        self.client = create_client(
            "http://database.invalid", "a.b.c", options=SyncClientOptions(schema="skillup_dev", httpx_client=http)
        )

    def _answer(self, request: httpx.Request) -> httpx.Response:
        area, _, rest = unquote(request.url.path).strip("/").partition("/v1/")
        if area == "storage":
            return self._file(request, rest)
        assert area == "rest", request.url
        if (request.method, rest) in self.broken:
            return httpx.Response(500, json={"message": "write failed", "code": "XX000", "hint": None, "details": None})
        rows = self.tables.setdefault(rest, [])
        if request.method == "POST":
            row = {"id": f"{rest}-{len(rows) + 1}", **json.loads(request.content)}
            rows.append(row)
            return httpx.Response(201, json=[row])
        hit = [r for r in rows if _matches(r, parse_qsl(request.url.query.decode()))]
        if request.method == "PATCH":
            for row in hit:
                row.update(json.loads(request.content))
            if (request.method, rest) in self.unanswered:
                raise httpx.ReadTimeout("no reply", request=request)
        elif request.method == "DELETE":
            self.tables[rest] = [r for r in rows if r not in hit]
        else:
            assert request.method == "GET", request.method
        return httpx.Response(200, json=hit)

    def _file(self, request: httpx.Request, path: str) -> httpx.Response:
        path = path.removeprefix("object/")
        if request.method == "DELETE":
            for name in json.loads(request.content)["prefixes"]:
                self.files.pop(f"{path}/{name}", None)
            return httpx.Response(200, json=[])
        assert request.method == "POST", request.method
        self.files[path] = request.read()
        return httpx.Response(200, json={"Key": path, "Id": "file-1"})
