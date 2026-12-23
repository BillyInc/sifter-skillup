"""What a school's class list covers of one programme's O-level rule.

The existing subject matcher decides whether the rule is met. This only turns
its answer into words a student can be shown, and falls back to "needs
checking" whenever the answer is not certain. Nothing here scores or ranks.

It reads one thing itself: which subjects belong to which of a rule's linked
groups. The matcher's text joins those groups, and so loses which are still open.
"""

from __future__ import annotations

import re
from typing import Any, Optional

from database import db

# Subjects the catalogue holds twice under close names. Elsewhere the app reads
# each pair as one subject, but only the school can say which one it teaches.
_CLOSE_NAMES = (
    ("agriculture", "agricultural science"),
    ("book keeping", "principles of accounts"),
)
_TWIN = {a: b for pair in _CLOSE_NAMES for a, b in (pair, pair[::-1])}

_CHOOSE = re.compile(r"^(\d+) from: (.+)$", re.S)
_LINKED = re.compile(r"^(\d+) distinct subjects? from: ")
_MORE = re.compile(r"^(\d+) more \w+ subjects?$")


def norm(name: str) -> str:
    """The matcher's own subject key."""
    value = re.sub(r"[^a-z0-9]+", " ", name.strip().lower().replace("&", "and"))
    return re.sub(r"\s+", " ", value).strip()


def _split_names(text: str, known: list[str]) -> list[str]:
    """Split "A, B" on commas, except inside a subject whose name has one."""
    held = [name for name in known if ", " in name]
    for i, name in enumerate(held):
        text = text.replace(name, f"\x00{i}\x00")
    parts = [part.strip() for part in text.split(", ") if part.strip()]
    for i, name in enumerate(held):
        parts = [part.replace(f"\x00{i}\x00", name) for part in parts]
    return list(dict.fromkeys(parts))


def _svc():
    return db.get_service_client().schema("skillup_dev")


# Groups of a rule that no single subject may fill twice: how many subjects each
# one takes, and its subjects as {matcher key: name}.
Linked = list[tuple[int, dict[str, str]]]


def _linked_groups(programme_id: str) -> Optional[list[Linked]]:
    """The linked groups of one programme's O-level rule, or None when it does
    not have exactly one rule. Raises when they cannot be read."""
    options = (
        _svc()
        .table("programme_subject_options")
        .select("id")
        .eq("jamb_programme_id", programme_id)
        .eq("exam_type", "olevel")
        .limit(2)
        .execute()
    ).data or []
    if len(options) != 1:
        return None
    items = (
        _svc()
        .table("programme_subject_option_items")
        .select(
            "group_key, min_from_group, distinct_group_key, subject_catalog(name, code)"
        )
        .eq("option_id", options[0]["id"])
        .eq("requirement_role", "one_of")
        .execute()
    ).data or []
    scopes: dict[str, dict[str, tuple[int, dict[str, str]]]] = {}
    for item in items:
        scope, key = item.get("distinct_group_key"), item.get("group_key")
        name = (item.get("subject_catalog") or {}).get("name")
        if scope and key and name:
            group = scopes.setdefault(scope, {}).setdefault(
                key, (int(item.get("min_from_group") or 1), {})
            )
            group[1][norm(name)] = name
    return [list(groups.values()) for groups in scopes.values()]


def _short(linked: Linked, listed: set[str]) -> int:
    """How many subjects these groups still need, by the matcher's own count."""
    from routes.student_pipeline_routes import _max_distinct_group_matches

    return sum(count for count, _ in linked) - _max_distinct_group_matches(
        [(count, set(names)) for count, names in linked], listed
    )


def _open_choices(linked: Linked, listed: set[str]) -> Optional[list[dict]]:
    """What would fill these groups. Every subject offered helps on its own, and
    any different subjects taken as described fill them. None when that cannot
    be said group by group."""
    short = _short(linked, listed)
    if short <= 0:
        return []
    names = {key: name for _, group in linked for key, name in group.items()}
    if short == 1:
        opens = [
            k for k in names if k not in listed and not _short(linked, listed | {k})
        ]
        parts = [(1, opens)]
    else:
        # A listed subject that two groups accept could count for either one.
        if any(sum(k in group for _, group in linked) > 1 for k in listed):
            return None
        parts = [
            (count - len(listed & set(group)), [k for k in group if k not in listed])
            for count, group in linked
        ]
        parts = [(count, opens) for count, opens in parts if count > 0]
    if any(len(opens) < count for count, opens in parts):
        return None
    out, seen = [], set()
    for count, opens in parts:
        choice = {
            "kind": "choose",
            "count": count,
            "from": sorted(map(names.get, opens)),
        }
        # A subject taken for one group does not count again for the next.
        if seen & set(opens):
            choice["other"] = True
        seen |= set(opens)
        out.append(choice)
    return out


def _needs_checking(reason: str) -> dict:
    return {
        "result": "needs_checking",
        "reason": reason,
        "missing": [],
        "namesDiffer": False,
    }


def class_result(
    *,
    subjects: list[str],
    list_complete: bool,
    meets_rule: bool,
    partial: Optional[dict[str, Any]],
    known_names: list[str],
) -> dict:
    """One class against one programme that has a usable rule.

    ``partial`` is the matcher's best partial answer, or None when it found no
    subject of the rule on the list."""
    if meets_rule:
        return {
            "result": "all_listed",
            "reason": None,
            "missing": [],
            "namesDiffer": False,
        }
    # An unfinished list never says a subject is absent.
    if not list_complete:
        return _needs_checking("list_not_finished")
    listed = {norm(name) for name in subjects}
    close = {_TWIN[name] for name in listed if name in _TWIN} - listed
    if partial is None:
        if close:
            return _needs_checking("names_differ")
        return {
            "result": "some_missing",
            "reason": None,
            "missing": [{"kind": "all"}],
            "namesDiffer": False,
        }

    missing: list[dict] = []
    differ, named, gap, linked = False, 0, 0, 0
    for text in partial.get("missingSubjects") or []:
        if more := _MORE.match(text):
            gap = int(more.group(1))
        elif joined := _LINKED.match(text):
            linked += int(joined.group(1))
        elif choose := _CHOOSE.match(text):
            count = int(choose.group(1))
            named += count
            pool = _split_names(choose.group(2), known_names)
            keys = {norm(n) for n in pool}
            # What the class already lists has been counted towards the rule.
            choices = [n for n in pool if norm(n) not in listed]
            # When the rule offers both names of a pair, they are two choices.
            near = [
                n for n in choices if norm(n) in close and _TWIN[norm(n)] not in keys
            ]
            if near:
                differ = True
                count -= len(near)
                choices = [n for n in choices if n not in near]
            if count <= 0:
                continue
            if len(choices) < count:  # the rule cannot be put in these words
                return _needs_checking("no_usable_rule")
            missing.append({"kind": "choose", "count": count, "from": choices})
        else:
            named += 1
            if norm(text) in close:
                differ = True
            else:
                missing.append({"kind": "subject", "name": text})
    if linked:
        scopes = _linked_groups(str(partial["jambProgrammeId"]))
        # The groups read here must be the ones the matcher has just counted.
        if scopes is None or sum(_short(s, listed) for s in scopes) != linked:
            return _needs_checking("no_usable_rule")
        for scope in scopes:
            keys = {key for _, group in scope for key in group}
            near = {key for key in close & keys if _TWIN[key] not in keys}
            choices = _open_choices(scope, listed | near)
            if choices is None:
                return _needs_checking("no_usable_rule")
            differ = differ or _short(scope, listed | near) < _short(scope, listed)
            missing += choices
        named += linked
    # The credit total counts the subjects named above too.
    if gap > named:
        missing.append({"kind": "more", "count": gap - named})
    if not missing:
        return _needs_checking("names_differ" if differ else "no_usable_rule")
    return {
        "result": "some_missing",
        "reason": None,
        "missing": missing,
        "namesDiffer": differ,
    }
