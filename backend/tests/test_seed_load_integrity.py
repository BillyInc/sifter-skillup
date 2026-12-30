"""The committed data seeds can be loaded: links resolve, keys are unique, floors match.

A seed is applied in one transaction, so one missing link, one repeated key or one
row-count floor above the real count undoes the whole file. These checks read the same
committed files as the migration runner, without a database.
"""

import gzip
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import pytest

from migrate import manifest as mf
from migrate import sqlio

BACKEND = Path(__file__).resolve().parents[1]
CAREER = BACKEND.parent / "data" / "career-mapping"
CAREER_SEED = "seed_career_v2_2026-09-12_parts_gz"
JAMB_RESOURCES = "seed_jamb_programme_learning_resources_2026-09-23"

INSERT_VALUES = re.compile(
    r"INSERT INTO (?:skillup_dev\.)?(\w+)\s*\(([^)]*)\)\s*(?:VALUES|$)", re.I
)
INSERT_SELECT = re.compile(
    r"INSERT INTO (?:skillup_dev\.)?(\w+)\s*\(([^)]*)\)\s*SELECT\s+", re.I
)
VALUE = re.compile(
    r"\s*(\(SELECT (?:[^()']|'(?:[^']|'')*')*\)|'(?:[^']|'')*'(?:::\w+)?|[^,'()]+)\s*(,|\)|FROM\b|WHERE\b)?"
)


def _entry(entry_id):
    return next(
        e for e in mf.load_manifest(mf.DEFAULT_MANIFEST).entries if e.id == entry_id
    )


def _values(text, position, limit):
    """The first ``limit`` values of the row that starts at ``position``."""
    result = []
    while len(result) < limit:
        match = VALUE.match(text, position)
        if not match:
            break
        result.append(match[1].strip())
        position = match.end()
        if match[2] != ",":
            break
    return result


def read_rows(paths, limit=12):
    """{table: [{column: raw SQL value}]} for every row the seeds insert."""
    rows = defaultdict(list)
    for path in paths:
        table, columns = None, []
        for line in sqlio.read_bytes(path).decode("utf-8-sig").split("\n"):
            if match := INSERT_VALUES.match(line):
                table, columns = match[1], [c.strip() for c in match[2].split(",")]
            elif match := INSERT_SELECT.match(line):
                table = None
                names = [c.strip() for c in match[2].split(",")]
                rows[match[1]].append(
                    dict(zip(names, _values(line, match.end(), limit)))
                )
            elif table and line.lstrip().startswith("('"):
                start = line.index("(") + 1
                rows[table].append(dict(zip(columns, _values(line, start, limit))))
    return rows


def seed_files(name):
    """The files of an ordered entry, or of the career transport (loaded by hand)."""
    if name == CAREER_SEED:
        return sorted((BACKEND / name).glob("part-*.sql.gz"))
    return mf.entry_files(_entry(name), BACKEND)


@lru_cache(maxsize=None)
def seed(name):
    return read_rows(seed_files(name))


def ids(entry_id, table, column="id"):
    return {row[column] for row in seed(entry_id)[table]}


def broken_links(rows, table, column, targets):
    return sorted(
        {row[column] for row in rows[table] if row[column] != "NULL"} - set(targets)
    )


def repeated(rows, table, *columns):
    counts = Counter(tuple(row[c] for c in columns) for row in rows[table])
    return [key for key, count in counts.items() if count > 1]


# --- floors -------------------------------------------------------------------

# (entry, the column that identifies a row in each checked table)
FLOOR_ENTRIES = [
    ("seed_subject_catalog", "code"),
    ("seed_career_pilot", "id"),
    (JAMB_RESOURCES, "id"),
    ("seed_subject_rule_records", "id"),
    ("seed_subject_options", "id"),
]


@pytest.mark.parametrize(("entry_id", "key"), FLOOR_ENTRIES)
def test_row_floors_equal_the_rows_in_the_file(entry_id, key):
    entry = _entry(entry_id)
    declared = {check.table: check.min_rows for check in entry.verify_rows}
    actual = {table: len(ids(entry_id, table, key)) for table in declared}
    assert declared and actual == declared


# Tables one seed fills completely, with the column that identifies a row.
DOCUMENTED = {
    "seed_subject_catalog": [("subject_catalog", "code")],
    "seed_career_pilot": [
        ("schools", "id"),
        ("programmes", "id"),
        ("jamb_programmes", "id"),
        ("school_programmes", "id"),
        ("jamb_programme_requirement_sources", "id"),
        ("school_programme_requirement_exceptions", "id"),
        ("school_programme_subject_options", "id"),
    ],
    "seed_subject_rule_records": [("programme_subject_rule_records", "id")],
    "seed_subject_options": [("programme_subject_options", "id")],
    CAREER_SEED: [
        ("domains", "id"),
        ("domain_subgroups", "id"),
        ("domain_roles", "id"),
        ("domain_tools", "id"),
        ("domain_role_work_profiles", "id"),
        ("domain_certifications", "id"),
        ("jamb_programme_domain", "id"),
        ("programme_role_score", "id"),
        ("domain_overlap", "id"),
    ],
}


@pytest.mark.parametrize("name", DOCUMENTED)
def test_the_runbook_quotes_the_rows_in_the_file(name):
    text = (BACKEND / "MIGRATION_RUNBOOK.md").read_text("utf-8")
    quoted = {
        table: int(count.replace(",", ""))
        for table, count in re.findall(r"^\| `(\w+)` \| ([\d,]+) \|$", text, re.M)
    }
    actual = {table: len(ids(name, table, key)) for table, key in DOCUMENTED[name]}
    assert {table: quoted.get(table) for table in actual} == actual


def test_the_sociology_ability_floor_names_every_ability_in_the_seed():
    entry = _entry("seed_sociology_curriculum_contract_2026-09-17")
    check = next(c for c in entry.verify_rows if c.table == "programme_abilities")
    ((column, operator, titles),) = check.where
    text = sqlio.read_bytes(BACKEND / entry.path).decode("utf-8")
    seeded = re.findall(r"^\('((?:[^']|'')+)', 'ability:\d+'", text, re.M)
    assert (column, operator) == ("display_title", "in")
    assert sorted(titles) == sorted(seeded)
    assert check.min_rows == len(seeded)


# --- programmes, offerings and subject rules ------------------------------------


@pytest.mark.parametrize(
    ("table", "column", "target"),
    [
        ("programme_mapping", "jamb_programme_id", "jamb_programmes"),
        ("programme_mapping", "programme_id", "programmes"),
        ("programme_subject_requirements", "jamb_programme_id", "jamb_programmes"),
        ("jamb_programme_requirement_sources", "jamb_programme_id", "jamb_programmes"),
        ("school_programmes", "jamb_programme_id", "jamb_programmes"),
        ("school_programmes", "school_id", "schools"),
        (
            "school_programme_requirement_exceptions",
            "school_programme_id",
            "school_programmes",
        ),
        (
            "school_programme_subject_options",
            "exception_id",
            "school_programme_requirement_exceptions",
        ),
        (
            "school_programme_subject_option_items",
            "option_id",
            "school_programme_subject_options",
        ),
    ],
)
def test_programme_seed_links_resolve(table, column, target):
    rows = seed("seed_career_pilot")
    assert rows[table]
    assert broken_links(rows, table, column, ids("seed_career_pilot", target)) == []


@pytest.mark.parametrize(
    ("table", "columns"),
    [
        ("jamb_programmes", ("jamb_name",)),
        ("programme_mapping", ("jamb_programme_id",)),
        ("school_programmes", ("school_id", "jamb_programme_id")),
        (
            "school_programme_requirement_exceptions",
            ("school_programme_id", "exam_type", "requirement_text"),
        ),
        ("school_programme_subject_options", ("exception_id", "exam_type")),
    ],
)
def test_programme_seed_keys_are_unique(table, columns):
    assert repeated(seed("seed_career_pilot"), table, *columns) == []


@pytest.mark.parametrize(
    ("entry_id", "table"),
    [
        ("seed_subject_rule_records", "programme_subject_rule_records"),
        ("seed_subject_options", "programme_subject_options"),
    ],
)
def test_subject_rules_belong_to_a_seeded_programme(entry_id, table):
    rows = seed(entry_id)
    known = ids("seed_career_pilot", "jamb_programmes")
    assert rows[table]
    assert broken_links(rows, table, "jamb_programme_id", known) == []


def test_every_subject_a_rule_uses_is_in_the_catalogue():
    codes = {
        code.strip("'")
        for code in ids("seed_subject_catalog", "subject_catalog", "code")
    }
    pattern = re.compile(r"WHERE sc\.code = '([^']+)'")
    for entry_id in ("seed_career_pilot", "seed_subject_options"):
        used = set()
        for path in mf.entry_files(_entry(entry_id), BACKEND):
            used |= set(pattern.findall(sqlio.read_bytes(path).decode("utf-8-sig")))
        assert used and used <= codes


def _jamb_names():
    return {row["jamb_name"] for row in seed("seed_career_pilot")["jamb_programmes"]}


def test_learning_resources_name_a_seeded_programme():
    rows = seed(JAMB_RESOURCES)["jamb_programme_learning_resources"]
    named = {
        re.search(r"jamb_name = ('(?:[^']|'')*')", row["jamb_programme_id"])[1]
        for row in rows
    }
    assert named == _jamb_names()


# --- careers --------------------------------------------------------------------


@pytest.mark.parametrize(
    ("table", "column", "target"),
    [
        ("domain_subgroups", "domain_id", "domains"),
        ("domain_roles", "domain_id", "domains"),
        ("domain_roles", "subgroup_id", "domain_subgroups"),
        ("domain_role_work_profiles", "role_id", "domain_roles"),
        ("domain_tools", "domain_id", "domains"),
        ("domain_tools", "subgroup_id", "domain_subgroups"),
        ("domain_tools", "role_id", "domain_roles"),
        ("domain_certifications", "domain_id", "domains"),
        ("programme_domain", "domain_id", "domains"),
        ("programme_role_score", "domain_id", "domains"),
        ("jamb_programme_domain", "domain_id", "domains"),
        ("domain_overlap", "domain_id_b", "domains"),
    ],
)
def test_career_seed_links_resolve(table, column, target):
    rows = seed(CAREER_SEED)
    assert rows[table]
    assert broken_links(rows, table, column, ids(CAREER_SEED, target)) == []


def test_career_seed_programmes_come_from_the_programme_seed():
    rows = seed(CAREER_SEED)
    programmes = ids("seed_career_pilot", "programmes")
    assert broken_links(rows, "programme_domain", "programme_id", programmes) == []
    assert broken_links(rows, "programme_role_score", "programme_id", programmes) == []
    assert broken_links(rows, "jamb_programme_domain", "jamb_name", _jamb_names()) == []


def test_career_seed_parts_match_their_manifest():
    paths = seed_files(CAREER_SEED)
    parts = json.loads((paths[0].parent / "manifest.json").read_text("utf-8"))["parts"]
    assert [part["path"] for part in parts] == [path.name for path in paths]
    for part, path in zip(parts, paths):
        assert path.stat().st_size == part["bytes"] < 41_000_000
        assert hashlib.sha256(path.read_bytes()).hexdigest() == part["sha256"]


# --- link access values -----------------------------------------------------------


def test_domain_tool_links_use_the_access_types_the_table_allows():
    table = (BACKEND / "migration_career_resources_v1.sql").read_text("utf-8-sig")
    listed = re.search(r"CHECK \(access_type IN \(([^)]*)\)\)", table)[1]
    allowed = set(re.findall(r"'(\w+)'", listed))
    text = (BACKEND / "migration_sociology_domain_tool_path_2026-09-18.sql").read_text(
        "utf-8"
    )
    block = text[text.index("CROSS JOIN (VALUES") : text.index(") AS rows(")]
    links = [
        _values(line, line.index("(") + 1, 6)
        for line in block.split("\n")[1:]
        if line.strip()
    ]
    assert len(links) == 10
    for _name, _provider, access, _delivery, url, description in links:
        assert access.strip("'") in allowed
        assert url.startswith("'https://") and "Access: " in description


# --- the generators reproduce the committed files -----------------------------------


def _module(name):
    if str(CAREER) not in sys.path:
        sys.path.insert(0, str(CAREER))
    spec = importlib.util.spec_from_file_location(name, CAREER / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_programme_generator_produces_the_committed_seed(tmp_path):
    output = tmp_path / "seed_career_pilot.sql"
    run = subprocess.run(
        [sys.executable, str(CAREER / "_gen_seed.py")],
        env={
            **os.environ,
            "CAREER_PILOT_SEED_OUTPUT_PATH": str(output),
            "PYTHONIOENCODING": "utf-8",
        },
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    assert run.returncode == 0, run.stderr[-2000:]
    committed = gzip.decompress((BACKEND / "seed_career_pilot.sql.gz").read_bytes())
    # Compared as a flag: a full diff of a 38 MB file is not readable output.
    same = output.read_bytes().replace(b"\r\n", b"\n") == committed.replace(
        b"\r\n", b"\n"
    )
    assert same, "regenerate and pack seed_career_pilot.sql.gz"


def test_recorded_spellings_resolve_to_the_catalogue_name():
    names = _module("_jamb_canonical_names")
    catalogue = names.catalogue_names()
    for recorded, name in names.load_aliases().items():
        assert name in catalogue
        assert names.canonical_name(recorded, catalogue) == (
            recorded if recorded in catalogue else name
        )
    assert names.canonical_name("Unlisted programme", catalogue) == "Unlisted programme"


def test_two_spellings_of_one_programme_are_refused():
    names = _module("_jamb_canonical_names")
    aliases = {"Old": "New"}
    assert names.canonical_keys({"Old": 1}, {"New"}, aliases) == {"New": 1}
    with pytest.raises(ValueError, match="New"):
        names.canonical_keys({"Old": 1, "New": 2}, {"New"}, aliases)


ROLE, OTHER = ("%08d-0000-4000-8000-000000000000" % n for n in (1, 2))


def _tool(n, role):
    return (
        f"  ('{n:08d}-1111-4000-8000-000000000000', '{OTHER}', NULL, 'role', 'It''s a tool', "
        f"'common', NULL, NULL, false, false, 'onet', '{role}', 'x', 'y', 'high', "
        "'source_backed', '{}'::jsonb)"
    )


def test_career_transport_keeps_every_tool_row_whose_role_is_seeded():
    repair = _module("_repair_career_seed_transport").repair_text
    head = "INSERT INTO domain_tools (id, domain_id) VALUES\n"
    tail = "\nON CONFLICT (id) DO NOTHING;"
    before = head + ",\n".join([_tool(1, ROLE), _tool(2, OTHER), _tool(3, ROLE)]) + tail
    after, changes = repair(before, {ROLE}, set(), {})
    assert after == head + ",\n".join([_tool(1, ROLE), _tool(3, ROLE)]) + tail
    assert changes["role_tools_without_role"] == {OTHER: 1}
    # the last row of a statement
    before = head + ",\n".join([_tool(1, ROLE), _tool(2, OTHER)]) + tail
    after, _ = repair(before, {ROLE}, set(), {})
    assert after == head + _tool(1, ROLE) + tail
    assert repair(after, {ROLE}, set(), {})[0] == after


def test_career_transport_has_nothing_left_to_correct():
    module = _module("_repair_career_seed_transport")
    assert module.repair(module.TRANSPORT, check=True) == {}
