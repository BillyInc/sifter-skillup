"""Independent oracle for the preflight: a real PostgreSQL decides whether a file ran.

The synthetic catalogs in ``test_migrate_preflight_baseline`` are built from ``extract_ops``,
the same parser the code under test uses, so a parser blind spot is invisible to them (an
unnamed inline ``CHECK`` that Postgres auto-names, a ``DROP CONSTRAINT`` / ``ADD CONSTRAINT``
re-create idiom, ...). This module has no such dependency:

* it starts its own throw-away cluster (``initdb`` in a temp directory, unix socket only, no
  TCP) and never accepts a connection string, so it can only ever touch that cluster;
* it applies the manifest's plain-SQL entries in order with ``psql``, exactly as written;
* after every prefix it runs the real read-only ``run_preflight`` through the real
  ``PsycopgExecutor`` and ``PgCatalog`` and asserts that no entry whose file did not
  successfully run reads ``present``. Unordered files are never applied, so none of them may
  ever read ``present``.

Outside GitHub Actions it skips (loudly: see ``MISSING``) when no PostgreSQL server binaries or
no ``psycopg`` are available. With ``GITHUB_ACTIONS=true`` a missing binary or driver FAILS
the module: a silent skip there would make the oracle vanish from CI unnoticed. The cluster is
removed on normal exit, on SIGTERM/SIGINT and at interpreter exit (``atexit``); a SIGKILL cannot
be intercepted and leaves a ``pfpg*`` directory under /dev/shm (or the temp dir) behind.
``PREFLIGHT_SWEEP_REPORT=<path>`` writes the full sweep result as JSON for review.
"""

from __future__ import annotations

import atexit
import contextlib
import glob
import gzip
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path

import pytest

from migrate import executor as ex_mod
from migrate import manifest as mf
from migrate import preflight as pf

BACKEND = Path(__file__).resolve().parents[1]
MAX_APPLY_BYTES = pf.MAX_PARSE_BYTES


def _pg_bin() -> Path | None:
    found = shutil.which("initdb")
    candidates = [Path(found).parent] if found else []
    for pattern in ("/usr/lib/postgresql/*/bin", "/usr/local/pgsql*/bin"):
        candidates += [Path(p) for p in sorted(glob.glob(pattern), reverse=True)]
    for directory in candidates:
        if (directory / "initdb").is_file() and (directory / "psql").is_file():
            return directory
    return None


PG_BIN = _pg_bin()
try:
    import psycopg  # noqa: F401

    HAVE_DRIVER = True
except ImportError:  # pragma: no cover
    HAVE_DRIVER = False

IN_CI = os.environ.get("GITHUB_ACTIONS", "").lower() == "true"
MISSING = (
    "needs PostgreSQL server binaries (initdb, pg_ctl, psql) and psycopg: "
    f"binaries {'found' if PG_BIN else 'MISSING'}, psycopg {'found' if HAVE_DRIVER else 'MISSING'}"
    if PG_BIN is None or not HAVE_DRIVER
    else ""
)
if MISSING and not IN_CI:
    warnings.warn(
        f"REAL-POSTGRES PREFLIGHT ORACLE SKIPPED: {MISSING}",
        RuntimeWarning,
        stacklevel=1,
    )
    pytestmark = pytest.mark.skip(reason=f"REAL-POSTGRES ORACLE NOT RUN: {MISSING}")

STUBS = """
CREATE SCHEMA IF NOT EXISTS skillup_dev;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS extensions;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','supabase_admin']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
  END LOOP;
END $$;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'anon'::text $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;
"""


class Cluster:
    """A private cluster on a unix socket in a temp directory; removed on ``stop``."""

    def __init__(self) -> None:
        assert PG_BIN is not None
        base = "/dev/shm" if os.path.isdir("/dev/shm") else None
        self.dir = Path(tempfile.mkdtemp(prefix="pfpg", dir=base))
        self.root = os.geteuid() == 0
        if self.root:  # initdb refuses to run as root
            shutil.chown(self.dir, user="postgres")
        self.data = self.dir / "data"
        self.sock = self.dir / "s"
        self._stopped = False
        atexit.register(self.stop)  # also covers a failed start and an unhandled error
        for sig in (signal.SIGTERM, signal.SIGINT):
            try:  # main thread only; a timeout wrapper's SIGTERM must not leak the cluster
                previous = signal.getsignal(sig)
                signal.signal(sig, self._on_signal(previous))
            except ValueError:  # pragma: no cover - not the main thread
                pass

    def _on_signal(self, previous):
        def handler(signum, frame):
            self.stop()
            if callable(previous):
                previous(signum, frame)
            else:
                raise SystemExit(128 + signum)

        return handler

    def _run(self, argv: list[str], **kw) -> subprocess.CompletedProcess:
        if self.root:
            argv = ["runuser", "-u", "postgres", "--", *argv]
        # One environment for the server and every client: an inherited PGPORT/PGHOST must not
        # move pg_ctl while psql (which has no explicit port) keeps looking at 5432.
        kw.setdefault("env", _libpq_free_env())
        return subprocess.run(argv, capture_output=True, text=True, **kw)

    def start(self) -> None:
        assert PG_BIN is not None
        self._run(
            [
                str(PG_BIN / "initdb"),
                "-D",
                str(self.data),
                "-A",
                "trust",
                "-U",
                "postgres",
            ]
        ).check_returncode()
        self.sock.mkdir()
        if self.root:
            shutil.chown(self.sock, user="postgres")
        opts = (
            f"-c listen_addresses='' -k {self.sock} -c fsync=off -c max_connections=20"
        )
        self._run(
            [
                str(PG_BIN / "pg_ctl"),
                "-D",
                str(self.data),
                "-o",
                opts,
                "-w",
                "start",
                "-l",
                str(self.dir / "log"),
            ]
        ).check_returncode()
        self.psql("postgres", "CREATE DATABASE scratch_base")
        self.psql("scratch_base", STUBS, check=True)
        base = (
            BACKEND.parent / "supabase-schema.sql"
        )  # the base app schema, as in production
        if base.is_file():
            if self.root:
                os.chmod(base, 0o644)
            self.psql("scratch_base", file=base, check=True)
        else:  # pragma: no cover - a checkout without the base schema
            self.psql(
                "scratch_base",
                "CREATE TABLE IF NOT EXISTS skillup_dev.users (id uuid PRIMARY KEY)",
                check=True,
            )

    def stop(self) -> None:
        if self._stopped or PG_BIN is None:
            return
        self._stopped = True
        if (self.data / "postmaster.pid").exists():
            self._run(
                [
                    str(PG_BIN / "pg_ctl"),
                    "-D",
                    str(self.data),
                    "-m",
                    "immediate",
                    "stop",
                ]
            )
        shutil.rmtree(self.dir, ignore_errors=True)

    def new_database(self, name: str) -> str:
        """A fresh copy of the stubbed base state; returns its connection URL."""
        self.psql(
            "postgres", f"CREATE DATABASE {name} TEMPLATE scratch_base", check=True
        )
        self.psql(
            name,
            f"ALTER DATABASE {name} SET search_path = skillup_dev, public",
            check=True,
        )
        return f"postgresql://postgres@/{name}?host={self.sock}"

    def psql(
        self,
        db: str,
        sql: str | None = None,
        file: Path | None = None,
        check=False,
        single_transaction=False,
    ):
        assert PG_BIN is not None
        argv = [
            str(PG_BIN / "psql"),
            "-X",
            "-q",
            "-h",
            str(self.sock),
            "-U",
            "postgres",
            "-d",
            db,
            "-v",
            "ON_ERROR_STOP=1",
        ]
        if single_transaction:  # a failed file leaves nothing behind, as in the runner
            argv.append("-1")
        argv += ["-f", str(file)] if file else ["-c", sql or ""]
        done = subprocess.run(
            argv, capture_output=True, text=True, timeout=300, env=_libpq_free_env()
        )
        if check and done.returncode:
            raise RuntimeError(done.stderr[-500:])
        return done


def _libpq_free_env() -> dict[str, str]:
    """The environment without libpq variables: an inherited ``PGHOSTADDR`` (or ``PGHOST``,
    ``PGSERVICE``, ...) would send psql to another server instead of the throw-away socket."""
    return {k: v for k, v in os.environ.items() if not k.startswith("PG")}


def _single_sql(entry: mf.Entry) -> Path | None:
    if entry.is_group:
        return None
    files = mf.entry_files(entry, BACKEND)
    if len(files) != 1 or files[0].stat().st_size > MAX_APPLY_BYTES:
        return None
    return files[0]


def _apply(cluster: Cluster, db: str, path: Path, workdir: Path) -> tuple[bool, str]:
    source = path
    if path.suffix == ".gz":
        source = workdir / "unpacked.sql"
        source.write_bytes(gzip.decompress(path.read_bytes()))
    if cluster.root:
        shutil.chown(workdir, user="postgres")
        os.chmod(source, 0o644)
    done = cluster.psql(db, file=source, single_transaction=True)
    return done.returncode == 0, (done.stderr.strip().splitlines() or [""])[-1][:160]


def _plain_file(path: Path) -> bool:
    return (
        path.is_file()
        and path.name.endswith((".sql", ".sql.gz"))
        and path.stat().st_size <= MAX_APPLY_BYTES
    )


def sweep(
    manifest: mf.Manifest,
    cluster: Cluster,
    monkeypatch,
    name: str,
    prelude: bool,
    exclude: str | None = None,
) -> dict:
    """Apply the ordered entries one by one; preflight after each prefix.

    ``prelude`` first applies every plain-SQL ``[[unordered]]`` file (best effort, in manifest
    order) so that entries depending on them can run too; those that failed are retried once
    after the ordered entries. Files that ran count as having run; ``exclude`` is one unordered
    file that is never applied (leave-one-out: it must not read present on that database).
    """
    analysed = pf.analyse_manifest(manifest, BACKEND)  # catalog-independent: parse once
    monkeypatch.setattr(pf, "analyse_manifest", lambda *a, **k: analysed)
    url = cluster.new_database(name)
    work = Path(tempfile.mkdtemp(prefix="pfapply", dir=cluster.dir))
    ran: set[str] = set()
    failed: dict[str, str] = {}
    skipped: list[str] = []
    stages: list[dict[str, str]] = []
    unordered = [u.path for u in manifest.unordered]

    def preflight() -> dict[str, str]:
        executor = ex_mod.PsycopgExecutor(url)
        try:
            return pf.run_preflight(manifest, BACKEND, executor).verdicts()
        finally:
            executor.close()

    def apply_unordered(only_failed: bool) -> None:
        for item in manifest.unordered:
            path = BACKEND / item.path
            if item.path == exclude or not _plain_file(path) or "_down" in item.path:
                continue  # a down/rollback file would undo the schema the others build on
            if only_failed != (item.path in failed):
                continue
            ok, why = _apply(cluster, name, path, work)
            if ok:
                ran.add(item.path)
                failed.pop(item.path, None)
            else:
                failed[item.path] = why

    if prelude:
        apply_unordered(only_failed=False)
    stages.append(preflight())
    for entry in manifest.entries:
        path = _single_sql(entry)
        if path is None:
            skipped.append(entry.id)
        else:
            ok, why = _apply(cluster, name, path, work)
            if ok:
                ran.add(entry.id)
            else:
                failed[entry.id] = why
        stages.append(preflight())
    if prelude:
        apply_unordered(
            only_failed=True
        )  # one retry, now that the ordered chain has run
        stages.append(preflight())
    false_present: list[tuple[int, str]] = []
    present_when_run: list[str] = []
    for k, verdicts in enumerate(stages):
        applied_now = ({e.id for e in manifest.entries[:k]} | set(unordered)) & ran
        for ident, verdict in verdicts.items():
            if verdict != pf.PRESENT:
                continue
            if ident in applied_now:
                present_when_run.append(ident)
            else:  # an entry whose file did not run reads present: false
                false_present.append((k, ident))
    ordered_ran = sorted(i for i in ran if i not in unordered)
    result = {
        "pass": "unordered prelude + ordered" if prelude else "ordered only",
        "pg": subprocess.run(
            [str(PG_BIN / "postgres"), "--version"], capture_output=True, text=True
        ).stdout.strip(),
        "ordered": len(manifest.entries),
        "unordered": len(unordered),
        "ordered_ran": ordered_ran,
        "unordered_ran": sorted(i for i in ran if i in unordered),
        "failed_to_apply": failed,
        "not_applied_by_sweep": skipped,
        "false_present": [f"{ident} @prefix {k}" for k, ident in false_present],
        "false_present_ids": sorted({i for _, i in false_present}),
        "present_after_its_own_run": sorted(set(present_when_run)),
        "excluded": exclude,
        "final_verdicts": stages[-1],
    }
    shutil.rmtree(work, ignore_errors=True)
    return result


@contextlib.contextmanager
def scrubbed_libpq_environ():
    """No ``PG*`` variables in ``os.environ`` for the duration, restored afterwards, so the
    in-process ``PsycopgExecutor`` clients see the same settings as the server and its
    subprocess clients (an inherited PGPORT/PGHOSTADDR would send them to another server)."""
    with pytest.MonkeyPatch.context() as mp:
        for key in [k for k in os.environ if k.startswith("PG")]:
            mp.delenv(key)
        yield


@pytest.fixture(scope="module")
def cluster():
    if MISSING:  # only reachable in CI: outside it the module is skipped above
        pytest.fail(f"real-PostgreSQL oracle cannot run in CI: {MISSING}")
    with scrubbed_libpq_environ():
        c = Cluster()
        try:
            c.start()
            yield c
        finally:
            c.stop()


_PRELUDE_RESULT: dict = {}


@pytest.mark.parametrize("prelude", [False, True], ids=["ordered", "with-unordered"])
def test_real_postgres_sweep_has_no_false_present(cluster, monkeypatch, prelude):
    manifest = mf.load_manifest(BACKEND / "migrate" / "manifest.toml")
    assert len(manifest.entries) >= 62
    result = sweep(manifest, cluster, monkeypatch, f"sweep_{int(prelude)}", prelude)
    out = os.environ.get("PREFLIGHT_SWEEP_REPORT")
    if out:
        Path(f"{out}.{int(prelude)}.json").write_text(
            json.dumps(result, indent=2, sort_keys=True)
        )
    print(
        f"\n{result['pass']} on {result['pg']}: ran {len(result['ordered_ran'])}/"
        f"{result['ordered']} ordered + {len(result['unordered_ran'])}/{result['unordered']} "
        f"unordered; false-present: {result['false_present_ids']}",
        file=sys.stderr,
    )
    if prelude:
        _PRELUDE_RESULT.update(result)
    # the oracle must have exercised something real, or the assertion below proves nothing
    assert len(result["ordered_ran"]) >= 20, result["failed_to_apply"]
    assert result["false_present"] == []


def test_real_postgres_leave_one_out_for_unordered_files(cluster, monkeypatch):
    """Every unordered file that reads present when it ran must NOT read present without it.

    Candidates are read from the previous sweep, so this follows the verdicts of the code
    under test: it re-runs the whole sweep once per candidate, without that file.
    """
    manifest = mf.load_manifest(BACKEND / "migrate" / "manifest.toml")
    if not _PRELUDE_RESULT:  # run alone: build the candidate list first
        _PRELUDE_RESULT.update(sweep(manifest, cluster, monkeypatch, "lo_base", True))
    final = _PRELUDE_RESULT["final_verdicts"]
    candidates = [
        i for i in _PRELUDE_RESULT["unordered_ran"] if final.get(i) == pf.PRESENT
    ]
    wrong: dict[str, list[str]] = {}
    # CI shards the candidates: LEAVE_ONE_OUT_SHARD="k/n" runs every n-th candidate from k.
    # ``n`` stays the index in the full list so database names never collide across shards.
    shard = os.environ.get("LEAVE_ONE_OUT_SHARD")
    if shard:
        k, total = (int(x) for x in shard.split("/"))
        assert 1 <= k <= total, shard
    else:
        k, total = 1, 1
    ran: list[int] = []
    for n, target in enumerate(candidates):
        if n % total != k - 1:
            continue
        ran.append(n)
        result = sweep(manifest, cluster, monkeypatch, f"lo_{n}", True, exclude=target)
        if result["false_present"]:
            wrong[target] = result["false_present"]
        out = os.environ.get("PREFLIGHT_SWEEP_REPORT")
        if out:
            Path(f"{out}.lo{n}.json").write_text(
                json.dumps(result, indent=2, sort_keys=True)
            )
    print(
        f"\nleave-one-out shard {k}/{total}: candidates: {candidates}", file=sys.stderr
    )
    # CI gate (tests/migrate_loo_gate.py) cross-checks every shard's list and coverage
    gate_dir = os.environ.get("LEAVE_ONE_OUT_REPORT_DIR")
    if gate_dir:
        Path(gate_dir).mkdir(parents=True, exist_ok=True)
        Path(gate_dir, f"shard_{k}.json").write_text(
            json.dumps(
                {"shard": k, "total": total, "candidates": candidates, "ran": ran}
            )
        )
    assert wrong == {}


def test_real_postgres_autonames_match_make_object_name(cluster):
    """The documented naming rules equal what this server actually generates."""
    ddl = """
    CREATE SCHEMA IF NOT EXISTS nm;
    CREATE TABLE nm.u (p int, q int, PRIMARY KEY (p, q));
    CREATE TABLE nm.t (
      id int PRIMARY KEY,
      a text CHECK (a <> ''),
      b int CHECK (b > 0 AND a <> ''),
      c int UNIQUE REFERENCES nm.t (id),
      d int CHECK (d > 0) CHECK (d < 9),
      UNIQUE (a, b),
      FOREIGN KEY (b, c) REFERENCES nm.u (p, q),
      CHECK (c > id),
      CHECK (c < 100),
      CONSTRAINT t_a_check1 CHECK (a <> 'x')
    );
    CREATE TABLE nm.a_very_long_table_name_that_will_need_truncation_to_fit_in_63_bytes (
      a_very_long_column_name_that_also_needs_truncation_to_fit int PRIMARY KEY,
      b int CHECK (b > 0),
      c int UNIQUE,
      UNIQUE (a_very_long_column_name_that_also_needs_truncation_to_fit, b, c)
    );
    CREATE TABLE nm.short (
      a_very_long_column_name_that_also_needs_truncation_to_fit int
        CHECK (a_very_long_column_name_that_also_needs_truncation_to_fit > 0),
      x_very_long_column_name_that_also_needs_truncation_to_fit_in_the_end int UNIQUE
    );
    """
    cluster.new_database("names")
    cluster.psql("names", ddl, check=True)
    # PostgreSQL 18 stores NOT NULL constraints in pg_constraint (contype 'n', named
    # ``<table>_<col>_not_null``); they are not what these naming rules produce, so skip them.
    version = cluster.psql(
        "names", "COPY (SELECT current_setting('server_version_num')) TO STDOUT"
    ).stdout.strip()
    print(
        f"\nPostgreSQL server_version_num={version} (major {int(version) // 10000})",
        file=sys.stderr,
    )
    assert int(version) >= 160000
    got = cluster.psql(
        "names",
        "COPY (SELECT conrelid::regclass::text || '.' || conname FROM pg_constraint "
        "WHERE connamespace = 'nm'::regnamespace AND contype <> 'n' ORDER BY 1) TO STDOUT",
    ).stdout.split()
    ops = pf.extract_ops(ddl)
    ours = sorted(
        f"{o.effect.schema}.{o.effect.table}.{o.effect.name}"
        for o in ops
        if o.effect.type == "constraint" and o.effect.name != pf.WILDCARD
    )
    assert sorted(got) == ours
    assert not any(o.effect.name == pf.WILDCARD for o in ops)
    assert all(len(name.rsplit(".", 1)[1].encode()) <= 63 for name in got)
    assert any(
        len(name.rsplit(".", 1)[1]) == 63 for name in got
    )  # truncation is exercised


def test_real_postgres_ss3_patch_does_not_read_present_on_the_previous_generation(
    cluster,
):
    """The reviewer's third file, whose prerequisite table cannot be built in the sweep.

    A hand-written previous generation of ``student_starting_points`` carries the auto-named
    CHECK the patch replaces. The patch never ran, so it must not read ``present``.
    """
    url = cluster.new_database("ss3")
    cluster.psql(
        "ss3",
        "CREATE TABLE skillup_dev.student_starting_points (id int PRIMARY KEY, "
        "user_type text CHECK (user_type IN ('senior_secondary', 'jamb')))",
        check=True,
    )
    manifest = mf.parse_manifest(
        {
            "entry": [
                {
                    "id": "ss3",
                    "kind": "schema",
                    "path": "migration_ss3_secondary_starting_point_patch.sql",
                }
            ]
        }
    )
    executor = ex_mod.PsycopgExecutor(url)
    try:
        report = pf.run_preflight(manifest, BACKEND, executor)
    finally:
        executor.close()
    assert report.verdicts()["ss3"] != pf.PRESENT


# ------------------------------------------------ final round: re-create idioms on a real server
#
# Each case: a PREVIOUS generation of the objects exists outside the manifest (a database
# onboarded from hand-applied SQL), the manifest entry ``b`` is the NEXT generation and never
# ran. It re-creates the same names through an idiom the parser must treat as a drop. A real
# server proves (1) the idiom is valid SQL on that database and (2) ``b`` must not read present.

PREV_T = (
    "CREATE TABLE skillup_dev.t (x int, CONSTRAINT c CHECK (x > 0));\n"
    "CREATE INDEX i ON skillup_dev.t (x);\n"
    "CREATE INDEX a ON skillup_dev.t (x);\nCREATE INDEX b ON skillup_dev.t (x);\n"
    "ALTER TABLE skillup_dev.t ENABLE ROW LEVEL SECURITY;\n"
    "CREATE POLICY p ON skillup_dev.t USING (true);\n"
    "CREATE FUNCTION skillup_dev.f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
    "RETURN NEW; END $$;\n"
    "CREATE TRIGGER g BEFORE INSERT ON skillup_dev.t FOR EACH ROW "
    "EXECUTE FUNCTION skillup_dev.f();\n"
)
PREV_GEN_SCHEMA = (
    "CREATE SCHEMA gen;\nCREATE TABLE gen.q (x int);\nCREATE INDEX gi ON gen.q (x);\n"
)
RECREATE_CASES = {
    "rename_constraint": (
        PREV_T,
        "ALTER TABLE IF EXISTS skillup_dev.t RENAME CONSTRAINT c TO c_old;\n"
        "ALTER TABLE skillup_dev.t ADD CONSTRAINT c CHECK (x > 1);\n",
    ),
    "rename_policy": (
        PREV_T,
        "ALTER POLICY p ON skillup_dev.t RENAME TO p_old;\n"
        "CREATE POLICY p ON skillup_dev.t USING (x > 0);\n",
    ),
    "rename_index": (
        PREV_T,
        "ALTER INDEX IF EXISTS skillup_dev.i RENAME TO i_old;\n"
        "CREATE INDEX i ON skillup_dev.t (x, x);\n",
    ),
    "rename_trigger": (
        PREV_T,
        "ALTER TRIGGER g ON skillup_dev.t RENAME TO g_old;\n"
        "CREATE TRIGGER g BEFORE UPDATE ON skillup_dev.t FOR EACH ROW "
        "EXECUTE FUNCTION skillup_dev.f();\n",
    ),
    "create_or_replace_trigger": (
        PREV_T,
        "CREATE OR REPLACE TRIGGER g BEFORE UPDATE ON skillup_dev.t FOR EACH ROW "
        "EXECUTE FUNCTION skillup_dev.f();\n",
    ),
    "drop_index_list": (
        PREV_T,
        "DROP INDEX IF EXISTS skillup_dev.a, skillup_dev.i, skillup_dev.b;\n"
        "CREATE INDEX i ON skillup_dev.t (x, x);\n",
    ),
    "drop_schema_cascade": (
        PREV_GEN_SCHEMA,
        "DROP SCHEMA IF EXISTS gen CASCADE;\nCREATE SCHEMA gen;\n"
        "CREATE TABLE gen.q (x int);\nCREATE INDEX gi ON gen.q (x, x);\n",
    ),
    "rename_schema": (
        PREV_GEN_SCHEMA,
        "ALTER SCHEMA gen RENAME TO gen_old;\nCREATE SCHEMA gen;\n"
        "CREATE TABLE gen.q (x int);\nCREATE INDEX gi ON gen.q (x, x);\n",
    ),
    # M2: objects on a table the file drops and re-creates (table clause of the own-file rule)
    "drop_table_then_recreate_with_index": (
        PREV_T,
        "DROP TABLE IF EXISTS skillup_dev.t CASCADE;\n"
        "CREATE TABLE skillup_dev.t (x int);\n"
        "CREATE INDEX i ON skillup_dev.t (x, x);\n",
    ),
    # M5: a quoted identifier the parser cannot read; the readable half exists already
    "quoted_identifier_ddl": (
        "CREATE TABLE skillup_dev.t2 (id int);\n",
        "CREATE TABLE IF NOT EXISTS skillup_dev.t2 (id int);\n"
        'ALTER TABLE skillup_dev.t2 ADD COLUMN "Mixed" int;\n',
    ),
    # A2: ``DROP a`` / ``DROP IF EXISTS a`` (no COLUMN keyword) then re-add: still a re-create
    "drop_column_without_keyword": (
        "CREATE TABLE skillup_dev.t4 (id int, a int);\n",
        "ALTER TABLE skillup_dev.t4 DROP a;\nALTER TABLE skillup_dev.t4 ADD COLUMN a text;\n",
    ),
    "drop_if_exists_column_without_keyword": (
        "CREATE TABLE skillup_dev.t5 (id int, a int);\n",
        "ALTER TABLE skillup_dev.t5 DROP IF EXISTS a;\n"
        "ALTER TABLE skillup_dev.t5 ADD COLUMN a text;\n",
    ),
    "drop_and_add_column_in_one_alter": (
        "CREATE TABLE skillup_dev.t6 (id int, a int);\n",
        "ALTER TABLE skillup_dev.t6 DROP a, ADD COLUMN a text;\n",
    ),
    # B3 mitigation: a column added to the entry's own CREATE TABLE since the older generation
    "added_inline_column": (
        "CREATE TABLE skillup_dev.t3 (id int);\n",
        "CREATE TABLE IF NOT EXISTS skillup_dev.t3 (id int, added text);\n",
    ),
}


def _entry_verdict(cluster, tmp_path, name, prev_sql, files, ran=()):
    """Verdict of every entry of ``files`` after ``prev_sql`` and the ``ran`` files applied."""
    for fname, text in files.items():
        (tmp_path / fname).write_text(text)
    url = cluster.new_database(name)
    cluster.psql(name, prev_sql, check=True)
    for fname in ran:
        cluster.psql(name, files[fname], check=True, single_transaction=True)
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": f.removesuffix(".sql"), "kind": "schema", "path": f}
                for f in files
            ]
        }
    )
    executor = ex_mod.PsycopgExecutor(url)
    try:
        return pf.run_preflight(manifest, tmp_path, executor).verdicts()
    finally:
        executor.close()


@pytest.mark.parametrize("case", sorted(RECREATE_CASES))
def test_real_postgres_recreate_idioms_never_read_present_when_the_file_never_ran(
    cluster, tmp_path, case
):
    prev, b_sql = RECREATE_CASES[case]
    ok = f"{case}_ok"  # the idiom is valid SQL on exactly this previous state
    cluster.new_database(ok)
    cluster.psql(ok, prev, check=True)
    cluster.psql(ok, b_sql, check=True, single_transaction=True)
    got = _entry_verdict(cluster, tmp_path, case, prev, {"b.sql": b_sql})
    assert got["b"] != pf.PRESENT, (case, got)


def test_real_postgres_wildcard_constraint_creator_weakens_a_same_name_add(
    cluster, tmp_path
):
    """M3: entry ``a`` auto-names a CHECK the parser cannot derive; ``b`` adds that name."""
    files = {
        "a.sql": "ALTER TABLE skillup_dev.t ADD COLUMN x int CHECK (x > 0);\n",
        "b.sql": "ALTER TABLE skillup_dev.t ADD CONSTRAINT t_x_check "
        "CHECK (x > 0 AND x < 9);\n",
    }
    got = _entry_verdict(
        cluster,
        tmp_path,
        "wildcard",
        "CREATE TABLE skillup_dev.t (id int);\n",
        files,
        ran=["a.sql"],  # only a ran: t_x_check exists, from a, in a's generation
    )
    assert got["b"] != pf.PRESENT, got
