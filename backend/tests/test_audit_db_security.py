"""Tests for backend/scripts/audit_db_security.py and the access-rules migration it prints."""
from __future__ import annotations

import functools
import importlib.util
import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "backend" / "scripts" / "audit_db_security.py"
MIGRATION = ROOT / "backend" / "migration_security_hardening_2026-11-21.sql"

_spec = importlib.util.spec_from_file_location("audit_db_security", SCRIPT)
audit = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = audit  # dataclasses resolve annotations through sys.modules
_spec.loader.exec_module(audit)  # type: ignore[union-attr]


@functools.lru_cache(maxsize=None)
def repo_result(exclude: tuple = ()):
    """One parse of the real repository per distinct exclude set (about 10 s each)."""
    return audit.analyze(exclude=exclude).result()


def run(tmp_path, files: dict[str, str], base: dict[str, str] | None = None):
    """Write fixture SQL (backend/migration_*.sql applied in name order) and analyse it."""
    (tmp_path / "backend").mkdir(exist_ok=True)
    for name, sql in (base or {}).items():
        (tmp_path / name).write_text(sql, encoding="utf-8")
    for name, sql in files.items():
        (tmp_path / "backend" / name).write_text(sql, encoding="utf-8")
    return audit.analyze(tmp_path).result()


T = "CREATE TABLE skillup_dev.{n} (id uuid PRIMARY KEY);\n"
RLS = "ALTER TABLE skillup_dev.{n} ENABLE ROW LEVEL SECURITY;\n"
REV = "REVOKE ALL ON TABLE skillup_dev.{n} FROM anon, authenticated;\n"


# ------------------------------------------------------------------ tables
def test_table_with_no_rules_is_reported(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes")})
    assert r["tables_rls_off"] == ["notes"]
    assert r["relations_without_revoke"] == ["notes"]


def test_rls_and_revoke_in_the_same_file_clear_it(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + RLS.format(n="notes") + REV.format(n="notes")})
    assert r["tables_rls_off"] == [] and r["relations_without_revoke"] == []


def test_rls_and_revoke_in_a_later_file_clear_it(tmp_path):
    r = run(tmp_path, {
        "migration_a.sql": T.format(n="notes"),
        "migration_b.sql": RLS.format(n="notes") + REV.format(n="notes"),
    })
    assert r["tables_rls_off"] == [] and r["relations_without_revoke"] == []


def test_statements_before_the_table_exists_do_not_count(tmp_path):
    r = run(tmp_path, {
        "migration_a.sql": RLS.format(n="notes") + REV.format(n="notes"),
        "migration_b.sql": T.format(n="notes"),
    })
    assert r["tables_rls_off"] == ["notes"]
    assert r["relations_without_revoke"] == ["notes"]


def test_a_later_grant_replaces_the_revoke(tmp_path):
    r = run(tmp_path, {
        "migration_a.sql": T.format(n="notes") + RLS.format(n="notes") + REV.format(n="notes"),
        "migration_b.sql": "GRANT SELECT ON TABLE skillup_dev.notes TO anon;\n",
    })
    assert r["relations_without_revoke"] == ["notes"]


def test_revoke_must_name_both_client_roles(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + RLS.format(n="notes")
                       + "REVOKE ALL ON TABLE skillup_dev.notes FROM anon;\n"})
    assert r["relations_without_revoke"] == ["notes"]


def test_schema_wide_revoke_covers_only_tables_that_already_exist(tmp_path):
    r = run(tmp_path, {"migration_a.sql": (
        T.format(n="old") + RLS.format(n="old")
        + "REVOKE ALL ON ALL TABLES IN SCHEMA skillup_dev FROM anon, authenticated;\n"
        + T.format(n="new") + RLS.format(n="new"))})
    assert r["relations_without_revoke"] == ["new"]


def test_drop_and_recreate_resets_the_rules(tmp_path):
    r = run(tmp_path, {
        "migration_a.sql": T.format(n="notes") + RLS.format(n="notes") + REV.format(n="notes"),
        "migration_b.sql": "DROP TABLE IF EXISTS skillup_dev.notes CASCADE;\n" + T.format(n="notes"),
    })
    assert r["tables_rls_off"] == ["notes"]
    assert r["relations_without_revoke"] == ["notes"]


def test_views_need_a_revoke_but_not_rls(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="t") + RLS.format(n="t") + REV.format(n="t")
                       + "CREATE OR REPLACE VIEW skillup_dev.v_t AS SELECT * FROM skillup_dev.t;\n"})
    assert r["tables_rls_off"] == []
    assert r["relations_without_revoke"] == ["v_t"]
    assert r["views"] == 1 and r["tables"] == 1


def test_recreated_view_needs_a_new_revoke(tmp_path):
    r = run(tmp_path, {"migration_a.sql": (
        "CREATE VIEW skillup_dev.v_t AS SELECT 1;\n" + REV.format(n="v_t")
        + "DROP VIEW skillup_dev.v_t;\nCREATE VIEW skillup_dev.v_t AS SELECT 2;\n")})
    assert r["relations_without_revoke"] == ["v_t"]


def test_comments_strings_and_dollar_bodies_are_not_statements(tmp_path):
    sql = (
        T.format(n="notes")
        + "-- ALTER TABLE skillup_dev.notes ENABLE ROW LEVEL SECURITY;\n"
        + "/* REVOKE ALL ON TABLE skillup_dev.notes FROM anon, authenticated; */\n"
        + "COMMENT ON TABLE skillup_dev.notes IS 'ALTER TABLE skillup_dev.notes ENABLE ROW LEVEL SECURITY; REVOKE ALL ON TABLE skillup_dev.notes FROM anon, authenticated';\n"
        + "CREATE FUNCTION skillup_dev.f() RETURNS void LANGUAGE sql AS $$ SELECT 1; REVOKE ALL ON TABLE skillup_dev.notes FROM anon, authenticated; $$;\n"
    )
    r = run(tmp_path, {"migration_a.sql": sql})
    assert r["tables_rls_off"] == ["notes"]
    assert r["relations_without_revoke"] == ["notes"]


def test_quoted_and_unqualified_names_resolve_to_the_schema(tmp_path):
    r = run(tmp_path, {"migration_a.sql": 'CREATE TABLE IF NOT EXISTS "skillup_dev"."Notes" (id int);\n'
                       'CREATE TABLE users2 (id int);\nALTER TABLE users2 ENABLE ROW LEVEL SECURITY;\n'})
    assert r["tables_rls_off"] == ["notes"]


def test_tables_in_other_schemas_are_ignored(tmp_path):
    r = run(tmp_path, {"migration_a.sql": "CREATE TABLE storage.objects2 (id int);\n"})
    assert r["tables"] == 0 and r["tables_rls_off"] == []


def test_base_schema_files_are_read_first(tmp_path):
    r = run(tmp_path, {"migration_a.sql": RLS.format(n="notes") + REV.format(n="notes")},
            base={"supabase-schema.sql": T.format(n="notes")})
    assert r["tables_rls_off"] == []


# ------------------------------------------------------------------ tables that keep their grants
POLICY = "CREATE POLICY own ON skillup_dev.{n} FOR ALL USING (auth.uid() = id);\n"


def test_public_key_and_policy_tables_keep_their_grants(tmp_path):
    r = run(tmp_path, {"migration_a.sql": (
        T.format(n="users") + RLS.format(n="users")
        + T.format(n="portfolio_items") + RLS.format(n="portfolio_items") + POLICY.format(n="portfolio_items")
        + T.format(n="plain"))})
    assert set(r["keeps_grants"]) == {"users", "portfolio_items"}
    assert r["server_only_tables"] == r["tables_rls_off"] == ["plain"]


def test_a_dropped_policy_no_longer_counts(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + POLICY.format(n="notes"),
                       "migration_b.sql": "DROP POLICY IF EXISTS own ON skillup_dev.notes;\n"})
    assert r["keeps_grants"] == {} and r["server_only_tables"] == ["notes"]


def test_table_with_policies_gets_only_the_rls_setting(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + POLICY.format(n="notes")})
    assert r["tables_with_policies_rls_off"] == ["notes"]
    assert r["relations_without_revoke"] == [] and audit.remaining(r)
    sql = audit.emit_sql(r)
    assert "'notes'" in sql.partition("-- Part 5.")[2] and "'notes'" not in sql.partition("-- Part 5.")[0]


def test_public_key_list_matches_the_backend():
    """Every table read with the public-key client is listed, and nothing else is."""
    used = set()
    for path in (ROOT / "backend").rglob("*.py"):
        if any(part in {".venv", "tests", "node_modules"} for part in path.parts):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r'db\.get_client\(\)\s*\.table\(\s*"(\w+)"\s*\)\s*\.select\((.*?)\)\s*\.', text, re.S):
            used |= {m.group(1), *re.findall(r"(\w+)\(", m.group(2))}
    assert used == set(audit.PUBLIC_KEY_READS)


# ------------------------------------------------------------------ functions
DEFINER = ("CREATE OR REPLACE FUNCTION skillup_dev.{n}(p uuid, amt integer) RETURNS integer "
           "LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1; $$;\n")
INVOKER = "CREATE FUNCTION skillup_dev.{n}() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n"


def names(r):
    return [f["name"] for f in r["definer_functions_without_revoke"]]


def test_definer_function_is_reported_until_public_is_revoked(tmp_path):
    assert names(run(tmp_path, {"migration_a.sql": DEFINER.format(n="bump")})) == ["bump"]


def test_definer_function_with_a_public_revoke_is_not_reported(tmp_path):
    sql = DEFINER.format(n="bump") + "REVOKE ALL ON FUNCTION skillup_dev.bump(uuid, integer) FROM PUBLIC;\n"
    assert names(run(tmp_path, {"migration_a.sql": sql})) == []


def test_definer_function_revoke_must_name_public(tmp_path):
    sql = DEFINER.format(n="bump") + "REVOKE ALL ON FUNCTION skillup_dev.bump(uuid, integer) FROM anon, authenticated;\n"
    assert names(run(tmp_path, {"migration_a.sql": sql})) == ["bump"]


def test_definer_function_with_a_later_client_grant_is_reported(tmp_path):
    sql = (DEFINER.format(n="bump") + "REVOKE ALL ON FUNCTION skillup_dev.bump(uuid, integer) FROM PUBLIC;\n"
           "GRANT EXECUTE ON FUNCTION skillup_dev.bump(uuid, integer) TO anon;\n")
    assert names(run(tmp_path, {"migration_a.sql": sql})) == ["bump"]


def test_invoker_functions_are_not_reported(tmp_path):
    r = run(tmp_path, {"migration_a.sql": INVOKER.format(n="plain")})
    assert names(r) == [] and r["functions_security_definer"] == 0


def test_dropped_function_is_not_reported(tmp_path):
    sql = DEFINER.format(n="bump") + "DROP FUNCTION IF EXISTS skillup_dev.bump(uuid, integer);\n"
    assert names(run(tmp_path, {"migration_a.sql": sql})) == []


def test_policy_helper_functions_are_left_out_of_the_migration(tmp_path):
    sql = (T.format(n="t") + DEFINER.format(n="is_member")
           + "CREATE POLICY p ON skillup_dev.t USING (skillup_dev.is_member(id, 1) > 0);\n")
    f = run(tmp_path, {"migration_a.sql": sql})["definer_functions_without_revoke"][0]
    assert f["name"] == "is_member" and f["used_in_policy"] is True
    assert "is_member" not in audit.emit_sql(run(tmp_path, {"migration_a.sql": sql}))


def test_arg_type_parsing_ignores_names_defaults_and_aliases():
    assert audit.arg_types("p_user uuid, amt int DEFAULT 5, label text") == ("uuid", "integer", "text")
    assert audit.arg_types("uuid, integer") == ("uuid", "integer")
    assert audit.arg_types("ts timestamptz, x double precision") == ("timestamp with time zone", "double precision")
    assert audit.arg_types("") == ()


# ------------------------------------------------------------------ dynamic SQL
def test_literal_array_loop_is_recognised_as_proof(tmp_path):
    do = ("DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['notes'] LOOP "
          "EXECUTE format('ALTER TABLE skillup_dev.%I ENABLE ROW LEVEL SECURITY', t); "
          "EXECUTE format('REVOKE ALL ON TABLE skillup_dev.%I FROM anon, authenticated', t); END LOOP; END $$;\n")
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + do})
    assert r["tables_rls_off"] == [] and r["relations_without_revoke"] == []
    assert r["tables_rls_unverified_dynamic_sql"] == []


def test_function_revoke_loop_is_recognised_as_proof(tmp_path):
    do = ("DO $$ DECLARE r record; BEGIN FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p "
          "WHERE p.proname = ANY (ARRAY['bump']) LOOP "
          "EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig); END LOOP; END $$;\n")
    assert names(run(tmp_path, {"migration_a.sql": DEFINER.format(n="bump") + do})) == []


def test_loop_over_a_table_that_does_not_exist_yet_proves_nothing(tmp_path):
    do = ("DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['notes'] LOOP "
          "EXECUTE format('ALTER TABLE skillup_dev.%I ENABLE ROW LEVEL SECURITY', t); END LOOP; END $$;\n")
    r = run(tmp_path, {"migration_a.sql": do, "migration_b.sql": T.format(n="notes")})
    assert r["tables_rls_off"] == ["notes"]


def test_other_do_blocks_leave_tables_unverified(tmp_path):
    do = "DO $$ BEGIN PERFORM some_helper('notes'); EXECUTE 'ALTER TABLE skillup_dev.notes ENABLE ROW LEVEL SECURITY'; END $$;\n"
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + do})
    assert r["tables_rls_off"] == []
    assert r["tables_rls_unverified_dynamic_sql"] == ["notes"]


# ------------------------------------------------------------------ inputs
def test_undo_and_superseded_scripts_are_never_replayed(tmp_path):
    r = run(tmp_path, {
        "migration_a.sql": T.format(n="notes") + RLS.format(n="notes") + REV.format(n="notes") + DEFINER.format(n="bump")
        + "REVOKE ALL ON FUNCTION skillup_dev.bump(uuid, integer) FROM PUBLIC;\n",
        "migration_v2_down.sql": "DROP TABLE skillup_dev.notes;\nDROP FUNCTION skillup_dev.bump(uuid, integer);\n",
        "migration_career_intelligence.sql": "CREATE TABLE skillup_dev.ghost (id int);\n",
        "migration_zz_down.sql": "DROP TABLE skillup_dev.notes;\n",
    })
    assert r["tables"] == 1 and r["tables_rls_off"] == [] and names(r) == []


def test_access_rules_migrations_are_replayed_last(tmp_path):
    r = run(tmp_path, {
        "migration_security_hardening_2099.sql": (
            "DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['notes'] LOOP "
            "EXECUTE format('ALTER TABLE skillup_dev.%I ENABLE ROW LEVEL SECURITY', t); "
            "EXECUTE format('REVOKE ALL ON TABLE skillup_dev.%I FROM anon, authenticated', t); END LOOP; END $$;\n"),
        "migration_zzz_late_table.sql": T.format(n="notes"),
    })
    assert r["tables_rls_off"] == []


def test_runbook_order_is_followed_for_files_applied_by_hand(tmp_path):
    (tmp_path / "backend").mkdir(parents=True)
    (tmp_path / "backend" / "MIGRATION_RUNBOOK.md").write_text(
        "### New, empty database: complete order\n\n```text\n# Basics\nbackend/migration_b.sql\n"
        "backend/migration_a.sql  # after b\n```\n", encoding="utf-8")
    r = run(tmp_path, {"migration_a.sql": RLS.format(n="notes") + REV.format(n="notes"),
                       "migration_b.sql": T.format(n="notes")})
    assert r["tables_rls_off"] == [] and r["relations_without_revoke"] == []


def test_manifest_order_is_followed(tmp_path):
    (tmp_path / "backend" / "migrate").mkdir(parents=True)
    (tmp_path / "backend" / "migrate" / "manifest.toml").write_text(
        '[[entry]]\nid = "b"\nkind = "schema"\npath = "migration_b.sql"\n\n[[entry]]\nid = "a"\nkind = "schema"\npath = "migration_a.sql"\n',
        encoding="utf-8")
    # b creates the table, a enables RLS: only manifest order (b then a) yields a clean result.
    r = run(tmp_path, {"migration_a.sql": RLS.format(n="notes") + REV.format(n="notes"),
                       "migration_b.sql": T.format(n="notes")})
    assert r["tables_rls_off"] == []


# ------------------------------------------------------------------ emitted SQL
def test_emit_sql_lists_names_and_types_empty_arrays(tmp_path):
    r = run(tmp_path, {"migration_a.sql": T.format(n="notes") + DEFINER.format(n="bump")})
    sql = audit.emit_sql(r)
    assert "'notes'" in sql and "'bump'" in sql
    assert "ENABLE ROW LEVEL SECURITY" in sql and "GRANT EXECUTE ON FUNCTION %s TO service_role" in sql
    clean = audit.emit_sql(run(tmp_path, {"migration_a.sql": ""}))
    assert "ARRAY[]::text[]" in clean and not re.search(r"ARRAY\[\s*\](?!::)", clean)


def test_cli_exit_code_and_json(tmp_path, capsys):
    run(tmp_path, {"migration_a.sql": T.format(n="notes")})
    assert audit.main(["--root", str(tmp_path), "--json", "--strict"]) == 1
    assert json.loads(capsys.readouterr().out)["tables_rls_off"] == ["notes"]
    (tmp_path / "backend" / "migration_a.sql").write_text(T.format(n="notes") + RLS.format(n="notes") + REV.format(n="notes"))
    assert audit.main(["--root", str(tmp_path), "--strict"]) == 0


# ------------------------------------------------------------------ the repository itself
def test_access_rules_migration_is_proposed_guarded_and_transactional():
    sql = MIGRATION.read_text(encoding="utf-8")
    assert "PROPOSED, NOT APPLIED" in sql.splitlines()[2]
    body = sql[sql.index("BEGIN;"):]
    assert body.startswith("BEGIN;") and body.rstrip().endswith("COMMIT;")
    assert "to_regclass(" in body and "pg_proc" in body       # guarded for absent objects
    assert not re.search(r"\b(DROP|DELETE|TRUNCATE)\b", re.sub(r"--.*", "", body), re.I)  # access only, no data


def test_committed_migration_is_what_the_script_prints_for_its_objects():
    """The committed body has the printed shape, and names only objects the files create."""
    names_in = [set(re.findall(r"^        '(\w+)'", part, re.M))
                for part in MIGRATION.read_text(encoding="utf-8").split("-- Part ")[1:]]
    r = repo_result((MIGRATION.name,))
    assert names_in[0] <= {f["name"] for f in r["definer_functions_without_revoke"]}
    assert names_in[1] <= set(r["definer_functions_with_revoke"])
    assert names_in[2] <= set(r["server_only_tables"]) | set(audit.OPTIONAL_TABLES)
    assert names_in[3] <= set(r["server_only_views"])
    assert names_in[4] <= set(r["tables_with_policies_rls_off"])
    committed = {
        **r, "definer_functions_without_revoke": [
            f for f in r["definer_functions_without_revoke"] if f["name"] in names_in[0]],
        "definer_functions_with_revoke": sorted(names_in[1]), "server_only_tables": sorted(names_in[2]),
        "server_only_views": sorted(names_in[3]), "tables_with_policies_rls_off": sorted(names_in[4]),
    }
    assert audit.emit_sql(committed) in MIGRATION.read_text(encoding="utf-8")


def test_every_object_has_its_access_rules_after_the_migration():
    """A new table, view or SECURITY DEFINER function either sets its own rules in the file that
    creates it, or is added to the prepared migration."""
    assert not audit.remaining(repo_result()), audit.render_table(repo_result())


def test_the_runner_never_runs_the_migration_and_it_is_last():
    import tomllib
    entries = tomllib.loads((ROOT / "backend" / "migrate" / "manifest.toml").read_text(encoding="utf-8"))["entry"]
    assert entries[-1]["path"] == MIGRATION.name and entries[-1]["manual_only"] is True
