"""Every choice a class comparison offers, checked against the checked-in rules.

The real comparison and the real matcher run over the subject seeds. What they
say is then checked with separate arithmetic on ``rule_json``, which neither of
them reads for this: a subject offered to a student must help on its own.
"""

import asyncio
import gzip
import json
import random
import re
from collections import Counter
from itertools import combinations
from pathlib import Path

import pytest

from routes import class_subjects_routes as cs
from routes import student_pipeline_routes as spr
from services import class_comparison

BACKEND = Path(__file__).resolve().parents[1]
FIELD = r"'((?:''|[^'])*)'"
# Subjects schools commonly teach. The lists are test input, not a suggestion.
COMMON = (
    "PHY CHEM BIO GEO AGRIC FMATH ECON GOV LIT CRS IRS ARA HIS COMM ACC CIV TD YOR"
).split()


def _seed(name):
    with gzip.open(BACKEND / f"{name}.sql.gz", "rt", encoding="utf-8") as handle:
        return handle.read()


def _fields(line):
    return [v.replace("''", "'") for v in re.findall(FIELD, line)]


class Query:
    def __init__(self, rows):
        self.rows = rows

    def select(self, *_a, **_k):
        return self

    order = select

    def eq(self, key, value):
        self.rows = [r for r in self.rows if r.get(key) == value]
        return self

    def in_(self, key, values):
        values = set(values)
        self.rows = [r for r in self.rows if r.get(key) in values]
        return self

    def contains(self, key, values):
        self.rows = [r for r in self.rows if set(values) <= set(r[key])]
        return self

    def limit(self, n):
        self.rows = self.rows[:n]
        return self

    def execute(self):
        return type("Result", (), {"data": [dict(r) for r in self.rows]})


class Db:
    def __init__(self):
        names = dict(
            re.findall(
                rf"^\s*\(\s*{FIELD}\s*,\s*{FIELD}\s*,",
                (BACKEND / "seed_subject_catalog.sql").read_text(encoding="utf-8"),
                re.M,
            )
        )
        self.names = {code: name.replace("''", "'") for code, name in names.items()}
        self.options, self.items, rules = [], [], []
        for line in _seed("seed_subject_options").splitlines():
            if line.startswith("INSERT INTO programme_subject_options "):
                v = _fields(line)
                self.options.append(
                    {
                        "id": v[0],
                        "jamb_programme_id": v[1],
                        "requirement_id": v[2],
                        "exam_type": v[3],
                        "min_required": int(re.search(r"', (\d+), '", line)[1]),
                        "source_text": v[5],
                    }
                )
            elif line.startswith("INSERT INTO programme_subject_option_items "):
                v = _fields(line.split(" AND EXISTS")[0])
                group = re.search(rf"'one_of', {FIELD}, (\d+), (?:{FIELD}|NULL)", line)
                self.items.append(
                    {
                        "option_id": v[1],
                        "requirement_role": v[2],
                        "group_key": group and group[1],
                        "min_from_group": group and int(group[2]),
                        "distinct_group_key": group and group[3],
                        "subject_catalog": {"code": v[-1], "name": self.names[v[-1]]},
                    }
                )
        for line in _seed("seed_subject_rule_records").splitlines():
            if line.startswith("INSERT INTO programme_subject_rule_records "):
                v = _fields(line)
                rules.append(
                    {
                        "jamb_programme_id": v[1],
                        "requirement_id": v[2],
                        "exam_type": v[3],
                        "rule_status": v[4],
                        "rule_json": json.loads(v[6]),
                        "source_text": v[7],
                    }
                )
        self.rules = {
            r["jamb_programme_id"]: r["rule_json"]
            for r in rules
            if r["exam_type"] == "olevel"
        }
        ids = {o["jamb_programme_id"] for o in self.options}
        self.tables = {
            "subject_catalog": [
                {
                    "id": c,
                    "code": c,
                    "name": n,
                    "active": True,
                    "exam_types": ["olevel"],
                }
                for c, n in self.names.items()
            ],
            "jamb_programmes": [{"id": i, "jamb_name": i} for i in ids],
            "programme_subject_options": self.options,
            "programme_subject_option_items": self.items,
            "programme_subject_rule_records": rules,
        }

    def table(self, name):
        return Query(self.tables.get(name, []))


@pytest.fixture(scope="module")
def seeds():
    return Db()


@pytest.fixture
def compare(seeds, monkeypatch):
    for module in (cs, spr, class_comparison):
        monkeypatch.setattr(module, "_svc", lambda: seeds)
    # Which records are verified changes with data review. The rules of every
    # programme are checked here, so of every one that is or becomes answerable.
    monkeypatch.setattr(
        spr,
        "_jamb_requirements_out",
        lambda *_a, **_k: {
            "requirementStatus": "complete",
            "variesByInstitution": False,
            "parsedAt": None,
            "sourceEvidence": [],
        },
    )
    ids = sorted(
        {o["jamb_programme_id"] for o in seeds.options if o["exam_type"] == "olevel"}
    )

    def run(lists, only=None):
        classes = [
            {
                "classKey": i,
                "listComplete": True,
                "subjects": [{"name": seeds.names[code]} for code in codes],
            }
            for i, codes in enumerate(lists)
        ]
        return asyncio.run(spr._compare_programmes(only or ids, classes))

    return run


def shortfall(rule, have):
    """How many subjects each part of a rule still needs, worked out from the
    rule itself: a set of linked groups is short by its worst subset (Hall)."""
    named = {*rule.get("required", []), *rule.get("passRequiredCodes", [])}
    scopes = {}
    for i, group in enumerate(rule.get("groups", [])):
        scopes.setdefault(group.get("distinctGroup") or i, []).append(
            (group["minimum"], set(group["subjects"]))
        )
    total = len(named - have)
    for groups in scopes.values():
        total += max(
            sum(n for n, _ in some) - len(set().union(*(s for _, s in some)) & have)
            for size in range(len(groups) + 1)
            for some in combinations(groups, size)
        )
    return total


def test_every_subject_offered_helps_on_its_own_and_none_is_left_out(seeds, compare):
    pick = random.Random(463)
    lists = [
        ["ENG", "MATH", *pick.sample(COMMON, pick.randint(0, 9))] for _ in range(24)
    ]
    lists.append(["ENG", "MATH", "ECON", "COMM", "ACC", "GOV", "CIV"])
    code = {name: c for c, name in seeds.names.items()}
    seen = Counter()
    for programme in compare(lists):
        rule = seeds.rules[programme["jambProgrammeId"]]
        for row in programme["classes"]:
            have = set(lists[row["classKey"]])
            where = (programme["jambProgrammeId"], sorted(have), row)
            need = shortfall(rule, have)
            seen[row["result"]] += 1
            if row["result"] == "all_listed":
                assert need == 0, where
            if row["result"] != "some_missing" or row["namesDiffer"]:
                continue
            parts = row["missing"]
            if any(part["kind"] in ("all", "more") for part in parts):
                continue
            offered, taken = set(), set()
            for part in parts:
                codes = [code[n] for n in part.get("from", [part.get("name")])]
                offered |= set(codes)
                # The last ones that an earlier part has not taken.
                free = [c for c in codes if c not in taken]
                taken |= set(free[-part.get("count", 1) :])
            for subject in offered:
                assert shortfall(rule, have | {subject}) < need, (subject, where)
            for subject in set(seeds.names) - offered - have:
                assert shortfall(rule, have | {subject}) == need, (subject, where)
            assert shortfall(rule, have | taken) == 0, (taken, where)
            seen["checked"] += 1
            seen["linked"] += any(
                g.get("distinctGroup") for g in rule.get("groups", [])
            )
    # The check must not pass because nothing reached it.
    assert seen["checked"] > 1000 and seen["linked"] > 100, seen


def test_a_linked_group_the_class_has_already_filled_is_not_offered(seeds, compare):
    """The reviewed example: Economics fills the second group, so Geography and
    Physics are no longer wanted."""
    farm = next(
        programme
        for programme, rule in seeds.rules.items()
        if [set(g["subjects"]) for g in rule.get("groups", [])]
        == [{"AGRIC", "BIO"}, {"ECON", "GEO", "PHY"}]
        and all(g["distinctGroup"] for g in rule["groups"])
    )
    [programme] = compare(
        [["ENG", "MATH", "ECON", "COMM", "ACC", "GOV"], ["ENG", "MATH", "CIV"]], [farm]
    )
    chemistry = {"kind": "subject", "name": "Chemistry"}

    def one_of(*names):
        return {"kind": "choose", "count": 1, "from": list(names)}

    assert [row["missing"] for row in programme["classes"]] == [
        [chemistry, one_of("Agriculture", "Biology")],
        [
            chemistry,
            one_of("Agriculture", "Biology"),
            one_of("Economics", "Geography", "Physics"),
        ],
    ]
