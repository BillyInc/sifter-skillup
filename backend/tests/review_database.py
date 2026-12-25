"""The installed Supabase client over an in-memory server, for the organisation review routes.

It answers the reads, writes and signed links those routes send, with SQL's rule
for NULL (only ``is.null`` matches it), and fails on anything else. ``before``
and ``after`` run around one write, to change something at that moment.
"""

import fnmatch
import json
import re
from urllib.parse import parse_qsl, unquote

import httpx
from supabase import create_client
from supabase.lib.client_options import SyncClientOptions

MOST_ROWS = 1000  # of one answer, whatever is asked for
NOT_FILTERS = {"select", "order", "limit", "offset", "columns"}


def _split(rules: str) -> list:
    """Split at the commas that are outside brackets and quotes."""
    return re.findall(r'(?:"[^"]*"|\([^)]*\)|[^,"(])+', rules)


def _holds(row: dict, column: str, rule: str) -> bool:
    operator, _, wanted = rule.partition(".")
    value = row.get(column)
    if operator == "is":
        assert wanted == "null", rule
        return value is None
    if value is None:
        return False
    if operator in ("eq", "neq"):
        return (str(value) == wanted) == (operator == "eq")
    if operator == "gt":
        return str(value) > wanted
    if operator == "in":
        return str(value) in [w.strip('"') for w in wanted.strip("()").split(",")]
    assert operator in ("ilike", "like"), rule
    pattern = wanted.strip('"')
    assert not set(pattern) & set("[]*?"), pattern
    if operator == "ilike":
        value, pattern = str(value).lower(), pattern.lower()
    return fnmatch.fnmatchcase(str(value), pattern.replace("%", "*").replace("_", "?"))


def _matches(row: dict, params: list) -> bool:
    for key, rule in params:
        if key == "or":
            if not any(_holds(row, *part.split(".", 1)) for part in _split(rule[1:-1])):
                return False
        elif key not in NOT_FILTERS and not _holds(row, key, rule):
            return False
    return True


def _picked(row: dict, asked: str) -> tuple:
    """The name and value of one selected item: ``column``, ``name:column`` or ``name:column->key``."""
    name, _, path = asked.rpartition(":")
    column, *keys = path.split("->")
    value = row.get(column)
    for key in keys:
        value = value.get(key) if isinstance(value, dict) else None
    return name or path.split("->")[-1], value


class ReviewDatabase:
    def __init__(self, **tables):
        self.tables = tables
        self.broken = set()  # (method, table): refused, nothing changes
        self.lost = set()  # (method, table): done, but the answer never arrives
        self.before, self.after = {}, {}  # (method, table) -> called once
        self.sent = []  # (method, table, body)
        self.links = []  # (path, seconds)
        self.no_storage = False
        self.longest = 0  # characters of the longest address asked for
        http = httpx.Client(transport=httpx.MockTransport(self._answer))
        self.client = create_client(
            "http://database.invalid", "a.b.c", options=SyncClientOptions(schema="skillup_dev", httpx_client=http)
        )

    def _answer(self, request: httpx.Request) -> httpx.Response:
        self.longest = max(self.longest, len(str(request.url)))
        area, _, rest = unquote(request.url.path).strip("/").partition("/v1/")
        if area == "storage":
            assert request.method == "POST" and rest.startswith("object/sign/"), rest
            if self.no_storage:
                return httpx.Response(400, json={"statusCode": "404", "error": "not_found", "message": "Object not found"})
            path = rest.removeprefix("object/sign/")
            self.links.append((path, int(json.loads(request.content)["expiresIn"])))
            return httpx.Response(200, json={"signedURL": f"/object/sign/{path}?token=t"})
        assert area == "rest", request.url
        step = (request.method, rest)
        body = json.loads(request.content) if request.content else None
        if request.method != "GET":
            self.sent.append((*step, body))
        if step in self.broken:
            return httpx.Response(500, json={"message": "failed", "code": "XX000", "hint": None, "details": None})
        if step in self.before:
            self.before.pop(step)()
        params = parse_qsl(request.url.query.decode())
        hit = [row for row in self.tables.get(rest, []) if _matches(row, params)]
        if request.method == "PATCH":
            for row in hit:
                row.update(body)
        else:
            assert request.method == "GET", request.method
            hit = self._shape(hit, dict(params))
        if step in self.after:
            self.after.pop(step)()
        if step in self.lost:
            raise httpx.ReadTimeout("no answer", request=request)
        if "vnd.pgrst.object" in request.headers.get("accept", ""):
            if len(hit) != 1:
                return httpx.Response(406, json={"message": "no row", "code": "PGRST116", "hint": None, "details": None})
            return httpx.Response(200, json=hit[0])
        return httpx.Response(200, json=hit)

    @staticmethod
    def _shape(rows: list, params: dict) -> list:
        for rule in reversed([r for r in params.get("order", "").split(",") if r]):
            column, direction = rule.split(".")[:2]
            known = sorted((r for r in rows if r.get(column) is not None), key=lambda r: r[column], reverse=direction == "desc")
            empty = [r for r in rows if r.get(column) is None]
            rows = empty + known if direction == "desc" else known + empty
        start = int(params.get("offset", 0))
        rows = rows[start : start + min(int(params.get("limit", MOST_ROWS)), MOST_ROWS)]
        columns = [c.strip() for c in params.get("select", "*").split(",")]
        return rows if columns == ["*"] else [dict(_picked(row, c) for c in columns) for row in rows]
