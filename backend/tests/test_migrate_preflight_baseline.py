"""Read-only preflight, gated ``baseline-record``, and the workflow modes that drive them.

Synthetic files and fakes only: nothing here connects to a database. The catalog is faked
at the ``Catalog`` seam (verdict logic) and at the ``Executor`` seam (read-only enforcement,
ledger writes).
"""

import json
import re
from pathlib import Path

import pytest

from migrate import apply as ap
from migrate import cli
from migrate import executor as ex_mod
from migrate import manifest as mf
from migrate import preflight as pf
from tests.test_migrate_apply import FakeExecutor, make_root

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
    columns={"skillup_dev.a.y"},
    indexes={"skillup_dev.idx_b_x"},
    counts={"skillup_dev.a": 5},
)


def verdicts(tmp_path, catalog):
    root, _, manifest = setup(tmp_path)
    return pf.build_report(manifest, root, catalog).verdicts()


# ------------------------------------------------------------------ effect extraction


def kinds(text):
    return sorted(
        (op.action, op.effect.type, op.effect.label) for op in pf.extract_ops(text)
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
    assert [op.effect.label for op in ops] == ["skillup_dev.t1", "other.t2"]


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
        "skillup_dev.only_one": "strong",
    }
    assert one.superseded == 1  # `gone` is dropped by a later entry
    assert [e.label for e in two.effects] == ["skillup_dev.shared"]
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

    def begin(self, *, read_only=False):
        self.begins.append(read_only)
        super().begin(read_only=read_only)

    def query(self, sql, params=()):
        self.queries.append(sql)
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
            self.executes = 0

        def query(self, sql, params=()):
            self.sql.append((sql, tuple(params)))
            return [(0,)]

        def execute(self, *a, **k):
            self.executes += 1

    rec = Recorder()
    cat = pf.PgCatalog(rec)
    cat.relation_kind("s", "t")
    cat.column_exists("s", "t", "c")
    cat.function_exists("s", "f")
    cat.policy_exists("s", "t", "p")
    cat.index_exists("s", "i")
    cat.constraint_exists("s", "t", "k")
    cat.trigger_exists("s", "t", "g")
    assert rec.executes == 0
    for sql, params in rec.sql:
        assert sql.startswith("SELECT") and "pg_catalog." in sql and params
        assert not re.search(r"\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b", sql)


def test_count_rows_never_queries_a_missing_table_and_rejects_unsafe_names():
    class Rec:
        def __init__(self, relations):
            self.relations, self.sql = relations, []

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
    assert record(tmp_path, ex, ids="migration_a,migration_b,seed_s") == 0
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
    assert j["needs"] == "migrations"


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
    assert "BASELINE LEDGER ONLY" in blob
    assert cli.BASELINE_CONFIRM_PHRASE == "BASELINE LEDGER ONLY"
    assert (
        "--preflight-sha" in blob and "--approval-ref" in blob and "--confirm" in blob
    )
    assert "all" in blob  # the shell rejects an 'all' wildcard before the runner starts


def test_baseline_validation_step_has_no_secret_and_runs_first(wf):
    steps = steps_of(wf["jobs"]["db-baseline"])
    names = [s.get("name", "") for s in steps]
    validate = next(s for s in steps if s.get("name") == "Validate inputs")
    assert "secrets." not in json.dumps(validate)
    assert names.index("Validate inputs") < next(
        i for i, n in enumerate(names) if n.startswith("Record baseline")
    )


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


def test_preflight_job_uploads_only_the_report(wf):
    steps = steps_of(wf["jobs"]["db-preflight"])
    (upload,) = [
        s for s in steps if s.get("uses", "").startswith("actions/upload-artifact")
    ]
    assert upload["with"]["name"] == "migrate-preflight"
    paths = upload["with"]["path"].split()
    assert paths == ["migrate-preflight.json", "migrate-preflight.txt"]
    (run_step,) = [s for s in steps if "migrate preflight" in s.get("run", "")]
    assert "--out migrate-preflight.json" in run_step["run"]
    assert "preflight-sha" in run_step["run"]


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
