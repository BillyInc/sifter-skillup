# ruff: noqa: F811
"""Review fixes for the preflight/baseline PR (#338): one test per finding."""

import gzip
import hashlib
import json
import pathlib

import pytest

from migrate import manifest as mf
from migrate import preflight as pf
from tests.migrate_env import clean_ci_env  # noqa: F401  (autouse: no CI variables)
from tests.test_migrate_apply import entry, make_root, manifest_of
from tests.test_migrate_preflight_baseline import (  # noqa: F401
    FULL,
    FakeCatalog,
    PgFake,
    _not_ci,
    good_sha,
    record,
    rows,
    run,
    setup,
    sqlite_bootstrap,
)


# ------------------------------------------------------------ 1. relation kind vs effect


class KindCatalog(FakeCatalog):
    def __init__(self, kind, **kw):
        super().__init__(**kw)
        self.kind = kind

    def relation_kind(self, schema, name):
        return self.kind


@pytest.mark.parametrize(
    "effect_type,kind,expected",
    [
        ("table", "v", pf.NO),
        ("table", "m", pf.NO),
        ("view", "r", pf.NO),
        ("view", "p", pf.NO),
        ("table", "r", pf.YES),
        ("table", "p", pf.YES),
        ("view", "v", pf.YES),
        ("view", "m", pf.YES),
    ],
)
def test_a_relation_of_the_wrong_kind_is_not_evidence(effect_type, kind, expected):
    result, _ = pf.check_effect(KindCatalog(kind), pf.Effect(effect_type, "s", "x"))
    assert result == expected


# ------------------------------------------------------------ 2. RESET ALL / search_path


def test_reset_all_is_unverified_and_drops_the_stale_search_path():
    assert pf.count_data_statements("RESET ALL;") == 1
    for reset in (
        "RESET ALL",
        "RESET search_path",
        "SET search_path TO DEFAULT",
        "SET search_path = DEFAULT",
        "SET search_path=DEFAULT",
    ):
        ops = pf.extract_ops(
            f"SET search_path TO other; {reset}; CREATE TABLE t (x int);"
        )
        (table,) = [o for o in ops if o.effect.type == "table"]
        # not "other" (stale), not a guessed schema: unknown, and never checked
        assert (table.effect.schema, table.check) == (pf._RESET_SCHEMA, False), reset
        assert (
            pf.count_data_statements(
                f"SET search_path TO other; {reset}; CREATE TABLE t (x int);"
            )
            == 3  # the reset, the unattributed table and its column
        ), reset


# ------------------------------------------------------------ 3. structured preflight input


def _structured(tmp_path, verdict_c):
    root, mpath, manifest = setup(tmp_path)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    document = json.loads(report.text)
    for e in document["entries"]:
        if e["id"] == "migration_c":
            e["verdict"] = verdict_c
    return root, mpath, document


def test_offline_baseline_refuses_a_utf16_preflight_that_hides_a_bad_verdict(
    tmp_path, capsys
):
    root, mpath, document = _structured(tmp_path, pf.ABSENT)
    pre = tmp_path / "pre.json"
    pre.write_bytes(json.dumps(document).encode("utf-16"))  # json.loads accepts it
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_c") == 1
    assert "baseline refused" in capsys.readouterr().err and not out.exists()


def test_offline_baseline_refuses_malformed_entries_without_a_traceback(
    tmp_path, capsys
):
    root, mpath, _ = setup(tmp_path)
    for bad in ([None], [1], [{"verdict": "present"}], "x", None):
        pre = tmp_path / "pre.json"
        pre.write_text(json.dumps({"format": pf.FORMAT, "entries": bad}))
        out = tmp_path / "out.json"
        argv = ["baseline", "--preflight", str(pre), "--operator", "ana"]
        assert (
            run(mpath, root, None, *argv, "--out", str(out), "--entries", "migration_a")
            == 1
        ), bad
        assert "malformed" in capsys.readouterr().err
        assert not out.exists()


def test_offline_baseline_hashes_the_bytes_it_validated(tmp_path):
    root, mpath, document = _structured(tmp_path, pf.PRESENT)
    pre = tmp_path / "pre.json"
    raw = json.dumps(document).encode()
    pre.write_bytes(raw)
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_a") == 0
    (row,) = json.loads(out.read_text())["applied"]
    assert row["preflight_sha256"] == hashlib.sha256(raw).hexdigest()


# ------------------------------------------------------------ 4. saved bytes match the SHA


def test_preflight_out_file_hashes_to_the_printed_sha_on_any_os(
    tmp_path, capsys, monkeypatch
):
    real = pathlib.Path.write_text

    def windows_write_text(self, data, *a, **kw):  # text mode on Windows: LF -> CRLF
        # newline="": the real writer must not translate the inserted CRLF again (CRCRLF)
        return real(self, data.replace("\n", "\r\n"), *a, **{**kw, "newline": ""})

    monkeypatch.setattr(pathlib.Path, "write_text", windows_write_text)
    root, mpath, _ = setup(tmp_path)
    out = tmp_path / "pre.json"
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert run(mpath, root, ex, "preflight", "--out", str(out)) == 0
    printed = capsys.readouterr().out
    assert f"preflight-sha: {hashlib.sha256(out.read_bytes()).hexdigest()}" in printed


# ------------------------------------------------------------ 5. truncated gzip


def test_a_truncated_gzip_entry_is_unparsed_not_a_crash(tmp_path):
    body = gzip.compress(b"CREATE TABLE skillup_dev.z (x int);\n" * 2000)
    (tmp_path / "migration_z.sql.gz").write_bytes(body[: len(body) // 2])
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_z", "kind": "schema", "path": "migration_z.sql.gz"}
            ]
        }
    )
    (result,) = pf.analyse_manifest(manifest, tmp_path)
    assert result.unparsed and "unreadable" in result.note


# ------------------------------------------------------------ 6. RELEASE after ROLLBACK TO


def test_a_failed_check_releases_its_savepoint_after_rolling_back(tmp_path):
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    ex.fail_queries = {"pg_catalog.pg_attribute"}
    pf.run_preflight(manifest, root, ex)
    seq = ex.savepoints
    assert pf._ROLLBACK_TO in seq
    for i, stmt in enumerate(seq):
        if stmt == pf._ROLLBACK_TO:
            assert seq[i + 1] == pf._RELEASE
    assert seq.count(pf._SAVEPOINT) == seq.count(pf._RELEASE)


# ------------------------------------------------------------ 7. sha bound to file checksums


def test_the_report_carries_the_checksum_that_baseline_writes(tmp_path):
    root, _, manifest = setup(tmp_path)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    by_id = {e["id"]: e["checksum"] for e in report.document["entries"]}
    for e in manifest.entries:
        assert by_id[e.id] == mf.entry_checksum(e, root)


def test_baseline_record_refuses_a_file_edited_after_the_review(
    tmp_path,
    sqlite_bootstrap,
    capsys,  # noqa: F811
):
    root, mpath, manifest = setup(tmp_path)
    sha = pf.build_report(manifest, root, FakeCatalog(**FULL)).sha256
    # a comment-only edit: effects and statement counts are unchanged
    path = tmp_path / "migration_a.sql"
    path.write_text(path.read_text() + "-- edited after review\n")
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    argv = [
        "baseline-record",
        "--ids=migration_a",
        "--operator=ana",
        "--approval-ref=ticket-1",
        f"--preflight-sha={sha}",
        "--confirm=BASELINE LEDGER ONLY",
    ]
    assert run(mpath, root, ex, *argv) == 1
    assert "does not hash" in capsys.readouterr().err
    assert not ex.has_table("schema_migrations")


def test_baseline_record_refuses_when_a_checksum_drifts_before_the_write(
    tmp_path,
    sqlite_bootstrap,
    capsys,
    monkeypatch,  # noqa: F811
):
    from migrate import cli

    real = cli.baseline_rows

    def drifting(manifest, root, ids, sha, operator, reason=None):
        out = real(manifest, root, ids, sha, operator, reason=reason)
        return [{**r, "checksum": "0" * 64} for r in out]

    monkeypatch.setattr(cli, "baseline_rows", drifting)
    ex = PgFake(FakeCatalog(**FULL), with_ledger=False)
    assert record(tmp_path, ex) == 1
    assert "no longer matches" in capsys.readouterr().err
    assert not ex.has_table("schema_migrations")


def test_offline_baseline_refuses_a_file_edited_after_the_preflight(tmp_path, capsys):
    root, mpath, manifest = setup(tmp_path)
    pre = tmp_path / "pre.json"
    pre.write_text(pf.build_report(manifest, root, FakeCatalog(**FULL)).text)
    path = tmp_path / "migration_a.sql"
    path.write_text(path.read_text() + "-- edited after review\n")
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_a") == 1
    assert "checksum mismatch" in capsys.readouterr().err and not out.exists()


def test_offline_baseline_names_a_report_without_checksums_as_stale_not_as_a_mismatch(
    tmp_path, capsys
):
    root, mpath, manifest = setup(tmp_path)
    document = json.loads(pf.build_report(manifest, root, FakeCatalog(**FULL)).text)
    for e in document["entries"]:
        e.pop("checksum", None)
    pre = tmp_path / "pre.json"
    pre.write_text(json.dumps(document))
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_a") == 1
    err = capsys.readouterr().err
    assert "no file checksum" in err and "checksum mismatch" not in err
    assert not out.exists()


# ------------------------------------------------------------ CodeRabbit: real ones


def test_a_rename_destination_is_a_creator_so_a_later_create_of_it_is_weak(tmp_path):
    files = {
        "a.sql": "CREATE TABLE skillup_dev.t (x int);\n",
        "b.sql": "ALTER TABLE skillup_dev.t RENAME TO u;\n",
        "c.sql": "CREATE TABLE IF NOT EXISTS skillup_dev.u (x int);\n",
    }
    make_root(tmp_path, files)
    manifest = manifest_of(
        entry("a"), entry("b", requires=["a"]), entry("c", requires=["b"])
    )
    c = next(r for r in pf.analyse_manifest(manifest, tmp_path) if r.id == "c")
    table_u = [e for e in c.effects if e.type == "table" and e.name == "u"]
    assert table_u and all(e.strength == "weak" for e in table_u)


def test_a_rename_does_not_count_as_a_re_create_of_a_dropped_name():
    sql = "DROP TABLE skillup_dev.u; ALTER TABLE skillup_dev.t RENAME TO u;"
    assert pf.count_data_statements(sql) == 2  # the drop and the rename


def test_a_rename_destination_does_not_revive_the_children_of_a_dropped_table(tmp_path):
    files = {
        "a.sql": "CREATE TABLE skillup_dev.u (x int);\n",
        "b.sql": "DROP TABLE skillup_dev.u;\nALTER TABLE skillup_dev.t RENAME TO u;\n",
    }
    make_root(tmp_path, files)
    manifest = manifest_of(entry("a"), entry("b", requires=["a"]))
    a = next(r for r in pf.analyse_manifest(manifest, tmp_path) if r.id == "a")
    # the later DROP superseded A's table and column; the rename destination must not undo that
    assert a.effects == [] and a.superseded >= 2


def test_a_corrupt_gzip_entry_is_unparsed_and_unchecksummed_not_a_crash(tmp_path):
    body = bytearray(gzip.compress(b"CREATE TABLE skillup_dev.z (x int);\n" * 2000))
    body[20:60] = b"\xff" * 40  # valid header, invalid deflate block -> zlib.error
    (tmp_path / "migration_z.sql.gz").write_bytes(bytes(body))
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "migration_z", "kind": "schema", "path": "migration_z.sql.gz"}
            ]
        }
    )
    (result,) = pf.analyse_manifest(manifest, tmp_path)
    assert result.unparsed and "unreadable" in result.note
    assert pf.entry_checksums(manifest, tmp_path) == {"migration_z": None}


def test_the_real_postgres_cluster_gives_pg_ctl_and_psql_the_same_environment(
    monkeypatch,
):
    from tests import test_migrate_preflight_realpg as real

    monkeypatch.setenv("PGPORT", "55439")
    seen = {}

    def fake_run(argv, **kw):
        seen.update(kw)

    monkeypatch.setattr(real.subprocess, "run", fake_run)
    real.Cluster._run(type("C", (), {"root": False})(), ["pg_ctl"])
    assert not any(k.startswith("PG") for k in seen["env"])


def test_a_64_character_column_name_still_matches_its_check_clause():
    long = "c" * 70
    ops = pf.extract_ops(f"CREATE TABLE s.t ({long} int CHECK ({long} > 0));")
    names = {o.effect.name for o in ops if o.effect.type == "constraint"}
    assert names == {
        "t_" + "c" * 55 + "_check"
    }  # makeObjectName keeps the suffix, 63 bytes


def test_the_real_postgres_helper_drops_libpq_variables(monkeypatch):
    from tests import test_migrate_preflight_realpg as real

    monkeypatch.setenv("PGHOSTADDR", "10.0.0.9")
    monkeypatch.setenv("PGSERVICE", "prod")
    env = real._libpq_free_env()
    assert not any(k.startswith("PG") for k in env)


def test_the_cluster_fixture_scrubs_libpq_variables_for_in_process_clients_too(
    monkeypatch,
):
    """An inherited PGPORT/PGHOSTADDR would send PsycopgExecutor to another server than the
    private cluster; they are gone for the fixture's lifetime and restored afterwards."""
    import os

    from tests import test_migrate_preflight_realpg as real

    monkeypatch.setenv("PGPORT", "55439")
    monkeypatch.setenv("PGHOSTADDR", "10.0.0.9")
    with real.scrubbed_libpq_environ():
        assert not any(k.startswith("PG") for k in os.environ)
    assert os.environ["PGPORT"] == "55439"
    assert os.environ["PGHOSTADDR"] == "10.0.0.9"


# ------------------------------------------------------------ report hashing is memoised


def test_report_hashing_of_a_large_seed_is_memoised_but_not_when_it_changes(
    tmp_path, monkeypatch
):
    big = tmp_path / "seed_big.sql"
    big.write_text("-- " + "x" * (pf._HASH_CACHE_MIN_BYTES + 10) + "\n")
    calls = []
    real = pf.sqlio.sha256_file

    def counting(path):
        calls.append(path)
        return real(path)

    monkeypatch.setattr(pf.sqlio, "sha256_file", counting)
    pf._HASH_CACHE.clear()
    first = pf._report_sha256_file(big)
    assert pf._report_sha256_file(big) == first and len(calls) == 1
    big.write_text(big.read_text() + "-- edited\n")  # size changes: new key, re-hashed
    assert pf._report_sha256_file(big) != first and len(calls) == 2


def test_report_hashing_of_a_small_file_is_never_cached(tmp_path, monkeypatch):
    small = tmp_path / "m.sql"
    small.write_text("select 1;\n")
    pf._HASH_CACHE.clear()
    first = pf._report_sha256_file(small)
    small.write_text("select 2;\n")  # same size and possibly the same mtime
    assert pf._report_sha256_file(small) != first and not pf._HASH_CACHE


# ------------------------------------------------------------ closing the known test gaps


def test_offline_baseline_hashes_one_read_even_if_the_file_is_swapped_mid_run(
    tmp_path, monkeypatch
):
    """Validate and hash use the SAME bytes: a swap after the first read changes nothing."""
    root, mpath, document = _structured(tmp_path, pf.PRESENT)
    pre = tmp_path / "pre.json"
    good = json.dumps(document).encode()
    pre.write_bytes(good)
    real = pathlib.Path.read_bytes
    reads = []

    def swapping(self):
        data = real(self)
        if self == pre:
            reads.append(1)
            # right after the first read, an attacker swaps in a report that would pass
            # validation differently (every verdict absent)
            evil = json.loads(good)
            for e in evil["entries"]:
                e["verdict"] = pf.ABSENT
            real_write = pathlib.Path.write_bytes
            real_write(pre, json.dumps(evil).encode())
        return data

    monkeypatch.setattr(pathlib.Path, "read_bytes", swapping)
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_a") == 0
    assert len(reads) == 1  # the preflight file is read exactly once
    (row,) = json.loads(out.read_text())["applied"]
    assert row["preflight_sha256"] == hashlib.sha256(good).hexdigest()


@pytest.mark.parametrize(
    "effect_type,kind,expected",
    [("table", "f", pf.YES), ("view", "f", pf.NO)],
)
def test_a_foreign_table_counts_as_a_table_and_never_as_a_view(
    effect_type, kind, expected
):
    result, _ = pf.check_effect(KindCatalog(kind), pf.Effect(effect_type, "s", "x"))
    assert result == expected


def test_the_pg_catalog_lookup_returns_a_foreign_table_kind():
    ex = PgFake(KindCatalog("f"))
    assert pf.PgCatalog(ex).relation_kind("skillup_dev", "ft") == "f"
    # the real query must not filter foreign tables out of pg_class
    (sql,) = [q for q in ex.queries if "pg_catalog.pg_class" in q]
    assert "'f'" in sql


def test_creating_a_foreign_table_is_counted_unverified_not_modelled():
    sql = "CREATE FOREIGN TABLE skillup_dev.ft (x int) SERVER s;"
    assert pf.extract_ops(sql) == []
    assert pf.count_data_statements(sql) == 1


@pytest.mark.parametrize(
    "reset,schema,checked,unverified",
    [
        ("SET LOCAL search_path TO DEFAULT", pf._RESET_SCHEMA, False, 3),
        ("SET SESSION search_path = DEFAULT", pf._RESET_SCHEMA, False, 3),
        # not valid SQL, but any unrecognised form drops the tracked schema
        ("SET SCHEMA DEFAULT", pf._RESET_SCHEMA, False, 3),
        # quoted and FROM CURRENT forms: the earlier ``other`` must not survive
        ('SET search_path = "elsewhere"', pf._RESET_SCHEMA, False, 3),
        ("SET search_path TO 'elsewhere'", pf._RESET_SCHEMA, False, 3),
        ("SET SCHEMA 'elsewhere'", pf._RESET_SCHEMA, False, 3),
        ("SET search_path FROM CURRENT", pf._RESET_SCHEMA, False, 3),
    ],
)
def test_set_schema_and_search_path_default_forms_are_never_verified_silently(
    reset, schema, checked, unverified
):
    sql = f"SET search_path TO other; {reset}; CREATE TABLE t (x int);"
    (table,) = [o for o in pf.extract_ops(sql) if o.effect.type == "table"]
    assert (table.effect.schema, table.check) == (schema, checked)
    assert pf.count_data_statements(sql) == unverified  # the reset form itself counts


def test_a_savepoint_never_outlives_its_check_even_when_the_query_fails(tmp_path):
    root, _, manifest = setup(tmp_path)
    ex = PgFake(FakeCatalog(**FULL))
    ex.fail_queries = {"pg_catalog.pg_attribute"}  # every column check fails
    report = pf.run_preflight(manifest, root, ex)
    assert report.verdicts()["migration_a"] == pf.UNKNOWN
    assert any(s.startswith("ROLLBACK TO") for s in ex.savepoints)
    assert ex.open_savepoints == 0  # every ROLLBACK TO was followed by a RELEASE
    assert ex.max_open_savepoints == 1  # and they never piled up or nested


def test_the_pg_fake_rejects_a_release_with_no_open_savepoint():
    ex = PgFake(FakeCatalog())
    with pytest.raises(pf.ExecutorError, match="does not exist"):
        ex.execute(pf.SAVEPOINT_STATEMENTS[2])


def _rename_effects(tmp_path, sql):
    (tmp_path / "m.sql").write_text(sql)
    manifest = mf.parse_manifest(
        {"entry": [{"id": "m", "kind": "schema", "path": "m.sql"}]}
    )
    (result,) = pf.analyse_manifest(manifest, tmp_path)
    return result


@pytest.mark.parametrize(
    "create,rename,kind",
    [
        ("CREATE INDEX a ON skillup_dev.t (x);", "ALTER INDEX a RENAME TO b;", "index"),
        (
            "CREATE VIEW skillup_dev.v AS SELECT 1;",
            "ALTER VIEW skillup_dev.v RENAME TO w;",
            "view",
        ),
        (
            "CREATE MATERIALIZED VIEW skillup_dev.v AS SELECT 1;",
            "ALTER MATERIALIZED VIEW skillup_dev.v RENAME TO w;",
            "view",
        ),
    ],
)
def test_an_index_or_view_rename_destination_is_a_creator_never_checked(
    tmp_path, create, rename, kind
):
    sql = f"CREATE TABLE skillup_dev.t (x int); {create} {rename}"
    ops = pf.extract_ops(sql)
    drop = next(o for o in ops if o.action == "drop" and o.effect.type == kind)
    dest = next(o for o in ops if o.rename and o.action == "create")
    assert drop.rename and dest.effect.type == kind and dest.check is False
    # the renamed-away original and the never-checked destination are NOT verified effects
    result = _rename_effects(tmp_path, sql)
    assert [e.type for e in result.effects] == ["table", "column"]
    assert pf.count_data_statements(sql) == 1  # the rename itself is unverified


def test_an_index_or_view_rename_does_not_re_create_a_dropped_original():
    sql = "ALTER INDEX skillup_dev.a RENAME TO b; ALTER VIEW skillup_dev.v RENAME TO w;"
    assert pf.count_data_statements(sql) == 2  # each rename counts, none "re-creates"


def test_a_file_edited_after_the_analysis_keeps_the_analysed_checksum_not_the_new_one(
    tmp_path, monkeypatch
):
    """The checksum is the hash of the bytes analysed, so a later edit cannot rebind it."""
    root, _, manifest = setup(tmp_path)
    real = pf.analyse_manifest
    target = manifest.entries[0]
    path = mf.entry_files(target, root)[0]
    analysed_sha = mf.entry_checksum(target, root)

    def edit_after_analysis(*args, **kwargs):
        out = real(*args, **kwargs)
        path.write_bytes(path.read_bytes() + b"\n-- edited after the analysis\n")
        return out

    monkeypatch.setattr(pf, "analyse_manifest", edit_after_analysis)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    by_id = {e["id"]: e["checksum"] for e in report.document["entries"]}
    assert by_id[target.id] == analysed_sha
    assert by_id[target.id] != mf.entry_checksum(
        target, root
    )  # baseline will refuse it
    assert all(by_id[e.id] for e in manifest.entries[1:])


def test_an_a_b_a_edit_during_the_analysis_binds_the_checksum_to_the_analysed_bytes(
    tmp_path, monkeypatch
):
    """The file is A before and after, but the analysis read B: the checksum must be B's."""
    root, _, manifest = setup(tmp_path)
    target = manifest.entries[0]
    path = mf.entry_files(target, root)[0]
    sha_a = mf.entry_checksum(target, root)
    bytes_b = path.read_bytes() + b"\n-- B: the bytes the analysis actually saw\n"
    sha_b = hashlib.sha256(pf.sqlio.normalise_bytes(bytes_b)).hexdigest()
    real = pf.sqlio.read_capped

    def read_b(p, max_bytes):
        return bytes_b if p == path else real(p, max_bytes)

    monkeypatch.setattr(pf.sqlio, "read_capped", read_b)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    by_id = {e["id"]: e["checksum"] for e in report.document["entries"]}
    assert by_id[target.id] == sha_b != sha_a
    assert (
        mf.entry_checksum(target, root) == sha_a
    )  # the restored file no longer matches


def _write_shards(directory, lists, ran):
    for k, (cands, r) in enumerate(zip(lists, ran), start=1):
        (directory / f"shard_{k}.json").write_text(
            json.dumps({"shard": k, "total": len(lists), "candidates": cands, "ran": r})
        )


def test_the_leave_one_out_gate_accepts_shards_that_agree_and_cover_everything(
    tmp_path,
):
    from tests import migrate_loo_gate as gate

    same = ["a", "b", "c", "d", "e"]
    _write_shards(tmp_path, [same] * 4, [[0, 4], [1], [2], [3]])
    assert gate.check(tmp_path, 4) == []


@pytest.mark.parametrize(
    "lists,ran",
    [
        # one shard saw a shorter list: index 4 is skipped by every shard
        (
            [["a", "b", "c", "d", "e"]] * 3 + [["a", "b", "c", "d"]],
            [[0, 4], [1], [2], [3]],
        ),
        # lists differ in order/content but the indices still add up
        ([["a", "b"]] * 3 + [["b", "a"]], [[0], [1], [], []]),
        # all agree but a shard silently ran nothing
        ([["a", "b", "c"]] * 4, [[0], [1], [], []]),
        # nothing to exercise at all
        ([[]] * 4, [[], [], [], []]),
    ],
)
def test_the_leave_one_out_gate_fails_when_shards_disagree_or_miss_a_candidate(
    tmp_path, lists, ran
):
    from tests import migrate_loo_gate as gate

    _write_shards(tmp_path, lists, ran)
    assert gate.check(tmp_path, 4)


def test_the_leave_one_out_gate_fails_when_a_shard_report_is_missing(tmp_path):
    from tests import migrate_loo_gate as gate

    same = ["a", "b", "c"]
    _write_shards(tmp_path, [same] * 3, [[0], [1], [2]])
    assert gate.check(tmp_path, 4)


# ------------------------------------------------------------ review of 771f26aa


def _group_root(tmp_path):
    root = make_root(tmp_path, {"a.sql": "CREATE TABLE skillup_dev.a (x int);\n"})
    (root / "parts").mkdir()
    part = root / "parts" / "part-001.sql"
    part.write_text("-- " + "x" * (pf._HASH_CACHE_MIN_BYTES + 10) + "\n")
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
    catalog = FakeCatalog(relations={"skillup_dev.a"}, counts={"skillup_dev.a": 5})
    return root, part, manifest, catalog


def test_a_large_part_edited_with_the_same_size_and_mtime_loses_its_checksum(
    tmp_path, monkeypatch
):
    """The freshness re-check must bypass the memo, or both passes hit the same cache."""
    import os

    root, part, manifest, catalog = _group_root(tmp_path)
    pf._HASH_CACHE.clear()
    real = pf.analyse_manifest

    def edit_keeping_size_and_mtime(*args, **kwargs):
        out = real(*args, **kwargs)
        st = part.stat()
        body = part.read_bytes()
        part.write_bytes(body[:3] + b"y" + body[4:])  # same size
        os.utime(part, ns=(st.st_atime_ns, st.st_mtime_ns))  # same mtime
        return out

    monkeypatch.setattr(pf, "analyse_manifest", edit_keeping_size_and_mtime)
    report = pf.build_report(manifest, root, catalog)
    by_id = {e["id"]: e for e in report.document["entries"]}
    assert by_id["group"]["checksum"] is None
    assert by_id["single"]["verdict"] != pf.PRESENT
    pf._HASH_CACHE.clear()


def test_an_input_unreadable_only_during_the_analysis_makes_no_entry_present(
    tmp_path, monkeypatch
):
    """A competing creator the analysis could not read changes other entries' verdicts."""
    root, _, manifest = setup(tmp_path)
    flaky = mf.entry_files(manifest.entries[1], root)[0]
    real = pf.sqlio.read_capped

    def unreadable_once(p, max_bytes):
        if p == flaky:
            raise OSError("transient")
        return real(p, max_bytes)

    monkeypatch.setattr(pf.sqlio, "read_capped", unreadable_once)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    verdicts = {
        e["id"]: (e["verdict"], e["reason"]) for e in report.document["entries"]
    }
    assert not [i for i, (v, _) in verdicts.items() if v == pf.PRESENT], verdicts
    assert "inconsistent read" in verdicts[manifest.entries[0].id][1]


def test_a_consistent_run_still_reports_present(tmp_path):
    root, _, manifest = setup(tmp_path)
    report = pf.build_report(manifest, root, FakeCatalog(**FULL))
    assert pf.PRESENT in {e["verdict"] for e in report.document["entries"]}


def test_offline_baseline_accepts_utf16_free_form_evidence(tmp_path, capsys):
    root, mpath, _ = setup(tmp_path)
    pre = tmp_path / "evidence.json"
    pre.write_bytes(json.dumps({"note": "checked by hand"}).encode("utf-16"))
    out = tmp_path / "out.json"
    argv = ["baseline", "--preflight", str(pre), "--operator", "ana", "--out", str(out)]
    assert run(mpath, root, None, *argv, "--entries", "migration_a") == 0, (
        capsys.readouterr().err
    )
    assert out.exists()


# ------------------------------------------------------------ review of d8e1b844

_A_SQL = b"CREATE TABLE skillup_dev.a (x int);\n"
_A_CAT = dict(relations={"skillup_dev.a"}, columns={"skillup_dev.a.x"})


def _truncated_gz(sql: bytes) -> bytes:
    return gzip.compress(sql * 2000)[
        :-200
    ]  # header and data intact, end missing -> EOFError


def _two_entry_manifest(b_path):
    return mf.parse_manifest(
        {
            "entry": [
                {"id": "a", "kind": "schema", "path": "a.sql"},
                {"id": "b", "kind": "schema", "path": b_path, "requires": ["a"]},
            ]
        }
    )


def test_an_input_unreadable_throughout_still_makes_no_entry_present(tmp_path):
    """Truncated in both checksum passes, so it never looks unstable: it is still unsafe."""
    (tmp_path / "a.sql").write_bytes(_A_SQL)
    # b would be a competing creator of skillup_dev.a (making a's evidence weak) if readable
    (tmp_path / "b.sql.gz").write_bytes(_truncated_gz(_A_SQL))
    manifest = _two_entry_manifest("b.sql.gz")
    report = pf.build_report(manifest, tmp_path, FakeCatalog(**_A_CAT))
    got = {e["id"]: e for e in report.document["entries"]}
    assert got["b"]["checksum"] is None
    assert got["a"]["verdict"] == pf.UNKNOWN, got["a"]
    assert "unreadable input b" in got["a"]["reason"]


def test_a_readable_report_without_competitors_is_still_present(tmp_path):
    (tmp_path / "a.sql").write_bytes(_A_SQL)
    (tmp_path / "b.sql").write_bytes(b"CREATE TABLE skillup_dev.other (y int);\n")
    manifest = _two_entry_manifest("b.sql")
    report = pf.build_report(manifest, tmp_path, FakeCatalog(**_A_CAT))
    assert report.verdicts()["a"] == pf.PRESENT


def test_an_a_b_a_edit_of_another_entry_during_the_analysis_makes_no_entry_present(
    tmp_path, monkeypatch
):
    """Before and after agree (A), but the analysis read B: the snapshot is inconsistent."""
    (tmp_path / "a.sql").write_bytes(_A_SQL)
    (tmp_path / "b.sql").write_bytes(_A_SQL)  # A: competes with entry a
    manifest = _two_entry_manifest("b.sql")
    b_path = tmp_path / "b.sql"
    real = pf.sqlio.read_capped

    def read_b_without_the_competitor(p, max_bytes):
        if p == b_path:
            return b"SELECT 1;\n"  # B: no creator of skillup_dev.a, so a looks strong
        return real(p, max_bytes)

    monkeypatch.setattr(pf.sqlio, "read_capped", read_b_without_the_competitor)
    report = pf.build_report(manifest, tmp_path, FakeCatalog(**_A_CAT))
    got = {e["id"]: e for e in report.document["entries"]}
    assert got["a"]["verdict"] == pf.UNKNOWN, got["a"]
    assert "inconsistent read of b" in got["a"]["reason"]


def test_a_corrupt_copy_in_a_sql_and_gz_pair_is_an_unreadable_entry_not_a_crash(
    tmp_path,
):
    """resolve_source hashes both copies; a corrupt .gz raises there, before the read."""
    (tmp_path / "a.sql").write_bytes(_A_SQL)
    (tmp_path / "b.sql").write_bytes(b"CREATE TABLE skillup_dev.other (y int);\n")
    (tmp_path / "b.sql.gz").write_bytes(
        _truncated_gz(b"CREATE TABLE skillup_dev.other (y int);\n")
    )
    manifest = _two_entry_manifest("b.sql")
    analyses = {r.id: r for r in pf.analyse_manifest(manifest, tmp_path)}
    assert analyses["b"].unparsed and analyses["b"].note == pf.UNREADABLE_NOTE
    report = pf.build_report(manifest, tmp_path, FakeCatalog(**_A_CAT))
    got = {e["id"]: e for e in report.document["entries"]}
    assert got["b"]["checksum"] is None
    assert got["a"]["verdict"] == pf.UNKNOWN


@pytest.mark.parametrize(
    "reset",
    [
        "RESET ALL",
        "RESET search_path",
        "SET search_path TO DEFAULT",
        "SET LOCAL search_path TO DEFAULT",
        "SET SESSION search_path = DEFAULT",
    ],
)
def test_an_unqualified_object_after_a_search_path_reset_is_never_checked(reset):
    """The server default is not visible to the file: the caller's schema is only a guess."""
    sql = (
        f"SET search_path TO other; {reset}; CREATE TABLE t (x int); "
        "CREATE TABLE skillup_dev.q (y int);"
    )
    ops = pf.extract_ops(sql)
    t = [o for o in ops if o.effect.type == "table" and o.effect.name == "t"]
    q = [o for o in ops if o.effect.type == "table" and o.effect.name == "q"]
    # t keeps the unknown-schema sentinel (it competes in every schema)...
    assert [(o.effect.schema, o.check) for o in t] == [(pf._RESET_SCHEMA, False)]
    # ...but is never a checked effect; the qualified table still is
    assert [o.check for o in q] == [True]
    assert pf.count_data_statements(sql) >= 3  # the reset, the table, its column


def test_a_recognised_search_path_after_a_reset_establishes_the_schema_again():
    sql = "RESET search_path; SET search_path TO skillup_dev; CREATE TABLE t (x int);"
    (t,) = [o for o in pf.extract_ops(sql) if o.effect.type == "table"]
    assert (t.effect.schema, t.check) == ("skillup_dev", True)


# ------------------------------------------------------------ review of d9638b75


def _report(tmp_path, a_sql, b_sql, catalog, b_name="b.sql"):
    (tmp_path / "a.sql").write_bytes(a_sql)
    (tmp_path / b_name).write_bytes(b_sql)
    manifest = _two_entry_manifest(b_name)
    report = pf.build_report(manifest, tmp_path, catalog)
    return {e["id"]: e for e in report.document["entries"]}


def test_an_unqualified_creator_after_a_reset_competes_in_every_schema(tmp_path):
    """CodeRabbit's case: the server default may be public, so b may create public.t."""
    got = _report(
        tmp_path,
        b"CREATE TABLE public.t (x int);\n",
        b"SET search_path TO public; RESET ALL; CREATE TABLE IF NOT EXISTS t (x int);\n",
        FakeCatalog(relations={"public.t"}, columns={"public.t.x"}),
    )
    assert got["a"]["verdict"] != pf.PRESENT, got["a"]
    strengths = {d.get("strength") for d in got["a"]["details"]}
    assert strengths == {"weak"}, got["a"]["details"]


def test_an_unqualified_drop_after_a_reset_never_supersedes_another_entry(tmp_path):
    """CodeRabbit's case: the guessed-schema DROP must not retire a's checks of lost."""
    got = _report(
        tmp_path,
        b"CREATE TABLE skillup_dev.keep (x int);\nCREATE TABLE skillup_dev.lost (y int);\n",
        b"SET search_path TO public; RESET ALL; DROP TABLE IF EXISTS lost;\n",
        FakeCatalog(relations={"skillup_dev.keep"}, columns={"skillup_dev.keep.x"}),
    )
    assert got["a"]["effects_superseded"] == 0, got["a"]
    assert got["a"]["verdict"] != pf.PRESENT, got["a"]


def test_a_qualified_drop_in_another_entry_still_supersedes():
    """Control: only the unknown-schema form stopped superseding."""
    ops = pf.extract_ops("DROP TABLE skillup_dev.lost;")
    assert [o.effect.schema for o in ops] == ["skillup_dev"]


def test_a_rename_column_source_is_clipped_like_the_create_so_it_supersedes(tmp_path):
    long = "c" * 70  # the server keeps the first 63 bytes
    (tmp_path / "a.sql").write_bytes(
        f"CREATE TABLE skillup_dev.t ({long} int);\n".encode()
    )
    (tmp_path / "b.sql").write_bytes(
        f"ALTER TABLE skillup_dev.t RENAME COLUMN {long} TO x;\n".encode()
    )
    analyses = {
        r.id: r for r in pf.analyse_manifest(_two_entry_manifest("b.sql"), tmp_path)
    }
    assert analyses["a"].superseded == 1  # the column, renamed away by b
    assert [e.type for e in analyses["a"].effects] == ["table"]


def test_a_file_edited_during_the_catalog_checks_makes_no_entry_present(tmp_path):
    """The freshness pass runs after the catalog queries, so this edit is caught."""
    b_path = tmp_path / "b.sql"

    class EditingCatalog(FakeCatalog):
        def relation_kind(self, schema, name):
            b_path.write_bytes(_A_SQL)  # b now competes with a
            return super().relation_kind(schema, name)

    got = _report(tmp_path, _A_SQL, b"SELECT 1;\n", EditingCatalog(**_A_CAT))
    assert got["a"]["verdict"] == pf.UNKNOWN, got["a"]
    assert "inconsistent read of b" in got["a"]["reason"]


def test_an_unpinned_pair_of_differing_copies_makes_no_entry_present(tmp_path):
    """The .gz copy may be the one that runs, and it creates a competitor of a."""
    (tmp_path / "b.sql.gz").write_bytes(gzip.compress(_A_SQL))
    got = _report(tmp_path, _A_SQL, b"SELECT 1;\n", FakeCatalog(**_A_CAT))
    assert got["b"]["checksum"] is None
    assert got["a"]["verdict"] == pf.UNKNOWN, got["a"]
    assert "unreadable input b" in got["a"]["reason"]


def test_a_pinned_pair_is_analysed_from_the_pinned_copy(tmp_path):
    (tmp_path / "a.sql").write_bytes(_A_SQL)
    (tmp_path / "b.sql").write_bytes(b"SELECT 1;\n")
    (tmp_path / "b.sql.gz").write_bytes(gzip.compress(_A_SQL))
    manifest = mf.parse_manifest(
        {
            "entry": [
                {"id": "a", "kind": "schema", "path": "a.sql"},
                {
                    "id": "b",
                    "kind": "schema",
                    "path": "b.sql",
                    "requires": ["a"],
                    "authoritative": "sql",
                    "authoritative_reason": "test: the .sql copy is the one that ran",
                },
            ]
        }
    )
    report = pf.build_report(manifest, tmp_path, FakeCatalog(**_A_CAT))
    assert report.verdicts()["a"] == pf.PRESENT


# ------------------------------------------------------------ review of f65f17e5


def test_an_unnamed_constraint_after_a_reset_weakens_named_ones_in_every_schema(
    tmp_path,
):
    """CodeRabbit's case: b's unnamed CHECK may be the one found under a's name."""
    (tmp_path / "a.sql").write_bytes(
        b"ALTER TABLE public.t ADD CONSTRAINT t_x_check CHECK (x > 10);\n"
    )
    (tmp_path / "b.sql").write_bytes(
        b"SET search_path TO public; RESET ALL; ALTER TABLE t ADD CHECK (x > 0);\n"
    )
    analyses = {
        r.id: r for r in pf.analyse_manifest(_two_entry_manifest("b.sql"), tmp_path)
    }
    constraints = [e for e in analyses["a"].effects if e.type == "constraint"]
    assert [(e.name, e.strength) for e in constraints] == [("t_x_check", "weak")]
