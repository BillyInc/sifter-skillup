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
* an object (constraint, policy, index, trigger, column, table) that the SAME file also drops
  (``DROP ... IF EXISTS`` followed by a re-create: the idiom for changing a definition) is
  *weak*: the catalog only knows the name, not the definition, so an older generation of the
  object would satisfy the check. Objects on a table the file drops are weak for the same reason;
* unnamed inline constraints (column-level and table-level ``CHECK``/``UNIQUE``/``PRIMARY KEY``/
  ``REFERENCES``/``FOREIGN KEY``) are recorded as creators under the name Postgres gives them
  (see ``make_object_name``); one whose name cannot be derived reliably is recorded as a
  wildcard creator that makes every constraint effect on that table in other entries weak;
* an object whose last operation anywhere in the ordered manifest is a ``DROP``/``RENAME`` is
  not expected (a later entry removed it);
* an entry whose DDL uses a quoted identifier or ``LIKE ... INCLUDING`` (names or copied
  objects the parser cannot read) is never ``present``: such statements are skipped, not guessed;
* an entry the parser cannot read (group of parts, file over the size cap, directory) is
  ``unparsed``: the baseline workflow can never record it (it needs ``--ack-unverified``);
* an entry containing a ``DO`` block (effects the catalog cannot enumerate: constraints,
  policies, backfills) is never ``present`` unless at least two strong effects were verified;
* an entry of kind ``destructive`` or ``data_destructive`` (replacement seeds and row
  deleting fixes) is never ``present``: ``verify_rows`` floors are one-sided, so an older
  generation of the same seed would satisfy them and the refreshed replacement would never
  run. They read ``unknown`` and cannot be baselined by the workflow;
* ``present`` is advisory, name-level evidence only (``ADVISORY``). Known limit: an OLDER
  generation of the same file reads ``present`` when its object names all exist, because
  definitions are not compared. That covers CHECK value lists, view and function bodies, column
  types, defaults and inline constraints (history: ``migration_career_resources_v1`` widened a
  CHECK value list, ``migration_role_tools`` rewrote a CHECK, ``migration_student_pipeline_live``
  added view columns). Inline columns of an entry's own ``CREATE TABLE`` ARE checked for
  existence (that closes the added-column case); its inline constraints are not
  (``inline_unchecked``). An operator reviews the file by hand before naming it in
  ``baseline_ids``;
* a ``DROP SCHEMA`` or ``ALTER SCHEMA ... RENAME`` anywhere in the manifest makes every
  object in that schema weak (what exists under the name may be an older generation);
* the unverified-statement count is an ALLOW-list (``count_data_statements``): every statement
  other than transaction control and ``SET``/``RESET`` that ``extract_ops`` does not model
  completely counts, so it forces ``--ack-unverified`` and can never be baselined silently.
  That covers data and ``DO``, ``GRANT``/``REVOKE``, ``ENABLE ROW LEVEL SECURITY``, ``ALTER
  COLUMN ...``, ``ALTER VIEW ... SET (...)``, ``COMMENT ON``, ``OWNER TO``, ``ALTER FUNCTION``,
  ``ALTER PUBLICATION``, ``REPLICA IDENTITY``, ``SET SCHEMA``, ``CREATE TYPE/EXTENSION/RULE/
  SEQUENCE/DOMAIN``, ``CREATE TABLE ... AS``, ``CREATE SCHEMA ... CREATE ...``, ``ENABLE
  TRIGGER``, ``VALIDATE``/``ALTER CONSTRAINT`` and any other form the parser does not know;
  each unmodelled ``ALTER TABLE`` clause counts once;
* the JSON report holds names, booleans and the manifest's own floors. It holds no row data
  and no exact row counts, so two preflights of an unchanged database hash identically.

The report is canonical JSON (sorted keys); its SHA-256 is what ``baseline-record`` matches.
"""

from __future__ import annotations

import bisect
import functools
import hashlib
import json
import re
import zlib
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any, Callable, Mapping, Protocol, Sequence

from . import manifest as mf
from . import sqlio, sqltx
from .executor import Executor, ExecutorError

FORMAT = "migrate-preflight/1"
# Printed beside every ``present`` verdict and by ``baseline-record``: what ``present`` means.
ADVISORY = (
    "name-level evidence only (object names exist; definitions, column types and "
    "inline constraints are not compared)"
)
REVIEW_REMINDER = (
    "present is advisory: review the entry's SQL file by hand before naming it in "
    "baseline_ids (an older generation of the same file passes a name check)"
)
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

NAMEDATALEN = 64  # Postgres identifier limit is NAMEDATALEN - 1 = 63 bytes
WILDCARD = (
    "*"  # constraint name of a creator whose auto-generated name cannot be derived
)

_IDENT = re.compile(r"[a-z_][a-z0-9_$]*\Z")
# ``$`` is legal after the first character of an unquoted identifier (``t$1``)
_W = r"[A-Za-z_][A-Za-z0-9_$]*"
_N = rf"(?:{_W}\.)?{_W}"


# --------------------------------------------------------------------------- effects


@dataclass(frozen=True)
class Effect:
    """One thing an entry leaves behind that a catalog query can see."""

    type: str  # table | view | column | function | policy | index | constraint | trigger | schema | rows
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
    check: bool = True  # False: a creator record only (inline CREATE TABLE constraint), not an effect
    inline: bool = False  # declared inside the entry's own CREATE TABLE ( ... )
    rename: bool = (
        False  # a drop that is the OLD name of a RENAME: the new name is not modelled
    )


# Statements that change nothing the catalog check could be asked about: transaction control
# and session settings. EVERY other statement must be fully modelled by ``extract_ops`` (see
# ``_analyse``) or it is counted as unverified: this is an ALLOW-list, so a statement form the
# parser has never heard of (``ALTER FUNCTION``, ``CREATE TYPE``, ``REPLICA IDENTITY``, ...) is
# counted by default instead of being silently ignored.
_EXEMPT_STATEMENT = re.compile(
    r"(?:BEGIN|COMMIT|ROLLBACK|START|END|ABORT|SET|RESET)\b", re.I
)


def count_data_statements(text: str, default_schema: str = "skillup_dev") -> int:
    """Statements (and ``ALTER TABLE`` clauses) whose effect the catalog check cannot see.

    ALLOW-list: transaction control (``BEGIN``/``COMMIT``/``ROLLBACK``/``START``) and ``SET``/
    ``RESET`` are not counted, and neither is a statement ``extract_ops`` models completely
    (``CREATE TABLE/VIEW/FUNCTION/INDEX/POLICY/TRIGGER/SCHEMA``, ``ALTER TABLE`` clauses that
    add/drop/rename a column or constraint, the ``DROP`` forms it handles, the ``RENAME``
    forms). Everything else counts: data (``INSERT``/``UPDATE``/``DO``/``SELECT``/...), ``GRANT``/
    ``REVOKE``, ``COMMENT ON``, ``ALTER FUNCTION``, ``ALTER PUBLICATION``, ``REPLICA IDENTITY``,
    ``SET SCHEMA``, ``CREATE TYPE/EXTENSION/RULE/SEQUENCE``, ``CREATE TABLE ... AS``,
    ``CREATE SCHEMA ... CREATE TABLE``, ``ENABLE TRIGGER``, ``VALIDATE CONSTRAINT``,
    ``ALTER COLUMN ...``, ``ENABLE ROW LEVEL SECURITY``, ``OWNER TO`` and any statement with a
    quoted identifier. Each unmodelled ``ALTER TABLE`` clause counts once.
    """
    return _analyse(text, default_schema)[1]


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


# The schema an unqualified name lands in after ``RESET search_path`` / ``... DEFAULT``: not a
# valid identifier, so it can never collide with a real schema. It stays on the op: the
# real schema is unknown, so ``analyse_manifest`` matches it against every schema.
_RESET_SCHEMA = "\x00reset"


def _qualify(name: str, schema: str) -> tuple[str, str]:
    """``(schema, name)``, folded to lower case and clipped to 63 bytes like the server does."""
    if "." in name:
        head, tail = name.split(".", 1)
        return _ident(head), _ident(tail)
    return schema, _ident(name)


def _schema_effect(name: str) -> Effect:
    """A schema as an object: ``schema`` is its own name (never checked, only analysed)."""
    ident = _ident(name)
    return Effect("schema", ident, ident)


_DDL_HEAD = re.compile(r"\s*(?:CREATE|ALTER|DROP)\b", re.I)


def _statements(text: str) -> list[tuple[str, bool]]:
    """``(masked statement, defines_objects_with_quoted_identifier)`` for each ``;`` piece.

    The second flag is true for a ``CREATE``/``ALTER``/``DROP`` statement that holds a quoted
    identifier: masking blanks it, so the name that statement defines cannot be read.
    """
    masked = sqltx.mask(text)
    starts = [start for start, _ in sqltx.quoted_identifier_spans(text)]
    out: list[tuple[str, bool]] = []
    position = 0
    for raw in masked.split(";"):
        end = position + len(raw)
        first = bisect.bisect_left(starts, position)
        quoted = first < len(starts) and starts[first] < end
        out.append((raw, quoted and bool(_DDL_HEAD.match(raw))))
        position = end + 1
    return out


def blind_spots(text: str) -> list[str]:
    """Reasons an entry's effects cannot be read from its text (it is then never ``present``).

    * a quoted identifier in a ``CREATE``/``ALTER``/``DROP`` statement (the name is blanked by
      masking: that statement is skipped, never guessed);
    * ``CREATE TABLE ... (LIKE other INCLUDING ...)``: constraints, defaults and indexes are
      copied from a table the entry does not name as a creator.
    """
    reasons: set[str] = set()
    for raw, quoted in _statements(text):
        if quoted:
            reasons.add("quoted identifier in DDL: the object names cannot be read")
        stmt = " ".join(raw.split())
        if re.match(r"CREATE (?:UNLOGGED )?TABLE\b", stmt, re.I) and re.search(
            r"\bLIKE\b[^,()]*\bINCLUDING\b", stmt, re.I
        ):
            reasons.add(
                "CREATE TABLE ... LIKE ... INCLUDING copies objects not recorded"
            )
    return sorted(reasons)


def extract_ops(text: str, default_schema: str = "skillup_dev") -> list[_Op]:
    """Create/drop operations visible in the SQL text, in file order.

    See ``_analyse``; this is its operations half.
    """
    return _analyse(text, default_schema)[0]


def _blank_nested(text: str) -> str:
    """``text`` with everything inside parentheses blanked (depth 0 survives)."""
    depth = 0
    out: list[str] = []
    for ch in text:
        if ch == "(":
            depth += 1
            out.append("(")
        elif ch == ")":
            depth = max(depth - 1, 0)
            out.append(")")
        else:
            out.append(" " if depth else ch)
    return "".join(out)


def _analyse(text: str, default_schema: str = "skillup_dev") -> tuple[list[_Op], int]:
    """``(operations, unverified)``: create/drop operations and how many statements/clauses
    are NOT fully modelled by them (``count_data_statements``).

    Comments, strings, quoted identifiers and dollar-quoted bodies are blanked first
    (``sqltx.mask``), so ``DO`` blocks and function bodies are never read as top-level DDL.
    A DDL statement that contains a quoted identifier is skipped (see ``blind_spots``).
    """
    ops: list[_Op] = []
    unverified = 0
    schema = default_schema
    for raw, quoted in _statements(text):
        stmt = " ".join(raw.split())
        if not stmt:
            continue
        if quoted:  # the name is blanked by masking: skipped, never guessed
            unverified += 1
            continue
        up = stmt.upper()
        m = re.match(
            rf"SET (?:LOCAL |SESSION )?SEARCH_PATH (?:TO|=) ({_W})", stmt, re.I
        )
        if m and m.group(1).lower() != "default":
            schema = m.group(
                1
            ).lower()  # the first listed schema, as the server uses it
            if stmt[
                m.end() :
            ].strip():  # ``TO a, b``: more than the recognised bare word
                unverified += 1
            continue
        if (
            re.match(r"(?:SET|RESET)\b", stmt, re.I)
            and re.search(r"\b(?:SEARCH_PATH|SCHEMA)\b", stmt, re.I)
            or re.match(r"RESET\s+ALL\b", stmt, re.I)
        ):
            if re.match(r"RESET\b", stmt, re.I) or re.search(
                r"\bTO\s+DEFAULT\b|=\s*DEFAULT\b", stmt, re.I
            ):
                # the path is back at the server's default, which this file cannot see: the
                # schema from an earlier SET is stale and the caller's schema is only a guess.
                # Unqualified objects from here on are attributed by the sentinel and demoted
                # below, until a recognised ``SET search_path`` establishes a schema again.
                schema = _RESET_SCHEMA
            # quoted / DEFAULT / FROM CURRENT / list / RESET forms: the schema later statements
            # land in is no longer known, so the statement is counted, never guessed
            unverified += 1
            continue
        m = re.match(
            rf"CREATE (?:UNLOGGED )?TABLE (?:IF NOT EXISTS )?({_N})", stmt, re.I
        )
        if m and m.group(1).lower() not in _KEYWORDS_NOT_NAMES:
            s, n = _qualify(m.group(1), schema)
            ops.append(_Op("create", Effect("table", s, n)))
            rest = stmt[m.end() :]
            if re.search(r"\bAS\b", _blank_nested(rest), re.I) or re.match(
                r"\s*OF\b", rest, re.I
            ):
                unverified += (
                    1  # CREATE TABLE ... AS SELECT / OF type: rows or columns unread
                )
            ops.extend(_inline_create_ops(rest, s, n))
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
            rf"CREATE (OR REPLACE )?(?:CONSTRAINT )?TRIGGER ({_W}) .*? ON ({_N})",
            stmt,
            re.I,
        )
        if m:
            s, t = _qualify(m.group(3), schema)
            weak = (
                "weak" if m.group(1) else "strong"
            )  # OR REPLACE: the body is not compared
            ops.append(
                _Op(
                    "create", Effect("trigger", s, m.group(2).lower(), t, strength=weak)
                )
            )
            continue
        m = re.match(rf"CREATE SCHEMA (?:IF NOT EXISTS )?({_W})", stmt, re.I)
        if m and m.group(1).lower() not in _KEYWORDS_NOT_NAMES | {"authorization"}:
            ops.append(_Op("create", _schema_effect(m.group(1)), check=False))
            if re.search(r"\b(?:CREATE|GRANT)\b", stmt[m.end() :], re.I):
                unverified += (
                    1  # CREATE SCHEMA foo CREATE TABLE ...: elements are not read
                )
            continue
        m = re.match(rf"ALTER SCHEMA ({_W}) RENAME TO ", stmt, re.I)
        if m:  # the name now belongs to nothing (or to a later CREATE SCHEMA)
            ops.append(_Op("drop", _schema_effect(m.group(1)), rename=True))
            continue
        m = re.match(rf"ALTER POLICY ({_W}) ON ({_N}) RENAME TO ", stmt, re.I)
        if m:
            s, t = _qualify(m.group(2), schema)
            ops.append(
                _Op("drop", Effect("policy", s, m.group(1).lower(), t), rename=True)
            )
            continue
        m = re.match(rf"ALTER TRIGGER ({_W}) ON ({_N}) RENAME TO ", stmt, re.I)
        if m:
            s, t = _qualify(m.group(2), schema)
            ops.append(
                _Op("drop", Effect("trigger", s, m.group(1).lower(), t), rename=True)
            )
            continue
        m = re.match(rf"ALTER INDEX (?:IF EXISTS )?({_N}) RENAME TO ({_W})", stmt, re.I)
        if m:
            s, name = _qualify(m.group(1), schema)
            ops.append(_Op("drop", Effect("index", s, name, ""), rename=True))
            ops.append(_rename_destination(Effect("index", s, _ident(m.group(2)), "")))
            continue
        m = re.match(rf"ALTER TABLE (?:IF EXISTS )?(?:ONLY )?({_N}) (.*)\Z", stmt, re.I)
        if m and m.group(1).lower() not in _KEYWORDS_NOT_NAMES:
            s, t = _qualify(m.group(1), schema)
            for clause in _split_top_level(m.group(2)):
                clause_ops = _alter_clause_ops(clause, s, t)
                if not clause_ops:
                    unverified += (
                        1  # a clause that produces no operation is not modelled
                    )
                # an UNNAMED constraint added later (ADD UNIQUE (a), ADD COLUMN x int UNIQUE):
                # only a creator record exists (check=False), nothing is verified
                unverified += sum(
                    1
                    for op in clause_ops
                    if op.action == "create"
                    and op.effect.type == "constraint"
                    and not op.check
                    and not op.inline
                    and not op.rename
                )
                ops.extend(clause_ops)
            continue
        m = re.match(
            rf"ALTER (?:MATERIALIZED )?VIEW (?:IF EXISTS )?({_N}) RENAME TO ({_W})",
            stmt,
            re.I,
        )
        if m:
            s, n = _qualify(m.group(1), schema)
            ops.append(_Op("drop", Effect("view", s, n), rename=True))
            ops.append(_rename_destination(Effect("view", s, _ident(m.group(2)))))
            continue
        if up.startswith("DROP "):
            dropped, unread = _drop_ops(stmt, schema)
            ops.extend(dropped)
            unverified += unread
            continue
        if not _EXEMPT_STATEMENT.match(stmt):
            unverified += 1
    # A DROP / RENAME leaves an end state (the object is absent) the catalog check never
    # asserts. It is modelled only by the re-create idiom: the same file creates the object.
    # A RENAME is different: its NEW name is only a creator record (never checked, and it
    # does not count as a re-create), so the old name being re-created in the file does
    # not make it verified. Every rename counts.
    created = {
        _norm_key(op.effect) for op in ops if op.action == "create" and not op.rename
    }
    unverified += sum(
        1
        for op in ops
        if op.action == "drop" and (op.rename or _norm_key(op.effect) not in created)
    )
    # An unqualified name after a search_path reset lives in a schema the file cannot
    # name. It keeps the ``_RESET_SCHEMA`` sentinel (never a guessed schema) and is never
    # checked: ``analyse_manifest`` treats it as a possible competitor for the same name in
    # EVERY schema, and never lets it supersede anything.
    resolved: list[_Op] = []
    for op in ops:
        if op.effect.schema == _RESET_SCHEMA and op.action == "create" and op.check:
            unverified += 1
            op = replace(op, check=False)
        resolved.append(op)
    return resolved, unverified


_TABLE_LEVEL = re.compile(
    r"(?:CONSTRAINT\b|PRIMARY\b|FOREIGN\b|UNIQUE\b|CHECK\b|EXCLUDE\b|LIKE\b)", re.I
)
_KEYWORDS_NOT_NAMES = frozenset({"if", "not", "exists", "only", "column"})


def _ident(name: str) -> str:
    """Folded, 63-byte-truncated identifier (what Postgres stores for an unquoted name)."""
    return name.lower()[: NAMEDATALEN - 1]


def make_object_name(name1: str, name2: str | None, label: str) -> str:
    """Postgres ``makeObjectName``: ``name1_name2_label`` clipped to 63 bytes.

    The suffix is never cut; when the parts do not fit, the *longer* of ``name1``/``name2``
    loses a character at a time (ties cut ``name2``), exactly as the server does.
    """
    overhead = len(label) + 1 + (1 if name2 else 0)
    available = NAMEDATALEN - 1 - overhead
    n1, n2 = len(name1), len(name2 or "")
    while n1 + n2 > available:
        if n1 > n2:
            n1 -= 1
        else:
            n2 -= 1
    middle = f"_{(name2 or '')[:n2]}" if name2 else ""
    return f"{name1[:n1]}{middle}_{label}"


def _columns_addition(columns: Sequence[str]) -> str:
    """``ChooseIndexNameAddition``: column names joined with ``_``, at most 63 bytes."""
    return "_".join(columns)[: NAMEDATALEN - 1]


class _AutoNames:
    """Auto-generated constraint names of one table (``ChooseConstraintName``).

    A name already taken (by a named constraint of the same statement, or by an earlier
    auto-name) gets ``1``, ``2``, ... appended to the *label*: ``t_a_check``, ``t_a_check1``.
    Rules implemented (verified against a real server by ``test_migrate_preflight_realpg``)::

        PRIMARY KEY (...)             <table>_pkey
        UNIQUE  (c1, c2) / col UNIQUE <table>_<c1>_<c2>_key / <table>_<col>_key
        FOREIGN KEY (c1, c2) / col REFERENCES   <table>_<c1>_<c2>_fkey / <table>_<col>_fkey
        CHECK (expr)                  <table>_<col>_check when expr mentions exactly one
                                      distinct column of the table, else <table>_check
    """

    def __init__(self, table: str, taken: Sequence[str] = ()) -> None:
        self.table = table
        self.taken = set(taken)

    def choose(self, middle: str | None, label: str) -> str:
        counter = 0
        while True:
            name = make_object_name(
                self.table, middle, label if not counter else f"{label}{counter}"
            )
            if name not in self.taken:
                self.taken.add(name)
                return name
            counter += 1


def _balanced(text: str, start: int) -> tuple[str, int] | None:
    """Text inside the parenthesis opening at ``text[start]`` and the index after it."""
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "(":
            depth += 1
        elif text[i] == ")":
            depth -= 1
            if depth == 0:
                return text[start + 1 : i], i + 1
    return None


def _first_paren_columns(text: str) -> list[str] | None:
    """Plain column names of the first ``( ... )`` group; ``None`` if any is not a plain name."""
    open_at = text.find("(")
    group = _balanced(text, open_at) if open_at >= 0 else None
    if group is None:
        return None
    names = [part.strip() for part in group[0].split(",")]
    if not names or any(not re.fullmatch(_W, n) for n in names):
        return None
    return [_ident(n) for n in names]


def _check_column(expr: str, columns: set[str] | None) -> tuple[bool, str | None]:
    """``(reliable, column)``: the single column ``expr`` mentions, if the table is known."""
    if columns is None:
        return False, None
    found = {
        _ident(w)  # the server truncates names in expressions to 63 bytes too
        for w in re.findall(r"(?<![\w.:$])([A-Za-z_][\w$]*)(?![\w$])(?!\s*\()", expr)
        if _ident(w) in columns
    }
    return True, (next(iter(found)) if len(found) == 1 else None)


def _auto_constraint_ops(
    kind: str,
    detail: str,
    schema: str,
    table: str,
    names: _AutoNames,
    column: str | None,
    columns: set[str] | None,
) -> list[_Op]:
    """Creator records for one UNNAMED constraint clause.

    ``kind`` is check|unique|primary|foreign|references|exclude; ``detail`` is the CHECK
    expression or the text after the keyword; ``column`` is the owning column of a column-level
    clause. A name that cannot be derived reliably is recorded as a wildcard creator.
    """
    name: str | None = None
    if kind == "check":
        reliable, col = _check_column(detail, columns)
        if reliable:
            name = names.choose(col, "check")
    elif kind == "primary":
        name = names.choose(None, "pkey")
    elif kind in ("unique", "foreign", "references"):
        label = "key" if kind == "unique" else "fkey"
        if column is not None:
            name = names.choose(column, label)
        else:
            cols = _first_paren_columns(detail)
            if cols is not None:
                name = names.choose(_columns_addition(cols), label)
    effect = Effect("constraint", schema, name or WILDCARD, table)
    return [_Op("create", effect, check=False)]


_CLAUSE = re.compile(
    rf"\b(?:CONSTRAINT\s+({_W})\s+|(CHECK)\s*\(|(UNIQUE)\b|(PRIMARY\s+KEY)\b|(REFERENCES)\b)",
    re.I,
)


def _column_clauses(text: str) -> list[tuple[str, str]]:
    """Unnamed CHECK/UNIQUE/PRIMARY KEY/REFERENCES at paren depth 0 of a column definition."""
    depth_at: list[int] = []
    depth = 0
    for ch in text:
        depth_at.append(depth)
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
    found: list[tuple[str, str]] = []
    named_at = -1
    for m in _CLAUSE.finditer(text):
        if depth_at[m.start()] != 0:
            continue
        if m.group(1):
            named_at = m.end()
            continue
        if m.start() == named_at:
            continue  # CONSTRAINT <name> CHECK ...: named, recorded separately
        if m.group(2):
            group = _balanced(text, m.end() - 1)
            found.append(("check", group[0] if group else ""))
        elif m.group(3):
            found.append(("unique", ""))
        elif m.group(4):
            found.append(("primary", ""))
        else:
            found.append(("references", ""))
    return found


def _table_level_auto(
    item: str, schema: str, table: str, names: _AutoNames, columns: set[str]
) -> list[_Op]:
    m = re.match(r"(CHECK)\s*\(", item, re.I)
    if m:
        group = _balanced(item, m.end() - 1)
        return _auto_constraint_ops(
            "check", group[0] if group else "", schema, table, names, None, columns
        )
    for word, kind in (
        ("UNIQUE", "unique"),
        ("PRIMARY", "primary"),
        ("FOREIGN", "foreign"),
    ):
        if re.match(rf"{word}\b", item, re.I):
            return _auto_constraint_ops(
                kind, item[len(word) :], schema, table, names, None, columns
            )
    if re.match(r"EXCLUDE\b", item, re.I):
        return _auto_constraint_ops(
            "exclude", item, schema, table, names, None, columns
        )
    return []  # CONSTRAINT <name> ... (named) and LIKE (see blind_spots)


def _inline_create_ops(rest: str, schema: str, table: str) -> list[_Op]:
    """Columns and constraints declared inside ``CREATE TABLE t ( ... )``.

    Columns are checked as effects of the creating entry (so an older generation of the table
    that lacks a column added later does not read ``present``); a column shared with another
    entry's ``ADD COLUMN IF NOT EXISTS`` is weak through the usual creator analysis. Constraints
    are recorded as creator operations only (``check=False``, counted as ``inline_unchecked``):
    they make an ``ADD CONSTRAINT`` of the same name in another entry shared (weak) without
    adding checks. Named constraints are recorded under their name; unnamed ones (column-level
    and table-level) under the name Postgres generates (``_AutoNames``).
    """
    rest = rest.strip()
    if not rest.startswith("("):
        return []
    body = _balanced(rest, 0)
    if body is None:
        return []
    items = _split_top_level(body[0])
    columns: set[str] = set()
    for item in items:
        if not _TABLE_LEVEL.match(item):
            first = re.match(rf"({_W})\s", item + " ")
            if first:
                columns.add(_ident(first.group(1)))
    named = [
        _ident(n.group(1))
        for item in items
        for n in re.finditer(rf"\bCONSTRAINT ({_W})", item, re.I)
    ]
    names = _AutoNames(table, named)
    ops = [
        _Op("create", Effect("constraint", schema, n, table), check=False, inline=True)
        for n in named
    ]
    for item in items:
        if _TABLE_LEVEL.match(item):
            ops.extend(_table_level_auto(item, schema, table, names, columns))
            continue
        col = re.match(rf"({_W})\s", item + " ")
        if not col:
            continue
        column = _ident(col.group(1))
        ops.append(_Op("create", Effect("column", schema, column, table), inline=True))
        for kind, detail in _column_clauses(item[col.end() :]):
            ops.extend(
                _auto_constraint_ops(
                    kind, detail, schema, table, names, column, columns
                )
            )
    return [replace(op, inline=True) for op in ops]


def _rename_destination(effect: Effect) -> _Op:
    """The NEW name of a ``RENAME``: a creator record (so sharing analysis sees it) that is
    never checked and never counts as a re-create of a dropped object."""
    return _Op("create", effect, check=False, rename=True)


def _alter_clause_ops(clause: str, schema: str, table: str) -> list[_Op]:
    padded = clause + " "
    m = re.match(rf"ADD COLUMN (?:IF NOT EXISTS )?({_W}) ", padded, re.I)
    if not m:
        m = re.match(
            rf"ADD (?!CONSTRAINT\b|PRIMARY\b|FOREIGN\b|UNIQUE\b|CHECK\b|EXCLUDE\b|LIKE\b)({_W}) ",
            padded,
            re.I,
        )
    if m and m.group(1).lower() not in _KEYWORDS_NOT_NAMES:
        column = _ident(m.group(1))
        ops = [_Op("create", Effect("column", schema, column, table))]
        # unnamed column constraints: the table's other columns are unknown here, so a CHECK
        # (whose name depends on them) is a wildcard; the others have a fixed name.
        names = _AutoNames(table)
        for kind, detail in _column_clauses(clause[m.end() :]):
            ops.extend(
                _auto_constraint_ops(kind, detail, schema, table, names, column, None)
            )
        # a NAMED column constraint (ADD COLUMN b int CONSTRAINT bc CHECK (...)): record the
        # creator only (check=False); _analyse counts it as unverified like the unnamed ones
        for named in re.finditer(rf"\bCONSTRAINT\s+({_W})\b", clause[m.end() :], re.I):
            ops.append(
                _Op(
                    "create",
                    Effect("constraint", schema, _ident(named.group(1)), table),
                    check=False,
                )
            )
        return ops
    m = re.match(rf"ADD CONSTRAINT ({_W})", clause, re.I)
    if m:
        return [_Op("create", Effect("constraint", schema, _ident(m.group(1)), table))]
    m = re.match(r"ADD (?:(CHECK)\s*\(|(UNIQUE|PRIMARY|FOREIGN)\b)", clause, re.I)
    if m:  # unnamed table-level constraint added later
        names = _AutoNames(table)
        if m.group(1):
            return _auto_constraint_ops("check", "", schema, table, names, None, None)
        kind = m.group(2).lower()
        return _auto_constraint_ops(
            kind,
            clause[m.end() :],
            schema,
            table,
            names,
            None,
            None,
        )
    m = re.match(rf"DROP CONSTRAINT (?:IF EXISTS )?({_W})", clause, re.I)
    if m:
        return [_Op("drop", Effect("constraint", schema, _ident(m.group(1)), table))]
    # ``COLUMN`` is optional: ``ALTER TABLE t DROP a`` / ``DROP IF EXISTS a`` drop a column too.
    m = re.match(rf"DROP (?:COLUMN )?(?:IF EXISTS )?({_W})", clause, re.I)
    if m and m.group(1).lower() not in _KEYWORDS_NOT_NAMES | {"constraint"}:
        return [_Op("drop", Effect("column", schema, _ident(m.group(1)), table))]
    m = re.match(rf"RENAME CONSTRAINT ({_W}) TO ({_W})", clause, re.I)
    if m:  # the old name is gone: a later ADD CONSTRAINT of it is a new generation
        return [
            _Op(
                "drop",
                Effect("constraint", schema, _ident(m.group(1)), table),
                rename=True,
            ),
            _rename_destination(
                Effect("constraint", schema, _ident(m.group(2)), table)
            ),
        ]
    m = re.match(rf"RENAME (?:COLUMN )?({_W}) TO ({_W})", clause, re.I)
    if m and not re.match(r"RENAME TO ", clause, re.I):
        return [
            _Op(
                "drop", Effect("column", schema, _ident(m.group(1)), table), rename=True
            ),
            _rename_destination(Effect("column", schema, _ident(m.group(2)), table)),
        ]
    m = re.match(rf"RENAME TO ({_W})", clause, re.I)
    if m:
        return [
            _Op("drop", Effect("table", schema, table), rename=True),
            _rename_destination(Effect("table", schema, _ident(m.group(1)))),
        ]
    return []


def _drop_ops(stmt: str, schema: str) -> tuple[list[_Op], int]:
    """``(operations, unread)`` of a ``DROP``; a comma list yields one operation per name.

    ``unread`` is 1 for a ``DROP`` form that is not handled (``DROP TYPE/EXTENSION/SEQUENCE/
    RULE/...``) and 1 per list item whose name cannot be read.
    """
    ops: list[_Op] = []
    unread = 0

    def names(items: Sequence[str], pattern: str, make: Any) -> None:
        nonlocal unread
        for item in items:
            n = re.match(pattern, item)
            if n:
                ops.append(make(n.group(0)))
            else:
                unread += 1

    def relation(name: str) -> _Op:
        s, n = _qualify(name, schema)
        return _Op("drop", Effect("table", s, n))

    def function(name: str) -> _Op:
        s, n = _qualify(name, schema)
        return _Op("drop", Effect("function", s, n))

    def index(name: str) -> _Op:
        s, n = _qualify(name, schema)
        return _Op("drop", Effect("index", s, n, ""))

    m = re.match(
        r"DROP (TABLE|VIEW|MATERIALIZED VIEW) (?:IF EXISTS )?(.*)\Z", stmt, re.I
    )
    if m:
        names(_split_top_level(m.group(2)), _N, relation)
        return ops, unread
    m = re.match(
        r"DROP (?:FUNCTION|PROCEDURE|ROUTINE) (?:IF EXISTS )?(.*)\Z", stmt, re.I
    )
    if m:
        names(_split_top_level(m.group(1)), _N, function)
        return ops, unread
    m = re.match(r"DROP INDEX (?:CONCURRENTLY )?(?:IF EXISTS )?(.*)\Z", stmt, re.I)
    if m:
        names(_split_top_level(m.group(1)), _N, index)
        return ops, unread
    m = re.match(r"DROP SCHEMA (?:IF EXISTS )?(.*)\Z", stmt, re.I)
    if m:
        names(
            _split_top_level(m.group(1)),
            _W,
            lambda name: _Op("drop", _schema_effect(name)),
        )
        return ops, unread
    m = re.match(rf"DROP (POLICY|TRIGGER) (?:IF EXISTS )?({_W}) ON ({_N})", stmt, re.I)
    if m:
        s, t = _qualify(m.group(3), schema)
        return [_Op("drop", Effect(m.group(1).lower(), s, m.group(2).lower(), t))], 0
    return [], 1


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
    unparsed: bool = (
        False  # SQL never read (group, over the size cap, missing, directory)
    )
    blind_spots: list[str] = field(default_factory=list)  # see blind_spots()
    inline_unchecked: int = (
        0  # inline CREATE TABLE constraints: creator records, not checked
    )
    # sha256 of the normalised bytes this analysis consumed (single parsed files only); the
    # same value ``sqlio.sha256_file`` yields for those bytes
    content_sha256: str | None = None


UNREADABLE_NOTE = "file unreadable: not parsed"
# A .sql/.sql.gz pair whose copies differ and neither is pinned: which one runs is unknown,
# so the entry supplies no creator records and (like an unreadable input) blocks present.
AMBIGUOUS_NOTE = "source copies differ and none is pinned: not parsed"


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
        try:
            files = mf.entry_files(entry, root)
            ambiguous = (
                entry.path is not None
                and (source := mf.resolve_source(entry, root)).path is None
                and len(source.candidates) > 1
            )
        except (OSError, EOFError, zlib.error):
            # resolve_source hashes both copies of a .sql/.sql.gz pair: a corrupt one raises
            # here. Same note as the read path, so build_report treats it the same way.
            items.append((entry.id, entry.kind, None, entry.verify_rows, UNREADABLE_NOTE))
            continue
        if ambiguous:
            items.append((entry.id, entry.kind, None, entry.verify_rows, AMBIGUOUS_NOTE))
            continue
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
        result = EntryEffects(ident, kind, note=note, unparsed=path is None)
        ops: list[_Op] = []
        if path is not None:
            try:
                raw = sqlio.read_capped(path, max_bytes)
            except (OSError, EOFError, zlib.error):  # EOFError: truncated, zlib.error: corrupt .gz
                raw = None
                result.note = UNREADABLE_NOTE
            if raw is None:
                result.unparsed = True
                result.note = (
                    result.note or f"file larger than {max_bytes} bytes: not parsed"
                )
            else:
                normalised = sqlio.normalise_bytes(raw)
                result.content_sha256 = hashlib.sha256(normalised).hexdigest()
                sql_text = normalised.decode("utf-8", "replace")
                ops = extract_ops(sql_text, schema)
                result.data_statements = count_data_statements(sql_text)
                result.do_blocks = count_do_blocks(sql_text)
                result.blind_spots = blind_spots(sql_text)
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
    # Objects named after a search_path reset, whose schema is unknown: (kind, table, name).
    # Any of them (create, drop or rename) may be the same object as a checked one in ANY
    # schema, so it weakens that object; it never supersedes anything (a guessed-schema
    # DROP must not retire another entry's checks).
    unknown_schema: set[tuple[str, str, str]] = set()
    for result, ops in per_entry:
        for op in ops:
            key = _norm_key(op.effect)
            if op.effect.schema == _RESET_SCHEMA:
                unknown_schema.add((key[0], key[2], key[3]))
                continue
            # the order of unordered files is unknown; a rename destination is a creator
            # record only: it must not overwrite a DROP that superseded the old object
            if result.id in ordered_ids and not (op.rename and op.action == "create"):
                last_action[key] = op.action
            if op.action == "create":
                creators.setdefault(key, set()).add(result.id)

    def unknown_schema_match(effect: Effect, key: tuple[str, ...]) -> bool:
        """A reset-scoped op names this object, or its table, in an unknown schema."""
        if (key[0], key[2], key[3]) in unknown_schema:
            return True
        if (
            effect.type == "constraint"
            and ("constraint", effect.table, WILDCARD) in unknown_schema
        ):
            return True  # an unnamed constraint there may be this one under any name
        return bool(effect.table) and ("relation", "", effect.table) in unknown_schema

    schema_dropped = {
        key[1]
        for _, ops in per_entry
        for op in ops
        if op.action == "drop" and (key := _norm_key(op.effect))[0] == "schema"
    }

    def dropped_by_own_file(
        dropped: set[tuple[str, ...]], effect: Effect, key: tuple[str, ...]
    ) -> bool:
        """The file also drops this object (or its table): the re-create idiom."""
        if key in dropped:
            return True
        return (
            bool(effect.table)
            and ("relation", effect.schema, "", effect.table) in dropped
        ) or schema_key(effect) in dropped

    def schema_key(effect: Effect) -> tuple[str, ...]:
        return ("schema", effect.schema, "", effect.schema)

    def dead(effect: Effect) -> bool:
        if last_action.get(_norm_key(effect)) == "drop":
            return True
        if last_action.get(schema_key(effect)) == "drop":
            return True  # a later entry dropped or renamed away the whole schema
        if effect.table:
            return (
                last_action.get(("relation", effect.schema, "", effect.table)) == "drop"
            )
        return False

    for result, ops in per_entry:
        seen: set[tuple[str, ...]] = set()
        dropped = {_norm_key(op.effect) for op in ops if op.action == "drop"}
        for op in ops:
            if op.action == "create" and not op.check and op.inline:
                result.inline_unchecked += 1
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
            weaken = len(creators.get(key, ())) > 1  # shared: proves nothing alone
            if unknown_schema_match(effect, key):
                weaken = True  # a same-named object in an unknown schema may be this one
            if effect.schema in schema_dropped:
                # some file drops/renames the whole schema (``DROP SCHEMA ... CASCADE`` then
                # a re-create): what exists under that name may be an older generation
                weaken = True
            if dropped_by_own_file(dropped, effect, key):
                # DROP ... then re-create: an older definition under the same name would
                # satisfy a name-only catalog check
                weaken = True
            if effect.type == "constraint":
                wild = creators.get(
                    ("constraint", effect.schema, effect.table, WILDCARD), set()
                )
                if wild - {result.id}:  # another entry made constraints we cannot name
                    weaken = True
            if weaken and effect.strength == "strong":
                effect = replace(effect, strength="weak")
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
                # the savepoint survives ROLLBACK TO: release it so they do not pile up
                self._ex.execute(_RELEASE)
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


_TABLE_KINDS = ("r", "p", "f")
_VIEW_KINDS = ("v", "m")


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
            # a view is no evidence for a table effect and vice versa
            wanted = _TABLE_KINDS if effect.type == "table" else _VIEW_KINDS
            found = kind in wanted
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


_HASH_CACHE: dict[tuple[str, int, int], str] = {}
# Below this size a hash is cheap and an edit that keeps size and mtime is plausible in a
# test, so only the large seed transports are memoised.
_HASH_CACHE_MIN_BYTES = 1 << 20


def _report_sha256_file(path: Path) -> str:
    """``sqlio.sha256_file`` memoised per process for large files, keyed on path, size
    and mtime. Report building only: the ledger write path always re-hashes the file."""
    st = path.stat()
    if st.st_size < _HASH_CACHE_MIN_BYTES:
        return sqlio.sha256_file(path)
    key = (str(path.resolve()), st.st_size, st.st_mtime_ns)
    if key not in _HASH_CACHE:
        _HASH_CACHE[key] = sqlio.sha256_file(path)
    return _HASH_CACHE[key]


def entry_checksums(
    manifest: mf.Manifest,
    root: Path,
    hasher: Callable[[Path], str] = _report_sha256_file,
) -> dict[str, str | None]:
    """Ledger checksum per entry id (and per ``[[unordered]]`` path), ``None`` if unreadable.

    These are the exact values ``baseline`` / ``baseline-record`` write to the ledger, so
    putting them in the report binds the reviewed ``preflight-sha`` to the file contents.
    """
    entries = list(manifest.entries) + [
        mf.Entry(id=item.path, kind="schema", path=item.path)
        for item in manifest.unordered
    ]
    out: dict[str, str | None] = {}
    for entry in entries:
        try:
            out.setdefault(
                entry.id, mf.entry_checksum(entry, root, hasher=hasher)
            )
        except (
            OSError,
            EOFError,
            zlib.error,
        ):  # FileNotFoundError/AmbiguousSourceError are OSErrors
            out.setdefault(entry.id, None)
    return out


def build_report(
    manifest: mf.Manifest,
    root: Path,
    catalog: Catalog,
    schema: str = "skillup_dev",
) -> Report:
    entries: list[dict[str, Any]] = []
    checksums = before_checksums = entry_checksums(manifest, root)
    analyses = analyse_manifest(manifest, root, schema)
    # Catalog checks first: the freshness pass below must come after every read the
    # verdicts depend on, so a file edited while the catalog was queried is still caught.
    checks: dict[str, tuple[list[tuple[Effect, str]], list[dict[str, Any]]]] = {}
    for analysed in analyses:
        checked: list[tuple[Effect, str]] = []
        details: list[dict[str, Any]] = []
        for effect in analysed.effects:
            result, detail = check_effect(catalog, effect)
            detail["result"] = result
            checked.append((effect, result))
            details.append(detail)
        checks[analysed.id] = (checked, details)
    # The checksum and the analysis read each file separately. For a parsed single file the
    # checksum is the hash of the very bytes the analysis consumed (so an edit at any point,
    # even A->B->A, leaves a checksum that baseline will refuse against the current file).
    # Groups and oversized files have no parsed bytes: keep the before/after comparison, and
    # drop (None) a checksum that moved: baseline rejects an entry without one. The "after"
    # pass bypasses the memo: an edit that keeps size and mtime would otherwise hit the cache
    # twice and look unchanged.
    after = entry_checksums(manifest, root, hasher=sqlio.sha256_file)
    analysed_sha = {a.id: a.content_sha256 for a in analyses if a.content_sha256}
    checksums = {
        k: (
            analysed_sha[k]
            if k in analysed_sha and v is not None
            else (v if after.get(k) == v else None)
        )
        for k, v in checksums.items()
    }
    # A verdict can depend on other entries (a competing creator makes an object weak). If
    # any input moved during the run, or was unreadable to the analysis but readable around
    # it, the analyses are not one snapshot: no entry may be reported present from them.
    unstable = sorted(
        {k for k, v in after.items() if v != before_checksums.get(k)}
        | {
            a.id
            for a in analyses
            if a.note == UNREADABLE_NOTE and after.get(a.id) is not None
        }
        # A->B->A on ANY entry: before and after agree, but the analysis read B
        | {
            k
            for k, sha in analysed_sha.items()
            if after.get(k) is not None and sha != after[k]
        }
    )
    if unstable:
        _HASH_CACHE.clear()  # a stale memo must not make the rerun unstable as well
    # An input the analysis could not read (truncated or corrupt .gz), or an unpinned pair
    # of differing copies, supplied no creator records, so another entry's object can look
    # strong when it is shared: no present verdict until it is repaired or pinned.
    unreadable = sorted(
        a.id
        for a in analyses
        if a.note in (UNREADABLE_NOTE, AMBIGUOUS_NOTE) and a.id not in unstable
    )
    for analysed in analyses:
        checked, details = checks[analysed.id]
        verdict, reason = decide(checked)
        if verdict == PRESENT and analysed.kind in NEVER_PRESENT_KINDS:
            verdict, reason = (
                UNKNOWN,
                f"kind {analysed.kind}: a row floor cannot prove the current "
                "replacement generation was applied; never baselinable",
            )
        elif verdict == PRESENT and analysed.blind_spots:
            verdict, reason = (
                UNKNOWN,
                "; ".join(analysed.blind_spots) + ": never baselinable",
            )
        elif verdict == PRESENT:
            verdict, reason = decide(checked, analysed.do_blocks)
        if verdict == PRESENT and unstable:
            verdict, reason = (
                UNKNOWN,
                "inconsistent read of " + ", ".join(unstable) + ": rerun preflight",
            )
        elif verdict == PRESENT and unreadable:
            verdict, reason = (
                UNKNOWN,
                "unreadable input " + ", ".join(unreadable)
                + ": repair it and rerun preflight",
            )
        if verdict == UNKNOWN and analysed.note and not checked:
            reason = analysed.note
        entries.append(
            {
                "id": analysed.id,
                "kind": analysed.kind,
                "checksum": checksums.get(analysed.id),
                "verdict": verdict,
                "reason": reason,
                "effects_checked": len(checked),
                "effects_found": sum(1 for _, r in checked if r == YES),
                "effects_superseded": analysed.superseded,
                "unverified_data_statements": analysed.data_statements,
                "unparsed": analysed.unparsed,
                "blind_spots": len(analysed.blind_spots),
                "inline_unchecked": analysed.inline_unchecked,
                "do_blocks": analysed.do_blocks,
                "details": details,
            }
        )
    counts = {v: sum(1 for e in entries if e["verdict"] == v) for v in VERDICTS}
    document = {
        "format": FORMAT,
        "schema": schema,
        "read_only": True,
        "present_means": ADVISORY,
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
    lines.append(f"present = {ADVISORY}. {REVIEW_REMINDER}")
    return "\n".join(lines)
