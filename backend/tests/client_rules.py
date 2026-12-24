"""What the installed database client can do, read from the library itself.

A query moves through builder classes: ``table()`` gives one that can only
start a query, ``update()`` one that can filter but not ``select()``, and so on.
The test stand-ins and the source scan both follow those classes, so neither
accepts a call that the real client would refuse.
"""

import ast
import functools
import inspect
import typing
from unittest.mock import MagicMock

from postgrest._sync import request_builder as library
from storage3._sync.file_api import SyncBucketProxy

TABLE = library.SyncRequestBuilder
RPC = library.SyncRPCFilterRequestBuilder
BUILDERS = frozenset(
    v for k, v in vars(library).items() if isinstance(v, type) and k.startswith("Sync") and k.endswith("Builder")
)
CLIENT_METHODS = frozenset(name for b in BUILDERS for name in dir(b) if not name.startswith("_"))
WRITES = {"insert", "update", "upsert", "delete"}


@functools.cache
def after(builder: type, method: str):
    """The builder that ``method`` returns, or None when it ends the query."""
    found = getattr(builder, method)
    if isinstance(found, property):
        return builder
    returned = typing.get_type_hints(found).get("return")
    if returned in BUILDERS:
        return returned
    return builder if getattr(returned, "__name__", "") == "Self" else None


_signature = functools.cache(inspect.signature)


def check_call(builder: type, method: str, args=(), kwargs=None) -> None:
    """Raise what the real client raises for a method or argument it lacks."""
    if not hasattr(builder, method):
        raise AttributeError(f"{builder.__name__!r} object has no attribute {method!r}")
    _signature(getattr(builder, method)).bind(None, *args, **(kwargs or {}))


# ── In-memory stand-ins ─────────────────────────────────────────────────────


def is_query_stand_in(cls: type) -> bool:
    return hasattr(cls, "execute") and not hasattr(cls, "table") and any(hasattr(cls, m) for m in {"select", *WRITES})


def like_the_client(cls: type) -> type:
    """Make an in-memory query class refuse what the real builders refuse."""
    if getattr(cls, "_follows_client", False):
        return cls
    read, fallback = cls.__getattribute__, getattr(cls, "__getattr__", None)

    def __getattribute__(self, name):
        own = read(self, "__dict__")
        if name not in CLIENT_METHODS or not callable(own.get(name, callable)):  # not a call on the client
            return read(self, name)
        builder = own.get("_builder", TABLE)
        if not hasattr(builder, name):
            raise AttributeError(f"{builder.__name__!r} object has no attribute {name!r}")
        try:
            value = read(self, name)
        except AttributeError:
            if fallback is None:
                raise
            value = fallback(self, name)
        if not callable(value) or isinstance(value, cls):
            return value

        def call(*args, **kwargs):
            check_call(builder, name, args, kwargs)
            try:
                result = value(*args, **kwargs)
            finally:
                if name == "execute":  # one object may answer every table() call
                    self.__dict__.pop("_builder", None)
            if name != "execute" and isinstance(result, cls):
                result.__dict__["_builder"] = after(builder, name)
            return result

        return call

    cls.__getattribute__ = __getattribute__
    if fallback is not None:

        def __getattr__(self, name):
            builder = self.__dict__.get("_builder", TABLE)
            if not name.startswith("_") and not hasattr(builder, name):
                raise AttributeError(f"{builder.__name__!r} object has no attribute {name!r}")
            return fallback(self, name)

        cls.__getattr__ = __getattr__
    cls._follows_client = True
    return cls


class ClientMock(MagicMock):
    """A MagicMock database client whose query chains follow the real builders."""

    def __init__(self, *args, _at="client", **kwargs):
        super().__init__(*args, **kwargs)
        self.__dict__["_at"] = _at  # "client", a builder class, or (the result of a call,)

    def __getattr__(self, name):
        at = self.__dict__.get("_at")
        if isinstance(at, type) and not name.startswith("_") and not hasattr(at, name):
            raise AttributeError(f"{at.__name__!r} object has no attribute {name!r}")
        return super().__getattr__(name)

    def _get_child_mock(self, /, **kwargs):
        at, name = self.__dict__.get("_at"), kwargs.get("_new_name") or kwargs.get("name") or ""
        if isinstance(at, tuple):
            child = at[0] if name == "()" else None
        elif isinstance(at, type):
            step = after(at, name) if name in CLIENT_METHODS and hasattr(at, name) else None
            child = step if name == "not_" else (step,)
        else:
            child = {"table": (TABLE,), "from_": (TABLE,), "rpc": (RPC,), "schema": ("client",)}.get(name)
        if child in (None, (None,)):
            return MagicMock(**kwargs)
        return ClientMock(_at=child, **kwargs)


# ── Source scan ─────────────────────────────────────────────────────────────

_FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)
_ARGUMENT = "the query passed in"


def _own_nodes(scope):
    """The nodes of a scope, without the insides of nested functions."""
    todo = list(ast.iter_child_nodes(scope))
    while todo:
        node = todo.pop()
        yield node
        if not isinstance(node, (*_FUNCTIONS, ast.ClassDef)):
            todo += ast.iter_child_nodes(node)


def _parameters(scope) -> dict:
    if not isinstance(scope, _FUNCTIONS):
        return {}
    a = scope.args
    return {p.arg: {_ARGUMENT} for p in (*a.posonlyargs, *a.args, *a.kwonlyargs)}


class _Scan:
    def __init__(self, helpers):
        self.helpers, self.problems, self.followed = helpers, set(), 0

    def kinds(self, node, names, report=False) -> set:
        """The builders an expression can be."""
        if isinstance(node, ast.Name):
            return names.get(node.id, set())
        if isinstance(node, ast.IfExp):
            return self.kinds(node.body, names) | self.kinds(node.orelse, names)
        if isinstance(node, ast.NamedExpr):
            return self.kinds(node.value, names)
        if isinstance(node, ast.Attribute) and node.attr == "not_":
            return self.kinds(node.value, names)
        if not isinstance(node, ast.Call):
            return set()
        called = node.func
        if isinstance(called, ast.Name):
            found = self.helpers.get(called.id, set())
            passed = [k for a in node.args for k in self.kinds(a, names)] if _ARGUMENT in found else []
            return (found - {_ARGUMENT}) | set(passed)
        if not isinstance(called, ast.Attribute):
            return set()
        if called.attr in {"table", "from_"}:
            stored = isinstance(called.value, ast.Attribute) and called.value.attr == "storage"
            return {SyncBucketProxy if stored else TABLE}
        if called.attr == "rpc":
            return {RPC}
        found = set()
        for kind in self.kinds(called.value, names):
            if kind == _ARGUMENT:
                found.add(kind)
                continue
            starred = any(isinstance(a, ast.Starred) for a in node.args) or any(k.arg is None for k in node.keywords)
            try:
                check_call(kind, called.attr, *(() if starred else (node.args, {k.arg: 1 for k in node.keywords})))
            except (AttributeError, TypeError) as exc:
                if starred and isinstance(exc, TypeError):
                    pass
                elif report:
                    self.problems.add((called.end_lineno, str(exc)))
                if isinstance(exc, AttributeError):
                    continue
            self.followed += report
            if kind in BUILDERS and (step := after(kind, called.attr)):
                found.add(step)
        return found

    def names_in(self, scope, outer) -> dict:
        names = {**outer, **_parameters(scope)}
        for _ in range(3):  # a chain can be built up over several assignments
            for node in _own_nodes(scope):
                if isinstance(node, (ast.Assign, ast.AnnAssign, ast.NamedExpr)) and node.value is not None:
                    for target in node.targets if isinstance(node, ast.Assign) else [node.target]:
                        if isinstance(target, ast.Name) and (found := self.kinds(node.value, names)):
                            names[target.id] = names.get(target.id, set()) | found
        return names

    def visit(self, scope, outer) -> None:
        names = self.names_in(scope, outer)
        for node in _own_nodes(scope):
            if isinstance(node, ast.Call):
                self.kinds(node, names, report=True)
            if isinstance(node, (*_FUNCTIONS, ast.ClassDef)):
                self.visit(node, names)


def scan(sources: dict) -> tuple[list, int]:
    """Calls in ``{file name: source}`` that the installed client lacks, and how
    many client calls were followed."""
    trees = {name: ast.parse(text) for name, text in sources.items()}
    helpers: dict = {}
    for _ in range(3):  # a helper can return another helper's query
        for tree in trees.values():
            for fn in ast.walk(tree):
                if isinstance(fn, _FUNCTIONS[:2]):
                    walk = _Scan(helpers)
                    names = walk.names_in(fn, {})
                    for node in _own_nodes(fn):
                        if isinstance(node, ast.Return) and node.value is not None:
                            if found := walk.kinds(node.value, names):
                                helpers[fn.name] = helpers.get(fn.name, set()) | found
    problems, followed = [], 0
    for name, tree in trees.items():
        walk = _Scan(helpers)
        walk.visit(tree, {})
        problems += [f"{name}:{line} {why}" for line, why in sorted(walk.problems)]
        followed += walk.followed
    return problems, followed
