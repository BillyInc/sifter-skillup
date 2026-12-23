"""What a school's class list covers of one programme's O-level rule.

Pure: the existing subject matcher decides whether the rule is met. This only
turns its answer into words a student can be shown, and falls back to "needs
checking" whenever the answer is not certain. Nothing here scores or ranks.
"""

from __future__ import annotations

import re
from typing import Any, Optional

# Subjects the catalogue holds twice under close names. Elsewhere the app reads
# each pair as one subject, but only the school can say which one it teaches.
_CLOSE_NAMES = (
    ("agriculture", "agricultural science"),
    ("book keeping", "principles of accounts"),
)
_TWIN = {a: b for pair in _CLOSE_NAMES for a, b in (pair, pair[::-1])}

_CHOOSE = re.compile(r"^(\d+)(?: distinct subjects?)? from: (.+)$", re.S)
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
    differ, named, gap = False, 0, 0
    for text in partial.get("missingSubjects") or []:
        if more := _MORE.match(text):
            gap = int(more.group(1))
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
