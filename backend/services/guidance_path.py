"""One set of rules for saving a guidance path (``guidance_report_paths.path``).

The student PUT, the admin PUT and the version DELETE all write through
``write_path``, so a save can never quietly lose a route. The rules and the API
contract are in docs/GUIDANCE_PATH_SAVING.md.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Optional

from fastapi import HTTPException

CURRENT = "learningPlanSnapshot"
VERSIONS = "learningPlanSnapshots"
DELETED = "deletedLearningPlanSnapshotIds"
# Server-owned: never read from a request.
EVICTED = "evictedLearningPlanSnapshotIds"
# Only in responses: automatic copies, listed apart from the student's versions.
AUTOMATIC_VIEW = "automaticLearningPlanSnapshots"

MAX_STUDENT_VERSIONS = 20  # deliberate or unknown
MAX_AUTOMATIC_VERSIONS = 10
MAX_REMEMBERED_IDS = 500
MAX_ID_LENGTH = 180  # the report endpoint's limit for a version id
MAX_CONTINUES_IDS = 200
WRITE_RETRIES = 3

OUT_OF_DATE = (
    "This saved path has changed since you opened it. Load it again before saving."
)

# careerData.staleReplay.test.ts reads these names from this file.
_SINGLE_FIELDS = (
    "academicContext",
    "subjects",
    "programme",
    "university",
    "requirements",
    "universityRequirements",
    "discoveryDoor",
    "notes",
    "learningPlanSnapshot",
)
_LIST_FIELDS = ("domains", "subgroups", "roles", "learningFocus")
_BY_ROUTE_FIELDS = ("learningPlanRemovedIdsByRoute", "learningPlanOrderByRoute")
_CHECKPOINT_FIELDS = frozenset(
    {"academicContext", "subjects", "discoveryDoor", "resume"}
)
# Not choices: they differ between two saves of the same route.
# The app's list of its d078 keys is D078_PART in src/lib/d078SnapshotShape.ts.
_NOT_CHOICES = frozenset(
    {"snapshotId", "createdAt", "updatedAt", "keptAs", "share", "d078RouteTitle"}
)


# What a report reads from a saved route's ``reportPathContext``.
_ABOUT_THE_STUDENT = ("academicContext", "subjects")
_CONTEXT_LISTS = (
    "programmes",
    "domains",
    "subgroups",
    "roles",
    "learningFocus",
    "notes",
    "learningPlanRemovedIds",
)
_CONTEXT_FIELDS = (
    *_ABOUT_THE_STUDENT,
    "programme",
    "university",
    "requirements",
    "universityRequirements",
    "subjectMatch",
    *_BY_ROUTE_FIELDS,
    *_CONTEXT_LISTS,
)
_ADMISSION_FIELDS = ("university", "requirements", "universityRequirements")


def _unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


def _text_ids(value: Any) -> list[str]:
    """The non-blank strings of a list, trimmed, without repeats."""
    if not isinstance(value, list):
        return []
    return _unique(
        [item.strip() for item in value if isinstance(item, str) and item.strip()]
    )


def _id(snapshot: Any) -> str:
    value = snapshot.get("snapshotId") if isinstance(snapshot, dict) else None
    return value.strip() if isinstance(value, str) else ""


def _kind(snapshot: dict[str, Any]) -> str:
    """Clients copy whole snapshots, so a mark counts only on the version it names."""
    mark = snapshot.get("keptAs")
    if isinstance(mark, dict) and mark.get("snapshotId") == snapshot.get("snapshotId"):
        if mark.get("kind") in ("deliberate", "automatic"):
            return mark["kind"]
    return "unknown"


def _marked(snapshot: dict[str, Any], kind: str) -> dict[str, Any]:
    return {**snapshot, "keptAs": {"snapshotId": snapshot["snapshotId"], "kind": kind}}


def _same_choices(first: dict[str, Any], second: Any) -> bool:
    if not isinstance(second, dict):
        return False
    return all(
        first.get(key) == second.get(key)
        for key in (first.keys() | second.keys()) - _NOT_CHOICES
    )


def _as_recorded_in(stored: dict[str, Any], item: dict[str, Any]) -> dict[str, Any]:
    """``stored`` without the context an automatic copy was given when it was made."""
    context, sent = _dict(stored.get("reportPathContext")), item.get("reportPathContext")
    recorded = {key: value for key, value in context.items() if key in _dict(sent)}
    return {**stored, "reportPathContext": recorded if sent is not None else None}


def _dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _same_entry(first: Any, second: Any) -> bool:
    """The same programme or university: known by one of its ids, or by its name."""

    def known_by(entry: dict[str, Any], *keys: str) -> set[str]:
        return {str(entry[key]).strip().casefold() for key in keys if entry.get(key)}

    a, b = _dict(first), _dict(second)
    ids = ("id", "jambProgrammeId", "jamb_programme_id")
    return bool(
        known_by(a, *ids) & known_by(b, *ids)
        or known_by(a, "name") & known_by(b, "name")
    )


def _named(entry: Any) -> bool:
    return bool(_dict(entry).get("id") or _dict(entry).get("name"))


def of_another_programme(snapshot: Any, path: dict[str, Any]) -> bool:
    """This saved route names a programme, and it is not the one chosen now."""
    named = _dict(_dict(snapshot).get("reportPathContext")).get("programme")
    chosen = path.get("programme")
    return (
        bool(_dict(named).get("name"))
        and _named(chosen)
        and not _same_entry(named, chosen)
    )


def fits_choices(
    snapshot: Any, path: dict[str, Any], *, exactly: bool = False
) -> bool:
    """Nothing this saved route records differs from the choices in ``path``.

    ``exactly``: what it left out was not chosen, so it must be missing there too.
    """
    if of_another_programme(snapshot, path):
        return False
    if not _named(path.get("programme")):
        return True  # the path names no programme of its own
    context = _dict(_dict(snapshot).get("reportPathContext"))
    social_sciences = bool(_dict(snapshot).get("d078SelectionsByRoute"))
    if social_sciences or not context:
        exactly = False  # it leaves out what it does not know
    if "university" in context or exactly:
        saved, chosen = context.get("university"), path.get("university")
        if _named(saved) != _named(chosen) or (
            _named(saved) and not _same_entry(saved, chosen)
        ):
            return False

    def ids(value: Any) -> set[str]:
        entries = value if isinstance(value, list) else []
        found = {str(item.get("id")) for item in entries if isinstance(item, dict)}
        # A Social Sciences route names its own field, which is not always in the path.
        return found - {"D078"} if social_sciences else found

    return all(
        ids(context.get(key)) == ids(path.get(key))
        for key in ("domains", "subgroups", "roles")
        if key in context or exactly
    )


def context_from(
    path: dict[str, Any], fields: tuple[str, ...] = _CONTEXT_FIELDS
) -> dict[str, Any]:
    """The choices of ``path`` as a route's context; other than ``fields`` stays empty."""
    empty = {key: [] if key in _CONTEXT_LISTS else None for key in _CONTEXT_FIELDS}
    return {
        **empty,
        **{key: path[key] for key in fields if path.get(key) is not None},
    }


def own_context(snapshot: dict[str, Any], path: dict[str, Any]) -> dict[str, Any]:
    """Everything a report of this one saved route reads, with every field present.

    A field the route did not record is empty, never what the student chose later.
    Taken from ``path`` are only: the student's class and subjects; everything, when
    this is the current route and ``path`` holds its choices; and the university of a
    Social Sciences route of the same programme, which older apps left out of it.
    """
    context = _dict(snapshot.get("reportPathContext"))
    current = snapshot is path.get(CURRENT) or (
        bool(_id(snapshot)) and _id(snapshot) == _id(path.get(CURRENT))
    )
    if current and fits_choices(snapshot, path):
        gaps: tuple[str, ...] = _CONTEXT_FIELDS
    elif (
        snapshot.get("d078SelectionsByRoute")
        and "university" not in context
        and _same_entry(context.get("programme"), path.get("programme"))
    ):
        gaps = (*_ABOUT_THE_STUDENT, *_ADMISSION_FIELDS)
    else:
        gaps = _ABOUT_THE_STUDENT
    return {**context_from(path, gaps), **context}


def _versions(history: Any) -> list[dict[str, Any]]:
    """The usable versions, oldest first; the newest copy of a repeated id wins."""
    if not isinstance(history, list):
        return []
    by_id: dict[str, dict[str, Any]] = {}
    for item in reversed(history[-100:]):
        if _id(item) and isinstance(item.get("stacks"), list):
            by_id.setdefault(_id(item), item)
    return list(reversed(by_id.values()))


def _limit(versions: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[str]]:
    """Apply the two separate limits. Returns what is kept and the ids pushed out.

    Automatic copies come first in the list because older code keeps the last 20.
    """
    automatic = [item for item in versions if _kind(item) == "automatic"]
    own = [item for item in versions if _kind(item) != "automatic"]
    unknown = [item for item in own if _kind(item) == "unknown"]
    deliberate = [item for item in own if _kind(item) == "deliberate"]
    dropped = {
        _id(item)
        for item in [
            *automatic[: max(0, len(automatic) - MAX_AUTOMATIC_VERSIONS)],
            *[*unknown, *deliberate][: max(0, len(own) - MAX_STUDENT_VERSIONS)],
        ]
    }
    kept = [item for item in [*automatic, *own] if _id(item) not in dropped]
    return kept, [_id(item) for item in versions if _id(item) in dropped]


def clean_path(path: dict[str, Any], *, full_resume: bool = False) -> dict[str, Any]:
    """Keep the known fields of a path; anything else a client sends is dropped.

    A student's resume checkpoint keeps only its small vocabulary. An
    administrator's (``full_resume``) also holds the unfinished conversation.
    """
    out = {key: path[key] for key in _SINGLE_FIELDS if path.get(key) is not None}
    for key in _LIST_FIELDS:
        if isinstance(path.get(key), list):
            out[key] = [item for item in path[key] if isinstance(item, dict)]
    if isinstance(path.get(DELETED), list):
        out[DELETED] = _text_ids(path[DELETED])[-MAX_REMEMBERED_IDS:]
    deleted = set(out.get(DELETED, []))
    if isinstance(path.get(VERSIONS), list):
        out[VERSIONS] = _limit(
            [item for item in _versions(path[VERSIONS]) if _id(item) not in deleted]
        )[0]
    if _id(out.get(CURRENT)) in deleted:
        del out[CURRENT]
    removed_ids = path.get("learningPlanRemovedIds")
    if isinstance(removed_ids, list):
        out["learningPlanRemovedIds"] = [
            item for item in removed_ids if isinstance(item, str) and item.strip()
        ]
    for key in _BY_ROUTE_FIELDS:
        if isinstance(path.get(key), dict):
            out[key] = {
                route: [
                    item for item in values if isinstance(item, str) and item.strip()
                ]
                for route, values in path[key].items()
                if isinstance(route, str) and route.strip() and isinstance(values, list)
            }
    resume = path.get("resume")
    if full_resume:
        if resume is not None:
            out["resume"] = resume
    elif isinstance(resume, dict):
        checkpoint = {
            key: resume[key]
            for key in ("stage", "status", "mode")
            if isinstance(resume.get(key), str) and resume[key].strip()
        }
        if checkpoint:
            out["resume"] = checkpoint
    return out


def is_resume_checkpoint(path: dict[str, Any]) -> bool:
    """The admin autosave of unfinished guidance: it never loaded the rest of the path.

    To clear a field an admin page sends it (empty or null), which makes this a full save.
    """
    resume = path.get("resume")
    return (
        isinstance(resume, dict)
        and resume.get("status") == "in_progress"
        and path.keys() <= _CHECKPOINT_FIELDS
    )


def merge_checkpoint(
    existing: dict[str, Any], incoming: dict[str, Any]
) -> dict[str, Any]:
    """Change only the checkpoint's own fields."""
    return {**existing, **clean_path(incoming, full_resume=True)}


def merge_paths(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    *,
    full_resume: bool = False,
    continues: frozenset[str] = frozenset(),
) -> dict[str, Any]:
    """The path to store when ``incoming`` is saved over ``existing``.

    Ordinary fields are replaced, so leaving one out clears it. The current route
    and the versions are not: leaving them out keeps them.
    """
    result = clean_path(incoming, full_resume=full_resume)
    for key in (CURRENT, VERSIONS, DELETED):
        result.pop(key, None)

    removed = _text_ids(existing.get(DELETED))
    versions = {
        _id(item): item
        for item in _versions(existing.get(VERSIONS))
        if _id(item) not in removed
    }
    current = existing.get(CURRENT)
    if not isinstance(current, dict) or _id(current) in removed:
        current = None

    # Only DELETE removes something that is stored. A client may still report
    # removals this row does not know about, so those stay removed.
    stored_ids = {*versions, _id(current)}
    reported = [
        item for item in _text_ids(incoming.get(DELETED)) if item not in stored_ids
    ]
    deleted = _unique([*[item for item in reported if item not in removed], *removed])[
        -MAX_REMEMBERED_IDS:
    ]
    evicted = _text_ids(existing.get(EVICTED))

    for item in _versions(incoming.get(VERSIONS)):
        snapshot_id, deliberate = _id(item), _kind(item) == "deliberate"
        stored = versions.get(snapshot_id)
        if stored is not None:
            # The stored copy wins; saving the same choices deliberately protects it.
            if (
                deliberate
                and _kind(stored) != "deliberate"
                and _same_choices(_as_recorded_in(stored, item), item)
            ):
                del versions[snapshot_id]
                versions[snapshot_id] = _marked(stored, "deliberate")
        elif snapshot_id not in deleted and snapshot_id not in evicted:
            plain = {key: value for key, value in item.items() if key != "keptAs"}
            versions[snapshot_id] = (
                _marked(plain, "deliberate") if deliberate else plain
            )

    sent = incoming.get(CURRENT)
    if CURRENT in incoming and sent is None:
        following = None  # an explicit null clears it
    elif isinstance(sent, dict) and _id(sent) not in deleted:
        following = _with_bounded_mark(sent)
    else:
        following = current

    kept, dropped = _limit(list(versions.values()))
    current_id = _id(current)
    if (
        current is not None
        and following is not current
        and not (
            current_id
            and (
                current_id in continues
                or current_id == _id(following)
                or any(_id(item) == current_id for item in kept)
            )
        )
        and not _same_choices(current, following)
    ):
        stacks = current.get("stacks")
        copy = {
            **current,
            "snapshotId": current_id or f"kept-{uuid.uuid4()}",
            "stacks": stacks if isinstance(stacks, list) else [],
            # The choices around it are replaced too, so the copy takes its own along.
            "reportPathContext": own_context(current, existing),
        }
        kept, more = _limit([*kept, _marked(copy, "automatic")])
        dropped += more

    if following is not None:
        result[CURRENT] = following
    if kept or VERSIONS in existing:
        result[VERSIONS] = kept
    result[DELETED] = deleted
    evicted = _unique(
        [*evicted, *[item for item in dropped if len(item) <= MAX_ID_LENGTH]]
    )
    if evicted:
        result[EVICTED] = evicted[-MAX_REMEMBERED_IDS:]
    return result


def _with_bounded_mark(snapshot: dict[str, Any]) -> dict[str, Any]:
    """Keep the current route as sent (offline replay compares it), without a malformed mark."""
    mark = snapshot.get("keptAs")
    if mark is None or (
        isinstance(mark, dict)
        and mark.keys() == {"snapshotId", "kind"}
        and isinstance(mark["snapshotId"], str)
        and len(mark["snapshotId"]) <= MAX_ID_LENGTH
        and mark["kind"] in ("deliberate", "automatic")
    ):
        return snapshot
    return {key: value for key, value in snapshot.items() if key != "keptAs"}


def delete_version(path: dict[str, Any], snapshot_id: str) -> dict[str, Any]:
    """Remove a version, the current route, or both when they share the id."""
    result = clean_path(path)
    history = result.get(VERSIONS, [])
    is_current = _id(result.get(CURRENT)) == snapshot_id
    if not is_current and not any(_id(item) == snapshot_id for item in history):
        raise HTTPException(
            status_code=404, detail="That saved learning plan was not found."
        )
    result[VERSIONS] = [item for item in history if _id(item) != snapshot_id]
    if is_current:
        # An automatic copy is a route the student already moved on from. A version
        # with other choices than the current ones is not the current route either.
        own = [
            item
            for item in result[VERSIONS]
            if _kind(item) != "automatic" and fits_choices(item, result, exactly=True)
        ]
        if own:
            result[CURRENT] = own[-1]
        else:
            del result[CURRENT]
    result[DELETED] = _unique([*result.get(DELETED, []), snapshot_id])[
        -MAX_REMEMBERED_IDS:
    ]
    if path.get(EVICTED):
        result[EVICTED] = path[EVICTED]
    return result


def path_for_client(path: Any) -> dict[str, Any]:
    """A stored path as the API returns it.

    Automatic copies are listed on their own: today's app opens and prints the
    last entry of ``learningPlanSnapshots``, which must stay the student's own.
    """
    if not isinstance(path, dict):
        return {}
    out = {key: value for key, value in path.items() if key != EVICTED}
    history = path.get(VERSIONS)
    if isinstance(history, list):
        own: list[Any] = []
        automatic: list[Any] = []
        for item in history:
            (
                automatic
                if isinstance(item, dict) and _kind(item) == "automatic"
                else own
            ).append(item)
        out[VERSIONS] = own
        if automatic:
            out[AUTOMATIC_VIEW] = automatic
    return out


def _time(value: Any) -> Optional[datetime]:
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def read_continues(value: Any) -> frozenset[str]:
    """The validated ``continuesSnapshotIds`` of a save; absent means "does not continue"."""
    if value is None:
        return frozenset()
    if (
        not isinstance(value, list)
        or len(value) > MAX_CONTINUES_IDS
        or not all(
            isinstance(item, str) and 0 < len(item.strip()) <= MAX_ID_LENGTH
            for item in value
        )
    ):
        raise HTTPException(
            status_code=422,
            detail=f"continuesSnapshotIds must be a list of up to {MAX_CONTINUES_IDS} version ids.",
        )
    return frozenset(item.strip() for item in value)


def read_expected(value: Any) -> Optional[datetime]:
    """The validated ``expectedUpdatedAt`` of a save; absent means "do not check"."""
    if value is None:
        return None
    parsed = _time(value) if isinstance(value, str) and len(value) <= 64 else None
    if parsed is None:
        raise HTTPException(
            status_code=422,
            detail="expectedUpdatedAt must be the updatedAt of a saved path.",
        )
    return parsed


def write_path(
    svc: Any,
    student_id: str,
    actor_id: str,
    build: Callable[[dict[str, Any]], dict[str, Any]],
    *,
    source: Optional[str] = None,
    expected: Optional[datetime] = None,
) -> dict[str, Any]:
    """Store ``build(stored path)`` only over the row it was built from.

    If another save got in between, read again and rebuild. Raises when that
    keeps happening, or 409 when the row is not the one the client expected.
    ``source`` None keeps the row's own.
    """
    for _ in range(1 + WRITE_RETRIES):
        rows = (
            svc.table("guidance_report_paths")
            .select("id, path, source, updated_at")
            .eq("student_id", student_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        row = rows[0] if rows else {}
        if expected is not None and _time(row.get("updated_at")) != expected:
            raise HTTPException(status_code=409, detail=OUT_OF_DATE)
        stored = row.get("path")
        values = {
            "created_by": actor_id,
            "source": source or row.get("source") or "explore",
            "path": build(stored if isinstance(stored, dict) else {}),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        table = svc.table("guidance_report_paths")
        if rows:
            saved = (
                table.update(values)
                .eq("student_id", student_id)
                .eq("updated_at", row["updated_at"])
                .execute()
                .data
            )
        else:
            try:
                saved = (
                    table.insert({"student_id": student_id, **values}).execute().data
                )
            except Exception as exc:
                if getattr(exc, "code", None) != "23505":
                    raise
                saved = None  # another first save got there before this one
        if saved:
            return {
                **values,
                "id": saved[0].get("id"),
                "updated_at": saved[0].get("updated_at") or values["updated_at"],
            }
    raise RuntimeError("guidance path kept changing while it was being saved")
