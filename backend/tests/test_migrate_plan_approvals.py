"""The confirmed plan-sha covers the approvals given and the exact list that runs.

Everything goes through the CLI, as an operator uses it: a dry run prints the code and an
apply must present it. Synthetic files and a sqlite-backed fake only; no database."""

import json

import pytest

from migrate import cli
from tests.migrate_env import clean_ci_env  # noqa: F401  (autouse: no CI variables)
from tests.test_migrate_apply import FakeExecutor, ids, make_root, seeded
from tests.test_migrate_engine_review import sqlite_bootstrap  # noqa: F401

MANIFEST = """
[[entry]]
id = "migration_a"
kind = "schema"
path = "migration_a.sql"
[[entry]]
id = "seed_d1"
kind = "destructive"
approval = "owner"
path = "seed_d1.sql"
[[entry]]
id = "migration_b"
kind = "schema"
path = "migration_b.sql"
[[entry]]
id = "seed_d2"
kind = "destructive"
approval = "owner"
path = "seed_d2.sql"
[[entry]]
id = "migration_c"
kind = "schema"
path = "migration_c.sql"
"""
ALL = ["migration_a", "seed_d1", "migration_b", "seed_d2", "migration_c"]


@pytest.fixture
def tool(tmp_path, capsys):
    make_root(
        tmp_path,
        {
            f"{id_}.sql": f"CREATE TABLE skillup_dev.t_{id_} (x INTEGER);\n"
            for id_ in ALL
        },
    )
    manifest = tmp_path / "manifest.toml"
    manifest.write_text(MANIFEST)

    def run(ex, *argv, approve=(), ref="owner, ticket 1"):
        """Returns (exit code, stdout, stderr, plan-sha or None)."""
        args = ["--manifest", str(manifest), "--root", str(tmp_path), "apply", *argv]
        args.append("--allow-unknown-ledger-ids")  # the row seeded() adds
        if approve:
            args += ["--approve", *approve, "--approval-ref", ref]
        code = cli.main(args, connect=lambda: ex)
        out, err = capsys.readouterr()
        shas = [
            line.removeprefix("plan-sha: ")
            for line in out.splitlines()
            if line.startswith("plan-sha: ")
        ]
        return code, out, err, shas[0] if shas else None

    return run


def confirmed(tool, ex, sha, **kwargs):
    return tool(ex, "--apply", "--plan-sha", sha, **kwargs)


def assert_refused_untouched(result, ex):
    code, out, err, sha = result
    assert code == 1 and "plan-sha mismatch: nothing was run" in err
    assert "Do a new dry run with exactly the approvals you want" in err
    assert sha is None  # the only way to a usable code is a dry run
    assert ex.executed == [] and ex.script_calls == 0 and ids(ex) == ["old"]
    assert not any(ex.has_table(f"t_{id_}") for id_ in ALL)
    assert ex.locks == [] and not ex.in_tx


def test_same_approvals_run_exactly_the_list_the_dry_run_showed(tool):
    _, out, _, sha = tool(seeded(FakeExecutor()), approve=["seed_d1", "seed_d2"])
    listed = [line.split()[1] for line in out.splitlines() if "would_run" in line]
    ex = seeded(FakeExecutor())
    code, out, _, _ = confirmed(tool, ex, sha, approve=["seed_d1", "seed_d2"])
    ran = [line.split()[1] for line in out.splitlines() if line.startswith("applied ")]
    assert code == 0 and ran == listed == ALL


def test_reordered_or_repeated_approvals_mean_the_same(tool):
    _, _, _, sha = tool(seeded(FakeExecutor()), approve=["seed_d1", "seed_d2"])
    ex = seeded(FakeExecutor())
    code, *_ = confirmed(tool, ex, sha, approve=["seed_d2", "seed_d1", "seed_d2"])
    assert code == 0 and set(ids(ex)) == {"old", *ALL}


@pytest.mark.parametrize(
    ("reviewed", "given"),
    [
        ([], ["seed_d1"]),  # added: would run entries no dry run listed
        (["seed_d1"], ["seed_d1", "seed_d2"]),
        ([], ["seed_d2"]),  # added, but the run would still stop at seed_d1
        (["seed_d1", "seed_d2"], ["seed_d1"]),  # removed
        (["seed_d1"], []),
        (["seed_d2"], ["seed_d1"]),  # swapped
    ],
)
def test_added_removed_or_swapped_approvals_refuse(tool, reviewed, given):
    _, _, _, sha = tool(seeded(FakeExecutor()), approve=reviewed)
    ex = seeded(FakeExecutor())
    result = confirmed(tool, ex, sha, approve=given)
    assert_refused_untouched(result, ex)
    assert f"approvals given now: {', '.join(given) or 'none'}" in result[2]


@pytest.mark.parametrize("changed", ["migration_a", "seed_d1", "migration_c"])
def test_a_changed_file_refuses_even_behind_the_stop(tool, tmp_path, changed):
    """migration_c is after the entry where this run stops: still a new dry run."""
    _, _, _, sha = tool(seeded(FakeExecutor()), approve=["seed_d1"])
    (tmp_path / f"{changed}.sql").write_text("SELECT 2;\n")
    ex = seeded(FakeExecutor())
    assert_refused_untouched(confirmed(tool, ex, sha, approve=["seed_d1"]), ex)


def test_a_changed_ledger_refuses(tool):
    ex = seeded(FakeExecutor())
    _, _, _, first = tool(ex)
    assert confirmed(tool, ex, first)[0] == 0  # records migration_a, stops at seed_d1
    before = (list(ex.executed), ids(ex))
    code, _, err, sha = confirmed(tool, ex, first)  # the old code is used up
    assert code == 1 and "plan-sha mismatch: nothing was run" in err and sha is None
    assert (ex.executed, ids(ex)) == before


def test_a_refusal_on_an_empty_database_does_not_create_the_ledger(
    tool,
    sqlite_bootstrap,  # noqa: F811
):
    _, _, _, sha = tool(FakeExecutor(with_ledger=False))
    ex = FakeExecutor(with_ledger=False)
    code, _, err, _ = confirmed_empty(tool, ex, sha, approve=["seed_d1"])
    assert code == 1 and "plan-sha mismatch" in err
    assert ex.list_tables("skillup_dev") == []
    assert confirmed_empty(tool, ex, sha)[0] == 0  # the reviewed run still works
    assert ids(ex) == ["migration_a"]


def confirmed_empty(tool, ex, sha, **kwargs):
    return tool(ex, "--apply", "--empty-database", "--plan-sha", sha, **kwargs)


def test_approvals_are_compared_by_name_not_by_count(tool, tmp_path):
    """Both runs stop at seed_d1 and give one approval, for a different later entry."""
    (tmp_path / "seed_d3.sql").write_text("SELECT 3;\n")
    (tmp_path / "manifest.toml").write_text(
        MANIFEST + '[[entry]]\nid = "seed_d3"\nkind = "destructive"\n'
        'approval = "owner"\npath = "seed_d3.sql"\n'
    )
    _, _, _, sha = tool(seeded(FakeExecutor()), approve=["seed_d2"])
    ex = seeded(FakeExecutor())
    assert_refused_untouched(confirmed(tool, ex, sha, approve=["seed_d3"]), ex)
    assert confirmed(tool, ex, sha, approve=["seed_d2"])[0] == 0


def test_a_stop_that_became_a_run_refuses(tool, tmp_path):
    """Same pending files, ledger and approvals: only the resulting list differs."""
    (tmp_path / "migration_a.sql").write_text("DROP TABLE IF EXISTS skillup_dev.z;\n")
    code, out, _, sha = tool(seeded(FakeExecutor()))
    assert code == 3 and "STOPPED EARLY at migration_a" in out
    manifest = tmp_path / "manifest.toml"
    manifest.write_text(
        MANIFEST.replace(
            'path = "migration_a.sql"',
            'path = "migration_a.sql"\nallow_destructive_reason = "safe"',
        )
    )
    ex = seeded(FakeExecutor())
    assert_refused_untouched(confirmed(tool, ex, sha), ex)


CHECK = 'verify_rows = [{ table = "t_migration_a", min_rows = 1 }]'
SCOPED = (
    'verify_rows = [{ table = "t_migration_a", min_rows = 1, '
    'where = [{ column = "x", op = "=", value = "1" }] }]'
)


@pytest.mark.parametrize(
    ("reviewed", "now"),
    [
        (CHECK, ""),  # the row check was removed
        (CHECK, CHECK.replace("min_rows = 1", "min_rows = 2")),
        (SCOPED, CHECK),
        (SCOPED, SCOPED.replace('value = "1"', 'value = "2"')),
        ('verify = ["SELECT 1"]', ""),
        ('must_apply_with = ["migration_b"]', ""),
        ("", 'kind = "seed"'),
    ],
)
def test_a_changed_rule_of_an_entry_that_runs_refuses(tool, tmp_path, reviewed, now):
    def write(rule):
        text = MANIFEST.replace(
            'path = "migration_a.sql"', f'path = "migration_a.sql"\n{rule}'
        )
        if rule.startswith("kind"):  # replace the kind instead of repeating the key
            text = MANIFEST.replace('kind = "schema"', rule, 1)
        if rule.startswith("must_apply_with"):
            text = text.replace(
                'path = "migration_b.sql"',
                'path = "migration_b.sql"\nmust_apply_with = ["migration_a"]',
            )
        (tmp_path / "manifest.toml").write_text(text)

    write(reviewed)
    _, _, _, sha = tool(seeded(FakeExecutor()))
    assert sha
    write(now)
    ex = seeded(FakeExecutor())
    assert_refused_untouched(confirmed(tool, ex, sha), ex)


def test_a_manifest_note_is_not_part_of_the_code(tool, tmp_path):
    _, _, _, sha = tool(seeded(FakeExecutor()))
    (tmp_path / "manifest.toml").write_text(
        MANIFEST.replace('id = "migration_a"', 'id = "migration_a"\nnote = "new"')
    )
    assert confirmed(tool, seeded(FakeExecutor()), sha)[0] == 0


def test_the_approval_reference_text_is_not_part_of_the_code(tool):
    _, _, _, sha = tool(seeded(FakeExecutor()), approve=["seed_d1"], ref="to review")
    ex = seeded(FakeExecutor())
    code, *_ = confirmed(tool, ex, sha, approve=["seed_d1"], ref="approved, ticket 2")
    assert code == 0 and "seed_d1" in ids(ex)


def test_a_dry_run_that_stops_early_says_so_next_to_the_code(tool):
    code, out, _, sha = tool(seeded(FakeExecutor()))
    assert code == 3 and sha
    assert "DRY RUN STOPPED EARLY at seed_d1" in out
    assert "3 later pending entries are NOT listed" in out
    assert out.index("STOPPED EARLY") < out.index("plan-sha: ")
    _, out, _, _ = tool(seeded(FakeExecutor()), approve=["seed_d1"])
    assert "1 later pending entry is NOT listed" in out
    code, out, _, _ = tool(seeded(FakeExecutor()), approve=["seed_d1", "seed_d2"])
    assert code == 0 and "STOPPED EARLY" not in out


def test_an_early_stop_names_every_entry_to_approve_together(tool, tmp_path):
    def linked(id_, partner):
        path = f'path = "{id_}.sql"'
        return path, f'{path}\nmust_apply_with = ["{partner}"]'

    text = MANIFEST.replace(*linked("seed_d1", "seed_d2"))
    (tmp_path / "manifest.toml").write_text(text.replace(*linked("seed_d2", "seed_d1")))
    _, out, err, _ = tool(seeded(FakeExecutor()))
    assert "at seed_d1: it needs approval, together with seed_d2." in out
    assert '"seed_d1 seed_d2" added to the approvals (approve_ids / --approve)' in out
    assert "--approve seed_d1 seed_d2 --approval-ref" in err
    code, *_ = tool(seeded(FakeExecutor()), approve=["seed_d1", "seed_d2"])
    assert code == 0  # following the message works


def test_the_offline_plan_code_is_not_accepted_by_apply(tool, tmp_path, capsys):
    base = ["--manifest", str(tmp_path / "manifest.toml"), "--root", str(tmp_path)]
    assert cli.main([*base, "plan"]) == 0
    line = next(x for x in capsys.readouterr().out.splitlines() if "plan-sha" in x)
    assert "apply needs the one from an apply dry run" in line
    ex = seeded(FakeExecutor())
    assert_refused_untouched(confirmed(tool, ex, line.rsplit(" ", 1)[1]), ex)
    assert cli.main([*base, "plan", "--json"]) == 0
    data = json.loads(capsys.readouterr().out)
    assert data["plan_sha"] == line.rsplit(" ", 1)[1]
    assert "apply needs the one from an apply dry run" in data["plan_sha_note"]
