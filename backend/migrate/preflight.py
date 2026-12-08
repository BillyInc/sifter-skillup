"""Read-only preflight: which manifest entries already have their effects in the database.

Production was partly applied by hand, so there is no ledger. Before any ``baseline`` the
operator needs evidence of what exists. This module derives each entry's *detectable effects*
from its SQL text (tables, columns, views, functions, policies, indexes, constraints,
triggers) and from its manifest ``verify_rows`` floors, then asks the catalog whether they
exist. It only ever runs ``SELECT``/``SHOW`` inside a ``BEGIN READ ONLY`` transaction and
refuses to continue unless the server confirms ``transaction_read_only = on``.

Verdict per entry (``present | absent | partial | unknown``):

* ``present``  every checked effect exists, and at least one of them is *strong* evidence;
* ``absent``   no strong effect exists;
* ``partial``  some exist and some do not (or a seed table has rows but fewer than the floor);
* ``unknown``  nothing can be detected from the catalog (data-only SQL, dynamic SQL inside
  ``DO`` blocks, files too large to read) or a check could not run. It is never baselined.

Evidence rules (they only ever make a verdict *less* optimistic):

* an object created by more than one entry, ``CREATE OR REPLACE`` objects and functions
  (whose body the catalog cannot compare) are *weak*: they must exist but prove nothing alone;
* a column declared inline in another entry's ``CREATE TABLE`` counts as a creator of that
  column, so an ``ADD COLUMN IF NOT EXISTS`` of the same column elsewhere is weak evidence
  (inline columns are creator records only; they are not checked as effects of their table);
* an object whose last operation anywhere in the ordered manifest is a ``DROP``/``RENAME`` is
  not expected (a later entry removed it);
* an entry containing a ``DO`` block (effects the catalog cannot enumerate: constraints,
  policies, backfills) is never ``present`` unless at least two strong effects were verified;
* an entry of kind ``destructive`` or ``data_destructive`` (replacement seeds and row
  deleting fixes) is never ``present``: ``verify_rows`` floors are one-sided, so an older
  generation of the same seed would satisfy them and the refreshed replacement would never
  run. They read ``unknown`` and cannot be baselined by the workflow;
* the JSON report holds names, booleans and the manifest's own floors. It holds no row data
  and no exact row counts, so two preflights of an unchanged database hash identically.

The report is canonical JSON (sorted keys); its SHA-256 is what ``baseline-record`` matches.
"""

from __future__ import annotations

import functools
import hashlib
import json
import re
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any, Mapping, Protocol, Sequence

from . import manifest as mf
from . import sqlio, sqltx
from .executor import Executor, ExecutorError

FORMAT = "migrate-preflight/1"
PRESENT, ABSENT, PARTIAL, UNKNOWN = "present", "absent", "partial", "unknown"
VERDICTS = (PRESENT, ABSENT, PARTIAL, UNKNOWN)
YES, NO, SOME, DONT_KNOW = "yes", "no", "partial", "unknown"
MIN_STRONG_WITH_DO_BLOCKS = 2
# Replacement seeds / row-deleting fixes: a one-sided row floor cannot tell the current
# generation from an older one, so these are never reported ``present``.
NEVER_PRESENT_KINDS = ("destructive", "data_destructive")
MAX_PARSE_BYTES = 8 * 1024 * 1024
STATEMENT_TIMEOUT_MS = 120_000
LOCK_TIMEOUT_MS = 5_000

_IDENT = re.compile(r"[a-z_][a-z0-9_]*\Z")
_N = r"(?:[A-Za-z_][A-Za-z0-9_]*\.)?[A-Za-z_][A-Za-z0-9_]*"
_W = r"[A-Za-z_][A-Za-z0-9_]*"


# --------------------------------------------------------------------------- effects


@dataclass(frozen=True)
class Effect:
    """One thing an entry leaves behind that a catalog query can see."""

    type: str  # table | view | column | function | policy | index | constraint | trigger | rows
    schema: str
    name: str
    table: str = ""  # owning relation for column/policy/constraint/trigger
    strength: str = "strong"  # strong | weak
    min_rows: int = 0
    where: tuple[tuple[str, str, tuple[str, ...]], ...] = ()

    @property
    def key(self) -> tuple[str, ...]:
        """Identity used for the final-state and sharing analysis (table and view share one)."""
        kind = "relation" if self.type in ("table", "view") else self.type
        return (kind, self.schema, self.table, self.name)

    @property
    def label(self) -> str:
        if self.type in ("column", "policy", "constraint", "trigger"):
            return f"{self.schema}.{self.table}.{self.name}"
        return f"{self.schema}.{self.name}"


@dataclass(frozen=True)
class _Op:
    action: str  # create | drop
    effect: Effect
    check: bool = (
        True  # False: a creator record only (inline CREATE TABLE column), not an effect
    )


_DATA_START = re.compile(
    r"(INSERT|UPDATE|DELETE|TRUNCATE|COPY|DO|MERGE|CALL|SELECT)\b", re.I
)


def count_data_statements(text: str) -> int:
    """Statements whose effect is data (or dynamic SQL) and so cannot be seen in the catalog."""
    count = 0
    for raw in sqltx.mask(text).split(";"):
        stmt = raw.strip()
        if stmt and _DATA_START.match(stmt):
            count += 1
    return count


def count_do_blocks(text: str) -> int:
    """``DO`` blocks: dynamic SQL whose effects cannot be read from the file."""
    return sum(
        1 for raw in sqltx.mask(text).split(";") if re.match(r"DO\b", raw.strip(), re.I)
    )


def _split_top_level(text: str) -> list[str]:
    parts: list[str] = []
    depth, start = 0, 0
    for i, ch in enumerate(text):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append(text[start:i])
            start = i + 1
    parts.append(text[start:])
    return [p.strip() for p in parts if p.strip()]


def _qualify(name: str, schema: str) -> tuple[str, str]:
    if "." in name:
        head, tail = name.split(".", 1)
        return head.lower(), tail.lower()
    return schema, name.lower()


def extract_ops(text: str, default_schema: str = "skillup_dev") -> list[_Op]:
    """Create/drop operations visible in the SQL text, in file order.

    Comments, strings, quoted identifiers and dollar-quoted bodies are blanked first
    (``sqltx.mask``), so ``DO`` blocks and function bodies are never read as top-level DDL.
    """
    ops: list[_Op] = []
    schema = default_schema
    for raw in sqltx.mask(text).split(";"):
        stmt = " ".join(raw.split())
        if not stmt:
            continue
        up = stmt.upper()
        m = re.match(
            rf"SET (?:LOCAL |SESSION )?SEARCH_PATH (?:TO|=) ({_W})", stmt, re.I
        )
        if m:
            schema = m.group(1).lower()
            continue
        m = re.match(
            rf"CREATE (?:UNLOGGED )?TABLE (?:IF NOT EXISTS )?({_N})", stmt, re.I
        )
        if m:
            s, n = _qualify(m.group(1), schema)
            ops.append(_Op("create", Effect("table", s, n)))
            ops.extend(_inline_create_ops(stmt[m.end() :], s, n))
            continue
        m = re.match(
            rf"CREATE (OR REPLACE )?(?:RECURSIVE )?(?:MATERIALIZED )?VIEW ({_N})",
            stmt,
            re.I,
        )
        if m:
            s, n = _qualify(m.group(2), schema)
            weak = "weak" if m.group(1) else "strong"
            ops.append(_Op("create", Effect("view", s, n, strength=weak)))
            continue
        m = re.match(
            rf"CREATE (?:OR REPLACE )?(?:FUNCTION|PROCEDURE) ({_N})\s*\(", stmt, re.I
        )
        if m:
            s, n = _qualify(m.group(1), schema)
            ops.append(_Op("create", Effect("function", s, n, strength="weak")))
            continue
        m = re.match(rf"CREATE POLICY ({_W}) ON ({_N})", stmt, re.I)
        if m:
            s, t = _qualify(m.group(2), schema)
            ops.append(_Op("create", Effect("policy", s, m.group(1).lower(), t)))
            continue
        m = re.match(
            rf"CREATE (?:UNIQUE )?INDEX (?:CONCURRENTLY )?(?:IF NOT EXISTS )?({_W}) ON (?:ONLY )?({_N})",
            stmt,
            re.I,
        )
        if m:
            s, t = _qualify(m.group(2), schema)
            ops.append(_Op("create", Effect("index", s, m.group(1).lower(), t)))
            continue
        m = re.match(
            rf"CREATE (?:OR REPLACE )?(?:CONSTRAINT )?TRIGGER ({_W}) .*? ON ({_N})",
            stmt,
            re.I,
        )
        if m:
            s, t = _qualify(m.group(2), schema)
            ops.append(_Op("create", Effect("trigger", s, m.group(1).lower(), t)))
            continue
        m = re.match(rf"ALTER TABLE (?:IF EXISTS )?(?:ONLY )?({_N}) (.*)\Z", stmt, re.I)
        if m:
            s, t = _qualify(m.group(1), schema)
            for clause in _split_top_level(m.group(2)):
                ops.extend(_alter_clause_ops(clause, s, t))
            continue
        m = re.match(
            rf"ALTER (?:MATERIALIZED )?VIEW (?:IF EXISTS )?({_N}) RENAME TO", stmt, re.I
        )
        if m:
            s, n = _qualify(m.group(1), schema)
            ops.append(_Op("drop", Effect("view", s, n)))
            continue
        if up.startswith("DROP "):
            ops.extend(_drop_ops(stmt, schema))
    return ops


_TABLE_LEVEL = re.compile(
    r"(?:CONSTRAINT\b|PRIMARY\b|FOREIGN\b|UNIQUE\b|CHECK\b|EXCLUDE\b|LIKE\b)", re.I
)


def _inline_create_ops(rest: str, schema: str, table: str) -> list[_Op]:
    """Columns and named constraints declared inside ``CREATE TABLE t ( ... )``.

    Recorded as creator operations only (``check=False``): they make an ``ADD COLUMN IF NOT
    EXISTS`` of the same column in another entry shared (weak) without adding checks to the
    creating entry.
    """
    rest = rest.strip()
    if not rest.startswith("("):
        return []
    depth, end = 0, -1
    for i, ch in enumerate(rest):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                end = i
                break
    if end < 0:
        return []
    ops: list[_Op] = []
    for item in _split_top_level(rest[1:end]):
        for named in re.finditer(rf"\bCONSTRAINT ({_W})", item, re.I):
            ops.append(
                _Op(
                    "create",
                    Effect("constraint", schema, named.group(1).lower(), table),
                    check=False,
                )
            )
        if _TABLE_LEVEL.match(item):
            continue
        col = re.match(rf"({_W})\s", item + " ")
        if col:
            ops.append(
                _Op(
                    "create",
                    Effect("column", schema, col.group(1).lower(), table),
                    check=False,
                )
            )
    return ops


def _alter_clause_ops(clause: str, schema: str, table: str) -> list[_Op]:
    m = re.match(rf"ADD COLUMN (?:IF NOT EXISTS )?({_W}) ", clause + " ", re.I)
    if not m:
        m = re.match(
            rf"ADD (?!CONSTRAINT\b|PRIMARY\b|FOREIGN\b|UNIQUE\b|CHECK\b|EXCLUDE\b|LIKE\b)({_W}) ",
            clause + " ",
            re.I,
        )
    if m:
        return [_Op("create", Effect("column", schema, m.group(1).lower(), table))]
    m = re.match(rf"ADD CONSTRAINT ({_W})", clause, re.I)
    if m:
        return [_Op("create", Effect("constraint", schema, m.group(1).lower(), table))]
    m = re.match(rf"DROP COLUMN (?:IF EXISTS )?({_W})", clause, re.I)
    if m:
        return [_Op("drop", Effect("column", schema, m.group(1).lower(), table))]
    m = re.match(rf"DROP CONSTRAINT (?:IF EXISTS )?({_W})", clause, re.I)
    if m:
        return [_Op("drop", Effect("constraint", schema, m.group(1).lower(), table))]
    m = re.match(rf"RENAME (?:COLUMN )?({_W}) TO ", clause, re.I)
    if m and not re.match(r"RENAME TO ", clause, re.I):
        return [_Op("drop", Effect("column", schema, m.group(1).lower(), table))]
    if re.match(r"RENAME TO ", clause, re.I):
        return [_Op("drop", Effect("table", schema, table))]
    return []


def _drop_ops(stmt: str, schema: str) -> list[_Op]:
    ops: list[_Op] = []
    m = re.match(
        r"DROP (TABLE|VIEW|MATERIALIZED VIEW) (?:IF EXISTS )?(.*)\Z", stmt, re.I
    )
    if m:
        for item in _split_top_level(m.group(2)):
            n = re.match(_N, item)
            if n:
                s, name = _qualify(n.group(0), schema)
                ops.append(_Op("drop", Effect("table", s, name)))
        return ops
    m = re.match(rf"DROP (?:FUNCTION|PROCEDURE) (?:IF EXISTS )?({_N})", stmt, re.I)
    if m:
        s, name = _qualify(m.group(1), schema)
        return [_Op("drop", Effect("function", s, name))]
    m = re.match(rf"DROP INDEX (?:CONCURRENTLY )?(?:IF EXISTS )?({_N})", stmt, re.I)
    if m:
        s, name = _qualify(m.group(1), schema)
        return [_Op("drop", Effect("index", s, name, ""))]
    m = re.match(rf"DROP (POLICY|TRIGGER) (?:IF EXISTS )?({_W}) ON ({_N})", stmt, re.I)
    if m:
        s, t = _qualify(m.group(3), schema)
        return [_Op("drop", Effect(m.group(1).lower(), s, m.group(2).lower(), t))]
    return ops


# ------------------------------------------------------------------ manifest analysis


@dataclass
class EntryEffects:
    id: str
    kind: str
    effects: list[Effect] = field(default_factory=list)
    superseded: int = 0
    data_statements: int = (
        0  # INSERT/UPDATE/DELETE/DO/...: not verifiable from the catalog
    )
    do_blocks: int = 0  # DO blocks: hidden effects (see decide)
    note: str = ""  # why nothing could be derived (shown in the report)


def _norm_key(effect: Effect) -> tuple[str, ...]:
    if effect.type == "index":
        return ("index", effect.schema, "", effect.name)
    return effect.key


def analyse_manifest(
    manifest: mf.Manifest,
    root: Path,
    schema: str = "skillup_dev",
    max_bytes: int = MAX_PARSE_BYTES,
) -> list[EntryEffects]:
    """Effects of every ordered entry and every single-file ``[[unordered]]`` item."""
    items: list[tuple[str, str, Path | None, tuple[mf.RowCheck, ...], str]] = []
    for entry in manifest.entries:
        files = mf.entry_files(entry, root)
        single = files[0] if (not entry.is_group and len(files) == 1) else None
        note = ""
        if entry.is_group:
            note = "group of parts: only verify_rows can be checked"
        elif single is None:
            note = "source file missing or ambiguous"
        items.append((entry.id, entry.kind, single, entry.verify_rows, note))
    for item in manifest.unordered:
        target = root / item.path
        if target.is_file() and target.name.endswith((".sql", ".sql.gz")):
            items.append((item.path, "unordered", target, (), ""))
        else:
            items.append(
                (item.path, "unordered", None, (), "directory or non-SQL item")
            )

    per_entry: list[tuple[EntryEffects, list[_Op]]] = []
    for ident, kind, path, rows, note in items:
        result = EntryEffects(ident, kind, note=note)
        ops: list[_Op] = []
        if path is not None:
            raw = sqlio.read_capped(path, max_bytes)
            if raw is None:
                result.note = f"file larger than {max_bytes} bytes: not parsed"
            else:
                sql_text = sqlio.normalise_bytes(raw).decode("utf-8", "replace")
                ops = extract_ops(sql_text, schema)
                result.data_statements = count_data_statements(sql_text)
                result.do_blocks = count_do_blocks(sql_text)
        for check in rows:
            result.effects.append(
                Effect(
                    "rows",
                    schema,
                    check.table,
                    min_rows=check.min_rows,
                    where=check.where,
                )
            )
        per_entry.append((result, ops))

    # Final state of every object across the ORDERED entries (a later DROP supersedes).
    last_action: dict[tuple[str, ...], str] = {}
    creators: dict[tuple[str, ...], set[str]] = {}
    ordered_ids = {e.id for e in manifest.entries}
    for result, ops in per_entry:
        for op in ops:
            key = _norm_key(op.effect)
            if result.id in ordered_ids:  # the order of unordered files is unknown
                last_action[key] = op.action
            if op.action == "create":
                creators.setdefault(key, set()).add(result.id)

    def dead(effect: Effect) -> bool:
        if last_action.get(_norm_key(effect)) == "drop":
            return True
        if effect.table:
            return (
                last_action.get(("relation", effect.schema, "", effect.table)) == "drop"
            )
        return False

    for result, ops in per_entry:
        seen: set[tuple[str, ...]] = set()
        for op in ops:
            if op.action != "create" or not op.check:
                continue
            key = _norm_key(op.effect)
            if key in seen:
                continue
            seen.add(key)
            if dead(op.effect):
                result.superseded += 1
                continue
            effect = op.effect
            if len(creators.get(key, ())) > 1 and effect.strength == "strong":
                effect = replace(
                    effect, strength="weak"
                )  # shared: proves nothing alone
            result.effects.append(effect)
    return [r for r, _ in per_entry]


# --------------------------------------------------------------------------- catalog


class Catalog(Protocol):
    def relation_kind(self, schema: str, name: str) -> str | None: ...
    def column_exists(self, schema: str, table: str, column: str) -> bool: ...
    def function_exists(self, schema: str, name: str) -> bool: ...
    def policy_exists(self, schema: str, table: str, name: str) -> bool: ...
    def index_exists(self, schema: str, name: str) -> bool: ...
    def constraint_exists(self, schema: str, table: str, name: str) -> bool: ...
    def trigger_exists(self, schema: str, table: str, name: str) -> bool: ...
    def count_rows(self, effect: Effect) -> int | None: ...


_SAVEPOINT = "SAVEPOINT preflight_check"
_ROLLBACK_TO = "ROLLBACK TO SAVEPOINT preflight_check"
_RELEASE = "RELEASE SAVEPOINT preflight_check"
SAVEPOINT_STATEMENTS = (_SAVEPOINT, _ROLLBACK_TO, _RELEASE)


def _checked(fn: Any) -> Any:
    @functools.wraps(fn)
    def inner(self: "PgCatalog", *args: Any, **kwargs: Any) -> Any:
        return self._guarded(lambda: fn(self, *args, **kwargs))

    return inner


class PgCatalog:
    """Catalog lookups through ``pg_catalog`` only (to be independent of role privileges).

    Every public check runs inside its own ``SAVEPOINT`` so a failing query (permission,
    timeout) is rolled back alone: that check reads ``unknown`` and the read-only
    transaction stays usable for the others. Savepoints write nothing.
    """

    def __init__(self, executor: Executor) -> None:
        self._ex = executor
        self._depth = 0

    def _guarded(self, fn: Any) -> Any:
        if (
            self._depth
        ):  # nested call (count_rows -> relation_kind): outer savepoint covers it
            return fn()
        self._ex.execute(_SAVEPOINT)
        self._depth += 1
        try:
            result = fn()
        except ExecutorError:
            try:
                self._ex.execute(_ROLLBACK_TO)
            except ExecutorError:
                pass  # the connection is gone: every later check reads unknown too
            raise
        finally:
            self._depth -= 1
        self._ex.execute(_RELEASE)
        return result

    def _one(self, sql: str, params: Sequence[Any]) -> bool:
        if not sql.lstrip().upper().startswith("SELECT"):
            raise RuntimeError("preflight is SELECT-only")
        return bool(self._ex.query(sql, params))

    @_checked
    def relation_kind(self, schema: str, name: str) -> str | None:
        rows = self._ex.query(
            "SELECT c.relkind FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n "
            "ON n.oid = c.relnamespace WHERE n.nspname = %s AND c.relname = %s "
            "AND c.relkind IN ('r', 'p', 'v', 'm', 'f')",
            (schema, name),
        )
        return str(rows[0][0]) if rows else None

    @_checked
    def column_exists(self, schema: str, table: str, column: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c "
            "ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = %s AND c.relname = %s AND a.attname = %s "
            "AND a.attnum > 0 AND NOT a.attisdropped",
            (schema, table, column),
        )

    @_checked
    def function_exists(self, schema: str, name: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n "
            "ON n.oid = p.pronamespace WHERE n.nspname = %s AND p.proname = %s",
            (schema, name),
        )

    @_checked
    def policy_exists(self, schema: str, table: str, name: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c "
            "ON c.oid = p.polrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = %s AND c.relname = %s AND p.polname = %s",
            (schema, table, name),
        )

    @_checked
    def index_exists(self, schema: str, name: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n "
            "ON n.oid = c.relnamespace WHERE n.nspname = %s AND c.relname = %s "
            "AND c.relkind IN ('i', 'I')",
            (schema, name),
        )

    @_checked
    def constraint_exists(self, schema: str, table: str, name: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c "
            "ON c.oid = k.conrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = %s AND c.relname = %s AND k.conname = %s",
            (schema, table, name),
        )

    @_checked
    def trigger_exists(self, schema: str, table: str, name: str) -> bool:
        return self._one(
            "SELECT 1 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c "
            "ON c.oid = t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = %s AND c.relname = %s AND t.tgname = %s "
            "AND NOT t.tgisinternal",
            (schema, table, name),
        )

    @_checked
    def count_rows(self, effect: Effect) -> int | None:
        if self.relation_kind(effect.schema, effect.name) is None:
            return 0  # no table, so no rows (never query a missing table: it aborts the txn)
        if not _IDENT.match(effect.schema) or not _IDENT.match(effect.name):
            return None
        sql = f"SELECT count(*) FROM {effect.schema}.{effect.name}"
        params: list[str] = []
        clauses: list[str] = []
        for column, op, values in effect.where:
            if not _IDENT.match(column) or op not in ("=", "like", "in"):
                return None
            if op == "in":
                clauses.append(f"{column} IN ({', '.join(['%s'] * len(values))})")
            elif op == "like":
                clauses.append(f"{column} LIKE %s")
            else:
                clauses.append(f"{column} = %s")
            params.extend(values)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        return int(self._ex.query(sql, params)[0][0])


def check_effect(catalog: Catalog, effect: Effect) -> tuple[str, dict[str, Any]]:
    """Result (``yes|no|partial|unknown``) and the report fields for one effect."""
    detail: dict[str, Any] = {
        "type": effect.type,
        "object": effect.label,
        "strength": effect.strength,
    }
    try:
        if effect.type == "rows":
            count = catalog.count_rows(effect)
            detail["floor"] = effect.min_rows
            if count is None:
                return DONT_KNOW, detail
            detail["meets_floor"] = count >= effect.min_rows
            detail["nonempty"] = count > 0
            if count >= effect.min_rows:
                return YES, detail
            return (SOME if count > 0 else NO), detail
        if effect.type in ("table", "view"):
            kind = catalog.relation_kind(effect.schema, effect.name)
            found = kind is not None
        elif effect.type == "column":
            found = catalog.column_exists(effect.schema, effect.table, effect.name)
        elif effect.type == "function":
            found = catalog.function_exists(effect.schema, effect.name)
        elif effect.type == "policy":
            found = catalog.policy_exists(effect.schema, effect.table, effect.name)
        elif effect.type == "index":
            found = catalog.index_exists(effect.schema, effect.name)
        elif effect.type == "constraint":
            found = catalog.constraint_exists(effect.schema, effect.table, effect.name)
        elif effect.type == "trigger":
            found = catalog.trigger_exists(effect.schema, effect.table, effect.name)
        else:
            return DONT_KNOW, detail
    except ExecutorError:
        return DONT_KNOW, detail
    return (YES if found else NO), detail


def decide(
    results: Sequence[tuple[Effect, str]], do_blocks: int = 0
) -> tuple[str, str]:
    """Verdict and a short reason from ``(effect, yes|no|partial|unknown)`` pairs.

    ``do_blocks`` is the number of ``DO`` blocks in the entry's SQL: their effects are
    invisible, so with fewer than two strong effects verified an all-``yes`` result is
    downgraded from ``present`` to ``unknown``.
    """
    if not results:
        return UNKNOWN, "no effect that a catalog query can detect"
    if any(r == DONT_KNOW for _, r in results):
        return UNKNOWN, "a catalog check could not run"
    strong = [(e, r) for e, r in results if e.strength == "strong"]
    if not strong:
        return UNKNOWN, "only weak evidence (shared, replaced or function objects)"
    if all(r == YES for _, r in results):
        if do_blocks and len(strong) < MIN_STRONG_WITH_DO_BLOCKS:
            return (
                UNKNOWN,
                "DO block(s) hide effects the catalog cannot check and fewer than "
                f"{MIN_STRONG_WITH_DO_BLOCKS} strong effects were verified",
            )
        return PRESENT, "every detectable effect exists"
    if all(r == NO for _, r in strong):
        return ABSENT, "no strong effect exists"
    return PARTIAL, "some detectable effects exist and some do not"


# ---------------------------------------------------------------------------- report


@dataclass(frozen=True)
class Report:
    document: dict[str, Any]
    text: str  # canonical JSON, newline-terminated
    sha256: str

    def verdicts(self) -> dict[str, str]:
        return {e["id"]: e["verdict"] for e in self.document["entries"]}

    def reasons(self) -> dict[str, str]:
        return {e["id"]: e["reason"] for e in self.document["entries"]}


def render(document: Mapping[str, Any]) -> Report:
    text = json.dumps(document, indent=2, sort_keys=True) + "\n"
    return Report(
        dict(document), text, hashlib.sha256(text.encode("utf-8")).hexdigest()
    )


def build_report(
    manifest: mf.Manifest,
    root: Path,
    catalog: Catalog,
    schema: str = "skillup_dev",
) -> Report:
    entries: list[dict[str, Any]] = []
    for analysed in analyse_manifest(manifest, root, schema):
        checked: list[tuple[Effect, str]] = []
        details: list[dict[str, Any]] = []
        for effect in analysed.effects:
            result, detail = check_effect(catalog, effect)
            detail["result"] = result
            checked.append((effect, result))
            details.append(detail)
        verdict, reason = decide(checked)
        if verdict == PRESENT and analysed.kind in NEVER_PRESENT_KINDS:
            verdict, reason = (
                UNKNOWN,
                f"kind {analysed.kind}: a row floor cannot prove the current "
                "replacement generation was applied; never baselinable",
            )
        elif verdict == PRESENT:
            verdict, reason = decide(checked, analysed.do_blocks)
        if verdict == UNKNOWN and analysed.note and not checked:
            reason = analysed.note
        entries.append(
            {
                "id": analysed.id,
                "kind": analysed.kind,
                "verdict": verdict,
                "reason": reason,
                "effects_checked": len(checked),
                "effects_found": sum(1 for _, r in checked if r == YES),
                "effects_superseded": analysed.superseded,
                "unverified_data_statements": analysed.data_statements,
                "do_blocks": analysed.do_blocks,
                "details": details,
            }
        )
    counts = {v: sum(1 for e in entries if e["verdict"] == v) for v in VERDICTS}
    document = {
        "format": FORMAT,
        "schema": schema,
        "read_only": True,
        "entry_count": len(entries),
        "verdict_counts": counts,
        "entries": entries,
    }
    return render(document)


def run_preflight(
    manifest: mf.Manifest, root: Path, executor: Executor, schema: str = "skillup_dev"
) -> Report:
    """Build the report inside one read-only transaction; always rolled back."""
    if not _IDENT.match(schema):
        raise ExecutorError(f"unsafe schema name: {schema!r}")
    executor.begin(read_only=True)
    try:
        flag = executor.query("SHOW transaction_read_only")
        if not flag or str(flag[0][0]).lower() != "on":
            raise ExecutorError(
                "preflight refused: the server did not confirm a read-only transaction"
            )
        executor.set_timeouts(LOCK_TIMEOUT_MS, STATEMENT_TIMEOUT_MS)
        return build_report(manifest, root, PgCatalog(executor), schema)
    finally:
        executor.rollback()


def load_report(text: str) -> dict[str, Any]:
    document = json.loads(text)
    if not isinstance(document, dict) or document.get("format") != FORMAT:
        raise ValueError(f"not a {FORMAT} document")
    return document


def format_table(report: Report) -> str:
    lines = [f"{'verdict':<8} {'found':>9}  entry"]
    for e in report.document["entries"]:
        found = f"{e['effects_found']}/{e['effects_checked']}"
        lines.append(f"{e['verdict']:<8} {found:>9}  {e['id']}")
    counts = report.document["verdict_counts"]
    lines.append(", ".join(f"{k}: {counts[k]}" for k in VERDICTS))
    return "\n".join(lines)
