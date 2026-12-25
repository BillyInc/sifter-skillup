"""The student career routes read only tables and columns that the migrations create.

A name that no migration creates makes the database refuse the whole read. The
routes catch that, so a page then looks empty or unavailable for everyone, and
in-memory stand-ins do not notice.

The migrations are read as text. The columns of a view are not worked out, so
for a view only its name is checked, and a query whose table or columns are put
together at run time is not checked.
"""

import ast
import re
from collections import defaultdict
from pathlib import Path

import pytest

from migrate.preflight import _balanced, _split_top_level
from migrate.sqltx import mask

BACKEND = Path(__file__).resolve().parents[1]
NEVER_APPLIED = {"migration_v2_down.sql", "migration_career_intelligence.sql"}  # an undo file, a superseded file
MIGRATIONS = [
    BACKEND.parent / "supabase-schema.sql",
    *(path for path in sorted(BACKEND.glob("migration_*.sql")) if path.name not in NEVER_APPLIED),
]
ROUTES = [
    BACKEND / "routes" / f"{name}.py"
    for name in (
        "admission_routes", "career_routes", "class_subjects_routes", "entrepreneurship_routes", "plans_routes",
        "student_pipeline_routes", "student_score_indication_routes", "student_subject_grades_routes",
    )
]
NAME = r"(?:\w+\.)?(\w+)"
NOT_A_COLUMN = re.compile(r"(?:constraint|primary|foreign|unique|check|exclude|like)\b", re.I)
FILTERS = {
    "contains", "eq", "gt", "gte", "ilike", "in_", "is_", "like", "lt", "lte", "neq", "order", "overlaps",
}


def created(texts) -> tuple[dict, set]:
    """``({table: columns}, views)`` that the SQL texts create."""
    tables, views = defaultdict(set), set()
    for text in map(mask, texts):
        for found in re.finditer(rf"\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?{NAME}\s*(?=\()", text, re.I):
            for part in _split_top_level(_balanced(text, found.end())[0]):
                if part.strip() and not NOT_A_COLUMN.match(part.strip()):
                    tables[found[1].lower()].add(part.split()[0].lower())
        for found in re.finditer(rf"\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?{NAME}\s([^;]*)", text, re.I):
            added = re.findall(r"\badd\s+column\s+(?:if\s+not\s+exists\s+)?(\w+)", found[2], re.I)
            tables[found[1].lower()].update(map(str.lower, added))
        views.update(name.lower() for name in re.findall(rf"\bcreate\s+(?:or\s+replace\s+)?view\s+{NAME}", text, re.I))
    return tables, views


def _strings(tree) -> dict:
    """The texts each plain name is given in this file."""
    texts = defaultdict(set)
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    texts[target.id].add(node.value.value)
    return texts


def unknown_reads(source: str, tables: dict, views: set) -> tuple[list, int]:
    """Names in the source's queries that are not created, and how many queries were checked."""
    tree = ast.parse(source)
    strings, problems, checked = _strings(tree), set(), 0

    def texts(node) -> set:
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            return {node.value}
        return strings.get(node.id, set()) if isinstance(node, ast.Name) else set()

    for node in ast.walk(tree):
        # Walk from each call down its chain to the table() that starts it.
        if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.args):
            continue
        method, start = node.func.attr, node
        while isinstance(start, (ast.Call, ast.Attribute)):
            if isinstance(start, ast.Call) and isinstance(start.func, ast.Attribute) and start.func.attr == "table":
                break
            start = start.func if isinstance(start, ast.Call) else start.value
        else:
            continue
        for table in texts(start.args[0]) if start.args else ():
            if table not in tables and table not in views:
                problems.add(f"line {start.lineno}: no table {table}")
            if table not in tables or method not in FILTERS | {"select"}:
                continue
            checked += method == "select"
            for text in texts(node.args[0]):
                # Joined rows, "schools(name)", belong to another table.
                names = re.sub(r"[\w!:]+\s*\([^()]*\)", "", text).split(",") if method == "select" else [text]
                plain = {re.split(r"->|::", name.strip().split(":")[-1])[0] for name in names} - {"", "*"}
                problems |= {f"line {node.lineno}: no {table}.{name}" for name in plain - tables[table]}
    return sorted(problems), checked


@pytest.fixture(scope="module")
def schema():
    return created(path.read_text(encoding="utf-8-sig") for path in MIGRATIONS)


def test_student_career_routes_read_only_what_the_migrations_create(schema):
    problems, checked = [], 0
    for path in ROUTES:
        found, count = unknown_reads(path.read_text(encoding="utf-8-sig"), *schema)
        problems += [f"{path.name} {problem}" for problem in found]
        checked += count
    assert problems == []
    assert checked > 100  # the check really followed the queries


@pytest.mark.parametrize(
    "query, problem",
    [
        ("svc.table('programme_domain_evidence').select('domain_id, data_state').execute()", "programme_domain_evidence.data_state"),
        ("svc.table('programmes').select('id').eq('status', 'x').execute()", "programmes.status"),
        ("columns = 'id, nothing'\nsvc.table('programmes').select(columns).execute()", "programmes.nothing"),
        ("svc.table('programme_reviews').select('*').execute()", "table programme_reviews"),
        ("svc.table('programmes').select('id, name, domains(anything)').order('name').execute()", None),
        ("svc.table('domain_certifications').select('retain_in_catalogue').execute()", None),  # added by a later file
        ("svc.table('v_school_jamb_programmes').select('jamb_faculty').execute()", None),
    ],
)
def test_the_check_finds_a_name_no_migration_creates(schema, query, problem):
    found, _ = unknown_reads(query, *schema)
    assert [line.split("no ", 1)[1] for line in found] == ([problem] if problem else [])
