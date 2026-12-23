"""My World states and prints one record at a time.

Orders of events are generated, not listed by hand: claims, choices, saves,
deletes and changes by an older app. After each one, the current choices and
every saved route must give exactly the report of what they were saved with.
The same states, with the server's answers, are the fixture of
src/screens/MyWorldScreen.records.test.tsx. After changing what is stored, run
this file once with UPDATE_MY_WORLD_FIXTURE=1 to write it again.
"""
import copy
import itertools
import json
import os
import random
from pathlib import Path

import pytest

import routes.student_pipeline_routes as student
from fastapi import HTTPException
from services import guidance_path as gp
from services.provisioning_reconcile import with_school_path
from tests.test_student_report_export_trust import Service

FIXTURE = Path(__file__).parents[2] / "src/screens/__fixtures__/myWorldRecords.json"

LAW, SOC, CS = ({"id": key, "name": name} for key, name in (("law", "Law"), ("soc", "Sociology"), ("cs", "Computer Science")))
UNI = {key: {"id": key, "name": f"University {key}"} for key in ("one", "two", "school")}
SOCIAL_SCIENCES = {"id": "D078", "name": "Social Sciences"}
FIELD = {key: {"id": key, "name": f"Field {key}"} for key in ("F1", "F2", "FS")}


def names(path):
    """Programme, university and fields: what a sentence or a report says about a route."""
    return (
        (path.get("programme") or {}).get("name"),
        (path.get("university") or {}).get("name"),
        tuple(entry["name"] for entry in path.get("domains") or []),
    )


def snapshot(snapshot_id, choices, *, kept=False, social_sciences=False):
    context = {key: choices[key] for key in ("programme", "university", "domains") if choices.get(key)}
    route = {"domainId": (choices.get("domains") or [{}])[0].get("id")}
    out = {
        "snapshotId": snapshot_id, "createdAt": "2026-12-20T10:00:00Z",
        "stacks": [{"id": snapshot_id, "route": route, "selectedIds": []}], "reportPathContext": context,
    }
    if social_sciences:  # as apps before this change saved it: without the university
        context.pop("university", None)
        context.setdefault("domains", [SOCIAL_SCIENCES])
        out["d078SelectionsByRoute"] = {f"{choices['programme']['id']}::D078": {}}
    if kept:
        out["keptAs"] = {"snapshotId": snapshot_id, "kind": "deliberate"}
    return out


def school(name, programme, *, versions=True, route=True, left_behind=False):
    """A school's path. `left_behind`: an older app changed the programme around the route."""
    choices = {"programme": programme, "university": UNI["school"], "domains": [FIELD["FS"]]}
    old = {"programme": LAW, "domains": [FIELD["F2"]]}
    records = {f"school-{name}": names(choices)}
    path = {**choices, "notes": ["from the school"]}
    if route:
        path[gp.CURRENT] = snapshot(f"{name}-now", old if left_behind else choices, kept=True)
        records[f"{name}-now"] = names(old if left_behind else choices)
    if versions:
        path[gp.VERSIONS] = [snapshot(f"{name}-old", old, kept=True), *([path[gp.CURRENT]] if route else [])]
        records[f"{name}-old"] = names(old)
    return {"id": name, "path": path}, records


SCHOOLS = {
    "claim": school("a", SOC),
    "claim, no versions": school("b", SOC, versions=False),
    "claim, choices only": school("c", CS, versions=False, route=False),
    "claim, versions only": school("d", SOC, route=False),
    "claim, route left behind": school("e", SOC, versions=False, left_behind=True),
}


class World:
    """One student: what is stored, what they chose last, and what each route was saved with."""

    def __init__(self):
        self.path, self.chosen, self.saved, self.count = {}, {}, {}, 0
        self.older_app = False

    def do(self, event):
        if event in SCHOOLS:
            row, records = SCHOOLS[event]
            had_route = any(self.path.get(key) for key in (*self.chosen, gp.CURRENT, gp.VERSIONS))
            self.path = with_school_path(self.path, copy.deepcopy(row))
            self.saved.update(records)
            if not had_route:
                self.chosen = {key: row["path"][key] for key in ("programme", "university", "domains")}
        elif event.startswith("delete"):
            view = gp.path_for_client(self.path)
            entry = view.get(gp.CURRENT) if event == "delete current" else (view.get(gp.VERSIONS) or [None])[-1]
            if entry:
                self.path = gp.delete_version(self.path, entry["snapshotId"])
        else:
            getattr(self, event.replace(",", "").split()[0])(event)
        return self

    def _put(self, **changes):
        """The app sends the choices, and the route only when it changes it."""
        self.path = gp.merge_paths(self.path, {**self.chosen, "resume": {"status": "in_progress"}, **changes})

    def _route(self, **kind):
        self.count += 1
        route = snapshot(f"mine-{self.count}", self.chosen, **kind)
        self.saved[route["snapshotId"]] = names({**route["reportPathContext"], "university": self.chosen.get("university")})
        before = (self.path.get(gp.CURRENT) or {}).get("snapshotId")
        self.path = gp.merge_paths(
            self.path,
            {**self.chosen, gp.CURRENT: route, **({gp.VERSIONS: [route]} if kind.get("kept") else {})},
            continues=frozenset([before] if before else []),
        )

    def programme(self, event):
        programme = CS if self.chosen.get("programme") != CS else LAW
        self.older_app |= event.endswith("older app")
        self.chosen = {"programme": programme}
        # An older app says nothing about the route, so the server keeps it.
        self._put(**({} if event.endswith("older app") else {gp.CURRENT: None}))

    def university(self, _event):
        self.chosen["university"] = UNI["two"] if self.chosen.get("university") == UNI["one"] else UNI["one"]
        current = self.path.get(gp.CURRENT)
        if current and not gp.of_another_programme(current, self.path):
            self._route()
        else:
            self._put()

    def field(self, _event):
        self.chosen["domains"] = [FIELD["F2"] if self.chosen.get("domains") == [FIELD["F1"]] else FIELD["F1"]]
        self._route()

    def save(self, event):
        if self.chosen.get("programme"):
            self._route(kept=True, social_sciences=event.endswith("older Social Sciences app"))


EVENTS = [
    *SCHOOLS, "programme", "programme, older app", "university", "field",
    "save", "save, older Social Sciences app", "delete version", "delete current",
]


def report(path, snapshot_id=None):
    """The context the real report is made from, by the student's own endpoint."""
    svc = Service({
        "guidance_report_paths": [{"student_id": "s1", "path": path}], "student_starting_points": [],
        "users": [{"id": "s1", "username": "Ada"}],
        "domains": [{"id": key, "domain_key": key, "name": entry["name"]} for key, entry in {**FIELD, "D078": SOCIAL_SCIENCES}.items()],
    })
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(student, "_svc", lambda: svc)
        patch.setattr(student, "_users", lambda: svc.table("users"))
        # Every record can be looked at, also one that is not complete enough to print.
        patch.setattr(student, "_d078_saved_route", lambda _path: None)
        try:
            return student._current_guidance_report_context({"id": "s1"}, snapshot_id).full_path
        except HTTPException as refused:
            assert refused.status_code == 409
            return None


def listed(path):
    """What My World lists by its id: versions, copies, and a route an older app left behind."""
    out = {entry["snapshotId"]: entry for entry in path.get(gp.VERSIONS) or []}
    current = path.get(gp.CURRENT)
    if current and gp.of_another_programme(current, path):
        out.setdefault(current["snapshotId"], current)
    return out


def check(world):
    path, chosen = world.path, names(world.chosen)
    assert names(path) == chosen
    now = report(path)
    assert (now is not None) == bool(chosen[0] and chosen[1])
    if now:
        assert names(now) == chosen
        plan = now["learningPlanSnapshot"]
        if plan:
            assert world.saved[plan["snapshotId"]][0] == chosen[0]
            # Only an older app leaves a route behind when the choices around it change.
            assert world.older_app or world.saved[plan["snapshotId"]][2] in (chosen[2], (SOCIAL_SCIENCES["name"],))
    entries = path.get(gp.VERSIONS) or []
    assert len({entry["snapshotId"] for entry in entries}) == len(entries)
    for snapshot_id, entry in listed(path).items():
        # Only what the student pressed Save for is a version of theirs.
        assert snapshot_id.startswith("mine") or gp._kind(entry) == "automatic" or entry is path.get(gp.CURRENT)
        programme, university, fields = world.saved[snapshot_id]
        own = names(student._path_with_selected_learning_snapshot(path, snapshot_id))
        assert (own[0], own[2]) == (programme, fields)
        unsaid = "university" not in entry["reportPathContext"]
        # An older Social Sciences version does not say its university. With the
        # same programme it is the one chosen now; it is never another programme's.
        assert own[1] == university or (unsaid and own[1] == (chosen[1] if programme == chosen[0] else None))
        printed = report(path, snapshot_id)
        assert (printed is not None) == bool(own[0] and own[1])
        if printed:
            assert names(printed) == own and printed["learningPlanSnapshot"]["snapshotId"] == snapshot_id


def orders():
    for length in (1, 2, 3):
        yield from itertools.product(EVENTS, repeat=length)
    draw = random.Random(450)
    for _ in range(1000):
        yield tuple(draw.choices(EVENTS, k=draw.randint(4, 24)))


def test_every_order_of_events_states_and_prints_one_record_at_a_time():
    done = {(): World()}
    for order in orders():
        world = done.get(order[:-1])
        if world is None:  # a long one: check it after each of its events
            world = World()
            for event in order[:-1]:
                check(world.do(event))
        world = copy.deepcopy(world).do(order[-1])
        try:
            check(world)
        except AssertionError as wrong:
            raise AssertionError(f"after {' > '.join(order)}: {wrong}") from wrong
        if len(order) < 3:
            done[order] = world


@pytest.mark.parametrize("before", [[], ["programme"], ["field", "save"], ["save, older Social Sciences app"]])
@pytest.mark.parametrize("claim", SCHOOLS)
def test_a_claim_keeps_the_schools_route_and_can_be_repeated(claim, before):
    world = World()
    for event in before:
        world.do(event)
    world.do(claim)
    once = copy.deepcopy(world.path)
    row, records = SCHOOLS[claim]
    kept = {*listed(once), (once.get(gp.CURRENT) or {}).get("snapshotId")}
    # Every record of the school's is there: its choices, as they are or as a copy, and each saved route.
    assert {key for key in records if key != f"school-{row['id']}"} <= kept
    assert names(once) == names(row["path"]) or names(row["path"]) in [world.saved[key] for key in kept if key in records]
    assert with_school_path(once, copy.deepcopy(row)) == once


def _shape(world):
    """States that look alike to the page."""
    chosen, current = names(world.chosen), world.path.get(gp.CURRENT)
    rows = []
    for entry in world.path.get(gp.VERSIONS) or []:
        saved = world.saved[entry["snapshotId"]]
        rows.append((gp._kind(entry), entry is current or entry == current, saved[0] == chosen[0], saved[1] == chosen[1],
                     bool(saved[1]), "university" in entry["reportPathContext"]))
    left_behind = bool(current) and gp.of_another_programme(current, world.path)
    return (tuple(map(bool, chosen)), bool(current), left_behind, tuple(sorted(set(rows))))


def _fixture():
    states, seen = [], set()
    for length in (1, 2, 3):
        for order in itertools.product(EVENTS, repeat=length):
            world = World()
            for event in order:
                world.do(event)
            if not world.path or (shape := _shape(world)) in seen:
                continue
            seen.add(shape)
            answers = {}
            for snapshot_id in (None, *listed(world.path)):
                own = world.path if snapshot_id is None else student._path_with_selected_learning_snapshot(world.path, snapshot_id)
                answers[snapshot_id or ""] = {"says": names(own), "ready": report(world.path, snapshot_id) is not None}
            states.append({"after": " > ".join(order), "path": gp.path_for_client(world.path), "records": answers})
    return json.loads(json.dumps(states))


def test_the_pages_fixture_is_what_the_server_stores_and_answers_now():
    states = _fixture()
    if os.environ.get("UPDATE_MY_WORLD_FIXTURE"):
        FIXTURE.parent.mkdir(exist_ok=True)
        FIXTURE.write_text(json.dumps(states, separators=(",", ":")).replace('{"after"', '\n{"after"') + "\n")
    assert json.loads(FIXTURE.read_text()) == states


def test_a_social_sciences_route_names_its_own_field_and_says_only_what_it_knows():
    choices = {"programme": SOC, "university": UNI["one"], "requirements": {"of": "one"}}
    route = snapshot("mine", choices, kept=True, social_sciences=True)
    path = {**choices, gp.CURRENT: route, gp.VERSIONS: [route]}
    # The path names no field: the route is still the one of these choices.
    assert gp.fits_choices(route, path)
    assert gp.own_context(route, path)["requirements"] == {"of": "one"}
    # A university it does record is not joined with the entry requirements of another one.
    route = {**route, "reportPathContext": {**route["reportPathContext"], "university": UNI["two"]}}
    own = gp.own_context(route, {**choices, gp.VERSIONS: [route]})
    assert (own["university"], own["requirements"]) == (UNI["two"], None)


def test_a_school_route_whose_university_changed_around_it_gives_both_records():
    """An older app kept the route, also as a version, when the university changed."""
    saved = snapshot("now", {"programme": SOC, "university": UNI["one"]}, kept=True)
    row = {"id": "a", "path": {"programme": SOC, "university": UNI["two"], gp.CURRENT: saved, gp.VERSIONS: [saved]}}
    path = with_school_path({"programme": LAW}, row)
    shown = {key: names(student._path_with_selected_learning_snapshot(path, key)) for key in listed(path)}
    assert shown == {"now": ("Sociology", "University one", ()), "school-a": ("Sociology", "University two", ())}


def test_a_route_left_behind_without_stacks_is_not_lost_with_the_next_save():
    left = {"snapshotId": "left", "reportPathContext": {"programme": LAW}}
    path = with_school_path({"programme": CS}, {"id": "a", "path": {"programme": SOC, gp.CURRENT: left}})
    assert set(listed(gp.merge_paths(path, {"programme": CS}))) == {"left", "school-a"}
