"""Consent-gated selection capture and aggregate learning-interest reads."""
import hashlib
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional
from uuid import UUID, uuid4

import anyio.to_thread
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth import Auth
from database import db
from models import ResponseModel
from legal_versions import analytics_consent_is_current
from routes import provisioning_routes
from services.class_stage import compact_label
from university_names import full_name

router = APIRouter(prefix="/api/analytics/learning-interest", tags=["learning analytics"])
_SCHEMA = "skillup_dev"
_ENTITY_TYPES = {
    "programme", "institution", "domain", "area", "role", "method", "research_design",
    "skill", "competency", "knowledge", "method_item", "tool",
    "certification", "other_learning_item",
}
# Learner stages the app itself produces (SS class labels, starting-point user
# types). The client-sent ``learner_stage`` is mapped through this list; anything
# else is stored as NULL instead of as free text. JS1-JS3 are deliberately absent:
# a JS learner is never captured (see ``capture_learning_interest``).
_LEARNER_STAGES = frozenset({
    "ss1", "ss2", "ss3", "senior_secondary", "ss3_secondary", "jamb", "student",
    "undergraduate", "graduate", "professional", "skilled_worker",
})
# Unnumbered JS-family labels ("JS", "JSS", "Junior Secondary") still claim JS.
# Matched on the compacted label, so "Junior Sec", "jnr-sec" and "JSS one" are covered
# while "jamb", "jsss", "junior" and "Year 7" are not.
_BARE_JS_LABELS = frozenset({
    "js", "jss", "juniorsecondary", "juniorsecondaryschool", "juniorsec", "jnrsec",
    "jnrsecondary", "juniorhigh", "juniorhighschool",
    "jsone", "jstwo", "jsthree", "jssone", "jsstwo", "jssthree",
})
_SCHOOL_ROLES = {"owner", "institution_admin", "admin", "dean", "hod", "counsellor"}
_ANALYTICS_SCHEMA_ERROR_CODES = {"PGRST202", "PGRST204", "PGRST205", "42P01", "42703", "42883"}
_ANALYTICS_SETUP_MESSAGE = (
    "Learner-interest analytics is not ready yet. The database updates may be missing "
    "or the schema cache may need refreshing. Ask the system administrator to complete "
    "the analytics setup, then try again."
)


class LearningInterestEvent(BaseModel):
    event_id: UUID = Field(default_factory=uuid4)
    action: Literal["selection_added", "selection_removed", "selection_copied"]
    entity_type: str = Field(min_length=1, max_length=40)
    entity_id: str = Field(min_length=1, max_length=240)
    entity_label: str = Field(min_length=1, max_length=180)
    learner_stage: Optional[str] = Field(default=None, max_length=40)
    programme_id: Optional[str] = Field(default=None, max_length=180)
    institution_id: Optional[str] = Field(default=None, max_length=180)
    domain_id: Optional[str] = Field(default=None, max_length=100)
    area_id: Optional[str] = Field(default=None, max_length=180)
    role_id: Optional[str] = Field(default=None, max_length=180)
    route_label: str = Field(default="", max_length=420)
    selection_scope_id: Optional[str] = Field(default=None, min_length=1, max_length=500)
    method_ids: list[str] = Field(default_factory=list, max_length=30)
    design_ids: list[str] = Field(default_factory=list, max_length=30)


def _has_analytics_consent(user: dict) -> bool:
    return analytics_consent_is_current(user)


def _service():
    return db.get_service_client().schema(_SCHEMA)


def _prov():
    # provisioning_routes owns the JS-stage rules; reuse them, never copy them.
    return provisioning_routes


def _is_js_stage_label(value) -> bool:
    """True when a stage/class label names JS1-JS3 or the JS family ("js1",
    "JSS 1A", "Basic 8", "JS 1-3", bare "JS" / "Junior Secondary")."""
    if not isinstance(value, str) or not value.strip():
        return False
    prov = _prov()
    return (prov._class_stage_label(value) in prov._JS_LABELS
            or prov._normalise_org_type(value) in prov._JS_STAGES
            or compact_label(value) in _BARE_JS_LABELS)


def _normalise_learner_stage(raw) -> tuple[Optional[str], bool]:
    """Map the client-sent stage onto the allow-list.

    Returns ``(stage, claims_js)``. ``stage`` is None for free text or an unknown
    value; ``claims_js`` is True when the client labelled the event JS1-JS3.
    """
    if not isinstance(raw, str) or not raw.strip():
        return None, False
    if _is_js_stage_label(raw):
        return None, True
    key = raw.strip().lower().replace("-", "_").replace(" ", "_")
    if key in _LEARNER_STAGES:
        return key, False
    label = _prov()._class_stage_label(raw)
    return (label if label in {"ss1", "ss2", "ss3"} else None), False


def _learner_stage_status(user: dict) -> str:
    """Server-side stage check for the signed-in learner.

    Returns ``"js"`` (confirmed JS1-JS3), ``"unavailable"`` (the stage could not
    be determined) or ``"clear"``. Capture is allowed only for ``"clear"``, so a
    failed lookup still fails closed, but it is reported as a lookup failure and
    never as a JS learner. The starting-point read is done here, with its own
    try/except, because ``provisioning_routes._starting_point_js_ids`` swallows
    its errors and answers "JS" for every id, which cannot be told apart from a
    real JS learner.
    """
    if not isinstance(user, dict):
        _log.error("learning-interest stage lookup impossible: no user record")
        return "unavailable"
    user_id = str(user.get("id") or "")
    if not user_id:
        _log.error("learning-interest stage lookup impossible: user has no id")
        return "unavailable"
    try:
        prov = _prov()
        settings = user.get("settings")
        account_labels = [
            user.get("student_class"), user.get("provisioned_user_type"),
            settings.get("provisionedUserType") if isinstance(settings, dict) else None,
        ]
        if prov._user_holds_js_stage(user) or any(_is_js_stage_label(v) for v in account_labels):
            return "js"
        rows = (
            _service().table("student_starting_points")
            .select("user_id, user_type")
            .eq("user_id", user_id)
            .execute()
            .data
        ) or []
        if any(_is_js_stage_label(r.get("user_type")) for r in rows):
            return "js"
        return "clear"
    except Exception as exc:  # noqa: BLE001
        _log.error("learning-interest stage lookup failed: %s", type(exc).__name__)
        return "unavailable"


def _analytics_rpc(function_name: str, parameters: dict):
    """Return aggregate analytics or a clear setup response for missing schema.

    The global API handler intentionally hides unexpected provider failures.
    Translate only known missing-function/table/column responses here so an
    unapplied analytics migration is distinguishable from a generic outage.
    """
    try:
        return _service().rpc(function_name, parameters).execute().data
    except Exception as exc:
        if getattr(exc, "code", None) in _ANALYTICS_SCHEMA_ERROR_CODES:
            raise HTTPException(status_code=503, detail=_ANALYTICS_SETUP_MESSAGE) from exc
        raise


@router.post("/event", response_model=ResponseModel)
async def capture_learning_interest(
    event: LearningInterestEvent,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Store only explicit selection changes after analytics opt-in."""
    if not _has_analytics_consent(current_user):
        return ResponseModel(data={"tracked": False, "reason": "analytics_opt_out"})
    if event.entity_type not in _ENTITY_TYPES:
        raise HTTPException(status_code=422, detail="Unsupported learning selection type.")
    # Staff choose items while guiding a student. Those choices are not the staff
    # member's own interest, so they are not counted as a learner's.
    if current_user.get("account_type") in {"educator", "institution_admin"}:
        return ResponseModel(data={"tracked": False, "reason": "staff_account"})
    stage, claims_js = _normalise_learner_stage(event.learner_stage)
    # JS1-JS3 learners are minors: nothing is recorded for them, whatever the
    # client says. A JS label on a non-JS account is also dropped (fail closed).
    if claims_js:
        return ResponseModel(data={"tracked": False, "reason": "js_minor_not_tracked"})
    stage_status = _learner_stage_status(current_user)
    if stage_status == "js":
        return ResponseModel(data={"tracked": False, "reason": "js_minor_not_tracked"})
    if stage_status != "clear":
        # Fail closed: nothing is captured when the stage cannot be confirmed.
        return ResponseModel(data={"tracked": False, "reason": "stage_lookup_unavailable"})
    route_context = {
        "stage": stage,
        "programme": event.programme_id,
        "institution": event.institution_id,
        "domain": event.domain_id,
        "area": event.area_id,
        "role": event.role_id,
        "methods": sorted(set(event.method_ids)),
        "designs": sorted(set(event.design_ids)),
    }
    route_key = hashlib.sha256(
        json.dumps(route_context, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    selection_scope = event.selection_scope_id or json.dumps({
        "stage": stage,
        "programme": event.programme_id,
        "institution": event.institution_id,
        "domain": event.domain_id,
        "area": event.area_id,
        "role": event.role_id,
    }, sort_keys=True, separators=(",", ":"))
    selection_scope_key = hashlib.sha256(selection_scope.encode("utf-8")).hexdigest()
    row = {
        "event_id": str(event.event_id), "user_id": current_user["id"],
        "event_type": event.action, "entity_type": event.entity_type,
        "entity_id": event.entity_id, "entity_label": event.entity_label.strip(),
        "learner_stage": stage, "programme_id": event.programme_id,
        "institution_id": event.institution_id,
        "domain_id": event.domain_id, "area_id": event.area_id, "role_id": event.role_id,
        "method_ids": sorted(set(event.method_ids)), "design_ids": sorted(set(event.design_ids)),
        "route_key": route_key, "selection_scope_key": selection_scope_key,
        "route_label": event.route_label,
    }
    _service().table("learning_interest_events").upsert(
        row, on_conflict="event_id", ignore_duplicates=True
    ).execute()
    return ResponseModel(data={"tracked": True})


async def _aggregate(
    *, since: datetime, until: datetime, school_id: Optional[str],
    entity_type: Optional[str], domain_id: Optional[str], area_id: Optional[str],
    programme_id: Optional[str], institution_id: Optional[str],
    role_id: Optional[str], method_id: Optional[str], design_id: Optional[str],
    learner_stage: Optional[str], state: Optional[str] = None,
    item_type: Optional[str] = None, item_id: Optional[str] = None,
    affiliation_school_id: Optional[str] = None,
):
    if entity_type and entity_type not in _ENTITY_TYPES:
        raise HTTPException(status_code=422, detail="Unsupported filter type.")
    return _analytics_rpc("get_learning_interest_analytics", {
        "p_since": since.isoformat(), "p_until": until.isoformat(),
        "p_school_id": school_id,
        "p_entity_type": entity_type, "p_domain_id": domain_id,
        "p_area_id": area_id, "p_learner_stage": learner_stage,
        "p_programme_id": programme_id, "p_institution_id": institution_id,
        "p_role_id": role_id, "p_method_id": method_id, "p_design_id": design_id,
        "p_state": state, "p_item_type": item_type, "p_item_id": item_id,
        "p_affiliation_school_id": affiliation_school_id,
    })


_DENOMINATOR_PAGE = 1000
_DENOMINATOR_MAX_LEARNERS = 20000
_DENOMINATOR_CHUNK = 200
_log = logging.getLogger(__name__)


def _affiliated_student_ids(svc, school_id: str) -> Optional[set]:
    """Distinct student ids affiliated with one school, or None when the
    cohort is larger than the safety bound (a partial count must never be
    reported as a total)."""
    ids: set = set()
    start = 0
    while True:
        rows = (svc.table("student_affiliations").select("student_id")
                .eq("school_id", school_id).order("student_id")
                .range(start, start + _DENOMINATOR_PAGE - 1).execute().data or [])
        ids.update(str(r["student_id"]) for r in rows if r.get("student_id"))
        if len(ids) > _DENOMINATOR_MAX_LEARNERS:
            return None
        if len(rows) < _DENOMINATOR_PAGE:
            return ids
        start += _DENOMINATOR_PAGE


def _learner_denominators(school_id: Optional[str], affiliation_school_id: Optional[str]) -> dict:
    """Counts that give the aggregate numbers a denominator.

    affiliated_learners: distinct, non-deleted student accounts currently
      affiliated with the scope's school (and with the affiliation-school
      facet too, when both are set, matching how the aggregate RPC narrows
      its cohort).
    opted_in_learners: the subset of those whose account holds a CURRENT
      analytics opt-in (same rule as event capture). Withdrawn or stale
      consent is excluded. It says nothing about whether they selected
      anything.

    Both are exact (no minimum-cell suppression). Event-level filters
    (choice type, domain, route, stage, state...) do not narrow them: they
    describe the whole school cohort. None means "not computed": platform
    scope without a school facet, a read failure, or a cohort above the
    safety bound. Never a guess, never a fabricated zero.
    """
    unknown = {"affiliated_learners": None, "opted_in_learners": None}
    schools = [sid for sid in (school_id, affiliation_school_id) if sid]
    if not schools:
        return unknown
    try:
        svc = _service()
        cohort: Optional[set] = None
        for sid in dict.fromkeys(schools):
            ids = _affiliated_student_ids(svc, sid)
            if ids is None:
                return unknown
            cohort = ids if cohort is None else cohort & ids
        affiliated = 0
        opted_in = 0
        ordered = sorted(cohort or ())
        for i in range(0, len(ordered), _DENOMINATOR_CHUNK):
            rows = (svc.table("users").select("id, settings, is_deleted")
                    .in_("id", ordered[i:i + _DENOMINATOR_CHUNK]).execute().data or [])
            for user in rows:
                if user.get("is_deleted") is True:
                    continue
                affiliated += 1
                if analytics_consent_is_current(user):
                    opted_in += 1
        return {"affiliated_learners": affiliated, "opted_in_learners": opted_in}
    except Exception as exc:  # noqa: BLE001
        _log.warning("learning-interest denominators unavailable: %s", type(exc).__name__)
        return unknown


def _with_learner_denominators(data, school_id: Optional[str], affiliation_school_id: Optional[str]):
    """Add the denominator fields without touching any existing key."""
    if not isinstance(data, dict):
        return data
    return {**data, **_learner_denominators(school_id, affiliation_school_id)}


def _is_missing_seat_status(exc: Exception) -> bool:
    text = str(exc).lower()
    return "seat_status" in text and any(
        marker in text for marker in ("column", "schema cache", "does not exist", "not found")
    )


def _verified_seat_rows(user_id: str) -> list[dict]:
    """Active, verified seats with a school-analytics role (one row per seat)."""
    # Analytics scope needs an ACTIVE seat. Pending claims ('invited'), suspended
    # and revoked seats never count, even when their verified flag is set. Only a
    # schema that has no seat_status column at all falls back to the older lookup.
    try:
        memberships = (_service().table("institution_members").select("school_id, role, seat_status, verified")
                       .eq("user_id", user_id).eq("seat_status", "active")
                       .order("verified", desc=True).limit(100).execute().data or [])
    except Exception as exc:  # noqa: BLE001
        if not _is_missing_seat_status(exc):
            raise
        memberships = (_service().table("institution_members").select("school_id, role, verified")
                       .eq("user_id", user_id)
                       .order("verified", desc=True).limit(100).execute().data or [])
    return [
        row for row in memberships
        if row.get("role") in _SCHOOL_ROLES and row.get("school_id")
        and row.get("verified") is True and row.get("seat_status") in (None, "active")
    ]


def _verified_school_memberships(user_id: str) -> list[dict]:
    school_ids = list(dict.fromkeys(str(row["school_id"]) for row in _verified_seat_rows(user_id)))
    if not school_ids:
        return []
    schools = (_service().table("schools").select("id, name, official_name, institution_type")
               .in_("id", school_ids).execute().data or [])
    by_id = {str(row["id"]): row for row in schools if row.get("id")}
    return [{
        "school_id": school_id,
        "school_name": (by_id.get(school_id, {}).get("official_name")
                        or full_name(by_id.get(school_id, {})) or "Institution"),
        "institution_type": by_id.get(school_id, {}).get("institution_type") or "institution",
    } for school_id in school_ids if school_id in by_id]


def _scope_allows_js(user_id: str, school_id: str) -> bool:
    """JS1-JS3 analytics are visible only to a verified write-role seat in an
    explicit ``secondary_school``. Fails closed on any lookup problem, a missing
    or unknown organisation type, or an advisory (read-only) role."""
    try:
        prov = _prov()
        seats = [row for row in _verified_seat_rows(user_id)
                 if str(row["school_id"]) == str(school_id)
                 and row.get("role") in prov.PROVISIONING_WRITE_ROLES]
        if not seats:
            return False
        schools = (_service().table("schools").select("id, institution_type")
                   .in_("id", [str(school_id)]).execute().data or [])
        org_type = next((row.get("institution_type") for row in schools
                         if str(row.get("id")) == str(school_id)), None)
        return prov._org_allows_js_stages(org_type, org_type is not None)
    except Exception as exc:  # noqa: BLE001
        _log.warning("learning-interest JS scope lookup failed: %s", type(exc).__name__)
        return False


def _strip_js_stage_options(data, user_id: str, school_id: str):
    """Remove JS stage options from a filter-options payload unless the scope
    may see JS. Response shape is unchanged."""
    options = data.get("options") if isinstance(data, dict) else None
    if not isinstance(options, list):
        return data
    kept = [o for o in options if not (
        isinstance(o, dict) and o.get("filter_type") == "learner_stage"
        and (_is_js_stage_label(o.get("filter_id")) or _is_js_stage_label(o.get("filter_label"))))]
    if len(kept) == len(options) or _scope_allows_js(user_id, school_id):
        return data
    return {**data, "options": kept}


def _verified_school_id(user_id: str, requested_school_id: Optional[str] = None) -> Optional[str]:
    memberships = _verified_school_memberships(user_id)
    if requested_school_id:
        requested = str(requested_school_id)
        if any(row["school_id"] == requested for row in memberships):
            return requested
        raise HTTPException(status_code=403, detail="You do not have verified analytics access to that institution.")
    if not memberships:
        return None
    if len(memberships) > 1:
        raise HTTPException(status_code=422, detail="Choose an institution to view its analytics.")
    return memberships[0]["school_id"]


@router.get("/schools", response_model=ResponseModel)
async def learning_interest_school_options(current_user: dict = Depends(Auth.require_admin)):
    """List only verified institution scopes the current admin may analyse."""
    memberships = _verified_school_memberships(current_user["id"])
    if not memberships:
        raise HTTPException(status_code=403, detail="Verified school-owner analytics access is required.")
    return ResponseModel(data={"schools": memberships})


@router.get("/options", response_model=ResponseModel)
async def learning_interest_filter_options(
    q: str = Query(min_length=2, max_length=100),
    days: int = Query(default=365, ge=7, le=365),
    filter_type: Optional[str] = None,
    school_id: Optional[UUID] = None,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Return searchable labels only for the caller's authorized analytics scope."""
    if filter_type and filter_type not in (_ENTITY_TYPES | {"learner_stage", "state", "affiliation_school", "route_pattern"}):
        raise HTTPException(status_code=422, detail="Unsupported filter type.")

    if current_user.get("is_internal_staff") is not True:
        await Auth.require_admin(current_user)
        resolved_school_id = _verified_school_id(current_user["id"], str(school_id) if school_id else None)
        if not resolved_school_id:
            raise HTTPException(status_code=403, detail="Verified school-owner analytics access is required.")
    else:
        resolved_school_id = None

    until = datetime.now(timezone.utc)
    options = _analytics_rpc("get_learning_interest_filter_options", {
        "p_since": (until - timedelta(days=days)).isoformat(),
        "p_until": until.isoformat(),
        "p_school_id": resolved_school_id,
        "p_query": q.strip(),
        "p_filter_type": filter_type,
    })
    if resolved_school_id:
        options = _strip_js_stage_options(options, current_user["id"], resolved_school_id)
    return ResponseModel(data=options)


@router.get("", response_model=ResponseModel)
async def platform_learning_interest(
    days: int = Query(default=30, ge=7, le=365),
    entity_type: Optional[str] = None,
    domain_id: Optional[str] = None,
    area_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    institution_id: Optional[str] = None,
    role_id: Optional[str] = None,
    method_id: Optional[str] = None,
    design_id: Optional[str] = None,
    learner_stage: Optional[str] = None,
    state: Optional[str] = None,
    item_type: Optional[str] = None,
    item_id: Optional[str] = None,
    affiliation_school_id: Optional[UUID] = None,
    current_user: dict = Depends(Auth.require_internal_staff),
):
    until = datetime.now(timezone.utc)
    data = await _aggregate(since=until - timedelta(days=days), until=until,
                            school_id=None, entity_type=entity_type, domain_id=domain_id,
                            area_id=area_id, programme_id=programme_id,
                            institution_id=institution_id, role_id=role_id,
                            method_id=method_id, design_id=design_id,
                            learner_stage=learner_stage, state=state,
                            item_type=item_type, item_id=item_id,
                            affiliation_school_id=str(affiliation_school_id) if affiliation_school_id else None)
    # The denominator reads are synchronous and paginated (bounded at 20,000
    # learners), so keep them off the event loop.
    return ResponseModel(data=await anyio.to_thread.run_sync(
        _with_learner_denominators, data, None,
        str(affiliation_school_id) if affiliation_school_id else None))


@router.get("/school", response_model=ResponseModel)
async def school_learning_interest(
    days: int = Query(default=30, ge=7, le=365),
    school_id: Optional[UUID] = None,
    entity_type: Optional[str] = None,
    domain_id: Optional[str] = None,
    area_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    institution_id: Optional[str] = None,
    role_id: Optional[str] = None,
    method_id: Optional[str] = None,
    design_id: Optional[str] = None,
    learner_stage: Optional[str] = None,
    state: Optional[str] = None,
    item_type: Optional[str] = None,
    item_id: Optional[str] = None,
    affiliation_school_id: Optional[UUID] = None,
    current_user: dict = Depends(Auth.require_admin),
):
    resolved_school_id = _verified_school_id(current_user["id"], str(school_id) if school_id else None)
    if not resolved_school_id:
        raise HTTPException(status_code=403, detail="Verified school-owner analytics access is required.")
    if _is_js_stage_label(learner_stage) and not _scope_allows_js(current_user["id"], resolved_school_id):
        raise _prov()._js_not_allowed()
    until = datetime.now(timezone.utc)
    data = await _aggregate(since=until - timedelta(days=days), until=until,
                            school_id=resolved_school_id, entity_type=entity_type,
                            domain_id=domain_id, area_id=area_id, programme_id=programme_id,
                            institution_id=institution_id, role_id=role_id,
                            method_id=method_id, design_id=design_id,
                            learner_stage=learner_stage, state=state,
                            item_type=item_type, item_id=item_id,
                            affiliation_school_id=str(affiliation_school_id) if affiliation_school_id else None)
    return ResponseModel(data=await anyio.to_thread.run_sync(
        _with_learner_denominators, data, resolved_school_id,
        str(affiliation_school_id) if affiliation_school_id else None))
