"""Saved career plans: validation, stored form, target lookup and purge.

A plan is one ``skillup_dev.user_notes`` row with the reserved
``entity_type = 'career_plan'`` and JSON ``{"revision", "plan"}`` in ``body``.
No other column carries plan content.

Rules the callers rely on:

- Everything a person typed is private to them. Never log a plan, a body or the
  text of a database error (it can quote the failing row): log the type only.
- Unknown fields are refused, never dropped. There is deliberately no field for
  a score, match, readiness, deadline or likelihood.
- The notes endpoints must hide and refuse these rows (``is_plan_type``).
"""
import json
import re
import unicodedata
from datetime import datetime, timezone
from typing import Any, Optional

from d078_guided_areas import d078_guided_area_data, d078_role_routes_for_key
from database import db
from logger import log

PLAN_ENTITY_TYPE = "career_plan"
SCHEMA_VERSION = 1
MAX_PLANS_PER_USER = 20
MAX_BODY_BYTES = 8 * 1024
MAX_TITLE = 80
MAX_ROLE = 60
MAX_ITEMS = 12
MAX_ITEM = 40
MAX_NAME = 200
MAX_TARGET_ID = 200

STATES = ("active", "paused", "closed")
TARGET_KINDS = ("role", "domain", "subgroup")
# The kind fixes whose plan it is, so a snapshot can never change user type.
KIND_USER_TYPE = {
    "graduate_programme": "graduate",
    "graduate_skills": "graduate",
    "role_growth": "professional",
    "career_transition": "professional",
}
CHANGEABLE = ("title", "state", "startingContext", "target", "toExplore")

_SCHEMA = "skillup_dev"
_HIDDEN_STATES = {"review_only", "excluded", "audit_only"}
_UUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", re.I)


class PlanError(ValueError):
    """A plan the person can correct. The message never repeats their text."""


class NewerPlan(PlanError):
    """Stored by a later version of the format."""


def is_plan_type(value: Any) -> bool:
    return isinstance(value, str) and value.strip().lower() == PLAN_ENTITY_TYPE


def as_uuid(value: Any) -> Optional[str]:
    return value.lower() if isinstance(value, str) and _UUID.fullmatch(value) else None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ── Text ──────────────────────────────────────────────────────

_LINK = re.compile(r"(https?:|www\.|\w\.(com|net|org|edu|ng|io|co|me|ly)\b|\w//)", re.I | re.A)


def looks_like_contact_detail(text: str) -> bool:
    """Same rule as ``looksLikeContactDetail`` in src/lib/juniorSecondary.ts."""
    if "@" in text or _LINK.search(text) or re.search(r"[0-9]{6,}", text):
        return True
    for run in re.findall(r"\+?[0-9][0-9\s().+-]*[0-9]", text):
        groups = [g for g in re.findall(r"[0-9]+", run) if not re.fullmatch(r"(19|20)[0-9]{2}", g)]
        if len("".join(groups)) >= 7:
            return True
    return False


def _text(raw: Any, field: str, limit: int, *, contact: bool = True) -> str:
    if not isinstance(raw, str):
        raise PlanError(f"{field} must be text.")
    text = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", raw)).strip()
    if not text:
        raise PlanError(f"{field} cannot be empty.")
    if len(text) > limit:
        raise PlanError(f"{field} can be up to {limit} characters.")
    if any(unicodedata.category(ch).startswith("C") for ch in text):
        raise PlanError(f"{field} has characters we cannot use.")
    if contact and looks_like_contact_detail(text):
        raise PlanError(f"{field} cannot include phone numbers, email addresses or links.")
    return text


def _items(raw: Any, field: str, *, contact: bool) -> list[str]:
    if not isinstance(raw, list):
        raise PlanError(f"{field} must be a list.")
    seen: dict[str, str] = {}
    for value in raw:
        item = _text(value, f"Each item in {field}", MAX_ITEM, contact=contact)
        seen.setdefault(item.casefold(), item)
        if len(seen) > MAX_ITEMS:
            raise PlanError(f"{field} can have up to {MAX_ITEMS} items.")
    return list(seen.values())


def _object(raw: Any, field: str, required: tuple, optional: tuple = ()) -> dict:
    if not isinstance(raw, dict):
        raise PlanError(f"{field} must be an object.")
    if set(raw) - set(required) - set(optional):
        # The names are the client's own text, so they are not repeated.
        raise PlanError(f"{field} has a field that is not supported.")
    for key in required:
        if key not in raw:
            raise PlanError(f"{field} needs {key}.")
    return raw


def _choice(raw: Any, field: str, allowed) -> str:
    if not isinstance(raw, str) or raw not in allowed:
        raise PlanError(f"{field} is not a supported value.")
    return raw


def _optional_uuid(raw: Any, field: str) -> Optional[str]:
    if raw is None:
        return None
    value = as_uuid(raw)
    if not value:
        raise PlanError(f"{field} is not a valid id.")
    return value


# ── Plan ──────────────────────────────────────────────────────


def _context(raw: Any, *, contact: bool) -> dict:
    raw = _object(raw, "startingContext", ("userType",),
                  ("capturedAt", "programme", "currentRole", "capabilities"))
    user_type = _choice(raw["userType"], "userType", ("graduate", "professional"))
    captured = raw.get("capturedAt")
    if captured is not None:
        captured = _text(captured, "capturedAt", 40, contact=False)
    programme = raw.get("programme")
    if programme is not None:
        programme = _object(programme, "programme", ("name",), ("jambProgrammeId", "schoolId", "schoolName"))
        school = programme.get("schoolName")
        programme = {
            "jambProgrammeId": _optional_uuid(programme.get("jambProgrammeId"), "jambProgrammeId"),
            "name": _text(programme["name"], "Programme name", MAX_NAME, contact=contact),
            "schoolId": _optional_uuid(programme.get("schoolId"), "schoolId"),
            "schoolName": None if school is None else _text(school, "School name", MAX_NAME, contact=contact),
        }
    role = raw.get("currentRole")
    if role is not None:
        if user_type != "professional":
            raise PlanError("Only a professional plan can have a current role.")
        role = _text(role, "Current role", MAX_ROLE, contact=contact)
    return {
        "userType": user_type,
        "capturedAt": captured,
        "programme": programme,
        "currentRole": role,
        "capabilities": _items(raw.get("capabilities", []), "capabilities", contact=contact),
    }


def _target(raw: Any) -> Optional[dict]:
    if raw is None:
        return None
    raw = _object(raw, "target", ("kind", "id"), ("label", "domainId", "areaId"))
    kind = _choice(raw["kind"], "target kind", TARGET_KINDS)

    def ident(key: str) -> Optional[str]:
        value = raw.get(key)
        if value is None:
            return None
        if (not isinstance(value, str) or not value or value != value.strip() or len(value) > MAX_TARGET_ID
                or any(unicodedata.category(ch).startswith("C") for ch in value)):
            raise PlanError(f"target {key} is not a valid id.")
        return value

    out = {"kind": kind, "id": ident("id"), "label": None,
           "domainId": ident("domainId"), "areaId": ident("areaId")}
    if out["id"] is None:
        raise PlanError("target id is not a valid id.")
    if raw.get("label") is not None:
        out["label"] = _text(raw["label"], "target label", MAX_NAME, contact=False)
    if kind != "role" and out["areaId"]:
        raise PlanError("Only a role target can have an areaId.")
    if kind == "role":
        if out["id"].startswith("D078|"):
            if not out["areaId"]:
                raise PlanError("Choose a connected area for this role.")
        else:
            out["areaId"] = _optional_uuid(out["areaId"], "areaId")
    if kind == "domain" and out["domainId"] not in (None, out["id"]):
        raise PlanError("domainId does not match this target.")
    return out


def clean_plan(raw: Any, *, contact: bool = True) -> dict:
    """The plan in its one stored shape, or ``PlanError``.

    ``startingContext.capturedAt`` and ``target.label`` are written by the
    server. A client may send back the values it was given; callers replace them.
    ``contact=False`` is only for rows already stored, so that a later change to
    the contact rule cannot make an old plan unreadable.
    """
    if isinstance(raw, dict):
        version = raw.get("schemaVersion")
        if type(version) is int and version > SCHEMA_VERSION:
            raise NewerPlan("This version of the plan format is not supported.")
        if type(version) is not int or version != SCHEMA_VERSION:
            raise PlanError("This version of the plan format is not supported.")
    raw = _object(raw, "plan", ("schemaVersion", "kind", "title", "startingContext"),
                  ("state", "target", "toExplore"))
    kind = _choice(raw["kind"], "kind", KIND_USER_TYPE)
    plan = {
        "schemaVersion": SCHEMA_VERSION,
        "kind": kind,
        "title": _text(raw["title"], "Title", MAX_TITLE, contact=contact),
        "state": _choice(raw.get("state", "active"), "state", STATES),
        "startingContext": _context(raw["startingContext"], contact=contact),
        "target": _target(raw.get("target")),
        "toExplore": _items(raw.get("toExplore", []), "toExplore", contact=contact),
    }
    context = plan["startingContext"]
    if context["userType"] != KIND_USER_TYPE[kind]:
        raise PlanError("This kind of plan does not fit that user type.")
    if kind == "graduate_programme" and not context["programme"]:
        raise PlanError("Add the programme this plan starts from.")
    if kind == "graduate_skills" and not context["capabilities"]:
        raise PlanError("Add at least one skill this plan starts from.")
    if kind == "role_growth" and not context["currentRole"]:
        raise PlanError("Add your current role.")
    if kind == "career_transition" and not (context["currentRole"] or context["capabilities"]):
        raise PlanError("Add your current role or at least one skill.")
    have = {item.casefold() for item in context["capabilities"]}
    if any(item.casefold() in have for item in plan["toExplore"]):
        raise PlanError("An item cannot be both something you use and something to explore.")
    return plan


def apply_changes(plan: dict, raw: Any) -> dict:
    """``plan`` with a PATCH applied and validated as a whole."""
    changes = _object(raw, "changes", (), CHANGEABLE)
    if not changes:
        raise PlanError("There is nothing to change.")
    return clean_plan({**plan, **changes})


def same_target(a: Optional[dict], b: Optional[dict]) -> bool:
    return _without_label(a) == _without_label(b)


def _without_label(target: Optional[dict]) -> Optional[dict]:
    return target and {k: v for k, v in target.items() if k != "label"}


def same_content(a: dict, b: dict) -> bool:
    """Equal apart from what the server writes. Decides whether a save is a retry."""
    def client_part(plan: dict) -> dict:
        context = {k: v for k, v in plan["startingContext"].items() if k != "capturedAt"}
        return {**plan, "startingContext": context, "target": _without_label(plan["target"])}

    return client_part(a) == client_part(b)


# ── Stored form ───────────────────────────────────────────────


def encode(revision: int, plan: dict) -> str:
    body = json.dumps({"revision": revision, "plan": plan}, ensure_ascii=False, separators=(",", ":"))
    if len(body.encode("utf-8")) > MAX_BODY_BYTES:
        raise PlanError("This plan is too long to save. Shorten some of the text.")
    return body


def decode(body: Any) -> tuple[int, dict]:
    """``(revision, plan)`` from a stored body, or ``PlanError`` if damaged."""
    try:
        stored = json.loads(body)
    except (TypeError, ValueError, RecursionError):
        raise PlanError("This plan cannot be read.") from None
    stored = _object(stored, "stored plan", ("revision", "plan"))
    revision = stored["revision"]
    if type(revision) is not int or revision < 1:
        raise PlanError("This plan cannot be read.")
    return revision, clean_plan(stored["plan"], contact=False)


# ── Targets ───────────────────────────────────────────────────


def catalogue_label(name: Any) -> str:
    """A catalogue name in the form ``clean_plan`` accepts, so it always reads back."""
    text = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(name)))
    return "".join(ch for ch in text if not unicodedata.category(ch).startswith("C")).strip()[:MAX_NAME].strip()


def _visible(row: Optional[dict]) -> bool:
    return bool(row) and not row.get("excluded") and (
        str(row.get("data_state") or "").strip().lower() not in _HIDDEN_STATES)


def _identity(value: Any) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").casefold()).strip()


def _rows_by(svc, table: str, column: str, values: set) -> dict[str, list[dict]]:
    # A quote or backslash would break PostgREST's in.(...) list; no catalogue
    # key contains one, so such an id is simply not found.
    wanted = sorted(v for v in values if v and '"' not in v and "\\" not in v)
    out: dict[str, list[dict]] = {}
    if wanted:
        # "*" like the detail pages: data_state is absent on some databases.
        for row in svc.table(table).select("*").in_(column, wanted).execute().data or []:
            out.setdefault(str(row.get(column)), []).append(row)
    return out


def resolve_targets(svc, targets: list[Optional[dict]]) -> list[dict]:
    """``{status, name, domainId, areaId}`` per target, using the detail pages' rules.

    One query per table however many plans there are. A failed lookup is
    ``unknown``, never ``unavailable``: the person must not be told that a
    target was removed because the catalogue could not be read.

    ``areaId`` is a role's area only once it is confirmed to be in the role's
    own field. Outside D078 the role page works without it, so an area that has
    since gone leaves the role available; a new target is refused on it.
    """
    def ids(kind: str) -> set:
        return {t["id"] for t in targets if t and t["kind"] == kind}

    failed: set[str] = set()

    def read(label: str, table: str, column: str, values: set) -> dict[str, list[dict]]:
        try:
            return _rows_by(svc, table, column, values)
        except Exception as exc:  # noqa: BLE001
            log.error("career plan target lookup failed", table=table, error=type(exc).__name__)
            failed.add(label)
            return {}

    d078: Optional[dict] = None
    if any(t and (t["id"].startswith(("D078|", "D078:"))) for t in targets):
        try:
            d078 = d078_guided_area_data()
        except Exception as exc:  # noqa: BLE001
            log.error("career plan D078 lookup failed", error=type(exc).__name__)
            failed.add("d078")

    roles = read("role", "domain_roles", "role_key", ids("role"))
    role_areas = {t["areaId"] for t in targets if t and t["kind"] == "role" and not t["id"].startswith("D078|")}
    areas = read("area", "domain_subgroups", "id",
                 {as_uuid(v) for v in ids("subgroup") | role_areas} - {None})
    parents = {str(r["domain_id"]) for rows in (*roles.values(), *areas.values())
               for r in rows if r.get("domain_id")}
    by_uuid = read("parent", "domains", "id", parents)
    keys = ids("domain") | ({"D078"} if any(t["id"].startswith("D078:") for t in targets if t) else set())
    by_key = read("domain", "domains", "domain_key", keys)

    def result(status: str, name: Any = None, domain_key: Any = None, area_id: Any = None) -> dict:
        return {"status": status, "name": name, "domainId": domain_key, "areaId": area_id}

    def with_parent(name: Any, parent: Optional[dict], lookup: str) -> dict:
        if lookup in failed:
            return result("unknown")
        if not name or not _visible(parent):
            return result("unavailable")
        return result("available", catalogue_label(name), parent.get("domain_key"))

    def one(target: Optional[dict]) -> dict:
        if target is None:
            return result("none")
        key = target["id"]
        if target["kind"] == "domain":
            row = (by_key.get(key) or [None])[0]
            return with_parent(row and row.get("name"), row, "domain")
        if target["kind"] == "subgroup":
            if key.startswith("D078:"):
                if d078 is None:
                    return result("unknown")
                area = next((a for a in d078["areas"] if a["id"] == key), None)
                return with_parent(area["name"], (by_key.get("D078") or [None])[0], "domain") \
                    if area else result("unavailable")
            if "area" in failed:
                return result("unknown")
            row = (areas.get(as_uuid(key) or "") or [None])[0]
            if not _visible(row):
                return result("unavailable")
            found = with_parent(row.get("label"), (by_uuid.get(str(row.get("domain_id"))) or [None])[0], "parent")
            # The seven reviewed areas replaced D078's database subgroups.
            return result("unavailable") if found["domainId"] == "D078" else found
        if "role" in failed:
            return result("unknown")
        rows = roles.get(key) or []
        if not rows or not _visible(rows[0]):
            return result("unavailable")
        if key.startswith("D078|"):
            if d078 is None:
                return result("unknown")
            routes = d078_role_routes_for_key(key)
            if (len(rows) != 1
                    or any(_identity(r.get("roleName")) != _identity(rows[0].get("role_name")) for r in routes)
                    or not any(r["areaId"] == target["areaId"] for r in routes)):
                return result("unavailable")
        found = with_parent(rows[0].get("role_name"),
                            (by_uuid.get(str(rows[0].get("domain_id"))) or [None])[0], "parent")
        area_id = target["areaId"]
        if found["status"] != "available" or not area_id:
            return found
        if not key.startswith("D078|"):
            if "area" in failed:
                return result("unknown")
            area = (areas.get(as_uuid(area_id) or "") or [None])[0]
            if not _visible(area) or str(area.get("domain_id")) != str(rows[0].get("domain_id")):
                return found
        return {**found, "areaId": area_id}

    return [one(t) for t in targets]


def purge_user_plans(user_id: str) -> None:
    """Delete every plan the user owns; their ordinary notes are not touched.

    Called from account deletion. Best effort, like the collections purge: hard
    delete removes the whole table's rows for the user and is the backstop.
    """
    try:
        (
            db.get_service_client().schema(_SCHEMA).table("user_notes").delete()
            .eq("user_id", user_id).eq("entity_type", PLAN_ENTITY_TYPE).execute()
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("Career plan purge skipped during deletion", error=type(exc).__name__)
