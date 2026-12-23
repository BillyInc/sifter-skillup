"""Read-only preflight, gated ``baseline-record``, and the workflow modes that drive them.

Synthetic files and fakes only: nothing here connects to a database. The catalog is faked
at the ``Catalog`` seam (verdict logic) and at the ``Executor`` seam (read-only enforcement,
ledger writes).
"""

import json
import os
import re
import subprocess
from pathlib import Path

import pytest

from migrate import apply as ap
from migrate import cli
from migrate import executor as ex_mod
from migrate import manifest as mf
from migrate import preflight as pf
from tests.test_migrate_apply import FakeExecutor, make_root
from tests.migrate_env import clean_ci_env  # noqa: F401  (autouse: no CI variables)

WORKFLOW = (
    Path(__file__).resolve().parents[2] / ".github" / "workflows" / "migrations.yml"
)
PHRASE = "BASELINE LEDGER ONLY"
DOC_SHA = "ab" * 32

# --------------------------------------------------------------------------- fixtures

FILES = {
    "migration_a.sql": "BEGIN;\nCREATE TABLE skillup_dev.a (x INTEGER);\n"
    "ALTER TABLE skillup_dev.a ADD COLUMN IF NOT EXISTS y TEXT;\nCOMMIT;\n",
    "migration_b.sql": "CREATE TABLE skillup_dev.b (x INTEGER);\n"
    "CREATE INDEX IF NOT EXISTS idx_b_x ON skillup_dev.b (x);\n",
    "migration_c.sql": "DO $$ BEGIN PERFORM 1; END $$;\nUPDATE skillup_dev.a SET y = 'z';\n",
    "migration_v2.sql": "CREATE TABLE skillup_dev.taxonomy (x INTEGER);\n",
    "seed_s.sql": "INSERT INTO skillup_dev.a VALUES (1);\n",
}

MANIFEST = """
[[entry]]
id = "migration_a"
kind = "schema"
path = "migration_a.sql"
[[entry]]
id = "migration_b"
kind = "schema"
path = "migration_b.sql"
requires = ["migration_a"]
[[entry]]
id = "migration_c"
kind = "schema"
path = "migration_c.sql"
requires = ["migration_a"]
[[entry]]
id = "migration_career_v2"
kind = "rebuild"
path = "migration_v2.sql"
manual_only = true
approval = "staging only"
[[entry]]
id = "seed_s"
kind = "seed"
path = "seed_s.sql"
requires = ["migration_a"]
verify_rows = [{ table = "a", min_rows = 3 }]
"""


@pytest.fixture(autouse=True)
def _not_ci(monkeypatch):
    """CI sets GITHUB_ACTIONS=true, which makes refusals print counts only (tested below)."""
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)


def setup(tmp_path):
    root = make_root(tmp_path, FILES)
    mpath = tmp_path / "manifest.toml"
    mpath.write_text(MANIFEST)
    return root, mpath, mf.load_manifest(mpath)


class FakeCatalog:
    """What exists, as sets; ``counts`` maps a table to its row count."""

    def __init__(self, relations=(), columns=(), indexes=(), counts=None):
        self.relations = set(relations)
        self.columns = set(columns)
        self.indexes = set(indexes)
        self.counts = counts or {}

    def relation_kind(self, schema, name):
        return "r" if f"{schema}.{name}" in self.relations else None

    def column_exists(self, schema, table, column):
        return f"{schema}.{table}.{column}" in self.columns

    def function_exists(self, schema, name):
        return False

    def policy_exists(self, schema, table, name):
        return False

    def index_exists(self, schema, name):
        return f"{schema}.{name}" in self.indexes

    def constraint_exists(self, schema, table, name):
        return False

    def trigger_exists(self, schema, table, name):
        return False

    def count_rows(self, effect):
        return self.counts.get(f"{effect.schema}.{effect.name}", 0)


FULL = dict(
    relations={"skillup_dev.a", "skillup_dev.b", "skillup_dev.taxonomy"},
    columns={
        "skillup_dev.a.x",
        "skillup_dev.a.y",
        "skillup_dev.b.x",
        "skillup_dev.taxonomy.x",
    },
    indexes={"skillup_dev.idx_b_x"},
    counts={"skillup_dev.a": 5},
)


def verdicts(tmp_path, catalog):
    root, _, manifest = setup(tmp_path)
    return pf.build_report(manifest, root, catalog).verdicts()


# ------------------------------------------------------------------ effect extraction


def kinds(text):
    """Checked effects outside an entry's own CREATE TABLE ( ... ) body (inline columns are
    checked too, but are asserted separately below)."""
    return sorted(
        (op.action, op.effect.type, op.effect.label)
        for op in pf.extract_ops(text)
        if op.check and not op.inline
    )


def test_extract_creates_alters_indexes_policies_and_constraints():
    text = """
    CREATE TABLE IF NOT EXISTS skillup_dev.t (id int, note text, UNIQUE (id, note));
    ALTER TABLE skillup_dev.t ADD COLUMN IF NOT EXISTS c numeric(10,2), ADD COLUMN d text,
      ADD CONSTRAINT t_chk CHECK (id > 0), ADD PRIMARY KEY (id);
    CREATE UNIQUE INDEX IF NOT EXISTS ix ON skillup_dev.t (id);
    CREATE POLICY p ON skillup_dev.t USING (true);
    CREATE VIEW skillup_dev.v AS SELECT 1;
    CREATE TRIGGER trg BEFORE UPDATE ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION f();
    """
    assert kinds(text) == sorted(
        [
            ("create", "table", "skillup_dev.t"),
            ("create", "column", "skillup_dev.t.c"),
            ("create", "column", "skillup_dev.t.d"),
            ("create", "constraint", "skillup_dev.t.t_chk"),
            ("create", "index", "skillup_dev.ix"),
            ("create", "policy", "skillup_dev.t.p"),
            ("create", "view", "skillup_dev.v"),
            ("create", "trigger", "skillup_dev.t.trg"),
        ]
    )


def test_extract_ignores_comments_strings_do_blocks_and_temp_tables():
    text = """
    -- CREATE TABLE skillup_dev.ghost (x int);
    /* CREATE TABLE skillup_dev.ghost2 (x int); */
    SELECT 'CREATE TABLE skillup_dev.ghost3 (x int)';
    DO $$ BEGIN EXECUTE 'CREATE TABLE skillup_dev.ghost4 (x int)'; END $$;
    CREATE TEMP TABLE scratch (x int);
    CREATE TABLE skillup_dev.real (x int);
    """
    assert kinds(text) == [("create", "table", "skillup_dev.real")]


def test_or_replace_view_and_functions_are_weak_evidence():
    ops = pf.extract_ops(
        "CREATE OR REPLACE VIEW skillup_dev.v AS SELECT 1;\n"
        "CREATE OR REPLACE FUNCTION skillup_dev.f(a int) RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql;\n"
        "CREATE VIEW skillup_dev.w AS SELECT 1;"
    )
    assert {op.effect.label: op.effect.strength for op in ops} == {
        "skillup_dev.v": "weak",
        "skillup_dev.f": "weak",
        "skillup_dev.w": "strong",
    }


def test_unqualified_names_follow_set_search_path():
    ops = pf.extract_ops(
        "CREATE TABLE t1 (x int);\nSET search_path TO other, public;\nCREATE TABLE t2 (x int);"
    )
    assert [op.effect.label for op in ops if op.check and not op.inline] == [
        "skillup_dev.t1",
        "other.t2",
    ]


def test_drops_and_renames_are_recorded():
    ops = pf.extract_ops(
        "DROP TABLE IF EXISTS skillup_dev.a, skillup_dev.b CASCADE;\n"
        "DROP POLICY IF EXISTS p ON skillup_dev.t;\n"
        "ALTER TABLE skillup_dev.t DROP COLUMN old, RENAME COLUMN x TO y;\n"
    )
    assert [(o.action, o.effect.type, o.effect.label) for o in ops] == [
        ("drop", "table", "skillup_dev.a"),
        ("drop", "table", "skillup_dev.b"),
        ("drop", "policy", "skillup_dev.t.p"),
        ("drop", "column", "skillup_dev.t.old"),
        ("drop", "column", "skillup_dev.t.x"),
        (
            "create",
            "column",
            "skillup_dev.t.y",
        ),  # the rename destination (creator only)
    ]


def test_analysis_marks_shared_superseded_and_row_effects(tmp_path):
    root = make_root(
        tmp_path,
        {
            "migration_one.sql": "CREATE TABLE skillup_dev.shared (x int);\n"
            "CREATE TABLE skillup_dev.gone (x int);\n"
            "CREATE TABLE skillup_dev.only_one (x int);\n",
            "migration_two.sql": "CREATE TABLE IF NOT EXISTS skillup_dev.shared (x int);\n"
            "DROP TABLE skillup_dev.gone;\n",
            "seed_x.sql": "INSERT INTO skillup_dev.only_one VALUES (1);\n",
        },
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_one", "kind": "schema", "path": "migration_one.sql"},
                {"id": "migration_two", "kind": "schema", "path": "migration_two.sql"},
                {
                    "id": "seed_x",
                    "kind": "seed",
                    "path": "seed_x.sql",
                    "verify_rows": [{"table": "only_one", "min_rows": 2}],
                },
            ]
        }
    )
    one, two, seed = pf.analyse_manifest(manifest, root)
    assert {e.label: e.strength for e in one.effects} == {
        "skillup_dev.shared": "weak",
        "skillup_dev.shared.x": "weak",  # inline columns are checked; shared stays weak
        "skillup_dev.only_one": "strong",
        "skillup_dev.only_one.x": "strong",
    }
    assert one.superseded == 2  # `gone` and its column are dropped by a later entry
    assert [e.label for e in two.effects] == [
        "skillup_dev.shared",
        "skillup_dev.shared.x",
    ]
    assert [(e.type, e.min_rows) for e in seed.effects] == [("rows", 2)]
    assert seed.data_statements == 1


def test_large_or_group_entries_are_not_parsed_but_keep_row_checks(tmp_path):
    root = make_root(
        tmp_path, {"migration_big.sql": "CREATE TABLE skillup_dev.big (x int);\n"}
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_big", "kind": "schema", "path": "migration_big.sql"}
            ]
        }
    )
    (result,) = pf.analyse_manifest(manifest, root, max_bytes=10)
    assert result.effects == [] and "not parsed" in result.note
    assert (
        result.unparsed
    )  # N-a: an unread entry is flagged, not silently "no data statements"


# ---------------------------------------------------------------------------- verdicts


def e(strength="strong"):
    return pf.Effect("table", "skillup_dev", "t", strength=strength)


@pytest.mark.parametrize(
    "results, expected",
    [
        ([], pf.UNKNOWN),
        ([(e(), "yes"), (e(), "yes")], pf.PRESENT),
        ([(e(), "no"), (e(), "no")], pf.ABSENT),
        ([(e(), "yes"), (e(), "no")], pf.PARTIAL),
        ([(e(), "yes"), (e("weak"), "no")], pf.PARTIAL),
        (
            [(e(), "partial")],
            pf.PARTIAL,
        ),  # a seed table holding fewer rows than its floor
        ([(e(), "unknown")], pf.UNKNOWN),
        ([(e(), "yes"), (e(), "unknown")], pf.UNKNOWN),
        (
            [(e("weak"), "yes")],
            pf.UNKNOWN,
        ),  # existence of a shared/replaced object proves nothing
        ([(e("weak"), "no"), (e(), "no")], pf.ABSENT),
    ],
)
def test_decide(results, expected):
    assert pf.decide(results)[0] == expected


def test_report_verdicts_from_a_fake_catalog(tmp_path):
    got = verdicts(tmp_path, FakeCatalog(**FULL))
    assert got["migration_a"] == pf.PRESENT
    assert got["migration_b"] == pf.PRESENT
    assert got["migration_career_v2"] == pf.PRESENT
    assert got["seed_s"] == pf.PRESENT
    assert (
        got["migration_c"] == pf.UNKNOWN
    )  # DO block + UPDATE: nothing the catalog can see


def test_report_absent_partial_and_floor_shortfall(tmp_path):
    empty = verdicts(tmp_path, FakeCatalog())
    assert empty["migration_a"] == pf.ABSENT and empty["seed_s"] == pf.ABSENT
    missing_column = dict(FULL, columns=set())
    assert (
        verdicts(tmp_path, FakeCatalog(**missing_column))["migration_a"] == pf.PARTIAL
    )
    low = dict(FULL, counts={"skillup_dev.a": 1})
    assert verdicts(tmp_path, FakeCatalog(**low))["seed_s"] == pf.PARTIAL


def test_report_is_deterministic_and_carries_no_row_data(tmp_path):
    root, _, manifest = setup(tmp_path)
    first = pf.build_report(manifest, root, FakeCatalog(**FULL))
    again = pf.build_report(
        manifest, root, FakeCatalog(**dict(FULL, counts={"skillup_dev.a": 9}))
    )
    assert (
        first.sha256 == again.sha256
    )  # a different row count must not change the hash
    assert first.text == json.dumps(first.document, indent=2, sort_keys=True) + "\n"
    seed = next(x for x in first.document["entries"] if x["id"] == "seed_s")
    (rows,) = [d for d in seed["details"] if d["type"] == "rows"]
    assert set(rows) == {
        "type",
        "object",
        "strength",
        "floor",
        "meets_floor",
        "nonempty",
        "result",
    }
    assert first.document["read_only"] is True and first.document["format"] == pf.FORMAT
    changed = pf.build_report(manifest, root, FakeCatalog()).sha256
    assert changed != first.sha256


def test_a_failing_catalog_check_makes_the_entry_unknown(tmp_path):
    class Broken(FakeCatalog):
        def relation_kind(self, schema, name):
            raise ex_mod.ExecutorError("permission denied")

    got = verdicts(tmp_path, Broken(**FULL))
    assert got["migration_a"] == pf.UNKNOWN


# ------------------------------------------------------------ read-only enforcement


class PgFake(FakeExecutor):
    """sqlite for the ledger; the pg_catalog lookups are answered from sets."""

    def __init__(self, catalog: FakeCatalog, *, read_only_flag="on", **kw):
        super().__init__(**kw)
        self.catalog = catalog
        self.flag = read_only_flag
        self.begins: list[bool] = []
        self.queries: list[str] = []
        self.savepoints: list[str] = []
        self.fail_queries: set[str] = set()  # substrings of queries that raise
        self.aborted = (
            False  # a failed query aborts the txn until ROLLBACK TO SAVEPOINT
        )
        self.open_savepoints = 0  # savepoint lifetime: SAVEPOINT +1, RELEASE -1
        self.max_open_savepoints = 0

    def execute(self, sql, params=()):
        if sql in pf.SAVEPOINT_STATEMENTS:
            self.savepoints.append(sql)
            if sql == pf.SAVEPOINT_STATEMENTS[0]:  # SAVEPOINT
                self.open_savepoints += 1
                self.max_open_savepoints = max(
                    self.max_open_savepoints, self.open_savepoints
                )
            elif not self.open_savepoints:  # ROLLBACK TO / RELEASE of nothing
                raise ex_mod.ExecutorError('savepoint "preflight_check" does not exist')
            elif sql.startswith("RELEASE"):
                self.open_savepoints -= 1
            else:  # ROLLBACK TO keeps the savepoint open
                self.aborted = False
            return
        super().execute(sql, params)

    def begin(self, *, read_only=False):
        self.begins.append(read_only)
        super().begin(read_only=read_only)

    def query(self, sql, params=()):
        self.queries.append(sql)
        if self.aborted:
            raise ex_mod.ExecutorError("current transaction is aborted")
        if any(frag in sql for frag in self.fail_queries):
            self.aborted = True
            raise ex_mod.ExecutorError("permission denied")
        stripped = sql.lstrip()
        assert (
            stripped.upper().startswith(("SELECT", "SHOW"))
            or "schema_migrations" in sql
        )
        if sql.startswith("SHOW transaction_read_only"):
            return [(self.flag,)]
        if (
            "pg_catalog.pg_class" in sql
            and "pg_attribute" not in sql
            and "relkind IN ('r'" in sql
        ):
            kind = self.catalog.relation_kind(*params)
            return [(kind,)] if kind else []
        if "pg_catalog.pg_attribute" in sql:
            return [(1,)] if self.catalog.column_exists(*params) else []
        if "relkind IN ('i'" in sql:
            return [(1,)] if self.catalog.index_exists(*params) else []
        if "pg_catalog.pg_proc" in sql:
            return []
        if "pg_catalog.pg_policy" in sql or "pg_catalog.pg_constraint" in sql:
            return []
        if "pg_catalog.pg_trigger" in sql:
            return []
        m = re.match(r"SELECT count\(\*\) FROM skillup_dev\.(\w+)", sql)
        if m and "schema_migrations" not in sql:
            return [(self.catalog.counts.get(f"skillup_dev.{m.group(1)}", 0),)]
        return super().query(sql, params)


def test_preflight_runs_in_one_read_only_transaction_that_is_rolled_back(tmp_path):
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL))
    report = pf.run_preflight(manifest, root, ex)
    assert ex.begins == [True] and not ex.in_tx
    assert ex.executed == [] and ex.script_calls == 0  # nothing but queries
    assert report.verdicts()["migration_a"] == pf.PRESENT
    assert ex.timeouts == [(pf.LOCK_TIMEOUT_MS, pf.STATEMENT_TIMEOUT_MS)]
    assert all(q.lstrip().upper().startswith(("SELECT", "SHOW")) for q in ex.queries)


def test_preflight_refuses_when_the_server_does_not_confirm_read_only(tmp_path):
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL), read_only_flag="off")
    with pytest.raises(ex_mod.ExecutorError, match="read-only"):
        pf.run_preflight(manifest, root, ex)
    assert not ex.in_tx and ex.queries == ["SHOW transaction_read_only"]


def test_pgcatalog_only_issues_parameterised_selects():
    class Recorder:
        def __init__(self):
            self.sql = []
            self.executes = []

        def query(self, sql, params=()):
            self.sql.append((sql, tuple(params)))
            return [(0,)]

        def execute(self, sql, params=()):
            self.executes.append(sql)

    rec = Recorder()
    cat = pf.PgCatalog(rec)
    cat.relation_kind("s", "t")
    cat.column_exists("s", "t", "c")
    cat.function_exists("s", "f")
    cat.policy_exists("s", "t", "p")
    cat.index_exists("s", "i")
    cat.constraint_exists("s", "t", "k")
    cat.trigger_exists("s", "t", "g")
    assert set(rec.executes) == set(
        pf.SAVEPOINT_STATEMENTS[::2]
    )  # SAVEPOINT + RELEASE only
    assert len(rec.executes) == 2 * len(rec.sql)
    for sql, params in rec.sql:
        assert sql.startswith("SELECT") and "pg_catalog." in sql and params
        assert not re.search(r"\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b", sql)


def test_count_rows_never_queries_a_missing_table_and_rejects_unsafe_names():
    class Rec:
        def __init__(self, relations):
            self.relations, self.sql = relations, []

        def execute(self, sql, params=()):
            pass

        def query(self, sql, params=()):
            self.sql.append(sql)
            if "pg_class" in sql:
                return [("r",)] if self.relations else []
            return [(7,)]

    missing = Rec(False)
    assert pf.PgCatalog(missing).count_rows(pf.Effect("rows", "skillup_dev", "t")) == 0
    assert not any("count(*)" in s for s in missing.sql)
    present = Rec(True)
    scoped = pf.Effect("rows", "skillup_dev", "t", where=(("kind", "in", ("a", "b")),))
    assert pf.PgCatalog(present).count_rows(scoped) == 7
    assert "WHERE kind IN (%s, %s)" in present.sql[-1]
    bad = pf.Effect("rows", "skillup_dev", "t", where=(("k; DROP", "=", ("x",)),))
    assert pf.PgCatalog(Rec(True)).count_rows(bad) is None


# --------------------------------------------------------------- the preflight command


def run(mpath, root, ex, *argv):
    return cli.main(
        ["--manifest", str(mpath), "--root", str(root), *argv], connect=lambda: ex
    )


def test_preflight_command_writes_the_json_and_prints_its_sha(tmp_path, capsys):
    root, mpath, _ = setup(tmp_path)
    out = tmp_path / "pre.json"
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert run(mpath, root, ex, "preflight", "--out", str(out)) == 0
    text = capsys.readouterr().out
    document = pf.load_report(out.read_text())
    import hashlib

    sha = hashlib.sha256(out.read_bytes()).hexdigest()
    assert f"preflight-sha: {sha}" in text
    assert document["verdict_counts"]["present"] >= 1
    assert not ex.has_table("schema_migrations")  # a preflight never creates the ledger
    assert run(mpath, root, ex, "preflight", "--out", str(out)) == 1  # no overwrite


def test_preflight_command_reports_a_refusal_without_a_traceback(tmp_path, capsys):
    root, mpath, _ = setup(tmp_path)
    ex = PgFake(FakeCatalog(), read_only_flag="off")
    assert run(mpath, root, ex, "preflight") == 1
    assert "preflight failed" in capsys.readouterr().err


# ------------------------------------------------------------------ baseline-record


@pytest.fixture
def sqlite_bootstrap(monkeypatch):
    """The real ledger DDL is Postgres; the fake gets a sqlite-compatible stand-in."""
    from tests.test_migrate_apply import LEDGER_TABLE

    calls = []

    def bootstrap(executor, schema):
        calls.append(schema)
        executor.begin()
        executor.db.execute(LEDGER_TABLE)
        executor.commit()

    monkeypatch.setattr(ap, "bootstrap_ledger", bootstrap)
    return calls


def good_sha(tmp_path, catalog=None):
    root, _, manifest = setup(tmp_path)
    return pf.build_report(manifest, root, catalog or FakeCatalog(**FULL)).sha256


def record(tmp_path, ex, ids="migration_a", **over):
    root, mpath, _ = setup(tmp_path)
    args = {
        "--ids": ids,
        "--operator": "ana",
        "--approval-ref": "ticket-1",
        "--preflight-sha": over.pop("sha", None) or good_sha(tmp_path),
        "--confirm": PHRASE,
    }
    args.update(over)
    argv = ["baseline-record"] + [f"{k}={v}" for k, v in args.items()]
    return run(mpath, root, ex, *argv)


def rows(ex):
    return ex.query(
        "SELECT id, kind, operator, preflight_sha256, approval_ref FROM skillup_dev.schema_migrations ORDER BY id"
    )


def test_baseline_records_present_entries_and_creates_the_missing_ledger(
    tmp_path, sqlite_bootstrap, capsys
):
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    sha = good_sha(tmp_path)
    assert (
        record(
            tmp_path,
            ex,
            ids="migration_a,migration_b,seed_s",
            **{"--ack-unverified": "seed_s"},
        )
        == 0
    )
    assert sqlite_bootstrap == ["skillup_dev"]  # the runner's own ledger creation path
    got = rows(ex)
    assert [r[0] for r in got] == ["migration_a", "migration_b", "seed_s"]
    assert all(r[1] == "baseline" and r[2] == "ana" and r[3] == sha for r in got)
    assert all(r[4] == "ticket-1" for r in got)
    assert (
        ex.begins[0] is True and False in ex.begins[1:]
    )  # read-only first, then the write
    assert ex.executed == []  # no migration SQL ran
    assert ex.locks == [] and ex.closed
    assert "recorded 3 baseline row(s)" in capsys.readouterr().out


def test_baseline_leaves_an_existing_ledger_alone_and_adds_rows(
    tmp_path, sqlite_bootstrap
):
    ex = PgFake(FakeCatalog(**FULL))
    assert record(tmp_path, ex) == 0
    assert sqlite_bootstrap == []  # the ledger existed: nothing created
    assert [r[0] for r in rows(ex)] == ["migration_a"]


@pytest.mark.parametrize(
    "ids, catalog, needle",
    [
        ("migration_c", FULL, "unknown"),  # DO block + UPDATE only: not detectable
        ("migration_a", dict(FULL, columns=set()), "partial"),
        ("migration_a", {}, "absent"),
        ("migration_nope", FULL, "not covered by the preflight"),
        (
            "migration_a,migration_c",
            FULL,
            "migration_c: unknown",
        ),  # one bad id refuses all
    ],
)
def test_baseline_refuses_ids_the_preflight_does_not_prove_present(
    tmp_path, sqlite_bootstrap, capsys, ids, catalog, needle
):
    sha = good_sha(tmp_path, FakeCatalog(**catalog))
    ex = PgFake(FakeCatalog(**catalog), with_ledger=False)
    assert record(tmp_path, ex, ids=ids, sha=sha) == 1
    assert needle in capsys.readouterr().err
    assert (
        not ex.has_table("schema_migrations") and sqlite_bootstrap == []
    )  # nothing written


@pytest.mark.parametrize(
    "ids",
    ["all", "ALL", "*", "migration_*", "migration_a,all", "", " ", "a,,b", "a b", "-x"],
)
def test_baseline_refuses_wildcards_and_malformed_ids(
    tmp_path, sqlite_bootstrap, capsys, ids
):
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids=ids) == 1
    assert "baseline refused" in capsys.readouterr().err
    assert not ex.has_table("schema_migrations")


@pytest.mark.parametrize(
    "override",
    [
        {"--operator": " "},
        {"--approval-ref": ""},
        {"--approval-ref": "two\nlines"},
        {"--confirm": "baseline ledger only"},
        {"--confirm": ""},
        {"--preflight-sha": "abc"},
        {"--preflight-sha": "A" * 64},
    ],
)
def test_baseline_refuses_missing_or_wrong_inputs(
    tmp_path, sqlite_bootstrap, capsys, override
):
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, **override) == 1
    assert "baseline refused" in capsys.readouterr().err
    assert ex.begins == [] and not ex.has_table(
        "schema_migrations"
    )  # never reached the database


def test_baseline_refuses_when_the_preflight_no_longer_matches(
    tmp_path, sqlite_bootstrap, capsys
):
    stale = good_sha(
        tmp_path, FakeCatalog()
    )  # reviewed while the database looked empty
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, sha=stale) == 1
    err = capsys.readouterr().err
    assert "does not hash" in err and stale not in err
    assert not ex.has_table("schema_migrations")


def test_baseline_rolls_back_when_an_id_is_already_in_the_ledger(
    tmp_path, sqlite_bootstrap, capsys
):
    ex = PgFake(FakeCatalog(**FULL))
    ex.db.execute(
        "INSERT INTO skillup_dev.schema_migrations (id, checksum, kind) VALUES ('migration_b', 'x', 'applied')"
    )
    assert record(tmp_path, ex, ids="migration_a,migration_b") == 1
    assert "already in the ledger" in capsys.readouterr().err
    assert [r[0] for r in rows(ex)] == [
        "migration_b"
    ]  # migration_a was rolled back too


def test_baseline_busy_lock_refuses(tmp_path, sqlite_bootstrap, capsys):
    ex = PgFake(FakeCatalog(**FULL), lock_free=False)
    assert record(tmp_path, ex) == 1
    assert "advisory lock" in capsys.readouterr().err and rows(ex) == []


def test_baseline_record_has_no_empty_database_path():
    parser = cli.build_parser()
    sub = next(a for a in parser._actions if a.dest == "command").choices[
        "baseline-record"
    ]
    flags = {o for a in sub._actions for o in a.option_strings}
    assert not any("empty" in f or "apply" in f.replace("approval", "") for f in flags)
    assert "--empty-database" not in flags


def test_rebuild_entry_is_recorded_present_with_the_marker_the_import_path_accepts(
    tmp_path, sqlite_bootstrap
):
    ex = PgFake(FakeCatalog(**FULL))
    assert record(tmp_path, ex, ids="migration_career_v2") == 0
    (row,) = rows(ex)
    assert re.search(cli.REBUILD_REASON_RE, row[2])
    assert "preflight verdict present" in row[2] and "ticket-1" in row[2]


def test_parse_baseline_ids():
    assert cli.parse_baseline_ids("a, b,a,seed_x.sql") == ["a", "b", "seed_x.sql"]
    for bad in ("", "all", "x,ALL", "*", "a?", "a;b", "a b", ",a"):
        with pytest.raises(cli.BaselineError):
            cli.parse_baseline_ids(bad)


# ------------------------------------- the offline `baseline` command honours verdicts


def test_offline_baseline_with_a_structured_preflight_needs_present_verdicts(
    tmp_path, capsys
):
    root, mpath, manifest = setup(tmp_path)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    pre = tmp_path / "pre.json"
    pre.write_text(report.text)
    out = tmp_path / "out.json"
    base = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out"]
    assert run(mpath, root, None, *base, str(out), "--entries", "migration_c") == 1
    assert "does not prove" in capsys.readouterr().err and not out.exists()
    assert run(mpath, root, None, *base, str(out), "--entries", "migration_a") == 0
    assert json.loads(out.read_text())["applied"][0]["id"] == "migration_a"


# ------------------------------------------------------------------------ workflow

yaml = pytest.importorskip("yaml")


@pytest.fixture(scope="module")
def wf():
    return yaml.safe_load(WORKFLOW.read_text())


def steps_of(job):
    return job["steps"]


def runner_steps(wf):
    for name, job in wf["jobs"].items():
        for step in steps_of(job):
            if "python -m backend.migrate" in step.get("run", ""):
                yield name, step


def test_workflow_modes_and_inputs(wf):
    inputs = wf[True]["workflow_dispatch"]["inputs"]
    assert inputs["mode"]["options"] == ["status", "preflight", "baseline", "apply"]
    assert inputs["mode"]["default"] == "status"
    assert len(inputs) <= 10  # GitHub's limit for workflow_dispatch inputs
    for name in (
        "baseline_ids",
        "operator",
        "approval_ref",
        "confirm_baseline",
        "preflight_sha",
    ):
        assert name in inputs
    assert not any("all" == v for v in inputs["baseline_ids"].get("options", []))


@pytest.mark.parametrize(
    "job, mode",
    [
        ("db-status", "status"),
        ("db-preflight", "preflight"),
        ("db-baseline", "baseline"),
        ("db-apply", "apply"),
    ],
)
def test_database_jobs_are_gated(wf, job, mode):
    j = wf["jobs"][job]
    cond = j["if"]
    assert "github.event_name == 'workflow_dispatch'" in cond
    assert "github.ref == 'refs/heads/main'" in cond
    assert f"inputs.mode == '{mode}'" in cond
    assert j["environment"] == "production-db"
    assert j["permissions"] == {"contents": "read"}
    assert j["concurrency"] == {"group": "migrations-db", "cancel-in-progress": False}
    if job == "db-baseline":
        assert j["needs"] == ["migrations", "leave-one-out-gate", "baseline-validate"]
    else:
        assert j["needs"] == ["migrations", "leave-one-out-gate"]


def test_baseline_and_preflight_share_the_apply_concurrency_group(wf):
    groups = {
        wf["jobs"][j]["concurrency"]["group"]
        for j in ("db-preflight", "db-baseline", "db-apply", "db-status")
    }
    assert groups == {"migrations-db"}


def test_secret_is_only_in_steps_that_run_the_runner(wf):
    text = WORKFLOW.read_text()
    assert text.count("secrets.DATABASE_URL") == 4  # status, preflight, baseline, apply
    for job in wf["jobs"].values():
        for step in steps_of(job):
            uses_secret = "secrets.DATABASE_URL" in json.dumps(step)
            runs_runner = "python -m backend.migrate" in step.get("run", "")
            if uses_secret:
                assert runs_runner
                assert (
                    step["env"]["MIGRATE_DATABASE_URL"] == "${{ secrets.DATABASE_URL }}"
                )
            if step.get("uses", "").startswith("actions/upload-artifact"):
                assert "env" not in step
    # job-level and workflow-level env never carry it
    assert "env" not in wf and all("env" not in j for j in wf["jobs"].values())


def test_no_input_is_interpolated_into_shell_text(wf):
    for name, job in wf["jobs"].items():
        for step in steps_of(job):
            run_text = step.get("run", "")
            assert "${{" not in run_text, f"{name}: expression inside a run script"
            assert "inputs." not in run_text
    # inputs reach the shell through env only
    baseline_env = {
        k: v
        for step in steps_of(wf["jobs"]["db-baseline"])
        for k, v in step.get("env", {}).items()
    }
    for key in (
        "BASELINE_IDS",
        "OPERATOR",
        "APPROVAL_REF",
        "CONFIRM_BASELINE",
        "PREFLIGHT_SHA",
    ):
        assert baseline_env[key].startswith("${{ inputs.")


def test_baseline_job_never_applies_and_never_empties(wf):
    job = wf["jobs"]["db-baseline"]
    blob = "\n".join(s.get("run", "") for s in steps_of(job))
    assert "baseline-record" in blob
    for forbidden in (
        "--empty-database",
        " apply",
        "--apply",
        "import-baseline",
        "psql",
        ".sql",
    ):
        assert forbidden not in blob
    assert cli.BASELINE_CONFIRM_PHRASE == "BASELINE LEDGER ONLY"
    assert (
        "--preflight-sha" in blob and "--approval-ref" in blob and "--confirm" in blob
    )
    assert (
        "--ack-unverified" not in blob
    )  # entries with data statements stay unbaselinable here


def test_baseline_validation_is_its_own_job_before_the_approval_gate(wf):
    job = wf["jobs"]["baseline-validate"]
    assert (
        "environment" not in job
    )  # no reviewer is asked, no environment secret is reachable
    assert "inputs.mode == 'baseline'" in job["if"]
    assert job["needs"] == ["migrations", "leave-one-out-gate"]
    assert job["permissions"] == {"contents": "read"}
    blob = json.dumps(job)
    assert "secrets." not in blob and "MIGRATE_DATABASE_URL" not in blob
    assert "python -m backend.migrate" not in blob and "pip install" not in blob
    script = "\n".join(s.get("run", "") for s in steps_of(job))
    assert "BASELINE LEDGER ONLY" in script
    assert "all" in script  # an 'all' wildcard is rejected before any approval
    # the approved job depends on it and no longer carries the validation itself
    assert "baseline-validate" in wf["jobs"]["db-baseline"]["needs"]
    assert "Validate inputs" not in [
        s.get("name") for s in steps_of(wf["jobs"]["db-baseline"])
    ]


def test_runner_output_is_wrapped_so_ids_cannot_inject_workflow_commands(wf):
    for name in ("db-preflight", "db-baseline"):
        (step,) = [
            s
            for s in steps_of(wf["jobs"][name])
            if "python -m backend.migrate" in s.get("run", "")
        ]
        assert "::stop-commands::" in step["run"] and 'echo "::$token::"' in step["run"]
        assert step["run"].index("::stop-commands::") < step["run"].index(
            "python -m backend.migrate"
        )


def test_preflight_job_publishes_no_artifact_and_no_per_entry_state(wf):
    """The repository is public: logs and artifacts are world readable (README decision)."""
    steps = steps_of(wf["jobs"]["db-preflight"])
    assert not [s for s in steps if "upload-artifact" in s.get("uses", "")]
    (run_step,) = [s for s in steps if "migrate preflight" in s.get("run", "")]
    script = run_step["run"]
    assert "--summary-only" in script and "--out" not in script
    assert "tee" not in script and "migrate-preflight" not in script
    assert "preflight-sha" in script


def test_top_level_permissions_are_read_only_and_no_job_can_write(wf):
    assert wf["permissions"] == {"contents": "read"}
    for name, job in wf["jobs"].items():
        perms = job.get("permissions", {})
        assert perms in ({}, {"contents": "read"}), name
        assert not any(v == "write" for v in perms.values()), name


def test_actions_stay_pinned_to_commit_shas(wf):
    for job in wf["jobs"].values():
        for step in steps_of(job):
            if "uses" in step:
                assert re.fullmatch(r"[\w./-]+@[0-9a-f]{40}", step["uses"]), step[
                    "uses"
                ]


def test_runner_steps_use_the_documented_commands(wf):
    seen = {n: s["run"] for n, s in runner_steps(wf)}
    assert "migrate status" in seen["db-status"]
    assert "migrate preflight" in seen["db-preflight"]
    assert "migrate baseline-record" in seen["db-baseline"]
    assert "migrate apply" in seen["db-apply"]


# ------------------------------------------------- review fixes: M1 inline columns / DO blocks


def test_inline_columns_are_checked_and_inline_constraints_are_creator_records():
    ops = pf.extract_ops(
        "CREATE TABLE skillup_dev.t (id int PRIMARY KEY, note text DEFAULT 'a,b',\n"
        "  c numeric(10,2) CONSTRAINT c_pos CHECK (c > 0), UNIQUE (id, note),\n"
        "  CONSTRAINT t_fk FOREIGN KEY (id) REFERENCES skillup_dev.u (id));"
    )
    creators = sorted((op.effect.type, op.effect.label) for op in ops if not op.check)
    assert creators == [
        ("constraint", "skillup_dev.t.c_pos"),
        ("constraint", "skillup_dev.t.t_fk"),
        # unnamed ones, under the names Postgres gives them
        ("constraint", "skillup_dev.t.t_id_note_key"),
        ("constraint", "skillup_dev.t.t_pkey"),
    ]
    # the entry's own inline columns ARE checked (an older table without a later-added
    # column must not read present); only inline constraints stay creator records
    assert sorted((o.effect.type, o.effect.label) for o in ops if o.check) == [
        ("column", "skillup_dev.t.c"),
        ("column", "skillup_dev.t.id"),
        ("column", "skillup_dev.t.note"),
        ("table", "skillup_dev.t"),
    ]
    assert pf.extract_ops("CREATE TABLE skillup_dev.t AS SELECT 1 AS x;")[0].check


def test_add_column_that_another_entry_creates_inline_is_weak_evidence(tmp_path):
    root = make_root(
        tmp_path,
        {
            "migration_one.sql": "CREATE TABLE skillup_dev.t (id int, extra text);\n",
            "migration_two.sql": "ALTER TABLE skillup_dev.t ADD COLUMN IF NOT EXISTS extra text;\n"
            "ALTER TABLE skillup_dev.t ADD COLUMN IF NOT EXISTS own text;\n",
        },
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_one", "kind": "schema", "path": "migration_one.sql"},
                {"id": "migration_two", "kind": "schema", "path": "migration_two.sql"},
            ]
        }
    )
    one, two = pf.analyse_manifest(manifest, root)
    assert {e.label: e.strength for e in one.effects} == {
        "skillup_dev.t": "strong",
        "skillup_dev.t.id": "strong",
        "skillup_dev.t.extra": "weak",  # also added by migration_two: shared, so weak
    }
    assert {e.label: e.strength for e in two.effects} == {
        "skillup_dev.t.extra": "weak",
        "skillup_dev.t.own": "strong",
    }
    # only the shared column exists: the second entry must not read present
    cat = FakeCatalog(relations={"skillup_dev.t"}, columns={"skillup_dev.t.extra"})
    got = pf.build_report(manifest, root, cat).verdicts()
    assert got["migration_two"] == pf.ABSENT  # the shared column alone proves nothing


def test_the_pass_conditions_repro_is_not_present_when_only_its_predecessors_ran(
    tmp_path,
):
    """M1: shared inline column + a CHECK hidden in a DO block."""
    root = make_root(
        tmp_path,
        {
            "migration_pilot.sql": "CREATE TABLE skillup_dev.opts (id int, pass_required_codes text[]);\n",
            "migration_pass.sql": "ALTER TABLE skillup_dev.opts ADD COLUMN IF NOT EXISTS pass_required_codes text[];\n"
            "DO $$ BEGIN ALTER TABLE skillup_dev.opts ADD CONSTRAINT opts_chk CHECK (id > 0); END $$;\n",
        },
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {
                    "id": "migration_pilot",
                    "kind": "schema",
                    "path": "migration_pilot.sql",
                },
                {
                    "id": "migration_pass",
                    "kind": "schema",
                    "path": "migration_pass.sql",
                },
            ]
        }
    )
    cat = FakeCatalog(
        relations={"skillup_dev.opts"},
        columns={"skillup_dev.opts.id", "skillup_dev.opts.pass_required_codes"},
    )
    got = pf.build_report(manifest, root, cat)
    assert got.verdicts() == {
        "migration_pilot": pf.PRESENT,
        "migration_pass": pf.UNKNOWN,
    }
    assert pf.count_do_blocks("DO $$ BEGIN NULL; END $$; SELECT 1;") == 1


@pytest.mark.parametrize(
    "results, do_blocks, expected",
    [
        ([(e(), "yes")], 0, pf.PRESENT),
        ([(e(), "yes")], 1, pf.UNKNOWN),  # a single strong effect + a DO block
        ([(e("weak"), "yes")], 1, pf.UNKNOWN),
        ([(e(), "yes"), (e(), "yes")], 1, pf.PRESENT),  # two strong effects verified
        ([(e(), "no")], 1, pf.ABSENT),  # a DO block never makes a verdict less accurate
    ],
)
def test_decide_with_do_blocks(results, do_blocks, expected):
    assert pf.decide(results, do_blocks)[0] == expected


def load_repo_manifest():
    backend = Path(__file__).resolve().parents[1]
    return mf.load_manifest(backend / "migrate" / "manifest.toml"), backend


class SimCatalog:
    """An independent model of "the first k entries have been applied" (sets of keys)."""

    def __init__(self):
        self.rel, self.col, self.other = set(), set(), set()
        self.rows, self.scoped = {}, {}

    def apply(self, op):
        eff, add = op.effect, op.action == "create"
        if eff.type in ("table", "view"):
            target, key = self.rel, (eff.schema, eff.name)
            if not add:
                self.col = {c for c in self.col if c[:2] != key}
        elif eff.type == "column":
            target, key = self.col, (eff.schema, eff.table, eff.name)
        else:
            target, key = self.other, (eff.type, eff.schema, eff.table, eff.name)
        (target.add if add else target.discard)(key)

    def relation_kind(self, schema, name):
        return "r" if (schema, name) in self.rel else None

    def column_exists(self, schema, table, column):
        return (schema, table, column) in self.col

    def function_exists(self, schema, name):
        return ("function", schema, "", name) in self.other

    def policy_exists(self, schema, table, name):
        return ("policy", schema, table, name) in self.other

    def index_exists(self, schema, name):
        return ("index", schema, "", name) in self.other

    def constraint_exists(self, schema, table, name):
        return ("constraint", schema, table, name) in self.other

    def trigger_exists(self, schema, table, name):
        return ("trigger", schema, table, name) in self.other

    def count_rows(self, effect):
        if effect.where:
            return self.scoped.get((effect.name, effect.where), 0)
        return self.rows.get(effect.name, 0)


def simulate_first_k_applied(monkeypatch, *, mutate=False):
    """Yield (k, entries, verdicts) for k = 0..N, applying entries in manifest order.

    The simulated database is built with the real parser; ``mutate`` then disables the
    inline-creator records and the DO-block rule in the code under test only.
    """
    from migrate import sqlio

    manifest, backend = load_repo_manifest()
    ops_by_entry = []
    for entry in manifest.entries:
        files = mf.entry_files(entry, backend)
        raw = (
            sqlio.read_capped(files[0], pf.MAX_PARSE_BYTES)
            if not entry.is_group and len(files) == 1
            else None
        )
        text = sqlio.normalise_bytes(raw).decode("utf-8", "replace") if raw else ""
        ops_by_entry.append(pf.extract_ops(text))
    if mutate:
        monkeypatch.setattr(pf, "_inline_create_ops", lambda *a, **k: [])
        monkeypatch.setattr(pf, "MIN_STRONG_WITH_DO_BLOCKS", 0)
    analysed = pf.analyse_manifest(manifest, backend)
    monkeypatch.setattr(pf, "analyse_manifest", lambda *a, **k: analysed)
    for k in range(len(manifest.entries) + 1):
        cat = SimCatalog()
        for entry, ops in zip(manifest.entries[:k], ops_by_entry[:k]):
            for op in ops:
                cat.apply(op)
            for rc in entry.verify_rows:
                cat.rows[rc.table] = max(cat.rows.get(rc.table, 0), rc.min_rows)
                cat.scoped[(rc.table, rc.where)] = rc.min_rows
        yield k, manifest.entries, pf.build_report(manifest, backend, cat).verdicts()


def test_no_unapplied_entry_reads_present_for_any_applied_prefix(monkeypatch):
    """M1: apply the first k of the 62 ordered entries to a fake catalog, for every k."""
    assert len(load_repo_manifest()[0].entries) >= 62
    false_present = []
    for k, entries, got in simulate_first_k_applied(monkeypatch):
        false_present += [(k, e.id) for e in entries[k:] if got[e.id] == pf.PRESENT]
    assert false_present == []


def test_the_prefix_simulation_catches_the_original_defect(monkeypatch):
    """Mutation check: without inline-creator records and the DO rule the repro appears."""
    false_present = {
        e.id
        for k, entries, got in simulate_first_k_applied(monkeypatch, mutate=True)
        for e in entries[k:]
        if got[e.id] == pf.PRESENT
    }
    assert "migration_school_subject_pass_conditions_2026-10-24" in false_present


def test_every_add_column_that_coincides_with_another_files_inline_column_is_weak():
    from migrate import sqlio

    manifest, backend = load_repo_manifest()
    sources = [
        (e.id, mf.entry_files(e, backend)[0])
        for e in manifest.entries
        if not e.is_group and len(mf.entry_files(e, backend)) == 1
    ] + [
        (u.path, backend / u.path)
        for u in manifest.unordered
        if (backend / u.path).is_file() and u.path.endswith((".sql", ".sql.gz"))
    ]
    inline, added = {}, []
    for ident, path in sources:
        raw = sqlio.read_capped(path, pf.MAX_PARSE_BYTES)
        if raw is None:
            continue
        text = sqlio.normalise_bytes(raw).decode("utf-8", "replace")
        for op in pf.extract_ops(text):
            if op.effect.type == "column" and op.action == "create":
                key = pf._norm_key(op.effect)
                if op.inline:
                    inline.setdefault(key, set()).add(ident)
                elif op.check:
                    added.append((ident, key))
    analysed = {r.id: r for r in pf.analyse_manifest(manifest, backend)}
    coinciding = [(i, k) for i, k in added if inline.get(k, set()) - {i}]
    assert len(coinciding) >= 12  # the review found 12 such pairs
    for ident, key in coinciding:
        strengths = [
            x.strength
            for x in analysed[ident].effects
            if x.type == "column" and pf._norm_key(x) == key
        ]
        assert strengths and set(strengths) == {"weak"}, (ident, key)


# ---------------------------------------------- review fixes: M2 replacement kinds and acks


def test_replacement_and_row_deleting_kinds_are_never_present(tmp_path):
    root = make_root(
        tmp_path,
        {
            "migration_t.sql": "CREATE TABLE skillup_dev.t (x int);\n",
            "seed_opts.sql": "DELETE FROM skillup_dev.t;\nINSERT INTO skillup_dev.t VALUES (1);\n",
            "fix.sql": "CREATE TABLE skillup_dev.u (x int);\nDELETE FROM skillup_dev.u;\n",
        },
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_t", "kind": "schema", "path": "migration_t.sql"},
                {
                    "id": "seed_opts",
                    "kind": "destructive",
                    "path": "seed_opts.sql",
                    "approval": "x",
                    "verify_rows": [{"table": "t", "min_rows": 578}],
                },
                {
                    "id": "fix",
                    "kind": "data_destructive",
                    "path": "fix.sql",
                    "approval": "x",
                },
            ]
        }
    )
    # an older generation of the seed (604 rows) satisfies the one-sided 578 floor
    cat = FakeCatalog(
        relations={"skillup_dev.t", "skillup_dev.u"},
        columns={"skillup_dev.t.x", "skillup_dev.u.x"},
        counts={"skillup_dev.t": 604},
    )
    report = pf.build_report(manifest, root, cat)
    assert report.verdicts() == {
        "migration_t": pf.PRESENT,
        "seed_opts": pf.UNKNOWN,
        "fix": pf.UNKNOWN,
    }
    assert "never baselinable" in report.reasons()["seed_opts"]
    # not present means the absent/partial verdicts stay informative
    assert (
        pf.build_report(manifest, root, FakeCatalog()).verdicts()["seed_opts"]
        == pf.ABSENT
    )


def test_repo_replacement_seeds_are_never_present_even_with_an_older_larger_seed(
    monkeypatch,
):
    manifest, backend = load_repo_manifest()
    cat = SimCatalog()
    cat.rows["programme_subject_options"] = 604  # the older generation
    cat.scoped = {}
    analysed = pf.analyse_manifest(manifest, backend)
    monkeypatch.setattr(pf, "analyse_manifest", lambda *a, **k: analysed)
    report = pf.build_report(manifest, backend, cat)
    for ident in ("seed_subject_options", "seed_subject_rule_records"):
        assert report.verdicts()[ident] != pf.PRESENT
    kinds_ = {e.id: e.kind for e in manifest.entries}
    for ident, verdict in report.verdicts().items():
        if kinds_.get(ident) in pf.NEVER_PRESENT_KINDS:
            assert verdict != pf.PRESENT, ident


def test_baseline_refuses_unverified_data_statements_without_an_exact_ack(
    tmp_path, sqlite_bootstrap, capsys
):
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a,seed_s") == 1  # seed_s has an INSERT
    err = capsys.readouterr().err
    assert "--ack-unverified" in err and "seed_s" in err
    assert not ex.has_table("schema_migrations") and ex.locks == []
    for ack in ("migration_a", "migration_a,seed_s", "other", "seed_s,seed_s,x"):
        ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
        assert (
            record(tmp_path, ex, ids="migration_a,seed_s", **{"--ack-unverified": ack})
            == 1
        )
        assert not ex.has_table("schema_migrations")
    ex = PgFake(FakeCatalog(**FULL))
    assert (
        record(tmp_path, ex, ids="migration_a,seed_s", **{"--ack-unverified": "seed_s"})
        == 0
    )
    assert [r[0] for r in rows(ex)] == ["migration_a", "seed_s"]


def test_ack_alone_cannot_baseline_something_that_is_not_present(
    tmp_path, sqlite_bootstrap
):
    sha = good_sha(tmp_path, FakeCatalog())
    ex = PgFake(FakeCatalog(), with_ledger=False)
    assert (
        record(tmp_path, ex, ids="seed_s", sha=sha, **{"--ack-unverified": "seed_s"})
        == 1
    )


# ------------------------------------------------------- review fixes: N1 lock before preflight


def test_baseline_takes_the_advisory_lock_before_the_preflight_and_holds_it(
    tmp_path, sqlite_bootstrap
):
    events = []
    ex = PgFake(FakeCatalog(**FULL))
    real_lock, real_unlock, real_begin = (
        ex.try_advisory_lock,
        ex.advisory_unlock,
        ex.begin,
    )
    ex.try_advisory_lock = lambda key: (events.append("lock"), real_lock(key))[1]
    ex.advisory_unlock = lambda key: (events.append("unlock"), real_unlock(key))[1]

    def begin(*, read_only=False):
        events.append("begin-ro" if read_only else "begin-rw")
        real_begin(read_only=read_only)

    ex.begin = begin
    assert record(tmp_path, ex) == 0
    assert events == ["lock", "begin-ro", "begin-rw", "unlock"]  # one lock around both


def test_busy_lock_refuses_before_any_preflight_query(
    tmp_path, sqlite_bootstrap, capsys
):
    ex = PgFake(FakeCatalog(**FULL), lock_free=False)
    assert record(tmp_path, ex) == 1
    assert "advisory lock" in capsys.readouterr().err
    assert ex.begins == [] and ex.queries == [] and ex.closed


def test_lock_is_released_when_the_baseline_is_refused(tmp_path, sqlite_bootstrap):
    ex = PgFake(FakeCatalog(**FULL))
    assert record(tmp_path, ex, ids="migration_c") == 1
    assert ex.locks == [] and ex.closed


# ------------------------------------------------------ review fixes: N2 savepoint per check


def test_a_failing_check_marks_only_that_check_unknown_and_keeps_the_rest(tmp_path):
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL))
    ex.fail_queries = {"pg_catalog.pg_attribute"}  # every column lookup fails once
    report = pf.run_preflight(manifest, root, ex)
    got = report.verdicts()
    assert got["migration_a"] == pf.UNKNOWN  # its column check failed
    assert got["migration_b"] == pf.UNKNOWN  # so did its inline column's
    assert got["seed_s"] == pf.PRESENT  # later (row) checks still ran
    sp = ex.savepoints
    assert sp.count(pf._ROLLBACK_TO) >= 1
    assert sp.count(pf._SAVEPOINT) == sp.count(pf._RELEASE)  # ROLLBACK TO also releases
    assert ex.executed == [] and ex.begins == [True] and not ex.in_tx


def test_without_a_savepoint_one_failure_would_poison_every_later_check(tmp_path):
    """Mutation: run the same failure with the savepoint guard disabled."""
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL))
    ex.fail_queries = {"pg_catalog.pg_attribute"}
    cat = pf.PgCatalog(ex)
    cat._guarded = lambda fn: fn()  # no savepoint
    report = pf.build_report(manifest, root, cat)
    assert (
        report.verdicts()["migration_b"] == pf.UNKNOWN
    )  # aborted txn: collateral damage


def test_pgcatalog_select_only_guard_is_a_real_raise_not_an_assert():
    import inspect

    src = inspect.getsource(pf.PgCatalog._one)
    assert "assert" not in src
    with pytest.raises(RuntimeError, match="SELECT-only"):
        pf.PgCatalog(object())._one("DELETE FROM t", ())


def test_preflight_summary_only_prints_counts_and_no_entry_names(tmp_path, capsys):
    root, mpath, _ = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL))
    assert run(mpath, root, ex, "preflight", "--summary-only") == 0
    out = capsys.readouterr().out
    assert "present:" in out and "preflight-sha: " in out
    assert "migration_a" not in out and "skillup_dev" not in out


# ================================================================================================
# Review round 2: auto-named constraints, the DROP/ADD re-create idiom, unparsed entries,
# CI-safe refusals, duplicate acks, parser blind spots. The catalogs below are written by hand
# from what a real Postgres 16 contains (see test_migrate_preflight_realpg for the live oracle);
# none of them is derived from ``extract_ops``.
# ================================================================================================


class HandCatalog(FakeCatalog):
    """Constraints, policies, indexes and triggers listed by hand as ``schema.table.name``."""

    def __init__(self, constraints=(), policies=(), triggers=(), **kw):
        super().__init__(**kw)
        self.constraints = set(constraints)
        self.policies = set(policies)
        self.triggers = set(triggers)

    def constraint_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" in self.constraints

    def policy_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" in self.policies

    def trigger_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" in self.triggers


class EverythingExists(HandCatalog):
    """The most generous database: every object exists and every table is full."""

    def relation_kind(self, schema, name):
        return "r"

    def column_exists(self, schema, table, column):
        return True

    def function_exists(self, schema, name):
        return True

    def policy_exists(self, schema, table, name):
        return True

    def index_exists(self, schema, name):
        return True

    def constraint_exists(self, schema, table, name):
        return True

    def trigger_exists(self, schema, table, name):
        return True

    def count_rows(self, effect):
        return 10**9


def mini(tmp_path, files, kinds=None, **extra):
    """Ordered manifest of the given ``{name.sql: text}`` files, in dict order."""
    root = make_root(tmp_path, files)
    entries = []
    for name in files:
        ident = name.removesuffix(".sql")
        entries.append(
            {"id": ident, "kind": (kinds or {}).get(ident, "schema"), "path": name}
            | extra.get(ident, {})
        )
    return root, mf.parse_manifest({"entry": entries})


def names_of(text, **kw):
    return sorted(
        o.effect.name
        for o in pf.extract_ops(text)
        if o.effect.type == "constraint" and o.action == "create"
    )


# ------------------------------------------------ B1: auto-generated constraint names


def test_unnamed_inline_constraints_are_recorded_under_postgres_auto_names():
    """Names copied from a real PG16 (CREATE TABLE then SELECT conname FROM pg_constraint)."""
    text = """
    CREATE TABLE skillup_dev.a (
      id int PRIMARY KEY,
      x text CHECK (x IN ('a', 'b')),
      y int CHECK (y > 0 AND x <> ''),
      z int UNIQUE REFERENCES skillup_dev.a (id),
      w int CHECK (w > y),
      CONSTRAINT q CHECK (w < 9)
    );
    CREATE TABLE skillup_dev.b (
      id int, UNIQUE (id), FOREIGN KEY (id) REFERENCES skillup_dev.a (id),
      CHECK (id > 1), CHECK (id < 9), CHECK (id > 2)
    );
    """
    got = {
        (o.effect.table, o.effect.name)
        for o in pf.extract_ops(text)
        if o.effect.type == "constraint"
    }
    assert got == {
        ("a", "a_pkey"),
        ("a", "a_x_check"),
        ("a", "a_check"),  # mentions two columns: no column part
        ("a", "a_z_key"),
        ("a", "a_z_fkey"),
        ("a", "a_check1"),  # w > y: two columns again, the number goes on the label
        ("a", "q"),
        ("b", "b_id_key"),
        ("b", "b_id_fkey"),
        ("b", "b_id_check"),
        ("b", "b_id_check1"),
        ("b", "b_id_check2"),
    }


def test_auto_names_are_clipped_to_63_bytes_like_the_server():
    """Literals from a real PG16: the longer of table/column part loses characters, the suffix never."""
    text = """
    CREATE TABLE tt.a_very_long_table_name_that_will_need_truncation_to_fit_in_63_bytes (
      a_very_long_column_name_that_also_needs_truncation_to_fit int PRIMARY KEY,
      b int CHECK (b > 0), c int UNIQUE,
      UNIQUE (a_very_long_column_name_that_also_needs_truncation_to_fit, b, c));
    CREATE TABLE tt.short (
      a_very_long_column_name_that_also_needs_truncation_to_fit int
        CHECK (a_very_long_column_name_that_also_needs_truncation_to_fit > 0),
      x_very_long_column_name_that_also_needs_truncation_to_fit_in_the_end int UNIQUE);
    """
    assert names_of(text) == sorted(
        [
            "a_very_long_table_name_that_w_a_very_long_column_name_that__key",
            "a_very_long_table_name_that_will_need_truncation_to_fit_b_check",
            "a_very_long_table_name_that_will_need_truncation_to_fit_i_c_key",
            "a_very_long_table_name_that_will_need_truncation_to_fit_in_pkey",
            "short_a_very_long_column_name_that_also_needs_truncation__check",
            "short_x_very_long_column_name_that_also_needs_truncation_to_key",
        ]
    )
    assert pf.make_object_name("t", "c", "check") == "t_c_check"
    assert pf.make_object_name("t", None, "pkey") == "t_pkey"
    assert len(pf.make_object_name("t" * 70, "c" * 70, "check")) == 63


def test_alter_added_unnamed_constraints_are_recorded_too():
    text = """
    ALTER TABLE skillup_dev.t ADD COLUMN v int CHECK (v > 1) UNIQUE REFERENCES skillup_dev.u (id),
      ADD PRIMARY KEY (id), ADD UNIQUE (a, b), ADD FOREIGN KEY (a) REFERENCES skillup_dev.u (id),
      ADD CHECK (id > 0);
    """
    got = names_of(text)
    assert {"t_v_key", "t_v_fkey", "t_pkey", "t_a_b_key", "t_a_fkey"} <= set(got)
    # a CHECK's name depends on columns this statement does not show: a wildcard creator
    assert got.count(pf.WILDCARD) == 2  # the column-level CHECK and the table-level one


def test_an_underivable_name_is_a_wildcard_that_weakens_constraints_on_that_table(
    tmp_path,
):
    root, manifest = mini(
        tmp_path,
        {
            "one.sql": "CREATE TABLE skillup_dev.t (id int, EXCLUDE USING gist (id WITH =));\n",
            "two.sql": "ALTER TABLE skillup_dev.t ADD CONSTRAINT t_extra CHECK (id > 0);\n"
            "CREATE TABLE skillup_dev.own (x int);\n",
        },
    )
    one, two = pf.analyse_manifest(manifest, root)
    strengths = {e.label: e.strength for e in two.effects}
    assert strengths["skillup_dev.t.t_extra"] == "weak"
    assert strengths["skillup_dev.own"] == "strong"


# ---- the exact scenario from the review, with a hand-written catalog


WIDEN_FILES = {
    "migration_rel.sql": "CREATE TABLE skillup_dev.rel (\n"
    "  id int PRIMARY KEY,\n"
    "  from_item_type text NOT NULL CHECK (from_item_type IN ('tool', 'skill')),\n"
    "  to_item_type text NOT NULL CHECK (to_item_type IN ('tool', 'skill'))\n);\n",
    "migration_widen.sql": "ALTER TABLE skillup_dev.rel DROP CONSTRAINT IF EXISTS rel_from_item_type_check;\n"
    "ALTER TABLE skillup_dev.rel ADD CONSTRAINT rel_from_item_type_check\n"
    "  CHECK (from_item_type IN ('tool', 'skill', 'book'));\n"
    "ALTER TABLE skillup_dev.rel DROP CONSTRAINT IF EXISTS rel_to_item_type_check;\n"
    "ALTER TABLE skillup_dev.rel ADD CONSTRAINT rel_to_item_type_check\n"
    "  CHECK (to_item_type IN ('tool', 'skill', 'book'));\n",
}

# what a real database holds after ONLY migration_rel ran (names read back from pg_constraint)
AFTER_REL_ONLY = dict(
    relations={"skillup_dev.rel"},
    columns={
        "skillup_dev.rel.id",
        "skillup_dev.rel.from_item_type",
        "skillup_dev.rel.to_item_type",
    },
    constraints={
        "skillup_dev.rel.rel_pkey",
        "skillup_dev.rel.rel_from_item_type_check",
        "skillup_dev.rel.rel_to_item_type_check",
    },
)


def test_create_table_inline_check_followed_by_a_drop_add_entry_is_not_present(
    tmp_path,
):
    root, manifest = mini(tmp_path, WIDEN_FILES)
    got = pf.build_report(manifest, root, HandCatalog(**AFTER_REL_ONLY)).verdicts()
    assert got["migration_rel"] == pf.PRESENT
    assert (
        got["migration_widen"] != pf.PRESENT
    )  # the widen did not run: names match, defs differ
    reason = pf.build_report(manifest, root, HandCatalog(**AFTER_REL_ONLY)).reasons()
    assert "weak" in reason["migration_widen"]


def test_drop_add_idiom_alone_cannot_make_an_entry_present_even_without_a_creator(
    tmp_path,
):
    root, manifest = mini(
        tmp_path, {"only_widen.sql": WIDEN_FILES["migration_widen.sql"]}
    )
    got = pf.build_report(manifest, root, EverythingExists()).verdicts()
    assert got["only_widen"] == pf.UNKNOWN


def test_auto_named_creator_makes_a_later_add_constraint_of_the_same_name_shared(
    tmp_path,
):
    """No DROP at all: the plain ADD still shares its name with the unnamed inline CHECK."""
    root, manifest = mini(
        tmp_path,
        {
            "one.sql": WIDEN_FILES["migration_rel.sql"],
            "two.sql": "ALTER TABLE skillup_dev.rel ADD CONSTRAINT rel_from_item_type_check\n"
            "  CHECK (from_item_type IN ('tool'));\n",
        },
    )
    two = pf.analyse_manifest(manifest, root)[1]
    assert [(e.label, e.strength) for e in two.effects] == [
        ("skillup_dev.rel.rel_from_item_type_check", "weak")
    ]
    got = pf.build_report(manifest, root, HandCatalog(**AFTER_REL_ONLY)).verdicts()
    assert got["two"] == pf.UNKNOWN


@pytest.mark.parametrize(
    "sql, weak_label",
    [
        (
            "DROP POLICY IF EXISTS p ON skillup_dev.t;\nCREATE POLICY p ON skillup_dev.t USING (true);",
            "skillup_dev.t.p",
        ),
        (
            "DROP INDEX IF EXISTS skillup_dev.ix;\nCREATE INDEX ix ON skillup_dev.t (a);",
            "skillup_dev.ix",
        ),
        (
            "DROP TRIGGER IF EXISTS g ON skillup_dev.t;\n"
            "CREATE TRIGGER g BEFORE UPDATE ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION f();",
            "skillup_dev.t.g",
        ),
        (
            "ALTER TABLE skillup_dev.t DROP COLUMN IF EXISTS c;\nALTER TABLE skillup_dev.t ADD COLUMN c text;",
            "skillup_dev.t.c",
        ),
        (
            "DROP TABLE IF EXISTS skillup_dev.t;\nCREATE TABLE skillup_dev.t (a int);",
            "skillup_dev.t",
        ),
        (  # objects on a table the file drops and rebuilds belong to the same re-create
            "DROP TABLE IF EXISTS skillup_dev.t;\nCREATE TABLE skillup_dev.t (a int);\n"
            "CREATE INDEX ix2 ON skillup_dev.t (a);",
            "skillup_dev.ix2",
        ),
    ],
)
def test_anything_the_same_file_drops_is_weak_evidence(tmp_path, sql, weak_label):
    root, manifest = mini(tmp_path, {"m.sql": sql})
    (analysed,) = pf.analyse_manifest(manifest, root)
    assert {e.label: e.strength for e in analysed.effects}[weak_label] == "weak"


def test_drop_then_create_of_a_table_alone_is_not_present(tmp_path):
    root, manifest = mini(
        tmp_path,
        {
            "m.sql": "DROP TABLE IF EXISTS skillup_dev.t;\nCREATE TABLE skillup_dev.t (a int);\n"
        },
    )
    got = pf.build_report(manifest, root, EverythingExists()).verdicts()
    assert got["m"] == pf.UNKNOWN


REPO = Path(__file__).resolve().parents[1]


def test_repo_files_the_review_named_do_not_read_present_on_an_all_true_catalog():
    """The two ordered/unordered files the reviewer reproduced, against the real manifest.

    ``EverythingExists`` is the most generous catalog possible; the entries below must still
    not be ``present`` because their only evidence is a re-created constraint name.
    """
    manifest, backend = load_repo_manifest()
    got = pf.build_report(manifest, backend, EverythingExists()).verdicts()
    assert (
        got["migration_career_item_relationships_item_type_widen_2026-10-22"]
        != pf.PRESENT
    )
    assert got["migration_career_item_relationships_2026-09-17"] in (
        pf.PRESENT,
        pf.UNKNOWN,
    )
    for unordered in (
        "migration_saved_resource_support.sql",
        "migration_ss3_secondary_starting_point_patch.sql",
    ):
        assert got[unordered] != pf.PRESENT, unordered


def test_the_repo_09_17_migration_records_the_auto_named_checks_the_widen_re_creates():
    text = REPO / "migration_career_item_relationships_2026-09-17.sql.gz"
    import gzip

    sql = (
        gzip.decompress(text.read_bytes()).decode()
        if text.exists()
        else (REPO / "migration_career_item_relationships_2026-09-17.sql").read_text()
    )
    assert {
        "career_item_relationships_from_item_type_check",
        "career_item_relationships_to_item_type_check",
    } <= set(names_of(sql))


# ------------------------------------------------ N-a: entries the parser never read


def test_group_missing_and_oversize_entries_are_flagged_unparsed(tmp_path):
    root = make_root(tmp_path, {"a.sql": "CREATE TABLE skillup_dev.a (x int);\n"})
    (root / "parts").mkdir()
    (root / "parts" / "part-001.sql").write_text(
        "INSERT INTO skillup_dev.a VALUES (1);\n"
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "single", "kind": "schema", "path": "a.sql"},
                {
                    "id": "group",
                    "kind": "seed",
                    "parts_glob": "parts/part-*.sql",
                    "expected_parts": 1,
                    "verify_rows": [{"table": "a", "min_rows": 1}],
                },
            ]
        }
    )
    single, group = pf.analyse_manifest(manifest, root)
    assert (single.unparsed, group.unparsed) == (False, True)
    assert pf.analyse_manifest(manifest, root, max_bytes=5)[0].unparsed
    report = pf.build_report(
        manifest,
        root,
        FakeCatalog(relations={"skillup_dev.a"}, counts={"skillup_dev.a": 5}),
    )
    flags = {e["id"]: e["unparsed"] for e in report.document["entries"]}
    assert flags == {"single": False, "group": True}


def test_baseline_needs_the_ack_for_an_entry_the_parser_could_not_read(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    """seed_s has only a row floor once it is "oversize": no data statements are counted."""
    original = pf.analyse_manifest
    monkeypatch.setattr(
        pf,
        "analyse_manifest",
        lambda m, r, s="skillup_dev", max_bytes=10: original(m, r, s, max_bytes),
    )
    sha = good_sha(tmp_path)
    got = pf.build_report(setup(tmp_path)[2], setup(tmp_path)[0], FakeCatalog(**FULL))
    seed = next(e for e in got.document["entries"] if e["id"] == "seed_s")
    assert seed["verdict"] == pf.PRESENT and seed["unverified_data_statements"] == 0
    assert seed["unparsed"] is True
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert (
        record(tmp_path, ex, ids="seed_s", sha=sha) == 1
    )  # was baselined without any ack
    assert "--ack-unverified" in capsys.readouterr().err
    assert not ex.has_table("schema_migrations")
    ex = PgFake(FakeCatalog(**FULL))
    assert (
        record(tmp_path, ex, ids="seed_s", sha=sha, **{"--ack-unverified": "seed_s"})
        == 0
    )


def test_the_workflow_cannot_baseline_an_unparsed_entry():
    """The workflow never passes --ack-unverified, so an unparsed/group entry is refused there."""
    assert (
        "--ack-unverified"
        not in WORKFLOW.read_text().split("db-baseline:")[1].split("db-apply:")[0]
    )
    manifest, backend = load_repo_manifest()
    flags = {r.id: r.unparsed for r in pf.analyse_manifest(manifest, backend)}
    for ident in ("seed_career_pilot", "seed_career_context_items_v1_parts"):
        assert flags[ident] is True, ident


@pytest.mark.parametrize(
    "sql, expected",
    [
        ("WITH x AS (SELECT 1) INSERT INTO skillup_dev.t SELECT * FROM x;", 1),
        (
            "WITH d AS (DELETE FROM skillup_dev.t RETURNING *) INSERT INTO skillup_dev.u SELECT * FROM d;",
            1,
        ),
        ("WITH RECURSIVE r AS (SELECT 1) UPDATE skillup_dev.t SET a = 1;", 1),
        ("WITH x AS (SELECT 1) DELETE FROM skillup_dev.t;", 1),
        ("CREATE VIEW skillup_dev.v AS WITH x AS (SELECT 1) SELECT * FROM x;", 0),
        ("CREATE TABLE skillup_dev.t (x int);", 0),
    ],
)
def test_data_modifying_cte_statements_are_counted(sql, expected):
    assert pf.count_data_statements(sql) == expected


# ------------------------------------------------ N-b: CI logs carry counts only


def test_ci_refusal_prints_counts_not_entry_names_or_verdicts(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    sha = good_sha(tmp_path, FakeCatalog())  # nothing exists: every id is refused
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    ex = PgFake(FakeCatalog(), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a,migration_b", sha=sha) == 1
    err = capsys.readouterr().err
    assert "2 of 2 requested id(s)" in err
    for leak in (
        "migration_a",
        "migration_b",
        "absent",
        "unknown",
        "partial",
        "skillup_dev",
    ):
        assert leak not in err
    assert not ex.has_table("schema_migrations")


def test_local_refusal_keeps_the_per_entry_detail(tmp_path, sqlite_bootstrap, capsys):
    sha = good_sha(tmp_path, FakeCatalog())
    ex = PgFake(FakeCatalog(), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a", sha=sha) == 1
    err = capsys.readouterr().err
    assert "migration_a: absent" in err


def test_ci_ack_refusal_names_no_entries_either(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a,seed_s") == 1
    err = capsys.readouterr().err
    assert "--ack-unverified" in err and "1 entry" in err
    assert "seed_s" not in err and "migration_a" not in err


# ------------------------------------------------ N-c: the workflow shell step enforces the CLI's rules


def _validate_script(wf):
    (step,) = [
        s
        for s in steps_of(wf["jobs"]["baseline-validate"])
        if s.get("name") == "Validate inputs"
    ]
    return step["run"]


def _run_validate(wf, **overrides):
    env = {
        "PATH": os.environ["PATH"],
        "BASELINE_IDS": "migration_a,seed_s",
        "OPERATOR": "ana",
        "APPROVAL_REF": "ticket-1",
        "CONFIRM_BASELINE": PHRASE,
        "PREFLIGHT_SHA": "ab" * 32,
    } | overrides
    done = subprocess.run(
        ["bash", "-c", _validate_script(wf)], env=env, capture_output=True, text=True
    )
    return done.returncode, done.stderr


FREE_TEXT_CASES = [
    "ana",
    "  padded  ",
    "x" * 200,
    "x" * 201,
    "",
    "   ",
    "two\nlines",
    "tab\tinside",
    "bell\x07",
    "nul-free but del\x7f",
    "trailing newline\n",
    "unicode é ✓",
    "e" * 199 + "é",
]


@pytest.mark.parametrize("field", ["OPERATOR", "APPROVAL_REF"])
def test_workflow_free_text_rules_equal_the_cli_rules(wf, field):
    """The shell step accepts exactly what ``cli._FREE_TEXT`` accepts (after the CLI's strip)."""
    for value in FREE_TEXT_CASES:
        code, err = _run_validate(wf, **{field: value})
        cli_accepts = bool(cli._FREE_TEXT.match(value.strip()))
        assert (code == 0) == cli_accepts, (field, value, err)


def test_workflow_validation_still_accepts_a_good_request_and_rejects_bad_ids(wf):
    assert _run_validate(wf)[0] == 0
    for ids in ("", "all", "a,,b", "a*", "a b", "../x", "a,ALL"):
        assert _run_validate(wf, BASELINE_IDS=ids)[0] != 0, ids
    assert _run_validate(wf, CONFIRM_BASELINE="yes")[0] != 0
    assert _run_validate(wf, PREFLIGHT_SHA="AB" * 32)[0] != 0


# ------------------------------------------------ N-d: duplicate acknowledgements


def test_ack_unverified_refuses_a_repeated_id(tmp_path, sqlite_bootstrap, capsys):
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert (
        record(
            tmp_path,
            ex,
            ids="migration_a,seed_s",
            **{"--ack-unverified": "seed_s,seed_s"},
        )
        == 1
    )
    assert "repeated id" in capsys.readouterr().err
    assert not ex.has_table("schema_migrations")
    with pytest.raises(cli.BaselineError):
        cli.parse_baseline_ids("a,b,a", allow_duplicates=False)
    assert cli.parse_baseline_ids("a,b,a") == [
        "a",
        "b",
    ]  # --ids keeps its documented dedupe


# ------------------------------------------------ N-e: parser blind spots


def test_if_not_exists_cannot_yield_a_table_named_if():
    for text in (
        "CREATE TABLE IF NOT EXISTS\n  (x int);",
        'CREATE TABLE IF NOT EXISTS "s"."a" (x int);',
        'ALTER TABLE IF EXISTS "S"."a" ADD COLUMN x int;',
    ):
        assert [
            o for o in pf.extract_ops(text) if o.effect.name in ("if", "if_")
        ] == [], text


def test_quoted_identifiers_in_ddl_are_skipped_and_flagged_not_guessed():
    text = (
        'CREATE TABLE IF NOT EXISTS "s"."a" (x int);\n'
        'ALTER TABLE skillup_dev.t ADD COLUMN IF NOT EXISTS "Q" int;\n'
        "CREATE TABLE skillup_dev.ok (x int);\n"
    )
    assert [(o.effect.type, o.effect.label) for o in pf.extract_ops(text)] == [
        ("table", "skillup_dev.ok"),
        ("column", "skillup_dev.ok.x"),
    ]
    assert pf.blind_spots(text) == [
        "quoted identifier in DDL: the object names cannot be read"
    ]


def test_a_quoted_word_in_a_string_comment_or_dollar_body_is_not_a_blind_spot():
    text = (
        "CREATE TABLE skillup_dev.t (x int DEFAULT 'say \"hi\"');\n"
        '-- "quoted" in a comment\n'
        "COMMENT ON TABLE skillup_dev.t IS 'a \"b\" c';\n"
        'CREATE FUNCTION skillup_dev.f() RETURNS int AS $$ SELECT "x" $$ LANGUAGE sql;\n'
        'INSERT INTO skillup_dev.t ("x") VALUES (1);\n'  # data, not an object definition
    )
    assert pf.blind_spots(text) == []


def test_like_including_is_a_blind_spot_but_plain_like_is_not():
    assert pf.blind_spots(
        "CREATE TABLE skillup_dev.c (LIKE skillup_dev.a INCLUDING ALL);"
    )
    assert pf.blind_spots(
        "CREATE TABLE skillup_dev.c (LIKE skillup_dev.a EXCLUDING DEFAULTS INCLUDING INDEXES, y int);"
    )
    assert pf.blind_spots("CREATE TABLE skillup_dev.c (LIKE skillup_dev.a);") == []


@pytest.mark.parametrize(
    "sql",
    [
        'CREATE TABLE IF NOT EXISTS "skillup_dev"."q" (x int);\nCREATE TABLE skillup_dev.ok (x int);',
        "CREATE TABLE skillup_dev.src (x int);\nCREATE TABLE skillup_dev.copy (LIKE skillup_dev.src INCLUDING ALL);",
    ],
)
def test_an_entry_with_a_blind_spot_is_never_present(tmp_path, sql):
    root, manifest = mini(tmp_path, {"m.sql": sql})
    got = pf.build_report(manifest, root, EverythingExists())
    assert got.verdicts()["m"] == pf.UNKNOWN
    assert "never baselinable" in got.reasons()["m"]
    # ...but a missing strong effect is still reported as it is
    assert pf.build_report(manifest, root, FakeCatalog()).verdicts()["m"] == pf.ABSENT


# ------------------------------------------- final round: B2 re-create idioms, B3 advisory

RECREATE_IDIOMS = {
    "rename_constraint": (
        "ALTER TABLE IF EXISTS skillup_dev.t RENAME CONSTRAINT c TO c_old;\n"
        "ALTER TABLE skillup_dev.t ADD CONSTRAINT c CHECK (x > 0);\n",
        "constraint",
    ),
    "rename_policy": (
        "ALTER POLICY p ON skillup_dev.t RENAME TO p_old;\n"
        "CREATE POLICY p ON skillup_dev.t USING (true);\n",
        "policy",
    ),
    "rename_index": (
        "ALTER INDEX IF EXISTS skillup_dev.i RENAME TO i_old;\n"
        "CREATE INDEX i ON skillup_dev.t (x);\n",
        "index",
    ),
    "rename_trigger": (
        "ALTER TRIGGER g ON skillup_dev.t RENAME TO g_old;\n"
        "CREATE TRIGGER g BEFORE INSERT ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION f();\n",
        "trigger",
    ),
    "drop_index_list": (
        "DROP INDEX IF EXISTS skillup_dev.a, skillup_dev.i, skillup_dev.b;\n"
        "CREATE INDEX i ON skillup_dev.t (x);\n",
        "index",
    ),
    "drop_schema": (
        "DROP SCHEMA IF EXISTS gen CASCADE;\nCREATE SCHEMA gen;\n"
        "CREATE TABLE gen.q (x int);\nCREATE INDEX gi ON gen.q (x);\n",
        "index",
    ),
    "rename_schema": (
        "ALTER SCHEMA gen RENAME TO gen_old;\nCREATE SCHEMA gen;\n"
        "CREATE TABLE gen.q (x int);\nCREATE INDEX gi ON gen.q (x);\n",
        "index",
    ),
    "create_or_replace_trigger": (
        "CREATE OR REPLACE TRIGGER g BEFORE INSERT ON skillup_dev.t "
        "FOR EACH ROW EXECUTE FUNCTION f();\n",
        "trigger",
    ),
}


@pytest.mark.parametrize("name", sorted(RECREATE_IDIOMS))
def test_recreate_idioms_make_the_same_named_object_weak(tmp_path, name):
    sql, kind = RECREATE_IDIOMS[name]
    root, manifest = mini(tmp_path, {"b.sql": sql})
    (b,) = pf.analyse_manifest(manifest, root)
    objects = [e for e in b.effects if e.type == kind]
    assert objects and all(e.strength == "weak" for e in objects), b.effects
    # an all-weak entry can never read present, even on the most generous catalog
    assert pf.build_report(manifest, root, EverythingExists()).verdicts()["b"] != (
        pf.PRESENT
    )


def test_drop_lists_split_every_name_and_functions_with_arguments():
    ops = pf.extract_ops(
        "DROP INDEX CONCURRENTLY IF EXISTS a, s.b, c CASCADE;\n"
        "DROP FUNCTION IF EXISTS f(int, text), g();\n"
        "DROP SCHEMA IF EXISTS s1, s2 CASCADE;"
    )
    assert [(o.effect.type, o.effect.label) for o in ops] == [
        ("index", "skillup_dev.a"),
        ("index", "s.b"),
        ("index", "skillup_dev.c"),
        ("function", "skillup_dev.f"),
        ("function", "skillup_dev.g"),
        ("schema", "s1.s1"),
        ("schema", "s2.s2"),
    ]


def test_a_later_entry_dropping_a_schema_supersedes_its_objects(tmp_path):
    root, manifest = mini(
        tmp_path,
        {
            "one.sql": "CREATE TABLE gen.q (x int);\nCREATE TABLE keep (x int);\n",
            "two.sql": "DROP SCHEMA gen CASCADE;\n",
        },
    )
    one, _ = pf.analyse_manifest(manifest, root)
    assert [e.label for e in one.effects if e.type == "table"] == ["skillup_dev.keep"]
    assert one.superseded >= 1


def test_create_or_replace_trigger_is_weak_and_plain_trigger_strong():
    ops = pf.extract_ops(
        "CREATE OR REPLACE TRIGGER a BEFORE INSERT ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION f();\n"
        "CREATE CONSTRAINT TRIGGER b AFTER INSERT ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION f();"
    )
    assert {o.effect.name: o.effect.strength for o in ops} == {
        "a": "weak",
        "b": "strong",
    }


@pytest.mark.parametrize(
    "sql",
    [
        "ALTER TABLE skillup_dev.t ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE skillup_dev.t FORCE ROW LEVEL SECURITY;",
        "GRANT SELECT ON skillup_dev.t TO anon;",
        "REVOKE ALL ON skillup_dev.t FROM anon;",
        "ALTER DEFAULT PRIVILEGES IN SCHEMA skillup_dev GRANT SELECT ON TABLES TO anon;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c SET DEFAULT 1;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c DROP DEFAULT;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c SET NOT NULL;",
        "ALTER TABLE skillup_dev.t ALTER c DROP NOT NULL;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c TYPE text;",
        "ALTER TABLE skillup_dev.t OWNER TO postgres;",
        "ALTER VIEW skillup_dev.v SET (security_invoker = true);",
        "COMMENT ON TABLE skillup_dev.t IS 'x';",
    ],
)
def test_catalog_invisible_ddl_counts_as_unverified(sql):
    assert pf.count_data_statements(sql) == 1


def test_ordinary_ddl_is_not_counted_as_unverified():
    assert (
        pf.count_data_statements(
            "CREATE TABLE skillup_dev.t (x int DEFAULT 1 NOT NULL);\n"
            "ALTER TABLE skillup_dev.t ADD COLUMN y int DEFAULT 2;\n"
            "CREATE POLICY p ON skillup_dev.t USING (true);\n"
        )
        == 0
    )


def test_unverified_ddl_forces_the_acknowledgement(tmp_path, sqlite_bootstrap, capsys):
    files = dict(
        FILES,
        **{
            "migration_b.sql": FILES["migration_b.sql"]
            + "GRANT SELECT ON skillup_dev.b TO anon;\n"
        },
    )
    root = make_root(tmp_path, files)
    mpath = tmp_path / "manifest.toml"
    mpath.write_text(MANIFEST)
    manifest = mf.load_manifest(mpath)
    sha = pf.build_report(manifest, root, FakeCatalog(**FULL)).sha256
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    args = [
        "baseline-record", "--ids=migration_b", "--operator=ana",
        "--approval-ref=t", f"--preflight-sha={sha}", f"--confirm={PHRASE}",
    ]  # fmt: skip
    assert run(mpath, root, ex, *args) == 1
    assert "--ack-unverified" in capsys.readouterr().err


def test_inline_unchecked_counts_inline_constraints_per_entry(tmp_path):
    root, manifest = mini(
        tmp_path,
        {
            "one.sql": "CREATE TABLE skillup_dev.t (id int PRIMARY KEY, a int CHECK (a > 0),\n"
            "  CONSTRAINT t_u UNIQUE (id, a));\n"
        },
    )
    (one,) = pf.analyse_manifest(manifest, root)
    assert one.inline_unchecked == 3  # t_pkey, t_a_check, t_u
    report = pf.build_report(manifest, root, FakeCatalog())
    assert report.document["entries"][0]["inline_unchecked"] == 3


def test_an_added_inline_column_missing_from_an_older_table_is_not_present(tmp_path):
    """B3 mitigation: migration_career_pilot added pass_required_codes inline."""
    root, manifest = mini(
        tmp_path,
        {"one.sql": "CREATE TABLE IF NOT EXISTS skillup_dev.t (id int, added text);\n"},
    )
    older = FakeCatalog(relations={"skillup_dev.t"}, columns={"skillup_dev.t.id"})
    assert pf.build_report(manifest, root, older).verdicts()["one"] == pf.PARTIAL
    newer = FakeCatalog(
        relations={"skillup_dev.t"},
        columns={"skillup_dev.t.id", "skillup_dev.t.added"},
    )
    assert pf.build_report(manifest, root, newer).verdicts()["one"] == pf.PRESENT


def test_present_is_labelled_as_name_level_evidence_everywhere(
    tmp_path, sqlite_bootstrap, capsys
):
    root, mpath, _ = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    for extra in ([], ["--summary-only"]):
        assert run(mpath, root, ex, "preflight", *extra) == 0
        out = capsys.readouterr().out
        assert "name-level evidence only" in out and "review the entry's SQL" in out
    report = pf.build_report(setup(tmp_path)[2], root, FakeCatalog(**FULL))
    assert "name-level evidence only" in report.document["present_means"]
    assert record(tmp_path, ex, ids="migration_b") == 0
    assert "present is advisory" in capsys.readouterr().out


def test_ci_log_never_names_the_entry_or_the_database_error(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    ex = PgFake(FakeCatalog(**FULL))
    ex.db.execute(
        "INSERT INTO skillup_dev.schema_migrations (id, checksum, kind) VALUES ('migration_b', 'x', 'applied')"
    )
    assert record(tmp_path, ex, ids="migration_a,migration_b") == 1
    err = capsys.readouterr().err
    assert "rolled back" in err and "migration_b" not in err and "ledger" not in err

    def boom(*a, **k):
        raise ex_mod.ExecutorError('relation "secret_table" does not exist')

    monkeypatch.setattr(cli, "_write_baseline_rows", boom)
    ex2 = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex2, ids="migration_b") == 1
    err = capsys.readouterr().err
    assert "baseline failed" in err and "secret_table" not in err
    monkeypatch.delenv("GITHUB_ACTIONS")
    assert record(tmp_path, ex2, ids="migration_b") == 1
    assert "secret_table" in capsys.readouterr().err  # details stay available locally


# ------------------------------------------------------------------ tokenizer gaps


def test_tokenizer_handles_nested_comments_e_strings_and_digit_dollar_tags():
    from migrate import sqltx

    text = (
        "SELECT 1; /* outer /* inner; */ still comment; */ SELECT 2;\n"
        "SELECT E'it\\'s; quoted'; SELECT 'a''b;c';\n"
        'DO $a1$ BEGIN PERFORM \'x\'; COMMIT; END $a1$; SELECT "q""r;";\n'
        "SELECT 3;"
    )
    masked = sqltx.mask(text)
    assert len(masked) == len(text)
    assert masked.count(";") == 7  # only top-level semicolons survive
    assert "still comment" not in masked and "quoted" not in masked
    assert "PERFORM" not in masked and "r;" not in masked
    assert sqltx.count_transaction_control(text) == (0, 0, 0)  # the COMMIT is a body
    assert [text[a:b] for a, b in sqltx.quoted_identifier_spans(text)] == ['"q""r;"']
    assert "SELECT 2" in sqltx.strip_comments(text)
    assert "still comment" not in sqltx.strip_comments(text)


def test_an_unterminated_block_comment_is_not_a_comment():
    from migrate import sqltx

    assert sqltx.mask("SELECT 1; /* open ; SELECT 2;").count(";") == 3


def test_a_schema_dropped_by_another_entry_weakens_objects_created_before(tmp_path):
    """Entry ``one`` made gen.q and its index; entry ``two`` drops and re-creates the schema:
    whatever exists under those names may be a newer or older generation."""
    root, manifest = mini(
        tmp_path,
        {
            "one.sql": "CREATE SCHEMA gen;\nCREATE TABLE gen.q (x int);\n"
            "CREATE INDEX gi ON gen.q (x);\n",
            "two.sql": "DROP SCHEMA gen CASCADE;\nCREATE SCHEMA gen;\n",
        },
    )
    one, _ = pf.analyse_manifest(manifest, root)
    assert one.effects and all(e.strength == "weak" for e in one.effects), one.effects


def test_objects_on_a_table_the_same_file_drops_and_recreates_are_weak(tmp_path):
    root, manifest = mini(
        tmp_path,
        {
            "b.sql": "DROP TABLE IF EXISTS skillup_dev.t CASCADE;\n"
            "CREATE TABLE skillup_dev.t (x int);\n"
            "CREATE INDEX i ON skillup_dev.t (x);\n"
            "CREATE POLICY p ON skillup_dev.t USING (true);\n"
        },
    )
    (b,) = pf.analyse_manifest(manifest, root)
    assert {e.label: e.strength for e in b.effects} == {
        "skillup_dev.t": "weak",
        "skillup_dev.t.x": "weak",
        "skillup_dev.i": "weak",
        "skillup_dev.t.p": "weak",
    }


# ------------------------------------------------ A1: the unverified count is an ALLOW-list
#
# A statement counts as unverified unless it is transaction control, SET/RESET, or fully
# modelled by ``extract_ops``. A form the parser has never heard of counts by default.

REVIEWER_FILE = """
BEGIN;
CREATE TABLE skillup_dev.t (id int PRIMARY KEY);
ALTER FUNCTION skillup_dev.f() SECURITY DEFINER;
ALTER PUBLICATION pub ADD TABLE skillup_dev.t;
ALTER TABLE skillup_dev.t REPLICA IDENTITY FULL;
ALTER TABLE skillup_dev.t SET SCHEMA other;
CREATE TYPE skillup_dev.ty AS ENUM ('a');
CREATE EXTENSION IF NOT EXISTS pg_trgm;
COMMIT;
"""


def test_a_file_whose_extra_statements_have_no_op_is_unverified(tmp_path):
    root, manifest = mini(tmp_path, {"one.sql": REVIEWER_FILE})
    (one,) = pf.analyse_manifest(manifest, root)
    assert one.data_statements == 6  # every statement the parser does not model
    # the documented table still produces its operations
    assert [
        o.effect.label
        for o in pf.extract_ops(REVIEWER_FILE)
        if o.effect.type in ("table", "column")
    ] == ["skillup_dev.t", "skillup_dev.t.id"]
    report = pf.build_report(
        manifest,
        root,
        FakeCatalog(relations={"skillup_dev.t"}, columns={"skillup_dev.t.id"}),
    )
    (entry,) = report.document["entries"]
    assert entry["unverified_data_statements"] == 6  # so --ack-unverified is required


@pytest.mark.parametrize(
    "sql",
    [
        "ALTER FUNCTION skillup_dev.f() SECURITY DEFINER;",
        "ALTER FUNCTION skillup_dev.f() RENAME TO g;",
        "ALTER PUBLICATION pub ADD TABLE skillup_dev.t;",
        "ALTER TABLE skillup_dev.t REPLICA IDENTITY FULL;",
        "ALTER TABLE skillup_dev.t SET SCHEMA other;",
        "ALTER TABLE skillup_dev.t SET (fillfactor = 70);",
        "ALTER TABLE skillup_dev.t ENABLE TRIGGER g;",
        "ALTER TABLE skillup_dev.t ENABLE ALWAYS TRIGGER g;",
        "ALTER TABLE skillup_dev.t DISABLE TRIGGER g;",
        "ALTER TABLE skillup_dev.t VALIDATE CONSTRAINT c;",
        "ALTER TABLE skillup_dev.t ALTER CONSTRAINT c DEFERRABLE;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c ADD GENERATED ALWAYS AS IDENTITY;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c DROP IDENTITY;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c DROP EXPRESSION;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c SET (n_distinct = 5);",
        "ALTER TABLE skillup_dev.t ATTACH PARTITION skillup_dev.p FOR VALUES IN (1);",
        "ALTER POLICY p ON skillup_dev.t USING (true);",
        "ALTER SEQUENCE skillup_dev.s RESTART;",
        "ALTER TYPE skillup_dev.ty ADD VALUE 'b';",
        "ALTER VIEW skillup_dev.v ALTER COLUMN c SET DEFAULT 1;",
        "ALTER VIEW skillup_dev.v RENAME COLUMN a TO b;",
        "ALTER SCHEMA s OWNER TO postgres;",
        "ALTER INDEX skillup_dev.i SET TABLESPACE x;",
        "ALTER TRIGGER g ON skillup_dev.t DEPENDS ON EXTENSION e;",
        "CREATE TYPE skillup_dev.ty AS ENUM ('a');",
        "CREATE EXTENSION IF NOT EXISTS pg_trgm;",
        "CREATE RULE r AS ON INSERT TO skillup_dev.t DO INSTEAD NOTHING;",
        "CREATE DOMAIN skillup_dev.d AS int;",
        "CREATE SEQUENCE skillup_dev.s;",
        "CREATE TEMP TABLE tmp (x int);",
        "CREATE TABLE skillup_dev.t2 AS SELECT 1 AS x;",
        "CREATE TABLE skillup_dev.t2 (a, b) AS SELECT 1, 2;",
        "CREATE TABLE skillup_dev.t2 OF skillup_dev.ty;",
        "CREATE SCHEMA foo CREATE TABLE foo.x (a int);",
        "CREATE SCHEMA IF NOT EXISTS foo AUTHORIZATION bar CREATE VIEW foo.v AS SELECT 1;",
        "CREATE SCHEMA AUTHORIZATION bar;",
        "CREATE PUBLICATION pub FOR ALL TABLES;",
        "CREATE EVENT TRIGGER et ON ddl_command_start EXECUTE FUNCTION f();",
        "SECURITY LABEL FOR sepgsql ON TABLE skillup_dev.t IS 'x';",
        "REFRESH MATERIALIZED VIEW skillup_dev.v;",
        "NOTIFY chan;",
        "EXECUTE prepared_stmt;",
        "TABLE skillup_dev.t;",
        "VALUES (1);",
        "ANALYZE skillup_dev.t;",
        "LOCK TABLE skillup_dev.t;",
        "DROP TYPE skillup_dev.ty;",
        "DROP EXTENSION pg_trgm;",
        "DROP SEQUENCE skillup_dev.s;",
        "DROP RULE r ON skillup_dev.t;",
        "ALTER TABLE skillup_dev.t ALTER COLUMN c SET NOT NULL;",
        'ALTER TABLE skillup_dev.t ADD COLUMN "Mixed" int;',
        "GRANT SELECT ON skillup_dev.t TO anon;",
        "SELECT 1;",
    ],
)
def test_every_statement_form_the_parser_does_not_model_counts_as_unverified(sql):
    assert pf.count_data_statements(sql) == 1, sql


@pytest.mark.parametrize(
    "sql",
    [
        "BEGIN;",
        "COMMIT;",
        "ROLLBACK;",
        "START TRANSACTION;",
        "SET search_path TO skillup_dev;",
        "SET LOCAL statement_timeout = 0;",
        "SET statement_timeout = 0;",
        "CREATE TABLE skillup_dev.t (x int DEFAULT 1 NOT NULL, y text);",
        "CREATE TABLE IF NOT EXISTS skillup_dev.t (x int, UNIQUE (x));",
        "CREATE UNLOGGED TABLE skillup_dev.t (x int);",
        "CREATE VIEW skillup_dev.v AS SELECT 1;",
        "CREATE OR REPLACE VIEW skillup_dev.v AS SELECT 1;",
        "CREATE MATERIALIZED VIEW skillup_dev.v AS SELECT 1;",
        "CREATE FUNCTION skillup_dev.f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;",
        "CREATE OR REPLACE FUNCTION skillup_dev.f() RETURNS int LANGUAGE sql AS 'SELECT 1';",
        "CREATE PROCEDURE skillup_dev.p() LANGUAGE sql AS 'SELECT 1';",
        "CREATE INDEX i ON skillup_dev.t (x);",
        "CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS i ON skillup_dev.t (x);",
        "CREATE POLICY p ON skillup_dev.t USING (true);",
        "CREATE TRIGGER g BEFORE INSERT ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION skillup_dev.f();",
        "CREATE SCHEMA IF NOT EXISTS foo;",
        "CREATE SCHEMA foo AUTHORIZATION bar;",
        "ALTER TABLE skillup_dev.t ADD COLUMN IF NOT EXISTS y int DEFAULT 2;",
        "ALTER TABLE skillup_dev.t ADD CONSTRAINT c CHECK (x > 0);",
        "ALTER TABLE skillup_dev.t ADD COLUMN y int, ADD CONSTRAINT c UNIQUE (y);",
    ],
)
def test_modelled_statements_and_transaction_control_are_not_unverified(sql):
    assert pf.count_data_statements(sql) == 0, sql


def test_each_unmodelled_alter_table_clause_counts_once():
    sql = (
        "ALTER TABLE skillup_dev.t ADD COLUMN a int, ENABLE TRIGGER g, "
        "ALTER COLUMN b SET NOT NULL, DROP COLUMN c;"
    )
    assert pf.count_data_statements(sql) == 3  # two clauses + the never re-created drop
    assert pf.count_data_statements("ALTER TABLE skillup_dev.t DROP a, DROP b;") == 2


def test_a_drop_list_with_an_unreadable_item_counts():
    # each readable name is a drop whose end state is never checked: counted once each
    assert pf.count_data_statements("DROP TABLE skillup_dev.t, skillup_dev.u;") == 2
    assert pf.count_data_statements("DROP TABLE skillup_dev.t, 1x;") == 2


def test_the_real_manifest_counts_create_extension_as_unverified():
    """``migration_subject_catalog`` was a zero-count file only because CREATE EXTENSION was not
    on the deny-list; it now needs ``--ack-unverified`` like any statement the catalog cannot see."""
    root = Path(__file__).resolve().parents[1]
    manifest = mf.load_manifest(root / "migrate" / "manifest.toml")
    by_id = {e.id: e for e in pf.analyse_manifest(manifest, root)}
    assert by_id["migration_subject_catalog"].data_statements == 1
    assert by_id["migration_career_base_registry"].data_statements >= 2


# ------------------------------------------------ A2: DROP <column> without the COLUMN keyword


@pytest.mark.parametrize(
    "clause",
    [
        "DROP a",
        "DROP IF EXISTS a",
        "DROP COLUMN a",
        "DROP COLUMN IF EXISTS a",
        "DROP a CASCADE",
    ],
)
def test_alter_table_drop_column_forms_all_produce_a_column_drop(clause):
    ops = pf.extract_ops(f"ALTER TABLE skillup_dev.t {clause};")
    assert [(o.action, o.effect.type, o.effect.name) for o in ops] == [
        ("drop", "column", "a")
    ]


def test_drop_constraint_is_not_parsed_as_a_column_drop():
    ops = pf.extract_ops("ALTER TABLE skillup_dev.t DROP CONSTRAINT IF EXISTS c;")
    assert [(o.effect.type, o.effect.name) for o in ops] == [("constraint", "c")]
    ops = pf.extract_ops("ALTER TABLE skillup_dev.t DROP CONSTRAINT c;")
    assert [(o.effect.type, o.effect.name) for o in ops] == [("constraint", "c")]


@pytest.mark.parametrize(
    "tail",
    [
        "ALTER COLUMN c DROP DEFAULT",
        "ALTER COLUMN c DROP NOT NULL",
        "ALTER COLUMN c DROP IDENTITY",
        "ALTER COLUMN c DROP EXPRESSION",
    ],
)
def test_alter_column_drop_forms_are_not_column_drops(tail):
    sql = f"ALTER TABLE skillup_dev.t {tail};"
    assert pf.extract_ops(sql) == []
    assert pf.count_data_statements(sql) == 1


def test_drop_routine_is_a_function_drop():
    (op,) = pf.extract_ops("DROP ROUTINE IF EXISTS skillup_dev.f(int);")
    assert (op.action, op.effect.type, op.effect.label) == (
        "drop",
        "function",
        "skillup_dev.f",
    )


@pytest.mark.parametrize(
    "drop",
    [
        "ALTER TABLE skillup_dev.t DROP a;",
        "ALTER TABLE skillup_dev.t DROP IF EXISTS a;",
        "ALTER TABLE skillup_dev.t DROP a, ADD COLUMN a text;",
    ],
)
def test_a_column_dropped_without_the_keyword_and_re_added_is_weak(tmp_path, drop):
    """The previous generation of the column exists; the file never ran: never ``present``."""
    text = (
        drop
        if "ADD COLUMN" in drop
        else drop + "\nALTER TABLE skillup_dev.t ADD COLUMN a text;"
    )
    root, manifest = mini(tmp_path, {"b.sql": text})
    (b,) = pf.analyse_manifest(manifest, root)
    assert b.effects and all(e.strength == "weak" for e in b.effects), b.effects
    report = pf.build_report(
        manifest,
        root,
        FakeCatalog(relations={"skillup_dev.t"}, columns={"skillup_dev.t.a"}),
    )
    assert report.verdicts()["b"] != pf.PRESENT


# ------------------------------------------------ B1-B4: public CI logs


def _ci_setup(tmp_path, monkeypatch):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    return setup(tmp_path)


def test_ci_baseline_record_success_prints_the_count_not_the_ids(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a,migration_b") == 0
    out = capsys.readouterr().out
    assert "recorded 2 baseline row(s)" in out
    assert "migration_a" not in out and "migration_b" not in out
    monkeypatch.delenv("GITHUB_ACTIONS")
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_a,migration_b") == 0
    assert "migration_a, migration_b" in capsys.readouterr().out  # local keeps the ids


def test_ci_preflight_failure_does_not_print_the_server_error(
    tmp_path, monkeypatch, capsys
):
    root, mpath, _ = _ci_setup(tmp_path, monkeypatch)

    def boom(*a, **k):
        raise ex_mod.ExecutorError('relation "secret_table" does not exist')

    monkeypatch.setattr(cli.pf_mod, "run_preflight", boom)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert run(mpath, root, ex, "preflight") == 1
    err = capsys.readouterr().err
    assert "preflight failed" in err and "secret_table" not in err
    monkeypatch.delenv("GITHUB_ACTIONS")
    assert run(mpath, root, ex, "preflight") == 1
    assert "secret_table" in capsys.readouterr().err  # details stay available locally


@pytest.mark.parametrize("command", ["preflight", "status", "baseline-record"])
def test_ci_connect_failure_does_not_print_the_server_error(
    tmp_path, monkeypatch, capsys, command
):
    root, mpath, _ = _ci_setup(tmp_path, monkeypatch)

    def refuse():
        raise ex_mod.ExecutorError(
            'cannot connect: password authentication failed for user "svc_secret"'
        )

    argv = [command]
    if command == "baseline-record":
        argv += [
            "--ids=migration_a", "--operator=ana", "--approval-ref=t",
            f"--preflight-sha={DOC_SHA}", f"--confirm={PHRASE}",
        ]  # fmt: skip
    code = cli.main(
        ["--manifest", str(mpath), "--root", str(root), *argv], connect=refuse
    )
    err = capsys.readouterr().err
    assert code == 1 and "cannot connect" in err and "svc_secret" not in err
    monkeypatch.delenv("GITHUB_ACTIONS")
    code = cli.main(
        ["--manifest", str(mpath), "--root", str(root), *argv], connect=refuse
    )
    assert "svc_secret" in capsys.readouterr().err  # details stay available locally


def test_ci_forces_summary_only_without_the_flag(tmp_path, monkeypatch, capsys):
    root, mpath, _ = _ci_setup(tmp_path, monkeypatch)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert run(mpath, root, ex, "preflight") == 0  # no --summary-only
    out = capsys.readouterr().out
    assert "preflight-sha:" in out and "present:" in out
    assert "migration_a" not in out and "migration_b" not in out
    monkeypatch.delenv("GITHUB_ACTIONS")
    assert run(mpath, root, ex, "preflight") == 0
    assert "migration_a" in capsys.readouterr().out  # the table is a local-only view


def test_ci_baseline_error_does_not_echo_the_operator_supplied_id(
    tmp_path, sqlite_bootstrap, monkeypatch, capsys
):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")

    def reject(manifest, root, ids, *a, **k):
        raise cli.BaselineError(f"'{ids[0]}' is not a manifest entry")

    monkeypatch.setattr(cli, "baseline_rows", reject)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex, ids="migration_b") == 1
    err = capsys.readouterr().err
    assert "baseline refused" in err and "migration_b" not in err
    assert not ex.has_table("schema_migrations")
    monkeypatch.delenv("GITHUB_ACTIONS")
    assert record(tmp_path, ex, ids="migration_b") == 1
    assert "migration_b" in capsys.readouterr().err


@pytest.mark.parametrize(
    "sql, expected",
    [
        ("ALTER TABLE skillup_dev.t DROP COLUMN y;", 1),
        ("ALTER TABLE skillup_dev.t DROP y;", 1),
        ("ALTER TABLE skillup_dev.t DROP IF EXISTS y;", 1),
        ("ALTER TABLE skillup_dev.t DROP CONSTRAINT c;", 1),
        ("ALTER TABLE skillup_dev.t RENAME COLUMN a TO b;", 1),
        ("ALTER TABLE skillup_dev.t RENAME CONSTRAINT a TO b;", 1),
        ("ALTER TABLE skillup_dev.t RENAME TO u;", 1),
        ("ALTER SCHEMA s RENAME TO s2;", 1),
        ("ALTER POLICY p ON skillup_dev.t RENAME TO q;", 1),
        ("ALTER TRIGGER g ON skillup_dev.t RENAME TO h;", 1),
        ("ALTER INDEX skillup_dev.i RENAME TO j;", 1),
        ("ALTER VIEW skillup_dev.v RENAME TO w;", 1),
        ("DROP TABLE IF EXISTS skillup_dev.t, skillup_dev.u CASCADE;", 2),
        ("DROP VIEW skillup_dev.v;", 1),
        ("DROP MATERIALIZED VIEW skillup_dev.v;", 1),
        ("DROP FUNCTION IF EXISTS skillup_dev.f(int);", 1),
        ("DROP PROCEDURE skillup_dev.p();", 1),
        ("DROP ROUTINE IF EXISTS skillup_dev.f();", 1),
        ("DROP INDEX CONCURRENTLY IF EXISTS skillup_dev.i;", 1),
        ("DROP SCHEMA IF EXISTS foo CASCADE;", 1),
        ("DROP POLICY IF EXISTS p ON skillup_dev.t;", 1),
        ("DROP TRIGGER IF EXISTS g ON skillup_dev.t;", 1),
        # the probe from review: the rename of another table is not hidden by a modelled CREATE
        ("CREATE TABLE IF NOT EXISTS t (a int); ALTER TABLE y RENAME TO z;", 1),
    ],
)
def test_a_drop_or_rename_never_re_created_in_the_file_counts_as_unverified(
    sql, expected
):
    """M2: the absence of the old object is an end state nothing asserts."""
    assert pf.count_data_statements(sql) == expected, sql


@pytest.mark.parametrize(
    "sql",
    [
        "DROP TABLE IF EXISTS skillup_dev.t; CREATE TABLE skillup_dev.t (x int);",
        "DROP VIEW skillup_dev.v; CREATE VIEW skillup_dev.v AS SELECT 1;",
        "DROP FUNCTION IF EXISTS skillup_dev.f(int); "
        "CREATE FUNCTION skillup_dev.f(a int) RETURNS int LANGUAGE sql AS 'SELECT 1';",
        "DROP INDEX IF EXISTS skillup_dev.i; CREATE INDEX i ON skillup_dev.t (x);",
        "DROP POLICY IF EXISTS p ON skillup_dev.t; CREATE POLICY p ON skillup_dev.t USING (true);",
        "DROP TRIGGER IF EXISTS g ON skillup_dev.t; "
        "CREATE TRIGGER g BEFORE INSERT ON skillup_dev.t FOR EACH ROW EXECUTE FUNCTION skillup_dev.f();",
        "DROP SCHEMA IF EXISTS foo CASCADE; CREATE SCHEMA foo;",
        "ALTER TABLE skillup_dev.t DROP CONSTRAINT IF EXISTS c, ADD CONSTRAINT c CHECK (x > 0);",
        "ALTER TABLE skillup_dev.t DROP COLUMN y, ADD COLUMN y int;",
    ],
)
def test_the_drop_and_re_create_idiom_stays_modelled(sql):
    assert pf.count_data_statements(sql) == 0, sql


@pytest.mark.parametrize(
    "sql",
    [
        "CREATE INDEX IF NOT EXISTS i ON t(a); ALTER TABLE t ADD UNIQUE (a);",
        "ALTER TABLE skillup_dev.t ADD PRIMARY KEY (a);",
        "ALTER TABLE skillup_dev.t ADD FOREIGN KEY (a) REFERENCES skillup_dev.u (id);",
        "ALTER TABLE skillup_dev.t ADD CHECK (a > 0);",
        "ALTER TABLE skillup_dev.t ADD COLUMN a int UNIQUE;",
        "ALTER TABLE skillup_dev.t ADD COLUMN a int REFERENCES skillup_dev.u (id);",
        "ALTER TABLE skillup_dev.t ADD COLUMN a int CHECK (a > 0);",
        "ALTER TABLE skillup_dev.t ADD COLUMN a int PRIMARY KEY;",
    ],
)
def test_an_unnamed_constraint_added_by_alter_table_is_unverified(sql):
    """M1: only a creator record exists for it (check=False): nothing is verified."""
    assert pf.count_data_statements(sql) >= 1, sql


def test_named_alter_constraints_and_inline_create_table_constraints_stay_modelled():
    assert (
        pf.count_data_statements(
            "ALTER TABLE skillup_dev.t ADD CONSTRAINT x UNIQUE (a);"
        )
        == 0
    )
    # (a NAMED constraint in ADD COLUMN is counted: see test_a_named_column_constraint_*)
    assert (
        pf.count_data_statements(
            "CREATE TABLE skillup_dev.t (a int UNIQUE, b int, CHECK (b > 0), PRIMARY KEY (a));"
        )
        == 0
    )


@pytest.mark.parametrize(
    "sql",
    [
        'SET search_path = "skillup_dev";',
        "SET search_path TO 'skillup_dev';",
        "SET search_path TO DEFAULT;",
        "SET LOCAL search_path TO DEFAULT;",
        "SET search_path FROM CURRENT;",
        "SET search_path TO a, b;",
        "RESET search_path;",
        "SET SCHEMA 'x';",
        "SET SESSION search_path TO pg_catalog, public;",
    ],
)
def test_an_unrecognised_search_path_or_schema_setting_is_unverified(sql):
    """N1: the schema later statements land in is unknown, so the statement counts."""
    assert pf.count_data_statements(sql) >= 1, sql


@pytest.mark.parametrize(
    "sql",
    [
        "SET search_path TO skillup_dev;",
        "SET search_path = skillup_dev;",
        "SET LOCAL search_path TO skillup_dev;",
        "SET SESSION search_path = skillup_dev;",
        "SET lock_timeout = 0;",
    ],
)
def test_a_recognised_search_path_setting_stays_exempt(sql):
    assert pf.count_data_statements(sql) == 0, sql


def test_dollar_in_an_identifier_is_part_of_the_name():
    ops = pf.extract_ops("CREATE TABLE skillup_dev.t$1 (a$b int);")
    labels = {op.effect.label for op in ops}
    assert "skillup_dev.t$1" in labels and "skillup_dev.t$1.a$b" in labels
    assert "skillup_dev.t" not in labels
    assert pf.count_data_statements("CREATE INDEX i$1 ON skillup_dev.t$1 (a$b);") == 0
    ops = pf.extract_ops("CREATE INDEX i$1 ON skillup_dev.t$1 (a$b);")
    assert [(o.effect.name, o.effect.table) for o in ops] == [("i$1", "t$1")]


# ------------------------------------------------ review 3: renames, `$` in names, named column constraints


class AllButCatalog:
    """A catalog in which every object exists except those listed in ``missing`` (labels)."""

    def __init__(self, missing=()):
        self.missing = set(missing)

    def relation_kind(self, schema, name):
        return None if f"{schema}.{name}" in self.missing else "r"

    def column_exists(self, schema, table, column):
        return f"{schema}.{table}.{column}" not in self.missing

    def function_exists(self, schema, name):
        return f"{schema}.{name}" not in self.missing

    def policy_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" not in self.missing

    def index_exists(self, schema, name):
        return f"{schema}.{name}" not in self.missing

    def constraint_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" not in self.missing

    def trigger_exists(self, schema, table, name):
        return f"{schema}.{table}.{name}" not in self.missing

    def count_rows(self, effect):
        return 10**9


def baselinable(entry):
    """The preflight definition of a baselinable entry (what the workflow records without an
    acknowledgement): parsed, verdict present, no unverified data statement, no DO block, no
    blind spot."""
    return (
        entry["verdict"] == pf.PRESENT
        and entry["unverified_data_statements"] == 0
        and entry["do_blocks"] == 0
        and entry["blind_spots"] == 0
        and not entry["unparsed"]
    )


def one_entry(tmp_path, sql, catalog):
    root, manifest = mini(tmp_path, {"one.sql": sql})
    (got,) = pf.build_report(manifest, root, catalog).document["entries"]
    return got


RENAME_FORMS = {
    "view": (
        "CREATE VIEW skillup_dev.v AS SELECT 1; ALTER VIEW skillup_dev.v RENAME TO w;",
        {"skillup_dev.w"},
    ),
    "table": (
        "CREATE TABLE skillup_dev.t (a int); ALTER TABLE skillup_dev.t RENAME TO t2;",
        {"skillup_dev.t2"},
    ),
    "column": (
        "ALTER TABLE skillup_dev.anchor ADD COLUMN a int; "
        "ALTER TABLE skillup_dev.anchor RENAME COLUMN a TO b;",
        {"skillup_dev.anchor.b"},
    ),
    "constraint": (
        "ALTER TABLE skillup_dev.anchor ADD CONSTRAINT c CHECK (a > 0); "
        "ALTER TABLE skillup_dev.anchor RENAME CONSTRAINT c TO c2;",
        {"skillup_dev.anchor.c2"},
    ),
    "policy": (
        "CREATE POLICY p ON skillup_dev.anchor USING (true); "
        "ALTER POLICY p ON skillup_dev.anchor RENAME TO q;",
        {"skillup_dev.anchor.q"},
    ),
    "trigger": (
        "CREATE TRIGGER g BEFORE INSERT ON skillup_dev.anchor FOR EACH ROW "
        "EXECUTE FUNCTION skillup_dev.f(); "
        "ALTER TRIGGER g ON skillup_dev.anchor RENAME TO h;",
        {"skillup_dev.anchor.h"},
    ),
    "index": (
        "CREATE INDEX i ON skillup_dev.anchor (a); "
        "ALTER INDEX skillup_dev.i RENAME TO j;",
        {"skillup_dev.j"},
    ),
    "schema": (
        "CREATE SCHEMA s; ALTER SCHEMA s RENAME TO s2;",
        {"s2"},
    ),
}


@pytest.mark.parametrize("form", sorted(RENAME_FORMS))
def test_a_rename_is_never_absolved_by_the_old_name_being_created_in_the_file(
    tmp_path, form
):
    """The new name is never emitted or checked, so the rename always counts as unverified
    and the entry cannot be baselined even though every modelled effect exists."""
    sql, target = RENAME_FORMS[form]
    assert pf.count_data_statements(sql) >= 1, sql
    got = one_entry(tmp_path, sql, AllButCatalog(missing=target))
    assert got["unverified_data_statements"] >= 1, sql
    assert not baselinable(got), sql


def test_a_rename_clause_counts_once_and_the_drop_re_create_idiom_is_unchanged():
    assert (
        pf.count_data_statements(
            "CREATE TABLE skillup_dev.t (a int); ALTER TABLE skillup_dev.t RENAME TO t2;"
        )
        == 1
    )
    # the rename-then-recreate idiom is also counted now: t_old is never checked
    assert (
        pf.count_data_statements(
            "ALTER TABLE skillup_dev.t RENAME TO t_old; CREATE TABLE skillup_dev.t (x int);"
        )
        == 1
    )
    # plain drops re-created in the same file stay modelled (see the idiom test)
    assert (
        pf.count_data_statements(
            "DROP TABLE IF EXISTS skillup_dev.t; CREATE TABLE skillup_dev.t (x int);"
        )
        == 0
    )


@pytest.mark.parametrize(
    "sql, tables",
    [
        (
            "CREATE TABLE skillup_dev.t$$ (a int); DROP TABLE skillup_dev.u; "
            "CREATE TABLE skillup_dev.v$$ (a int);",
            {"skillup_dev.t$$", "skillup_dev.v$$"},
        ),
        (
            "CREATE TABLE skillup_dev.t (a$b$ int); DROP TABLE skillup_dev.u; "
            "CREATE TABLE skillup_dev.v (a$b$ int);",
            {"skillup_dev.t", "skillup_dev.v"},
        ),
    ],
)
def test_dollar_in_an_identifier_does_not_open_a_dollar_quote(sql, tables):
    ops = pf.extract_ops(sql)
    assert {op.effect.label for op in ops if op.effect.type == "table"} >= tables | {
        "skillup_dev.u"
    }
    assert ("drop", "skillup_dev.u") in {(op.action, op.effect.label) for op in ops}
    assert pf.count_data_statements(sql) == 1  # the unrelated DROP is not hidden


@pytest.mark.parametrize(
    "sql",
    [
        "CREATE FUNCTION skillup_dev.f() RETURNS int LANGUAGE sql AS $$ SELECT 1; DROP TABLE x; $$;",
        "CREATE FUNCTION skillup_dev.f() RETURNS int LANGUAGE sql AS $tag$ SELECT 1; DROP TABLE x; $tag$;",
        "CREATE FUNCTION skillup_dev.f() RETURNS int LANGUAGE sql AS $a1$ SELECT 1; DROP TABLE x; $a1$;",
    ],
)
def test_real_dollar_quoted_bodies_are_still_one_opaque_token(sql):
    from migrate import sqltx

    assert sqltx.mask(sql).count("DROP") == 0
    assert pf.count_data_statements(sql) == 0
    assert [o.effect.label for o in pf.extract_ops(sql)] == ["skillup_dev.f"]


@pytest.mark.parametrize(
    "sql",
    [
        "ALTER TABLE skillup_dev.t ADD COLUMN b int CONSTRAINT bc CHECK (b > 0);",
        "ALTER TABLE skillup_dev.t ADD COLUMN b int CONSTRAINT bc UNIQUE;",
        "ALTER TABLE skillup_dev.t ADD COLUMN b int CONSTRAINT bc REFERENCES skillup_dev.u (id);",
        "ALTER TABLE IF EXISTS skillup_dev.t ADD COLUMN IF NOT EXISTS b int NOT NULL CONSTRAINT bc CHECK (b > 0);",
    ],
)
def test_a_named_column_constraint_added_by_alter_table_is_unverified(tmp_path, sql):
    ops = pf.extract_ops(sql)
    assert (
        "create",
        "constraint",
        "skillup_dev.t.bc",
    ) in {(o.action, o.effect.type, o.effect.label) for o in ops}
    assert pf.count_data_statements(sql) == 1, sql
    got = one_entry(tmp_path, sql, AllButCatalog())
    assert got["unverified_data_statements"] == 1 and not baselinable(got)


def test_a_failed_leave_one_out_shard_turns_the_coverage_gate_red_not_skipped(wf):
    gate = wf["jobs"]["leave-one-out-gate"]
    assert gate["needs"] == ["leave-one-out"]
    assert gate["if"] == "always()"  # a skipped check would read as passing
    first = steps_of(gate)[0]
    assert "needs.leave-one-out.result" in json.dumps(first)
    assert '= "success" ]' in first["run"]


def test_the_migrations_aggregate_fails_when_the_oracle_gate_does(wf):
    """The oracle is deselected from the test groups: the aggregate check must carry it."""
    job = wf["jobs"]["migrations"]
    assert "leave-one-out-gate" in job["needs"]
    assert job["if"] == "always()"
    step = steps_of(job)[0]
    assert "needs.leave-one-out-gate.result" in json.dumps(step)
    assert '"$ORACLE_RESULT" != "success"' in step["run"]
