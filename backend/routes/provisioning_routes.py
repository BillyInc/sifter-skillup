# ============================================================
# Sifter LevelUp — Student Provisioning / Consent-Aware Roster
#
# The "school provisions a student account, prints a login card +
# career report, student later claims and owns it" model, plus
# consent-gated individual visibility for self-affiliated students.
#
# VISIBILITY RULE (enforced here, never on the client):
#   A student is INDIVIDUALLY visible to a school iff
#     (provisioned AND claim_state='unclaimed')  — school operates it
#     OR an ACTIVE student_consents row exists    — student agreed
#   Otherwise: counted in aggregates only (anonymous +1).
#
# PRIVACY:
#   - Uploaded documents are NEVER stored (handled transiently in
#     services/roster_extract.py). No documents table.
#   - Subjects/grades are not written to users or student_provision_drafts.
#     Generate-call subjects remain transient; an administrator's selected
#     subjects may be retained inside the account-scoped guidance resume
#     checkpoint so that the same student conversation can be reopened.
#
# Admin routes gated by Auth.require_admin. Student-side routes
# (claim/affiliate/consent) gated by Auth.get_current_user.
# ============================================================
import json
import threading
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, List, NamedTuple, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response

from pydantic import BaseModel, Field

from account_purge import hard_delete_learner_content
from auth import Auth
from auth_rate_limit import client_ip
from avatar_storage import UploadRateLimiter
from database import db
from earlier_sign_ins import can_sign_in_again
from logger import log
from models import ResponseModel
from routes.student_pipeline_routes import _path_with_selected_learning_snapshot
from services.roster_extract import ImageInput, extract_rows
from services.report_gen import (
    ReportContext,
    build_report_docx,
    build_report_html,
    build_login_card_html,
)
from services import guidance_path
from services.class_stage import JS_LABELS as _JS_LABELS, class_stage_label as _class_stage_label
from programme_names import plain_programme_name
from services.guidance_report import resolve_guidance_report_context
from services.organisation_status import STATUS_NOT_CHECKED, refuse_if_closed
from services.provisioning_reconcile import (
    MergeInProgress,
    MergeRefused,
    _stamp_is_fresh,
    merge_provisioned_into_student,
    normalize_stream,
    reconcile_school_merge_candidates,
)
from university_names import full_name

router = APIRouter(prefix="/api/provisioning", tags=["provisioning"])

_SCHEMA = "skillup_dev"
_K_ANON_THRESHOLD = 5
CAREER_REPORT_EXPORTS_ENABLED = True


def _require_career_report_exports_enabled() -> None:
    if not CAREER_REPORT_EXPORTS_ENABLED:
        raise HTTPException(
            status_code=410,
            detail="Career report export is disabled. Review and save guidance inside Sifter LevelUp.",
        )


_CLAIM_CODE_TTL_DAYS = 365
# Unambiguous alphabet for printed cards (no 0/O, 1/I/L).
_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
_CODE_LEN = 8
_CONSENT_SCOPES = {"progress", "contact", "full"}
_GUIDANCE_STREAMS = {"science", "commercial", "art", "technical"}
_GUIDANCE_LEARNER_TYPES = {
    "secondary_school": {"ss1", "ss2", "ss3"},
    # Tutorial centres and JAMB cafes prepare learners for both O-level and
    # UTME. "ss3" is the existing O-level starting point (final-year
    # secondary / O-level sitting); "jamb" is the UTME starting point.
    "tutorial_centre": {"ss3", "jamb"},
    "jamb_cafe": {"ss3", "jamb"},
    "university": {"undergraduate"},
}

# Starting points each organisation type may create. Secondary schools own the
# three secondary classes (bulk or single); tutorial centres and JAMB cafes own
# the O-level and UTME starting points. Universities create no accounts.
#
# JS1-JS3 are junior-secondary CLASS stages, not examination contexts. They are
# a secondary-school-only starting point: tutorial centres, JAMB cafes and
# universities must never create, import or hold them (see
# ``_validate_provisioning_type`` and ``_check_stage_class_agreement``).
_JS_STAGES = frozenset({"js1", "js2", "js3"})
_JS_STAGE_ORG_TYPES = frozenset({"secondary_school"})
_PROVISIONING_STAGES_BY_ORG = {
    "secondary_school": {"js1", "js2", "js3", "ss1", "ss2", "ss3"},
    "tutorial_centre": {"ss3", "jamb"},
    "jamb_cafe": {"ss3", "jamb"},
}


def _normalise_guidance_learner_type(value: Optional[str]) -> Optional[str]:
    """Normalize the learner-stage values used by admin guidance."""
    value = (value or "").strip().lower()
    return value if value in {"ss1", "ss2", "ss3", "jamb", "undergraduate"} else None


def _guidance_context_is_allowed(
    organisation_type: str,
    provisioned_type: Optional[str],
    student_class: Optional[str],
    stream: Optional[str],
) -> bool:
    """Keep admin guidance inside the organisation's learner scope.

    The client presents these choices, but the server must enforce them too:
    URLs and request bodies are not an authorization boundary. A missing stage
    or (for secondary schools) missing stream fails closed rather than being
    silently guessed.
    """
    allowed = _GUIDANCE_LEARNER_TYPES.get(organisation_type)
    if not allowed:
        return False
    learner_type = _normalise_guidance_learner_type(provisioned_type) or _normalise_guidance_learner_type(student_class)
    if learner_type not in allowed:
        return False
    if organisation_type == "secondary_school":
        return _clean_stream(stream) in _GUIDANCE_STREAMS
    return not (stream or "").strip()


def _guidance_visibility_is_allowed(
    provenance: Optional[str],
    claim_state: Optional[str],
    provisioning_school_id: Optional[str],
    school_id: str,
    has_active_consent: bool,
) -> bool:
    """Apply the individual-visibility rule at every admin guidance write."""
    return bool(
        provenance == "provisioned"
        and claim_state == "unclaimed"
        and provisioning_school_id == school_id
    ) or has_active_consent


def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _users():
    # users lives in the default (skillup_dev) schema — same client, no override.
    return db.get_service_client().table("users")


def _guidance_path_snapshot(path: dict[str, Any]) -> dict[str, Any]:
    """Keep report context plus the private admin resume checkpoint.

    ``resume`` is deliberately stored beside the selected path rather than in
    the user row. It lets an administrator reopen one student's unfinished
    conversation without treating an unfinished checkpoint as a completed
    report or exposing it to the student-side report resolver.
    """
    return guidance_path.clean_path(path, full_resume=True)


def _resolve_school_id(current_user: dict, requested_school_id: Optional[str] = None) -> Optional[str]:
    """The school the current admin/educator administers, via institution_members."""
    if requested_school_id:
        requested_school_id = requested_school_id.strip()
        if not requested_school_id:
            return None
        try:
            membership = (
                _svc()
                .table("institution_members")
                .select("school_id, seat_status")
                .eq("user_id", current_user["id"])
                .eq("school_id", requested_school_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            # Only an ACTIVE seat carries scope: pending claims, suspended and
            # revoked seats do not (a column-less schema reads as active).
            if membership and membership[0].get("seat_status") in (None, "active"):
                return requested_school_id
            return None
        except Exception as exc:  # noqa: BLE001
            # Older schemas may not have seat_status. Retry the scoped lookup,
            # but still reject an explicitly revoked seat if the field exists.
            log.warning("provisioning: selected organisation membership lookup retried", error=str(exc))
            error_text = str(exc).lower()
            if "seat_status" not in error_text or not any(
                marker in error_text
                for marker in ("column", "schema cache", "does not exist", "not found")
            ):
                return None
            try:
                membership = (
                    _svc()
                    .table("institution_members")
                    .select("school_id")
                    .eq("user_id", current_user["id"])
                    .eq("school_id", requested_school_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                return requested_school_id if membership else None
            except Exception as fallback_exc:  # noqa: BLE001
                log.warning("provisioning: selected organisation membership lookup failed", error=str(fallback_exc))
                return None
    try:
        res = (
            _svc()
            .table("institution_members")
            .select("school_id")
            .eq("user_id", current_user["id"])
            .eq("seat_status", "active")
            .order("verified", desc=True)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        # An empty result means "no active seat": never retry without the seat
        # filter, which is how a revoked admin used to resolve to the school.
        return res.data[0]["school_id"] if res.data else None
    except Exception as exc:  # noqa: BLE001
        error_text = str(exc).lower()
        if "seat_status" not in error_text or not any(
            marker in error_text
            for marker in ("column", "schema cache", "does not exist", "not found")
        ):
            log.warning("provisioning: active school lookup failed", error=str(exc))
            return None
        log.warning("provisioning: seat_status column missing, using the older lookup", error=str(exc))
    try:
        res = (
            _svc()
            .table("institution_members")
            .select("school_id")
            .eq("user_id", current_user["id"])
            .order("verified", desc=True)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if res.data:
            return res.data[0]["school_id"]
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: school lookup skipped", error=str(exc))
    return None


def _require_school(current_user: dict) -> str:
    school_id = _resolve_school_id(current_user)
    if not school_id:
        raise HTTPException(
            status_code=409,
            detail="Your account is not linked to a school yet. Complete institution verification first.",
        )
    return school_id


# Roles that may create, change or delete provisioned students, regenerate or
# print claim codes, and confirm merges. A read-only or advisory seat (data_viewer,
# counsellor, course_advisor, admissions_officer, hod, dean) may read the roster
# and guidance but never mints, prints or deletes student access.
PROVISIONING_WRITE_ROLES = frozenset(
    {"owner", "institution_admin", "admin", "educator", "provisioning_manager"}
)
# Guidance edits are also open to the advisory roles whose job is guidance.
GUIDANCE_WRITE_ROLES = PROVISIONING_WRITE_ROLES | frozenset(
    {"counsellor", "course_advisor", "hod", "dean"}
)


def _member_role(current_user: dict, school_id: str) -> Optional[str]:
    """The caller's role in this school (active seats only), or None."""
    try:
        rows = (
            _svc()
            .table("institution_members")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("school_id", school_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: member role lookup failed", error=str(exc))
        return None
    if not rows or rows[0].get("seat_status") not in (None, "active"):
        return None
    return rows[0].get("role") or current_user.get("account_type")


def _check_role(current_user: dict, school_id: str, allowed: frozenset) -> None:
    role = _member_role(current_user, school_id)
    if role not in allowed:
        log.warning("provisioning: role not allowed for this action", school_id=school_id, role=role)
        raise HTTPException(
            status_code=403,
            detail="Your role in this organisation cannot do this. Ask an owner or administrator.",
        )


def _require_school_role(current_user: dict, allowed: frozenset) -> str:
    """The caller's school, provided their ACTIVE seat holds one of ``allowed`` roles."""
    school_id = _require_school(current_user)
    _check_role(current_user, school_id, allowed)
    return school_id


def _require_open_organisation(school_id: str) -> None:
    """Refuse to add students or issue claim codes for a closed organisation.

    Called by every route that creates a draft, an account or a claim code, after
    the seat is checked. A status that cannot be read is refused too.
    """
    try:
        # All columns: naming one that an older database lacks would fail the read.
        rows = _svc().table("schools").select("*").eq("id", school_id).limit(1).execute().data or []
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: organisation status could not be read", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=STATUS_NOT_CHECKED) from None
    refuse_if_closed(rows[0] if rows else None)


def _code_slug(value: Optional[str], fallback: str = "SCHOOL") -> str:
    """Make a readable, bounded prefix for printed school claim codes."""
    cleaned = "".join(ch for ch in (value or "").upper() if ch.isalnum())
    return (cleaned[:18] or fallback).strip("-")


def _gen_claim_code(school_name: Optional[str] = None, context: Optional[str] = None) -> str:
    """Create a human-readable code scoped to one school and Student context.

    The UUID-derived suffix keeps codes unique even when two schools share a
    name or initials, and remains unique after old rows are archived/deleted.
    """
    school = _code_slug(school_name)
    scope = _code_slug(context, "Student")[:8]
    # 12 hex characters (48 bits) for NEW codes. Codes already issued keep their
    # 8-character suffix and still redeem: lookup is by exact string.
    suffix = uuid.uuid4().hex[:12].upper()
    return f"{school}-{scope}-{suffix}"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_stream(value: Optional[str]) -> Optional[str]:
    return normalize_stream(value)


_PROVISIONING_TYPES = {"ss1", "ss2", "ss3", "jamb"} | set(_JS_STAGES)

def _js_stage_from_class(value: Optional[str]) -> Optional[str]:
    """The JS label (``js1``..``js3``, or family-only ``js``) a class label
    names, or None if it is not a JS label."""
    label = _class_stage_label(value)
    return label if label in _JS_LABELS else None


class _ProvisioningCtx(NamedTuple):
    """Resolved organisation for a provisioning request.

    ``org_type`` is the EFFECTIVE type used for non-JS behaviour: a NULL/blank
    ``institution_type`` is still treated as ``"secondary_school"`` so legacy
    SS1-SS3 provisioning keeps working. ``org_type_confirmed`` is False in that
    case (and only then). JS1-JS3 needs ``org_type_confirmed`` to be True, so
    no string operation on ``org_type`` can ever grant JS."""

    school_id: str
    org_type: str
    org_type_confirmed: bool


def _normalise_org_type(value: Any) -> Optional[str]:
    """strip + lower-case; None for NULL, blank or non-text values."""
    if not isinstance(value, str):
        return None
    return value.strip().lower() or None


def _org_allows_js_stages(org_type: Optional[str], org_type_confirmed: bool = True) -> bool:
    """JS1-JS3 only on an explicit, confirmed ``secondary_school`` (fail closed
    on NULL/blank/unknown). Callers holding an assumed legacy type must pass
    ``org_type_confirmed=False``."""
    return bool(org_type_confirmed) and _normalise_org_type(org_type) in _JS_STAGE_ORG_TYPES


def _js_not_allowed() -> HTTPException:
    return HTTPException(
        status_code=403,
        detail="JS1, JS2 and JS3 are available to secondary school accounts only.",
    )


def _row_is_js(student_type: Optional[str], student_class: Optional[str]) -> bool:
    return _clean_student_type(student_type) in _JS_STAGES or _js_stage_from_class(student_class) is not None


def _check_stage_class_agreement(
    org_type: str,
    student_type: Optional[str],
    student_class: Optional[str],
    org_type_confirmed: bool = True,
    row_number: Optional[int] = None,
) -> None:
    """JS-only validation. Rejects (a) a JS class label for an organisation
    that may not hold JS, and (b) in a secondary school, a class label that
    contradicts the chosen stage WHEN EITHER SIDE IS A JS STAGE/LABEL. SS
    labels against SS stages are not checked (unchanged from before JS
    existed). Runs before anything is written, so a batch is rejected whole.
    Non-secondary organisations store no class, so a JS class sent to them is
    refused rather than quietly dropped. ``row_number`` (1-based) is named in
    the error for imported rows."""
    where = f"Row {row_number}: " if row_number else ""
    label = _class_stage_label(student_class)
    if label in _JS_LABELS and not _org_allows_js_stages(org_type, org_type_confirmed):
        raise HTTPException(
            status_code=403,
            detail=f"{where}JS1, JS2 and JS3 are available to secondary school accounts only.",
        )
    if _normalise_org_type(org_type) != "secondary_school" or not label:
        return
    cleaned_type = _clean_student_type(student_type)
    if cleaned_type not in {"js1", "js2", "js3", "ss1", "ss2", "ss3"}:
        return
    if cleaned_type not in _JS_STAGES and label not in _JS_LABELS:
        return  # SS stage with an SS label: not a JS concern
    # Compare the normalised stage number ("JSS1A" agrees with js1); a
    # family-only label ("Basic 7-9") agrees with any stage of that family.
    agrees = (label == cleaned_type) if len(label) == 3 else (label == cleaned_type[:2])
    if not agrees:
        raise HTTPException(
            status_code=400,
            detail=f"{where}The class does not match the selected stage (JS1-JS3). Choose the stage again.",
        )


def _stored_student_class(org_type: str, student_type: Optional[str], draft_class: Optional[str]) -> Optional[str]:
    """The class label persisted for a new account (secondary schools only)."""
    if org_type != "secondary_school":
        return None
    cleaned_type = _clean_student_type(student_type)
    if cleaned_type in _JS_STAGES:
        return cleaned_type.upper()
    return draft_class


def _clean_student_type(value: Optional[str]) -> Optional[str]:
    value = (value or "").strip().lower()
    return value if value in _PROVISIONING_TYPES else None


def _stream_for_org(value: Optional[str], org_type: str) -> Optional[str]:
    """Streams are a secondary-school context, never a JAMB/provider field."""
    return _clean_stream(value) if org_type == "secondary_school" else None


def _stream_for_row(
    value: Optional[str], org_type: str, student_type: Optional[str], student_class: Optional[str] = None
) -> Optional[str]:
    """Stream for one student row. JS1-JS3 students carry no stream (the
    guidance contract has no JS stream), so any stream sent or inherited from a
    draft/batch is dropped for a JS row."""
    if _row_is_js(student_type, student_class):
        return None
    return _stream_for_org(value, org_type)


def _provisioning_ctx(
    current_user: dict,
    requested_school_id: Optional[str] = None,
    allowed_roles: Optional[frozenset] = None,
    adding: bool = False,
) -> _ProvisioningCtx:
    """``adding=True`` for a route that creates drafts or accounts: it also
    needs an organisation that is not rejected or suspended."""
    school_id = _resolve_school_id(current_user, requested_school_id)
    if not school_id:
        if requested_school_id:
            raise HTTPException(status_code=403, detail="You do not have an active membership in the selected organisation.")
        raise HTTPException(status_code=409, detail="Your account is not linked to an organisation yet.")
    if allowed_roles is not None:
        _check_role(current_user, school_id, allowed_roles)
    if adding:
        _require_open_organisation(school_id)
    row = (_svc().table("schools").select("institution_type").eq("id", school_id).limit(1).execute().data or [None])[0]
    # Non-JS behaviour kept for legacy rows: a NULL/blank institution_type is
    # still treated as a secondary school for SS1-SS3 provisioning. JS1-JS3
    # never is (org_type_confirmed=False), matching the roster's fail-closed read.
    confirmed_type = _normalise_org_type((row or {}).get("institution_type"))
    org_type = confirmed_type or "secondary_school"
    if org_type == "university":
        raise HTTPException(status_code=403, detail="University admins do not create Student accounts here.")
    return _ProvisioningCtx(school_id, org_type, confirmed_type is not None)


def _provisioning_context(*args: Any, **kwargs: Any) -> tuple[str, str]:
    """(school_id, effective org_type). Use ``_provisioning_ctx`` when the
    JS-eligibility flag is needed."""
    ctx = _provisioning_ctx(*args, **kwargs)
    return ctx.school_id, ctx.org_type


def _validate_provisioning_type(value: Optional[str], org_type: str, org_type_confirmed: bool = True) -> str:
    student_type = _clean_student_type(value)
    if not student_type:
        raise HTTPException(status_code=400, detail="Choose the Student stage before creating an account.")
    if student_type in _JS_STAGES and not _org_allows_js_stages(org_type, org_type_confirmed):
        raise HTTPException(
            status_code=403,
            detail="JS1, JS2 and JS3 are available to secondary school accounts only.",
        )
    allowed = _PROVISIONING_STAGES_BY_ORG.get(org_type)
    if allowed is not None and student_type not in allowed:
        if org_type == "secondary_school":
            raise HTTPException(status_code=403, detail="A secondary school can create JS1-JS3 and SS1-SS3 Student accounts only.")
        raise HTTPException(status_code=403, detail="This organisation can create O-level and UTME (JAMB) Student accounts only.")
    return student_type


def _school_org_type(school_id: str) -> Optional[str]:
    """The organisation type recorded server-side for ``school_id``; None if it
    cannot be read (callers treat that as "not a secondary school")."""
    try:
        row = (_svc().table("schools").select("institution_type").eq("id", school_id).limit(1).execute().data or [None])[0]
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: organisation type lookup failed", error=str(exc))
        return None
    return _normalise_org_type((row or {}).get("institution_type"))


def _starting_point_js_ids(student_ids: List[str]) -> set:
    """Ids whose self-recorded starting point (``student_starting_points.user_type``)
    is js1-js3. A self-signup JS learner has no provisioned stage or class, so the
    users row alone cannot reveal them. Fails closed: if the lookup cannot be read,
    every id is treated as JS so a non-secondary organisation never receives one."""
    found: set = set()
    try:
        for i in range(0, len(student_ids), 500):
            chunk = student_ids[i:i + 500]
            rows = (
                _svc().table("student_starting_points")
                .select("user_id, user_type")
                .in_("user_id", chunk)
                .execute()
                .data
            ) or []
            for row in rows:
                if _normalise_org_type(row.get("user_type")) in _JS_STAGES:
                    found.add(row.get("user_id"))
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: starting-point stage lookup failed", error=str(exc))
        return set(student_ids)
    return found


def _starting_point_classes(student_ids: List[str]) -> dict:
    """The class each student recorded for themselves ("JS2", "SS1"), by id. For rows the
    caller may already show; a failed read leaves the class blank."""
    found: dict = {}
    try:
        for i in range(0, len(student_ids), 500):
            rows = _svc().table("student_starting_points").select("user_id, user_type, ss_class").in_(
                "user_id", student_ids[i:i + 500]
            ).execute().data or []
            for row in rows:
                user_type = _normalise_org_type(row.get("user_type"))
                stage = {"senior_secondary": row.get("ss_class"), "ss3_secondary": "ss3"}.get(user_type, user_type)
                label = _class_stage_label(stage)
                if label in _JS_STAGES or label in {"ss1", "ss2", "ss3"}:
                    found[row.get("user_id")] = label.upper()
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: starting-point class lookup failed", error=str(exc))
    return found


def _sees_js_students(current_user: dict, school_id: str) -> bool:
    """JS1-JS3 students are shown only at a confirmed secondary school, and only
    to a seat that manages students there. Fails closed when either is unknown."""
    org_type = _school_org_type(school_id)
    return (
        _org_allows_js_stages(org_type, org_type is not None)
        and _member_role(current_user, school_id) in PROVISIONING_WRITE_ROLES
    )


def _without_js_candidates(rows: List[dict]) -> List[dict]:
    """Merge candidates in which neither account holds a JS stage. The snapshot
    keeps only the class, so the accounts themselves are read too. An account
    that no longer exists is judged by its snapshot."""
    pairs = {
        row["id"]: [i for i in (row.get("provisioned_student_id"), row.get("real_student_id")) if i]
        for row in rows
    }
    ids = sorted({i for pair in pairs.values() for i in pair})
    if not ids:
        js_ids = set()
    else:
        js_ids = _starting_point_js_ids(ids)
        for i in range(0, len(ids), 500):
            users = _users().select("id, student_class, settings").in_("id", ids[i:i + 500]).execute().data or []
            js_ids |= {u["id"] for u in users if _user_holds_js_stage(u)}

    def is_js(row: dict) -> bool:
        snapshots = (row.get("provisioned_snapshot"), row.get("real_snapshot"))
        return any(isinstance(snap, dict) and _user_holds_js_stage(snap) for snap in snapshots) or any(
            i in js_ids for i in pairs[row["id"]]
        )

    return [row for row in rows if not is_js(row)]


def _user_holds_js_stage(user: dict, starting_point_user_type: Optional[str] = None) -> bool:
    if _normalise_org_type(starting_point_user_type) in _JS_STAGES:
        return True
    settings = user.get("settings")
    raw_types = [user.get("provisioned_user_type")]
    if isinstance(settings, dict):
        raw_types.append(settings.get("provisionedUserType"))
    return bool(
        _stored_provisioned_type(user) in _JS_STAGES
        or _js_stage_from_class(user.get("student_class"))
        or any(_js_stage_from_class(raw) for raw in raw_types)
    )


def _js_student_ids(users: List[dict]) -> set:
    """Ids of the given accounts that are JS1-JS3 by any recorded source: the
    stage or class on the account, or the student's own starting point. An
    account whose starting point cannot be read counts as JS."""
    return {u["id"] for u in users if _user_holds_js_stage(u)} | _starting_point_js_ids([u["id"] for u in users])


def _row_stage(
    row_type: Optional[str], batch_type: Optional[str], org_type: str, student_class: Optional[str]
) -> Optional[str]:
    """The stage to keep on one draft row: its own, else the batch's. Never a
    default. A batch stage that contradicts the row's own class label ("SS3" in
    an SS1 batch) is left out, so the administrator is asked."""
    own = _clean_student_type(row_type)
    if own:
        return own
    batch = _clean_student_type(batch_type)
    label = _class_stage_label(student_class) if org_type == "secondary_school" else None
    if batch and label and label not in {batch, batch[:2]}:
        return None
    return batch


# Draft columns every environment has. ``student_type`` comes from
# migration_provisioning_guidance_variants.sql / migration_goal_apply_now.sql.
_DRAFT_COLUMNS = "id, full_name, student_class, stream, needs_review, guardian_consent, guardian_name, status"


def _draft_stage_column_missing(exc: Exception) -> bool:
    """True only when the database says ``student_type`` itself is absent
    (undefined_column / PostgREST schema cache). Any other failure is not."""
    text = f"{getattr(exc, 'code', '')} {exc}".lower()
    return "student_type" in text and ("42703" in text or "pgrst204" in text)


def _run_with_draft_stage(run: Callable[[bool], Any]) -> Any:
    """``run(True)``, or ``run(False)`` when drafts cannot hold a stage yet.

    Without the column, staging must keep working: the stage is still checked
    and returned to the client, and /generate still requires one. It is only
    not remembered if the page is reloaded; the administrator is asked again."""
    try:
        return run(True)
    except Exception as exc:  # noqa: BLE001
        if not _draft_stage_column_missing(exc):
            raise
        log.warning("provisioning: student_provision_drafts.student_type is missing; draft stage not stored")
        return run(False)


def _draft_out(row: dict, org_type: str, org_type_confirmed: bool, stage: Optional[str] = None) -> dict:
    """One draft for the review grid. ``stage`` is the one just validated, for a
    database that cannot store it. A stored stage this organisation may not hold
    is left out rather than shown."""
    value = _clean_student_type(row.get("student_type")) or stage
    allowed = _PROVISIONING_STAGES_BY_ORG.get(org_type)
    if value in _JS_STAGES and not _org_allows_js_stages(org_type, org_type_confirmed):
        value = None
    if allowed is not None and value not in allowed:
        value = None
    return DraftRow(**{**row, "student_type": value}).model_dump()


def _stored_provisioned_type(user: dict) -> Optional[str]:
    """Read the Student stage from either schema generation.

    Older live databases may not yet have the additive
    ``users.provisioned_user_type`` column.  Keep the value in settings until
    that migration is applied so account creation remains usable during a
    rolling deployment.
    """
    value = user.get("provisioned_user_type")
    if value:
        return _clean_student_type(value)
    settings = user.get("settings")
    if isinstance(settings, dict):
        return _clean_student_type(settings.get("provisionedUserType"))
    return None


# ─────────────────────────────────────────────────────────────
# Pydantic request/response models (snake_case, mirror the TS contract)
# ─────────────────────────────────────────────────────────────

class DraftInput(BaseModel):
    full_name: Optional[str] = None
    student_class: Optional[str] = None
    stream: Optional[str] = None
    student_type: Optional[str] = None
    guardian_consent: bool = False
    guardian_name: Optional[str] = None
    organization_id: Optional[str] = None


class DraftImportRequest(BaseModel):
    """Bulk upload of one or more document pages for vision pre-fill, and/or a
    set of manually-entered draft rows. Both feed the same review grid."""
    images: List[ImageInput] = Field(default_factory=list)
    manual_rows: List[DraftInput] = Field(default_factory=list)
    stream: Optional[str] = None
    student_type: Optional[str] = None
    organization_id: Optional[str] = None


class DraftRow(BaseModel):
    id: str
    full_name: Optional[str] = None
    student_class: Optional[str] = None
    stream: Optional[str] = None
    student_type: Optional[str] = None
    needs_review: bool = True
    guardian_consent: bool = False
    guardian_name: Optional[str] = None
    status: str = "draft"


class DirectionInput(BaseModel):
    """The career direction the student/educator picked, from the (in-memory)
    mapping. Only this — not the grades it was derived from — is persisted."""
    domain_key: Optional[str] = None
    role_key: Optional[str] = None
    programme_id: Optional[str] = None


class GenerateItem(BaseModel):
    draft_id: str
    # Transient: subjects seed the mapping inline at generate time, never stored.
    subjects: List[str] = Field(default_factory=list)
    chosen_direction: Optional[DirectionInput] = None
    student_type: Optional[str] = None
    stream: Optional[str] = None


class GenerateRequest(BaseModel):
    items: List[GenerateItem]
    organization_id: Optional[str] = None


class DeleteStudentsRequest(BaseModel):
    """Explicit Student ids selected by an administrator for deletion."""

    student_ids: List[str] = Field(default_factory=list)


class ClearDraftsRequest(BaseModel):
    """Explicit draft ids selected for removal before account generation."""

    draft_ids: List[str] = Field(default_factory=list)
    organization_id: Optional[str] = None


class GuidanceUpdate(BaseModel):
    """The direction an administrator selected with a Student."""

    chosen_direction: DirectionInput


class GeneratedStudent(BaseModel):
    user_id: str
    full_name: str
    student_class: Optional[str] = None
    stream: Optional[str] = None
    student_type: Optional[str] = None
    claim_code: str
    claim_expires_at: Optional[str] = None
    guidance_complete: bool = False


class RosterStudent(BaseModel):
    user_id: str
    full_name: Optional[str] = None
    student_class: Optional[str] = None
    stream: Optional[str] = None
    provenance: str            # 'self' | 'provisioned'
    claim_state: Optional[str] = None  # 'unclaimed' | 'claimed' | None (self)
    visible: bool = True       # individually visible under the rule
    has_consent: bool = False
    guidance_complete: bool = False
    student_type: Optional[str] = None


class RosterResponse(BaseModel):
    students: List[RosterStudent]
    total_affiliated: int      # everyone linked to the school
    aggregate_only: int        # counted but not individually visible
    shared_with_you: int       # individually visible


class MergeCandidate(BaseModel):
    id: str
    provisioned_user_id: Optional[str] = None
    student_user_id: Optional[str] = None
    provisioned_name: Optional[str] = None
    student_name: Optional[str] = None
    student_class: Optional[str] = None
    stream: Optional[str] = None
    match_type: str
    confidence: float = 0.0
    evidence: dict[str, Any] = Field(default_factory=dict)
    status: str = "pending"
    created_at: Optional[str] = None


def _merge_candidate_out(row: dict) -> dict:
    provisioned = row.get("provisioned_snapshot") or {}
    student = row.get("real_snapshot") or {}
    if not isinstance(provisioned, dict):
        provisioned = {}
    if not isinstance(student, dict):
        student = {}
    return MergeCandidate(
        id=row["id"],
        provisioned_user_id=row.get("provisioned_student_id") or provisioned.get("id"),
        student_user_id=row.get("real_student_id") or student.get("id"),
        provisioned_name=provisioned.get("username"),
        student_name=student.get("username"),
        student_class=provisioned.get("student_class") or student.get("student_class"),
        stream=_clean_stream(provisioned.get("stream") or student.get("stream")),
        match_type=row.get("match_reason") or row.get("match_key") or "deterministic",
        confidence=float(row.get("confidence") or 0.0),
        evidence=row.get("evidence") if isinstance(row.get("evidence"), dict) else {},
        status=row.get("status") or "pending",
        created_at=row.get("created_at"),
    ).model_dump()


# ─────────────────────────────────────────────────────────────
# 1. Import → drafts (bulk vision pre-fill + manual), admin-gated
# ─────────────────────────────────────────────────────────────

@router.post("/drafts", response_model=ResponseModel)
async def create_drafts(
    payload: DraftImportRequest = Body(default_factory=DraftImportRequest),
    current_user: dict = Depends(Auth.require_admin),
):
    """Stage draft rows for the review grid. Vision pre-fill from uploaded pages
    (transient — images discarded here) plus any manual rows. Nothing is minted;
    the educator corrects and confirms before /generate."""
    school_id, org_type, org_ok = _provisioning_ctx(
        current_user, payload.organization_id, PROVISIONING_WRITE_ROLES, adding=True
    )

    rows: List[dict] = []
    batch_stream = _stream_for_row(payload.stream, org_type, payload.student_type)
    if payload.student_type:
        _validate_provisioning_type(payload.student_type, org_type, org_ok)
    # Vision pre-fill (best-effort; empty on failure → manual entry).
    extracted = await extract_rows(payload.images)
    # Extracted rows get the same stage/class check as typed rows: a JS class
    # read from a photo for a non-secondary organisation rejects the whole
    # import (nothing staged) rather than being silently stripped.
    for position, r in enumerate(extracted, start=1):
        _check_stage_class_agreement(org_type, payload.student_type, r.student_class, org_ok, position)
    for r in extracted:
        rows.append({
            "full_name": r.full_name,
            "student_class": r.student_class,
            "stream": _stream_for_row(batch_stream, org_type, payload.student_type, r.student_class),
            "student_type": _row_stage(None, payload.student_type, org_type, r.student_class),
            "needs_review": True,
        })
    # Manual rows are confirmed-by-typing → needs_review reflects completeness.
    # Validate every row's stage before staging any, so a disallowed stage (a JS
    # stage for a non-secondary organisation, or a class that contradicts the
    # stage) rejects the whole batch instead of being dropped or reclassified.
    for m in payload.manual_rows:
        if m.student_type:
            _validate_provisioning_type(m.student_type, org_type, org_ok)
        _check_stage_class_agreement(org_type, m.student_type, m.student_class, org_ok)
    for m in payload.manual_rows:
        rows.append({
            "full_name": m.full_name,
            "student_class": m.student_class if org_type == "secondary_school" else None,
            "stream": _stream_for_row(
                m.stream, org_type, m.student_type or payload.student_type, m.student_class
            ) or _stream_for_row(batch_stream, org_type, m.student_type or payload.student_type, m.student_class),
            "student_type": _row_stage(m.student_type, payload.student_type, org_type, m.student_class),
            "needs_review": not bool(m.full_name),
            "guardian_consent": m.guardian_consent,
            "guardian_name": m.guardian_name,
        })

    if not rows:
        return ResponseModel(
            data=[],
            message="No rows could be read. Add students manually in the grid.",
        )

    to_insert = [{
        "id": str(uuid.uuid4()),
        "school_id": school_id,
        "created_by": current_user["id"],
        "full_name": r.get("full_name"),
        "student_class": r.get("student_class") if org_type == "secondary_school" else None,
        "stream": _stream_for_org(r.get("stream"), org_type),
        "student_type": r.get("student_type"),
        "needs_review": r.get("needs_review", True),
        "guardian_consent": r.get("guardian_consent", False),
        "guardian_name": r.get("guardian_name"),
        "status": "draft",
    } for r in rows]

    try:
        def _insert(with_stage: bool) -> List[dict]:
            values = to_insert if with_stage else [
                {k: v for k, v in row.items() if k != "student_type"} for row in to_insert
            ]
            return _svc().table("student_provision_drafts").insert(values).execute().data or []

        inserted = _run_with_draft_stage(_insert)
        # Some PostgREST/Supabase configurations return an empty insert body
        # even when the rows were written. Re-read the explicit UUIDs so the
        # client receives real draft ids and manual creation can continue to
        # /generate instead of reporting the misleading "Could not stage".
        if not inserted:
            inserted = _svc().table("student_provision_drafts").select(_DRAFT_COLUMNS).in_(
                "id", [row["id"] for row in to_insert]
            ).execute().data or []
        # The client matches rows by position, and a re-read has no order of its own.
        order = {row["id"]: position for position, row in enumerate(to_insert)}
        inserted = sorted(inserted, key=lambda d: order.get(d.get("id"), len(order)))
        stages = {row["id"]: row["student_type"] for row in to_insert}
        out = [_draft_out(d, org_type, org_ok, stages.get(d.get("id"))) for d in inserted]
        return ResponseModel(
            data=out,
            message=f"{len(out)} draft(s) staged. Review and correct before creating accounts.",
        )
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: draft insert failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not stage drafts.")


@router.get("/drafts", response_model=ResponseModel)
async def list_drafts(
    organization_id: Optional[str] = Query(default=None),
    current_user: dict = Depends(Auth.require_admin),
):
    """The review grid: all still-draft rows for the admin's school."""
    school_id, org_type, org_ok = _provisioning_ctx(current_user, organization_id)
    try:
        res = _run_with_draft_stage(lambda with_stage: _svc().table("student_provision_drafts").select(
            _DRAFT_COLUMNS + (", student_type" if with_stage else "")
        ).eq("school_id", school_id).eq("status", "draft").order(
            "created_at", desc=False
        ).limit(2000).execute())
        rows = res.data or []
        if any(_row_is_js(row.get("student_type"), row.get("student_class")) for row in rows) and (
            _member_role(current_user, school_id) not in PROVISIONING_WRITE_ROLES
        ):
            # JS1-JS3 rows are for the seats that manage students.
            rows = [row for row in rows if not _row_is_js(row.get("student_type"), row.get("student_class"))]
        return ResponseModel(data=[_draft_out(d, org_type, org_ok) for d in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: list drafts failed", error=str(exc))
        return ResponseModel(data=[])


@router.patch("/drafts/{draft_id}", response_model=ResponseModel)
async def update_draft(
    draft_id: str,
    payload: DraftInput = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Correct/confirm a draft in the review grid (the assisted-correction step).

    A request without a stage keeps the row's stage as it is (a name can be
    corrected before the class is chosen); no stage is assumed, and /generate
    refuses a row that still has none."""
    school_id, org_type, org_ok = _provisioning_ctx(current_user, payload.organization_id, PROVISIONING_WRITE_ROLES)
    stage = None
    if (payload.student_type or "").strip():
        stage = _validate_provisioning_type(payload.student_type, org_type, org_ok)
    _check_stage_class_agreement(org_type, payload.student_type, payload.student_class, org_ok)
    updates = {
        "full_name": payload.full_name,
        "student_class": payload.student_class if org_type == "secondary_school" else None,
        "stream": _stream_for_row(payload.stream, org_type, payload.student_type, payload.student_class),
        "guardian_consent": payload.guardian_consent,
        "guardian_name": payload.guardian_name,
        "needs_review": not bool(payload.full_name),
        "updated_at": _now(),
    }
    if stage:
        updates["student_type"] = stage
    try:
        # No .select() here: supabase-py has none on an update (it returns the
        # changed rows by itself), so calling it failed every correction.
        res = _run_with_draft_stage(lambda with_stage: _svc().table("student_provision_drafts").update(
            updates if with_stage else {k: v for k, v in updates.items() if k != "student_type"}
        ).eq("id", draft_id).eq("school_id", school_id).eq("status", "draft").execute())
        if not res.data:
            raise HTTPException(status_code=404, detail="Draft not found or already generated.")
        return ResponseModel(data=_draft_out(res.data[0], org_type, org_ok, stage))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: draft update failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not update draft.")


# ─────────────────────────────────────────────────────────────
# 2. Generate accounts from selected drafts, admin-gated
# ─────────────────────────────────────────────────────────────

@router.post("/generate", response_model=ResponseModel)
async def generate_accounts(
    payload: GenerateRequest = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Mint provisioned student accounts + claim codes for the SELECTED drafts.

    New user-insert path (distinct from main.py._create_user): provenance
    'provisioned', claim_state 'unclaimed'. Subjects arriving in the payload seed
    the chosen direction inline and are then discarded — never written.
    """
    school_id, org_type, org_ok = _provisioning_ctx(
        current_user, payload.organization_id, PROVISIONING_WRITE_ROLES, adding=True
    )
    school_row = (_svc().table("schools").select("name").eq("id", school_id).limit(1).execute().data or [None])[0]
    school_name = (school_row or {}).get("name")
    if not payload.items:
        raise HTTPException(status_code=400, detail="No drafts selected.")

    draft_ids = [i.draft_id for i in payload.items]
    try:
        dres = _run_with_draft_stage(lambda with_stage: _svc().table("student_provision_drafts").select(
            _DRAFT_COLUMNS + (", student_type" if with_stage else "")
        ).in_("id", draft_ids).eq("school_id", school_id).execute())
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: draft fetch for generate failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not load selected drafts.")

    drafts_by_id = {d["id"]: d for d in (dres.data or [])}
    missing_drafts = [draft_id for draft_id in draft_ids if draft_id not in drafts_by_id]
    if missing_drafts:
        raise HTTPException(status_code=404, detail="One or more selected Student rows are no longer available.")
    items_by_draft = {i.draft_id: i for i in payload.items}

    def _requested_stage(draft_id: str, draft: dict) -> Optional[str]:
        """The stage sent now, else the one kept on the draft; never a default."""
        item = items_by_draft.get(draft_id)
        sent = item.student_type if item else None
        return sent if (sent or "").strip() else draft.get("student_type")

    # Validate every stage before minting anything: a row whose stage this
    # organisation may not hold (for example a JS stage outside a secondary
    # school) must fail the whole request, not leave earlier rows created.
    for draft_id, draft in drafts_by_id.items():
        if draft.get("status") != "draft" or not (draft.get("full_name") or "").strip():
            continue
        stage = _requested_stage(draft_id, draft)
        _validate_provisioning_type(stage, org_type, org_ok)
        _check_stage_class_agreement(org_type, stage, draft.get("student_class"), org_ok)
    generated: List[GeneratedStudent] = []
    failed_count = 0

    for draft_id, draft in drafts_by_id.items():
        if draft.get("status") != "draft":
            continue
        name = (draft.get("full_name") or "").strip()
        if not name:
            continue  # never mint an unnamed account
        item = items_by_draft.get(draft_id)
        student_type = _validate_provisioning_type(_requested_stage(draft_id, draft), org_type, org_ok)
        direction = None
        if item and item.chosen_direction:
            direction = item.chosen_direction.model_dump(exclude_none=True) or None
        # NB: item.subjects is intentionally NOT persisted.

        user_id = str(uuid.uuid4())
        guardian_at = _now() if draft.get("guardian_consent") else None
        # JS1-JS3 students carry no stream: drop one sent in the item or
        # inherited from the draft/batch.
        row_stream = _stream_for_row(
            (item.stream if item else None) or draft.get("stream"),
            org_type, student_type, draft.get("student_class"),
        )
        user_payload = {
            "id": user_id,
            "username": name,
            "auth_provider": "provisioned",
            "account_type": "student",
            "provenance": "provisioned",
            "provisioning_school_id": school_id,
            "claim_state": "unclaimed",
            "student_class": _stored_student_class(org_type, student_type, draft.get("student_class")),
            "stream": row_stream,
            "settings": {"provisionedUserType": student_type},
            "chosen_direction": direction,
            "guardian_consent_at": guardian_at,
            "points": 0,
            "streak": 0,
            "current_level": 1,
            "completed_levels": [],
            "perfect_levels": [],
            "python_chapters_completed": [],
            "onboarding_completed": False,
            "created_at": _now(),
            "last_login": _now(),
        }
        try:
            _users().insert(user_payload).execute()
            # Unified affiliation link (source distinguishes the path).
            _svc().table("student_affiliations").insert({
                "id": str(uuid.uuid4()),
                "student_id": user_id,
                "school_id": school_id,
                "source": "provisioned",
                "self_reported": False,
            }).execute()
            code = _gen_claim_code(school_name, student_type)
            expires = (datetime.now(timezone.utc) + timedelta(days=_CLAIM_CODE_TTL_DAYS)).isoformat()
            _svc().table("claim_codes").insert({
                "id": str(uuid.uuid4()),
                "code": code,
                "student_id": user_id,
                "school_id": school_id,
                "expires_at": expires,
            }).execute()
            _svc().table("student_provision_drafts").update({
                "status": "generated",
                "generated_user_id": user_id,
                "updated_at": _now(),
            }).eq("id", draft_id).execute()
            generated.append(GeneratedStudent(
                user_id=user_id, full_name=name,
                student_class=_stored_student_class(org_type, student_type, draft.get("student_class")),
                stream=row_stream,
                student_type=student_type,
                claim_code=code, claim_expires_at=expires,
                guidance_complete=bool(direction),
            ))
        except Exception as exc:  # noqa: BLE001
            failed_count += 1
            log.error("provisioning: account generate failed", draft_id=draft_id, error=str(exc))
            # The account, affiliation, claim code and draft status are created
            # through separate Supabase requests. If a later request fails, do
            # not leave a half-created Student that never appears in the admin
            # result. This UUID was generated in this loop, so cleanup cannot
            # affect an existing account.
            try:
                _svc().table("claim_codes").delete().eq("student_id", user_id).execute()
                _svc().table("student_affiliations").delete().eq("student_id", user_id).eq(
                    "school_id", school_id
                ).execute()
                _users().delete().eq("id", user_id).execute()
            except Exception as cleanup_exc:  # noqa: BLE001
                log.error(
                    "provisioning: failed to clean up partial account",
                    user_id=user_id,
                    error=str(cleanup_exc),
                )
            continue

    if not generated and failed_count:
        return ResponseModel(
            success=False,
            data=None,
            message=(
                "No Student accounts were created. Apply the provisioning schema "
                "patch, then try again."
            ),
        )

    return ResponseModel(
        data=[g.model_dump() for g in generated],
        message=(
            f"{len(generated)} account(s) created. Print or share the login cards."
            + (f" {failed_count} row(s) could not be created." if failed_count else "")
        ),
    )


def _student_codes(user_id: str) -> list:
    res = _svc().table("claim_codes").select("id, redeemed_at, revoked_at, created_at").eq(
        "student_id", user_id
    ).order("created_at", desc=True).order("id", desc=True).limit(50).execute()
    return list(res.data or [])


def _code_order_key(row: dict) -> tuple:
    """(created_at, id) ordering key; a missing/unparseable created_at sorts oldest."""
    try:
        created = datetime.fromisoformat(str(row.get("created_at")).replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        created = datetime.min.replace(tzinfo=timezone.utc)
    return (created, str(row.get("id")))


def _redeem_in_progress(user_id: str) -> bool:
    """True when a code of this student was stamped redeemed within the last
    two minutes and not revoked.

    Between the redeem stamp and the user's claim_state='claimed' update the
    account still reads 'unclaimed'; reissuing then would leave a live code on
    an account that ends up claimed. Older stamps are stale (see
    _REDEEM_STAMP_TTL) and do not block a reissue.
    """
    return any(
        r.get("redeemed_at") and not r.get("revoked_at") and _stamp_is_fresh(r["redeemed_at"])
        for r in _student_codes(user_id)
    )


def _live_codes(rows: list) -> list:
    return [r for r in rows if not r.get("revoked_at") and not r.get("redeemed_at")]


def _revoke_if_still_open(row_id: str, stamp: str | None = None) -> None:
    _svc().table("claim_codes").update({"revoked_at": stamp or _now()}).eq("id", row_id).is_(
        "revoked_at", "null"
    ).is_("redeemed_at", "null").execute()


_STAMP_LOCK = threading.Lock()
_LAST_STAMP: list = [datetime.min.replace(tzinfo=timezone.utc)]
_MAX_CONVERGE_STEPS = 6
# A ``known_older`` code created within this window is treated as a concurrent
# regenerate's code (inserted just before our snapshot), not as the lost card
# the school meant to retire, so it may still be reopened to avoid zero live.
_CONCURRENT_CODE_WINDOW = timedelta(minutes=2)


def _unique_stamp() -> str:
    """A ``revoked_at`` value no other call in this process shares.

    ``timestamptz`` keeps microseconds, so the stamp is bumped by 1 microsecond
    past the last one handed out whenever the clock has not advanced (coarse
    clock, same-tick calls). Uniqueness ACROSS processes cannot be guaranteed
    here; that needs the database-level fix (see
    docs/ops/proposals/claim-codes-single-live-code-2026-11-27.sql).
    """
    with _STAMP_LOCK:
        now = datetime.now(timezone.utc)
        if now <= _LAST_STAMP[0]:
            now = _LAST_STAMP[0] + timedelta(microseconds=1)
        _LAST_STAMP[0] = now
        return now.isoformat()


def _same_instant(a, b) -> bool:
    """Compare two stored timestamps by instant, not by string form (the
    database may trim trailing zero microseconds or change the offset text)."""
    try:
        pa = datetime.fromisoformat(str(a).replace("Z", "+00:00"))
        pb = datetime.fromisoformat(str(b).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return False
    if pa.tzinfo is None:
        pa = pa.replace(tzinfo=timezone.utc)
    if pb.tzinfo is None:
        pb = pb.replace(tzinfo=timezone.utc)
    return pa == pb


def _fresh_stamp_present(rows: list) -> bool:
    """True when a redeem stamp within the TTL sits on an unrevoked code: a
    claim may be mid-flight, so no code may be reopened beside it."""
    return any(
        r.get("redeemed_at") and not r.get("revoked_at") and _stamp_is_fresh(r["redeemed_at"])
        for r in rows
    )


def _retire_superseded_codes(
    user_id: str, keep_id: str, known_older: Optional[set] = None
) -> bool:
    """Revoke the live codes of the student that are OLDER than keep_id and
    converge on one live code. Best-effort at application level.

    Includes stale redeem stamps. ``known_older`` holds the ids that were live
    BEFORE keep_id was inserted: they are older by construction (no clock
    comparison, so app/database clock skew cannot spare them). Any other live
    code is a concurrent regenerate and is ordered by (created_at, id).

    Run only AFTER the replacement code was inserted, so a failed insert never
    leaves the student without a live code. A stale-stamped code is guarded on
    its own stamp value so a concurrent reopen/redeem is not clobbered.

    Racing regenerates read, revoke and re-read without a lock, and two arbiters
    exist (``known_older`` bypasses the clock, the ordering loop uses it), so
    with skew each racer can revoke the other's code. Every revoke of this call
    (including the convergence step) carries one per-call unique ``revoked_at``
    stamp and its id is tracked. After the first pass and again after every
    convergence revoke the live codes are re-read:

    * no live code and no fresh redeem stamp: the newest (created_at, id) code
      revoked BY THIS CALL is reopened, guarded on that exact stamp and
      ``redeemed_at IS NULL``. A ``known_older`` code (the lost card the school
      meant to retire) is never reopened unless it was created within the last
      two minutes, i.e. it is a concurrent regenerate's code, not the lost card;
      and a fresh redeem stamp (a claim in
      progress) blocks any reopen;
    * two or more live codes: the oldest is revoked and the codes are re-read,
      one at a time, so the last live code is never revoked on a stale read.

    Returns True only when keep_id is live in the final read. False means keep_id
    is not live (the caller reports the 409 "reissued at the same time"); the
    live code, if any, is then another racer's.

    Guarantees, honestly: at least one live code remains in all but a bounded
    database-level race (a racer's revoke landing between another's read and its
    own write). Two live codes can transiently coexist (safer than none). A 200
    can go to a racer whose card is revoked right after its final read (stale
    200), and a 409 can go to a racer whose code is the live one after skewed
    double reopens; in both cases the admin must refresh to see the current
    code. A partial unique index is the real fix; see
    docs/ops/proposals/claim-codes-single-live-code-2026-11-27.sql.

    If keep_id is not in the (newest-first) page read, nothing is revoked.
    """
    known_older = known_older or set()
    rows = _student_codes(user_id)
    keep = next((r for r in rows if r.get("id") == keep_id), None)
    if keep is None:
        log.warning("provisioning: new claim code not found among the student's codes; nothing retired",
                    student_id=user_id)
        return True
    keep_key = _code_order_key(keep)
    stamp_now = _unique_stamp()
    revoked_here: set = set()
    for row in rows:
        if row.get("id") == keep_id or row.get("revoked_at"):
            continue
        if row.get("id") not in known_older and _code_order_key(row) > keep_key:
            continue  # a newer code from a concurrent regenerate: resolved below
        stamp = row.get("redeemed_at")
        if stamp and _stamp_is_fresh(stamp):
            continue
        q = _svc().table("claim_codes").update({"revoked_at": stamp_now}).eq("id", row["id"]).is_(
            "revoked_at", "null"
        )
        q = q.eq("redeemed_at", stamp) if stamp else q.is_("redeemed_at", "null")
        q.execute()
        revoked_here.add(row["id"])

    def _created_by_this_race(row: dict) -> bool:
        # Reopen only codes created after this call began or by a racer around
        # it. A pre-existing (known_older) code older than the window is the
        # lost card the school meant to retire: it never goes live again.
        if row.get("id") not in known_older:
            return True
        created = _code_order_key(row)[0]
        return datetime.now(timezone.utc) - created < _CONCURRENT_CODE_WINDOW

    def _reopen_if_none_live(current: list) -> list:
        # Never beside a live code or a fresh redeem stamp; never a known-older
        # (lost-card) code; only a code revoked by THIS call under its own stamp.
        if _live_codes(current) or _fresh_stamp_present(current):
            return current
        ours = [r for r in current if r.get("id") in revoked_here
                and _created_by_this_race(r)
                and _same_instant(r.get("revoked_at"), stamp_now) and not r.get("redeemed_at")]
        if not ours:
            return current
        back = max(ours, key=_code_order_key)
        _svc().table("claim_codes").update({"revoked_at": None}).eq("id", back["id"]).eq(
            "revoked_at", back.get("revoked_at")
        ).is_("redeemed_at", "null").execute()
        log.warning("provisioning: no live claim code after racing retires; reopened the newest revoked here",
                    student_id=user_id, code_id=back["id"])
        return _student_codes(user_id)

    current = _student_codes(user_id)
    for _ in range(_MAX_CONVERGE_STEPS):
        current = _reopen_if_none_live(current)
        live = _live_codes(current)
        if len(live) <= 1:
            break
        # Two or more live (a concurrent regenerate): revoke ONE non-winner,
        # then re-read, so a stale read can never take the last live code.
        victim = min(live, key=_code_order_key)
        _revoke_if_still_open(victim["id"], stamp_now)
        revoked_here.add(victim["id"])
        current = _student_codes(user_id)
    else:
        current = _reopen_if_none_live(current)
    return keep_id in {r.get("id") for r in _live_codes(current)}


@router.post("/students/{user_id}/regenerate-code", response_model=ResponseModel)
async def regenerate_code(
    user_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Invalidate the current claim code and issue a new one (lost-card path).
    Allowed only while the account is still unclaimed."""
    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    _require_open_organisation(school_id)
    try:
        ures = _users().select("id, claim_state, provisioning_school_id, student_class, settings").eq(
            "id", user_id
        ).limit(1).execute()
        u = (ures.data or [None])[0]
        if not u or u.get("provisioning_school_id") != school_id:
            raise HTTPException(status_code=404, detail="Student not found for your school.")
        if u.get("claim_state") != "unclaimed":
            raise HTTPException(status_code=409, detail="Account already claimed — code cannot be reissued.")
        if _redeem_in_progress(user_id):
            raise HTTPException(status_code=409, detail="A claim is in progress for this account — code cannot be reissued.")
        # Issue the new code FIRST, then retire the older ones, so a failed
        # insert never leaves the student with no live code.
        school_row = (_svc().table("schools").select("name").eq("id", school_id).limit(1).execute().data or [None])[0]
        code = _gen_claim_code((school_row or {}).get("name"), _stored_provisioned_type(u) or "Student")
        expires = (datetime.now(timezone.utc) + timedelta(days=_CLAIM_CODE_TTL_DAYS)).isoformat()
        new_id = str(uuid.uuid4())
        older_live = {r.get("id") for r in _live_codes(_student_codes(user_id))}
        _svc().table("claim_codes").insert({
            "id": new_id,
            "code": code, "student_id": user_id, "school_id": school_id,
            "expires_at": expires, "created_at": _now(),
        }).execute()
        if not _retire_superseded_codes(user_id, new_id, older_live):
            # A concurrent reissue produced the code that stays live; ours was
            # revoked so exactly one live code remains. Do not return it.
            if _live_codes(_student_codes(user_id)):
                detail = "The code was reissued at the same time by someone else. Refresh to see the current code."
            else:
                # Our code lost AND nothing is live (it was revoked while being
                # reissued; the lost old card is never reopened). Say so rather
                # than blaming a concurrent reissue that left no code behind.
                detail = ("No active code could be issued (it was revoked while being reissued). "
                          "Refresh and issue a new code.")
            raise HTTPException(status_code=409, detail=detail)
        # A redeem may have stamped the old code (or the student may have
        # claimed) between the checks above and the insert. Re-check and take
        # the new code back so a claimed account never keeps a live code. If the
        # stamped redeem then fails its merge, the stamp turns stale after
        # _REDEEM_STAMP_TTL and the admin can reissue (the failed claim also
        # tries to reopen its code, which succeeds once no newer code is live).
        recheck = _users().select("claim_state").eq("id", user_id).limit(1).execute()
        now_state = ((recheck.data or [{}])[0]).get("claim_state")
        if now_state != "unclaimed" or _redeem_in_progress(user_id):
            _svc().table("claim_codes").update({"revoked_at": _now()}).eq(
                "id", new_id
            ).is_("redeemed_at", "null").is_("revoked_at", "null").execute()
            raise HTTPException(status_code=409, detail="A claim is in progress for this account — code cannot be reissued.")
        return ResponseModel(data={
            "user_id": user_id, "claim_code": code, "claim_expires_at": expires,
            # Informational; clients may ignore it. Two admins reissuing at the
            # same moment can leave this card superseded even after a 200.
            "note": "If another admin reissued this code at the same moment, refresh to see the current code.",
        })
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: regenerate code failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not reissue code.")


def _deletion_gate(user: dict, school_id: str) -> None:
    """Apply the product's irreversible privacy boundary before deletion.

    A school may correct and remove a provisioned shell only while it is still
    unclaimed and unguided. Once a Student has completed guidance or claimed
    the code, the school must never be able to erase or recover the Student's
    account through the provisioning surface.
    """

    if not user or user.get("provisioning_school_id") != school_id:
        raise HTTPException(status_code=404, detail="Student not found for your school.")
    if user.get("provenance") != "provisioned":
        raise HTTPException(status_code=409, detail="Only accounts created by this school can be removed here.")
    if user.get("claim_state") != "unclaimed":
        raise HTTPException(status_code=409, detail="This Student has claimed the account. The school can no longer delete it.")
    if user.get("chosen_direction"):
        raise HTTPException(status_code=409, detail="Guidance is complete. This Student account can no longer be deleted by the school.")


def _delete_unclaimed_student(svc, user_id: str) -> None:
    """Remove the school-owned shell and its still-live claim artifacts."""

    # Revoke/delete the code first so an already-issued card can never redeem
    # after the account is removed. The hard delete is safe because the gate
    # has already established that the Student has not claimed it.
    svc.table("claim_codes").delete().eq("student_id", user_id).execute()
    svc.table("student_affiliations").delete().eq("student_id", user_id).eq(
        "source", "provisioned"
    ).execute()
    svc.table("student_provision_drafts").delete().eq("generated_user_id", user_id).execute()
    # Hard delete: also remove any saved items / notes / collections the shell
    # holds, so nothing is left keyed to a user id that no longer exists.
    hard_delete_learner_content(user_id)
    _users().delete().eq("id", user_id).execute()


@router.delete("/students", response_model=ResponseModel)
async def delete_student_accounts(
    payload: DeleteStudentsRequest = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Batch-delete explicitly selected, unclaimed and unguided shells.

    The preflight is intentionally all-or-nothing: if one selected row has
    been claimed or guided, nothing in the batch is deleted.
    """

    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    ids = list(dict.fromkeys(i.strip() for i in payload.student_ids if i and i.strip()))
    if not ids:
        raise HTTPException(status_code=400, detail="Select at least one Student account to delete.")
    try:
        rows = _users().select(
            "id, provisioning_school_id, provenance, claim_state, chosen_direction"
        ).in_("id", ids).execute().data or []
        by_id = {r.get("id"): r for r in rows}
        if len(by_id) != len(ids):
            raise HTTPException(status_code=404, detail="One or more selected Students could not be found.")
        for student_id in ids:
            _deletion_gate(by_id[student_id], school_id)
        svc = _svc()
        for student_id in ids:
            _delete_unclaimed_student(svc, student_id)
        return ResponseModel(data={"deleted": len(ids), "student_ids": ids})
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: batch delete students failed", count=len(ids), error=str(exc))
        raise HTTPException(status_code=500, detail="Could not delete the selected Student accounts.")


@router.delete("/drafts", response_model=ResponseModel)
async def clear_drafts(
    payload: ClearDraftsRequest = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Clear explicitly selected review rows before accounts are generated."""

    school_id, _org_type = _provisioning_context(current_user, payload.organization_id, PROVISIONING_WRITE_ROLES)
    ids = list(dict.fromkeys(i.strip() for i in payload.draft_ids if i and i.strip()))
    if not ids:
        raise HTTPException(status_code=400, detail="Select at least one draft row to clear.")
    try:
        existing = _svc().table("student_provision_drafts").select("id").in_("id", ids).eq(
            "school_id", school_id
        ).eq("status", "draft").execute().data or []
        existing_ids = [row.get("id") for row in existing if row.get("id")]
        if existing_ids:
            _svc().table("student_provision_drafts").delete().in_("id", existing_ids).eq(
                "school_id", school_id
            ).eq("status", "draft").execute()
        deleted = len(existing_ids)
        return ResponseModel(data={"deleted": deleted, "draft_ids": ids})
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: clear drafts failed", count=len(ids), error=str(exc))
        raise HTTPException(status_code=500, detail="Could not clear the selected draft rows.")


# ─────────────────────────────────────────────────────────────
# 3. Consent-aware roster, admin-gated
# ─────────────────────────────────────────────────────────────

@router.get("/roster", response_model=ResponseModel)
async def get_roster(current_user: dict = Depends(Auth.require_admin)):
    """The unified roster with the visibility rule applied server-side.

    Returns individually-visible students (provisioned+unclaimed, or consented)
    plus the counts that make the aggregate-only cohort legible:
    "142 affiliated · 118 aggregate-only · 24 shared with you".
    """
    school_id = _require_school(current_user)
    try:
        # All affiliations for this school.
        aff = _svc().table("student_affiliations").select(
            "student_id, source"
        ).eq("school_id", school_id).limit(20000).execute().data or []
        student_ids = [a["student_id"] for a in aff]
        total_affiliated = len(student_ids)
        if not student_ids:
            return ResponseModel(data=RosterResponse(
                students=[], total_affiliated=0, aggregate_only=0, shared_with_you=0,
            ).model_dump())

        # Active consents for this school.
        cons = _svc().table("student_consents").select("student_id, scope").eq(
            "school_id", school_id
        ).is_("revoked_at", "null").not_.is_("granted_at", "null").execute().data or []
        # A contact-only grant must not reveal a student's progress row. The
        # roster contains progress/class fields, so only progress/full grants
        # unlock individual roster visibility.
        consented = {
            c["student_id"] for c in cons
            if c.get("scope") in {"progress", "full"}
        }

        # User rows (name/context/provenance/claim_state) for the affiliated set.
        # Chunk the IN() to stay within query limits.
        users_by_id: dict = {}
        for i in range(0, len(student_ids), 500):
            chunk = student_ids[i:i + 500]
            ures = _users().select(
                "id, username, student_class, stream, provenance, claim_state, chosen_direction, settings"
            ).in_("id", chunk).execute().data or []
            for u in ures:
                users_by_id[u["id"]] = u

        students: List[RosterStudent] = []
        shared = 0
        # JS1-JS3 belong to secondary schools only, and to the seats that manage
        # students there: a read-only seat gets no JS row. No other organisation
        # type can create one, but a row must also never be emitted to one
        # (defence in depth); it then counts as aggregate-only, like any hidden row.
        js_allowed = _sees_js_students(current_user, school_id)
        sp_js_ids = set() if js_allowed else _starting_point_js_ids(student_ids)
        for sid in student_ids:
            u = users_by_id.get(sid, {})
            if not js_allowed and (_user_holds_js_stage(u) or sid in sp_js_ids):
                continue
            provisioned_unclaimed = (
                u.get("provenance") == "provisioned" and u.get("claim_state") == "unclaimed"
            )
            has_consent = sid in consented
            visible = provisioned_unclaimed or has_consent
            if not visible:
                continue  # aggregate-only: never emit the row
            shared += 1
            students.append(RosterStudent(
                user_id=sid,
                full_name=u.get("username"),
                student_class=u.get("student_class"),
                stream=u.get("stream"),
                provenance=u.get("provenance") or "self",
                claim_state=u.get("claim_state"),
                visible=True,
                has_consent=has_consent,
                guidance_complete=bool(u.get("chosen_direction")),
                student_type=_stored_provisioned_type(u),
            ))
        if js_allowed:
            # A student who joined alone has no class on the account, only their own answer.
            unknown = [s for s in students if not (s.student_class or s.student_type)]
            classes = _starting_point_classes([s.user_id for s in unknown])
            for student in unknown:
                student.student_class = classes.get(student.user_id)

        return ResponseModel(data=RosterResponse(
            students=students,
            total_affiliated=total_affiliated,
            aggregate_only=total_affiliated - shared,
            shared_with_you=shared,
        ).model_dump())
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: roster failed", error=str(exc))
        # An all-zero 200 is indistinguishable from a school with no students,
        # so a backend failure has to surface as a failure.
        raise HTTPException(status_code=500, detail="Could not load the roster.")


# ─────────────────────────────────────────────────────────────
# 3b. Admin-reviewed merge candidates
# ─────────────────────────────────────────────────────────────

@router.get("/merge-candidates", response_model=ResponseModel)
async def list_merge_candidates(
    status: str = "pending",
    current_user: dict = Depends(Auth.require_admin),
):
    """List deterministic duplicate candidates for the admin's school.

    Pending lists run the exact-match reconciler first so newly affiliated
    students surface without waiting for the periodic worker.
    """
    status = (status or "pending").strip().lower()
    if status not in {"pending", "confirmed", "dismissed", "all"}:
        raise HTTPException(status_code=400, detail="Unsupported merge candidate status.")

    school_id = _require_school(current_user)
    try:
        if status in {"pending", "all"}:
            reconcile_school_merge_candidates(school_id, created_by=current_user["id"])

        query = _svc().table("student_merge_candidates").select("*").eq(
            "school_id", school_id
        )
        if status != "all":
            query = query.eq("status", status)
        rows = query.order("created_at", desc=True).limit(500).execute().data or []
        if rows and not _sees_js_students(current_user, school_id):
            rows = _without_js_candidates(rows)
        return ResponseModel(data=[_merge_candidate_out(r) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: list merge candidates failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not load merge candidates.")


@router.post("/merge-candidates/{candidate_id}/confirm", response_model=ResponseModel)
async def confirm_merge_candidate(
    candidate_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Confirm a pending candidate and merge the provisioned shell into the real account."""
    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    try:
        res = _svc().table("student_merge_candidates").select("*").eq(
            "id", candidate_id
        ).eq("school_id", school_id).limit(1).execute()
        candidate = (res.data or [None])[0]
        if not candidate:
            raise HTTPException(status_code=404, detail="Merge candidate not found.")
        if candidate.get("status") != "pending":
            raise HTTPException(status_code=409, detail="Merge candidate is no longer pending.")

        provisioned_id = candidate.get("provisioned_student_id")
        real_id = candidate.get("real_student_id")
        if not provisioned_id or not real_id:
            raise HTTPException(status_code=409, detail="Merge candidate is missing a student account.")

        try:
            result = merge_provisioned_into_student(
                provisioned_student_id=provisioned_id,
                real_student_id=real_id,
                school_id=school_id,
            )
        except MergeInProgress:
            # Transient: the student's own claim is mid-flight and may still
            # fail and reopen its code. Do NOT dismiss the candidate.
            raise HTTPException(
                status_code=409,
                detail="A claim of this account is in progress. Retry shortly.",
            )
        except MergeRefused:
            # The shell can never be merged: retire the candidate so admins
            # stop retrying it ('dismissed' also stops sweeps recreating it).
            try:
                _svc().table("student_merge_candidates").update({
                    "status": "dismissed",
                    "dismissed_by": current_user["id"],
                    "dismissed_at": _now(),
                    "updated_at": _now(),
                }).eq("id", candidate_id).eq("status", "pending").execute()
            except Exception as exc:  # noqa: BLE001
                log.error("provisioning: could not retire refused merge candidate", error=str(exc))
            raise HTTPException(
                status_code=409,
                detail="The provisioned account is already claimed or no longer exists.",
            )
        _svc().table("student_merge_candidates").update({
            "status": "confirmed",
            "confirmed_by": current_user["id"],
            "confirmed_at": _now(),
            "updated_at": _now(),
        }).eq("id", candidate_id).execute()
        return ResponseModel(data=result, message="Student accounts merged.")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: confirm merge candidate failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not confirm merge candidate.")


@router.post("/merge-candidates/{candidate_id}/dismiss", response_model=ResponseModel)
async def dismiss_merge_candidate(
    candidate_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Dismiss a pending candidate so deterministic sweeps do not recreate it."""
    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    try:
        res = _svc().table("student_merge_candidates").update({
            "status": "dismissed",
            "dismissed_by": current_user["id"],
            "dismissed_at": _now(),
            "updated_at": _now(),
        }).eq("id", candidate_id).eq("school_id", school_id).eq(
            "status", "pending"
        ).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Pending merge candidate not found.")
        return ResponseModel(data={"dismissed": True}, message="Merge candidate dismissed.")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: dismiss merge candidate failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not dismiss merge candidate.")


# ─────────────────────────────────────────────────────────────
# 4. Student-side: claim (with automatic merge), affiliate, consent
# ─────────────────────────────────────────────────────────────

class ClaimRequest(BaseModel):
    code: str
    # Sent by earlier app versions: accepted and not used. An account's address
    # is set only by a sign-in that confirms it.
    phone: Optional[str] = None
    email: Optional[str] = None


# Failed claim attempts. Only failures are recorded, so a student with the right
# code is never locked out by their own success.
#
# Two limiters, aligned with auth_rate_limit.py (availability beats strictness):
# - Per user (strict, with a daily cap): stops guessing from one account.
# - Per client address (loose: 300 failures per 15 minutes, no daily cap, so a
#   block can never outlast 15 minutes): accounts are cheap to create, so it
#   covers one address across many throwaway accounts. It applies to EVERY
#   authenticated provider type (guest, base-wallet, email, telegram): a
#   guest-only bucket is bypassed by minting non-guest accounts, which made
#   guessing the legacy 8-hex (32-bit) codes effectively unthrottled. It is
#   used only when the real client address is known (auth_rate_limit.client_ip
#   returns None for a private/loopback proxy peer).
#
# Trade-off, accepted on purpose: the 429 pre-check runs BEFORE the code is
# validated (validating first would turn 404-vs-success into a guessing oracle
# behind the block). So a hostile user at a shared address (a school NAT) can
# fill the bucket with 300 failures and block everyone's correct codes at that
# address for up to 15 minutes. A signed-in user with zero failures of their
# own presenting a correct code cannot be exempted safely: a freshly minted
# attacker account also has zero failures, so the exemption would reopen the
# guessing hole. Mitigations: the 300 ceiling is far above normal school use
# and the lockout is capped at 15 minutes. The per-address creation limits
# (auth_rate_limit: guest_create_ip at 600/hour, wallet_create_ip at 60/hour)
# only BOUND the cost of filling the bucket; they do not prevent the lockout:
# at 600 guests an hour x 10 failures each, a single hostile student can still
# fill the 300-failure bucket.
#
# Known limits: both limiters are in memory and per worker, so with N workers
# the effective ceiling is up to N times these numbers and the counts are not
# atomic across workers (no global counter, which would itself be a
# denial-of-service lever). The edge rate limit is the primary defence. Legacy
# 8-hex codes remain guessable at the edge-limited rate; reissuing them is a
# product decision.
CLAIM_FAILURES_PER_WINDOW = 10
CLAIM_IP_FAILURES_PER_WINDOW = 300
claim_limiter = UploadRateLimiter(
    limits=((900, CLAIM_FAILURES_PER_WINDOW, "15 minutes"),
            (86400, CLAIM_FAILURES_PER_WINDOW * 5, "day")),
)
claim_ip_limiter = UploadRateLimiter(
    limits=((900, CLAIM_IP_FAILURES_PER_WINDOW, "15 minutes"),),
)

# One answer for every reason a code cannot be redeemed (unknown, already used,
# revoked, expired, lost a race), so a guesser learns nothing about whether a
# code exists.
_CLAIM_REJECTED = "Invalid or expired code. Check it, or ask your school to reissue it."
_CLAIM_NEEDS_SIGN_IN = (
    "Create an account with your email first, so you can sign in again later. "
    "Then enter this code there. It has not been used."
)


def _claim_scopes(request: Optional[Request], current_user: dict) -> list:
    scopes = [(claim_limiter, f"user:{current_user.get('id')}")]
    ip = client_ip(request) if request is not None else None
    # Address bucket: every provider type (see the note above the limiters).
    if ip:
        scopes.append((claim_ip_limiter, f"ip:{ip}"))
    return scopes


class _ClaimNotApplied(Exception):
    """The claim_state update touched no row: the account is gone."""


def _claim_rejected(scopes: list) -> HTTPException:
    for limiter, key in scopes:
        limiter.record(key)
    return HTTPException(status_code=404, detail=_CLAIM_REJECTED)


def _already_claimed_by_caller(code: str, caller_id: str) -> Optional[str]:
    """School id when ``code`` was already redeemed by the caller's own account.

    Makes a double tap idempotent. Not an oracle: it answers only for the
    account the code was issued to (the redeemer of record), who already owns
    it; every other caller gets the same uniform rejection as an unknown code.
    A merge redemption deletes the provisioned row (and its code, by cascade),
    so only the in-place claim can be recognised here.

    Success requires the users row to show claim_state == 'claimed': the stamp
    on the code is set BEFORE the user update, so a request that still holds the
    stamp may yet fail and reopen the code. Both reads always run (for unknown
    and redeemed codes alike) so latency does not distinguish them.
    """
    res = _svc().table("claim_codes").select(
        "id, student_id, school_id, redeemed_at, revoked_at"
    ).eq("code", code).eq("student_id", caller_id).limit(5).execute()
    urow = _users().select("claim_state").eq("id", caller_id).limit(1).execute()
    claimed = any(r.get("claim_state") == "claimed" for r in (urow.data or []))
    school = None
    for row in res.data or []:
        if row.get("redeemed_at") and not row.get("revoked_at"):
            school = row.get("school_id") or ""
            break
    return school if claimed else None


def _reopen_claim_code(claim_id: str, claim_student_id: str, redeemed_stamp: str) -> None:
    # The merge did not complete (or the redeem UPDATE raised after the
    # database applied it): reopen the code so the student can retry.
    # The stamp guard means only OUR redemption is undone, never one
    # made by another caller. Skip it when a newer live code exists for
    # the student (an admin reissued meanwhile; the superseded code must
    # not become live next to the new one).
    try:
        newer = _svc().table("claim_codes").select("id").eq(
            "student_id", claim_student_id
        ).is_("redeemed_at", "null").is_("revoked_at", "null").limit(5).execute()
        if any(r.get("id") != claim_id for r in (newer.data or [])):
            log.warning("provisioning: claim not reopened, newer live code exists")
        else:
            reopened = _svc().table("claim_codes").update({"redeemed_at": None}).eq(
                "id", claim_id
            ).eq("redeemed_at", redeemed_stamp).is_("revoked_at", "null").execute()
            # The check above and the reopen are two statements: an admin
            # regenerate can land between them. Re-check and, if another
            # live code now exists, revoke the reopened (older) one again,
            # guarded so only our own still-open reopen is touched. A
            # SQL-level conditional update (NOT EXISTS, via an RPC) would
            # close this window entirely; that needs a migration.
            if not reopened.data:
                log.error(
                    "provisioning: claim reopen matched no row; code stays closed until the stamp goes stale",
                    student_id=claim_student_id,
                )
            if reopened.data:
                again = _svc().table("claim_codes").select("id").eq(
                    "student_id", claim_student_id
                ).is_("redeemed_at", "null").is_("revoked_at", "null").limit(5).execute()
                if any(r.get("id") != claim_id for r in (again.data or [])):
                    _svc().table("claim_codes").update({"revoked_at": _now()}).eq(
                        "id", claim_id
                    ).is_("redeemed_at", "null").is_("revoked_at", "null").execute()
                    log.warning("provisioning: reopened claim revoked, newer live code appeared")
    except Exception as release_exc:  # noqa: BLE001
        # The code stays stamped; it turns stale after _REDEEM_STAMP_TTL
        # and an admin can then reissue.
        log.error(
            "provisioning: claim reopen failed; code stays closed until the stamp goes stale",
            student_id=claim_student_id, error=str(release_exc),
        )


@router.post("/students/claim", response_model=ResponseModel)
async def claim_account(
    payload: ClaimRequest = Body(...),
    request: Request = None,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Redeem a printed claim code → own the account.

    AUTOMATIC RECONCILIATION (deterministic branch): the caller is an existing
    (self-signed-up) account redeeming a provisioned code. Rather than leave two
    rows, we MERGE — the provisioned row's school-owned context transfers to the
    caller, the provisioned row is retired, and the claim closes. Zero school
    effort. (Fuzzy/background matching lives in the Celery reconciler.)

    The redemption is claimed with one conditional update (only while the code
    is still unredeemed and unrevoked) BEFORE anything is merged, so two
    concurrent redeemers cannot both succeed. Failed attempts are limited per
    account and per known client address.
    """
    code = (payload.code or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Claim code is required.")
    scopes = _claim_scopes(request, current_user)
    waits = [w for w in (limiter.check(key) for limiter, key in scopes) if w]
    if waits:
        log.warning("provisioning: claim attempt throttled", scopes=len(scopes))
        raise HTTPException(
            status_code=429,
            detail="Too many incorrect codes. Try again later.",
            headers={"Retry-After": str(max(waits))},
        )
    redeemed_stamp: Optional[str] = None
    claim_id: Optional[str] = None  # set before the UPDATE: it may apply and still raise
    claim_student_id: Optional[str] = None
    try:
        cres = _svc().table("claim_codes").select(
            "id, student_id, school_id, expires_at"
        ).eq("code", code).is_("redeemed_at", "null").is_(
            "revoked_at", "null"
        ).limit(1).execute()
        cc = (cres.data or [None])[0]
        if not cc or (cc.get("expires_at") and cc["expires_at"] < _now()):
            # Always run the lookup so unknown and redeemed codes take equal time.
            prior = _already_claimed_by_caller(code, current_user["id"])
            if cc:
                prior = None  # expired but unredeemed: never a success
            if prior is not None:
                # Double tap: the first request already claimed this account.
                return ResponseModel(
                    data={"claimed": True, "school_id": prior},
                    message="Account claimed. It's yours now.",
                )
            raise _claim_rejected(scopes)

        provisioned_id = cc["student_id"]
        school_id = cc["school_id"]
        caller_id = current_user["id"]

        if not can_sign_in_again(current_user):
            # Claimed now, the account would be lost with this session. Sign-up
            # confirms an address with an emailed code, and the code on the card
            # then moves the school's guidance to that account. It stays unused here.
            raise HTTPException(status_code=400, detail=_CLAIM_NEEDS_SIGN_IN)

        # Atomic redeem: succeeds for exactly one caller.
        redeemed_stamp = _now()
        claim_id = cc["id"]
        claim_student_id = provisioned_id
        won = _svc().table("claim_codes").update(
            {"redeemed_at": redeemed_stamp}
        ).eq("id", cc["id"]).is_("redeemed_at", "null").is_(
            "revoked_at", "null"
        ).execute()
        if not (won.data or []):
            redeemed_stamp = None
            raise _claim_rejected(scopes)

        if caller_id == provisioned_id:
            updates = {"claim_state": "claimed", "last_login": _now()}
            claimed_rows = _users().update(updates).eq("id", provisioned_id).execute()
            if not (getattr(claimed_rows, "data", None) or []):
                # The shell was removed (e.g. merged away by an admin) between
                # the redeem stamp and this update: nothing was claimed. Never
                # answer claimed:true; the except path reopens the code.
                raise _ClaimNotApplied("claim_state update matched no row")
        else:
            # MERGE: an existing self-account redeems the provisioned code. Move the
            # provisioned row's school context onto the caller, retire the provisioned row.
            try:
                merge_provisioned_into_student(
                    provisioned_student_id=provisioned_id,
                    real_student_id=caller_id,
                    school_id=school_id,
                    own_claim_code_id=claim_id,
                )
            except MergeInProgress:
                # Another caller's redeem of the shell is in flight: transient.
                # Give the caller's own code back (stamp-guarded), answer the
                # same uniform 404, and do not count it as a failed guess: the
                # caller already held a valid code, so this is no oracle.
                _reopen_claim_code(claim_id, claim_student_id, redeemed_stamp)
                raise HTTPException(status_code=404, detail=_CLAIM_REJECTED)
            except MergeRefused:
                # The target is already claimed (or gone): never merge it away.
                # Same uniform answer as an unknown code; the stamped code stays
                # closed (it must not become redeemable again).
                raise _claim_rejected(scopes)

        return ResponseModel(
            data={"claimed": True, "school_id": school_id},
            message="Account claimed. It's yours now.",
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: claim failed", error=str(exc))
        not_applied = isinstance(exc, _ClaimNotApplied)
        if claim_id and redeemed_stamp:
            _reopen_claim_code(claim_id, claim_student_id, redeemed_stamp)
        if not_applied:
            raise _claim_rejected(scopes)
        raise HTTPException(status_code=500, detail="Could not claim the account.")


class AffiliateRequest(BaseModel):
    school_code: str


def _school_for_affiliation(svc, code: str) -> Optional[dict]:
    """Read a school code across both sides of the address migration.

    Affiliation itself only needs the school identity. Address fields are
    enriched when migration 13 is present, but an older dev database should
    not turn a valid school code into a generic 500.
    """
    try:
        result = svc.table("schools").select(
            "id, name, institution_type, address, city, state, country"
        ).eq("school_code", code).limit(1).execute()
    except Exception:
        result = svc.table("schools").select("id, name, institution_type").eq(
            "school_code", code
        ).limit(1).execute()
    return (result.data or [None])[0]


@router.post("/students/affiliate", response_model=ResponseModel)
async def affiliate(
    payload: AffiliateRequest = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Self-affiliate via a school code. Creates an aggregate-only link and
    PROMPTS for consent — it does NOT expose the student individually."""
    code = (payload.school_code or "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="School code is required.")
    try:
        school = _school_for_affiliation(_svc(), code)
        if not school:
            raise HTTPException(status_code=404, detail="No school matches that code.")
        _svc().table("student_affiliations").upsert({
            "id": str(uuid.uuid4()),
            "student_id": current_user["id"],
            "school_id": school["id"],
            "source": "school_code",
            "self_reported": True,
        }, on_conflict="student_id,school_id").execute()
        return ResponseModel(
            data={
                "school_id": school["id"],
                "school_name": full_name(school) or None,
                "school_address": school.get("address"),
                "consent_required": True,
            },
            message=f"You're linked to {full_name(school) or None}. "
                    "Choose whether to share your individual progress with them.",
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: affiliate failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not affiliate.")


class ConsentRequest(BaseModel):
    school_id: str
    scope: str = "progress"  # progress | contact | full


def _validate_consent_scope(scope: Optional[str]) -> str:
    value = (scope or "progress").strip().lower()
    if value not in _CONSENT_SCOPES:
        raise HTTPException(status_code=400, detail="Choose a valid consent scope.")
    return value


def _require_student_affiliation(student_id: str, school_id: str) -> None:
    """Consent is only meaningful for an existing student-school link."""
    row = _svc().table("student_affiliations").select("id").eq(
        "student_id", student_id
    ).eq("school_id", school_id).limit(1).execute().data or []
    if not row:
        raise HTTPException(
            status_code=403,
            detail="Link this school to your account before changing sharing.",
        )


@router.post("/students/consent", response_model=ResponseModel)
async def grant_consent(
    payload: ConsentRequest = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Grant individual visibility to a school (per-school, revocable)."""
    try:
        scope = _validate_consent_scope(payload.scope)
        _require_student_affiliation(current_user["id"], payload.school_id)
        _svc().table("student_consents").upsert({
            "id": str(uuid.uuid4()),
            "student_id": current_user["id"],
            "school_id": payload.school_id,
            "scope": scope,
            "granted_by": "self",
            "granted_at": _now(),
            "revoked_at": None,
        }, on_conflict="student_id,school_id,scope").execute()
        return ResponseModel(data={"granted": True}, message="Sharing enabled. You can revoke this anytime.")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: consent grant failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not record consent.")


@router.delete("/students/consent", response_model=ResponseModel)
async def revoke_consent(
    payload: ConsentRequest = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Revoke individual visibility — the student collapses back to aggregate-only."""
    try:
        # No link check: withdrawing only touches the student's own rows, and must
        # work even when the link itself is gone.
        scope = _validate_consent_scope(payload.scope)
        _svc().table("student_consents").update({"revoked_at": _now()}).eq(
            "student_id", current_user["id"]
        ).eq("school_id", payload.school_id).eq("scope", scope).execute()
        return ResponseModel(data={"revoked": True}, message="Sharing turned off.")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: consent revoke failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not revoke consent.")


class ConsentRequestCreate(BaseModel):
    scope: str = "progress"
    message: Optional[str] = Field(default=None, max_length=500)


class ConsentDecision(BaseModel):
    decision: str


def _consent_request_out(row: dict, school: Optional[dict] = None) -> dict:
    return {
        "id": row.get("id"),
        "school_id": row.get("school_id"),
        "school_name": full_name(school or {}) or None,
        "school_address": (school or {}).get("address"),
        "scope": row.get("scope") or "progress",
        "message": row.get("message"),
        "status": row.get("status") or "pending",
        "created_at": row.get("created_at"),
        "responded_at": row.get("responded_at"),
    }


@router.post("/consent-requests", response_model=ResponseModel)
async def request_student_consent(
    payload: ConsentRequestCreate = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Ask claimed affiliated students for permission without revealing them.

    The response is deliberately aggregate-only. The school never receives
    hidden student IDs or a list of recipients; each student decides from the
    student app. This keeps a claimed account retained and anonymised at the
    admin read boundary rather than deleting it.
    """
    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    scope = _validate_consent_scope(payload.scope)
    message = (payload.message or "").strip() or None
    try:
        affiliations = _svc().table("student_affiliations").select(
            "student_id"
        ).eq("school_id", school_id).limit(20000).execute().data or []
        student_ids = list(dict.fromkeys(
            row.get("student_id") for row in affiliations if row.get("student_id")
        ))
        if not student_ids:
            return ResponseModel(data={"queued": 0}, message="There are no claimed affiliated Students to contact.")

        claimed: list[dict] = []
        for i in range(0, len(student_ids), 500):
            rows = _users().select("id, provenance, claim_state, student_class, settings").in_(
                "id", student_ids[i:i + 500]
            ).execute().data or []
            claimed.extend(row for row in rows if row.get("claim_state") == "claimed")
        # Only a secondary school may ask a JS1-JS3 student.
        js_ids = set() if _org_allows_js_stages(_school_org_type(school_id)) else _js_student_ids(claimed)
        claimed_ids = [row["id"] for row in claimed if row["id"] not in js_ids]

        active = _svc().table("student_consents").select(
            "student_id"
        ).eq("school_id", school_id).eq("scope", scope).is_(
            "revoked_at", "null"
        ).not_.is_("granted_at", "null").in_(
            "student_id", claimed_ids or ["00000000-0000-0000-0000-000000000000"]
        ).execute().data or []
        already_shared = {row.get("student_id") for row in active}
        targets = [sid for sid in claimed_ids if sid not in already_shared]

        queued = 0
        for student_id in targets:
            try:
                result = _svc().table("student_consent_requests").insert({
                    "id": str(uuid.uuid4()),
                    "student_id": student_id,
                    "school_id": school_id,
                    "scope": scope,
                    "requested_by": current_user["id"],
                    "message": message,
                    "status": "pending",
                }).execute()
                if result.data:
                    queued += 1
            except Exception as exc:  # duplicate pending requests are harmless
                log.info("provisioning: consent request skipped", student_id=student_id, error=str(exc))

        return ResponseModel(
            data={"queued": queued, "already_shared": len(already_shared)},
            message=(
                f"Consent request sent to {queued} claimed Student(s). "
                "Nothing is shared until each Student chooses."
            ),
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: consent request failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Consent requests are not available until the privacy migration is applied.")


@router.get("/students/consent-requests", response_model=ResponseModel)
async def list_student_consent_requests(
    current_user: dict = Depends(Auth.get_current_user),
):
    """Return only the current student's own pending consent invitations."""
    try:
        rows = _svc().table("student_consent_requests").select(
            "id, school_id, scope, message, status, created_at, responded_at"
        ).eq("student_id", current_user["id"]).eq("status", "pending").order(
            "created_at", desc=True
        ).limit(100).execute().data or []
        school_ids = list({row.get("school_id") for row in rows if row.get("school_id")})
        schools = {}
        if school_ids:
            try:
                school_rows = _svc().table("schools").select(
                    "id, name, institution_type, address"
                ).in_("id", school_ids).execute().data or []
            except Exception:
                school_rows = _svc().table("schools").select(
                    "id, name, institution_type"
                ).in_("id", school_ids).execute().data or []
            schools = {row.get("id"): row for row in school_rows}
        return ResponseModel(data=[_consent_request_out(row, schools.get(row.get("school_id"))) for row in rows])
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: consent requests unavailable", error=str(exc))
        return ResponseModel(data=[])


@router.post("/students/consent-requests/{request_id}/respond", response_model=ResponseModel)
async def respond_to_student_consent_request(
    request_id: str,
    payload: ConsentDecision = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Let the student accept or decline one school invitation."""
    decision = (payload.decision or "").strip().lower()
    if decision not in {"grant", "decline"}:
        raise HTTPException(status_code=400, detail="Choose grant or decline.")
    try:
        rows = _svc().table("student_consent_requests").select(
            "id, school_id, scope, status"
        ).eq("id", request_id).eq("student_id", current_user["id"]).limit(1).execute().data or []
        request_row = rows[0] if rows else None
        if not request_row or request_row.get("status") != "pending":
            raise HTTPException(status_code=404, detail="Consent request is no longer pending.")
        scope = _validate_consent_scope(request_row.get("scope"))
        _require_student_affiliation(current_user["id"], request_row["school_id"])
        now = _now()
        if decision == "grant":
            _svc().table("student_consents").upsert({
                "id": str(uuid.uuid4()),
                "student_id": current_user["id"],
                "school_id": request_row["school_id"],
                "scope": scope,
                "granted_by": "self",
                "granted_at": now,
                "revoked_at": None,
            }, on_conflict="student_id,school_id,scope").execute()
            status = "accepted"
            message = "Sharing enabled for this school. You can revoke it anytime."
        else:
            status = "declined"
            message = "The school will continue to see aggregate totals only."
        _svc().table("student_consent_requests").update({
            "status": status,
            "responded_at": now,
        }).eq("id", request_id).eq("student_id", current_user["id"]).eq(
            "status", "pending"
        ).execute()
        return ResponseModel(data={"status": status}, message=message)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: consent request response failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Consent requests are not available until the privacy migration is applied.")


# Declared after DELETE /students/consent on purpose. Routes are tried in order,
# so above it this one takes the student's "Keep private" for a user id and
# refuses it (tests/test_route_order.py).
@router.delete("/students/{user_id}", response_model=ResponseModel)
async def delete_student_account(
    user_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Delete one wrong/unclaimed Student shell created by this school."""

    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    try:
        row = (
            _users()
            .select("id, provisioning_school_id, provenance, claim_state, chosen_direction")
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or [None]
        )[0]
        _deletion_gate(row, school_id)
        _delete_unclaimed_student(_svc(), user_id)
        return ResponseModel(data={"deleted": True, "student_id": user_id})
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: delete student failed", student_id=user_id, error=str(exc))
        raise HTTPException(status_code=500, detail="Could not delete this Student account.")


# ─────────────────────────────────────────────────────────────
# 5. Career report + login card (server-side, admin-gated)
#
# Assembles from REAL taxonomy only. No demand/salary numbers (still
# coming_soon), so every line is honest today.
# ─────────────────────────────────────────────────────────────

def _resolve_report_context(
    user: dict, school_name: Optional[str], generated_on: str, snapshot_id: Optional[str] = None,
) -> ReportContext:
    """Build a ReportContext from the student's chosen_direction + taxonomy.

    Reads the explicit domain-owned foundation table, domain description, its
    roles, and the chosen programme. Every field degrades gracefully to
    None/empty — never invents or falls back to role-frequency foundations.
    """
    # New guidance-path records preserve the complete selected branches. Keep
    # the legacy direction resolver below as a compatibility fallback for
    # existing provisioned Students created before the path migration.
    try:
        path_row = (_svc().table("guidance_report_paths").select("path, source, updated_at")
                    .eq("student_id", user.get("id")).limit(1).execute().data or [None])[0]
        if snapshot_id:
            path_row = _report_version(path_row, snapshot_id)
        if path_row:
            full_path = resolve_guidance_report_context(_svc(), user, path_row, school_name)
            programme = full_path.get("programme") or {}
            academic = full_path.get("academicContext") or {}
            return ReportContext(
                student_name=full_path.get("studentName") or user.get("username") or "Student",
                student_class=academic.get("class") or user.get("student_class"),
                stream=academic.get("stream") or user.get("stream"),
                school_name=academic.get("schoolName") or school_name,
                programme_name=plain_programme_name(programme.get("name")),
                full_path=full_path,
                generated_on=generated_on,
            )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: selected guidance path read partial", error=str(exc))
        if snapshot_id:
            # One saved version was asked for. The fallback below would print something else.
            raise HTTPException(status_code=503, detail="This report is temporarily unavailable.")

    direction = user.get("chosen_direction") or {}
    domain_key = direction.get("domain_key")
    role_key = direction.get("role_key")
    programme_id = direction.get("programme_id")

    domain_name = domain_description = None
    foundation_skills: List[str] = []
    roles: List[str] = []
    programme_name = None

    try:
        if domain_key:
            dres = _svc().table("domains").select(
                "id, domain_key, name, description"
            ).eq("domain_key", domain_key).limit(1).execute()
            dom = (dres.data or [None])[0]
            if dom:
                domain_name = dom.get("name")
                domain_description = dom.get("description")
                foundation_rows = _svc().table("career_guidance_foundations").select(
                    "item_name"
                ).eq("domain_id", dom["id"]).order("display_order").execute().data or []
                foundation_skills = [
                    str(row["item_name"]).strip()
                    for row in foundation_rows[:12]
                    if row.get("item_name")
                ]
                # Roles reachable from this domain.
                rres = _svc().table("domain_roles").select("role_name").eq(
                    "domain_id", dom["id"]
                ).limit(12).execute()
                roles = [r["role_name"] for r in (rres.data or []) if r.get("role_name")]
        # If a specific role was chosen, surface it first.
        if role_key:
            rr = _svc().table("domain_roles").select("role_name").eq(
                "role_key", role_key
            ).limit(1).execute()
            rn = (rr.data or [{}])[0].get("role_name")
            if rn:
                roles = [rn] + [r for r in roles if r != rn]
        if programme_id:
            pres = _svc().table("programmes").select("name").eq(
                "id", programme_id
            ).limit(1).execute()
            programme_name = plain_programme_name((pres.data or [{}])[0].get("name"))
            # Administrator-led guidance normally stores a programme only.
            # Resolve its real programme-to-domain links here so the downloaded
            # pathway is useful even without a separate domain/role picker.
            if not domain_name:
                pd_rows = _svc().table("programme_domain").select(
                    "domain_id"
                ).eq("programme_id", programme_id).limit(20).execute().data or []
                domain_ids = [row.get("domain_id") for row in pd_rows if row.get("domain_id")]
                if domain_ids:
                    drows = _svc().table("domains").select(
                        "id, name, description"
                    ).in_("id", domain_ids).execute().data or []
                    for drow in drows:
                        domain_name = domain_name or drow.get("name")
                        domain_description = domain_description or drow.get("description")
                        foundation_rows = _svc().table("career_guidance_foundations").select(
                            "item_name"
                        ).eq("domain_id", drow["id"]).order("display_order").execute().data or []
                        for row in foundation_rows[:12]:
                            label = str(row.get("item_name") or "").strip()
                            if label and label not in foundation_skills:
                                foundation_skills.append(label)
                    rrows = _svc().table("domain_roles").select(
                        "role_name"
                    ).in_("domain_id", domain_ids).limit(24).execute().data or []
                    roles = [row.get("role_name") for row in rrows if row.get("role_name")]
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: report taxonomy read partial", error=str(exc))

    return ReportContext(
        student_name=user.get("username") or "Student",
        student_class=user.get("student_class"),
        stream=user.get("stream"),
        school_name=school_name,
        domain_name=domain_name,
        domain_description=domain_description,
        foundation_skills=foundation_skills,
        roles=roles,
        programme_name=programme_name,
        generated_on=generated_on,
    )


def _load_school_student(user_id: str, school_id: str, *, for_claim_card: bool = False) -> dict:
    """Fetch an individually visible, in-scope student; 404 otherwise.

    Roster filtering is not enough protection because a caller can manually
    construct a URL containing a user ID. Keep the same visibility rule at the
    guidance-path boundary: an unclaimed provisioned account is operable by
    its school, while a claimed/self-affiliated account requires active
    progress/full consent for this school.

    ``for_claim_card``: JS1-JS3 students have no guidance yet, but a secondary
    school still hands them a claim card, so the card alone also accepts them.
    """
    user_fields = (
        "id, username, student_class, stream, chosen_direction, "
        "provisioning_school_id, provenance, claim_state, provisioned_user_type, settings"
    )
    try:
        ures = _users().select(user_fields).eq("id", user_id).limit(1).execute()
    except Exception:
        # Keep rolling deployments usable before the additive column migration
        # reaches every environment; _stored_provisioned_type also reads the
        # compatibility value from settings.
        ures = _users().select(
            "id, username, student_class, stream, chosen_direction, "
            "provisioning_school_id, provenance, claim_state, settings"
        ).eq("id", user_id).limit(1).execute()
    u = (ures.data or [None])[0]
    if not u:
        raise HTTPException(status_code=404, detail="Student not found.")
    # The student must be affiliated with (or provisioned by) this school.
    if u.get("provisioning_school_id") != school_id:
        aff = _svc().table("student_affiliations").select("student_id").eq(
            "student_id", user_id
        ).eq("school_id", school_id).limit(1).execute()
        if not aff.data:
            raise HTTPException(status_code=404, detail="Student not found for your school.")

    school_rows = _svc().table("schools").select("institution_type").eq(
        "id", school_id
    ).limit(1).execute().data or []
    if not school_rows:
        raise HTTPException(status_code=404, detail="School not found.")
    organisation_type = _normalise_org_type(school_rows[0].get("institution_type")) or ""
    provisioned_type = _stored_provisioned_type(u)
    js_allowed = _org_allows_js_stages(organisation_type)
    js_card = for_claim_card and js_allowed and _user_holds_js_stage(u)
    in_scope = js_card or _guidance_context_is_allowed(
        organisation_type,
        provisioned_type,
        u.get("student_class"),
        u.get("stream"),
    )
    # JS1-JS3 belong to secondary schools only, whatever else the account records.
    if not in_scope or (not js_allowed and _js_student_ids([{**u, "id": user_id}])):
        raise HTTPException(
            status_code=403,
            detail="This Student's learner stage or stream is outside your organisation's guidance scope.",
        )

    consent = []
    if not _guidance_visibility_is_allowed(
        u.get("provenance"),
        u.get("claim_state"),
        u.get("provisioning_school_id"),
        school_id,
        False,
    ):
        consent = _svc().table("student_consents").select("id").eq(
            "student_id", user_id
        ).eq("school_id", school_id).in_("scope", ["progress", "full"]).not_.is_(
            "granted_at", "null"
        ).is_("revoked_at", "null").limit(1).execute().data or []
    if not _guidance_visibility_is_allowed(
        u.get("provenance"),
        u.get("claim_state"),
        u.get("provisioning_school_id"),
        school_id,
        bool(consent),
    ):
        raise HTTPException(status_code=404, detail="Student not found for your guidance scope.")
    return u


def _require_guided_student(user: dict, snapshot_id: Optional[str] = None) -> dict:
    # A saved version is checked on its own programme and university
    # (_require_confirmed_report_path), also after the current plan was emptied.
    if not snapshot_id and not user.get("chosen_direction"):
        raise HTTPException(
            status_code=409,
            detail="Complete Student guidance before printing a report.",
        )
    return user


def _report_version(row: Optional[dict], snapshot_id: str) -> dict:
    """The Student's path row showing one saved version; 404 when it is not theirs."""
    path = (row or {}).get("path")
    if not isinstance(path, dict):
        raise HTTPException(status_code=404, detail="That saved report was not found.")
    return {**row, "path": _path_with_selected_learning_snapshot(path, snapshot_id)}


def _require_confirmed_report_path(user_id: str, snapshot_id: Optional[str] = None) -> dict:
    """Reports require programme + university resolution, not just a direction."""
    try:
        row = (_svc().table("guidance_report_paths").select("path")
               .eq("student_id", user_id).limit(1).execute().data or [None])[0]
    except Exception as exc:  # noqa: BLE001
        log.warning("provisioning: report path lookup failed", error=str(exc))
        row = None
        if snapshot_id:
            raise HTTPException(status_code=503, detail="This report is temporarily unavailable.")
    if snapshot_id:
        row = _report_version(row, snapshot_id)
    path = (row or {}).get("path") or {}
    programme = path.get("programme") if isinstance(path.get("programme"), dict) else {}
    university = path.get("university") if isinstance(path.get("university"), dict) else {}
    if not (programme.get("id") or programme.get("name")) or not (university.get("id") or university.get("name")):
        raise HTTPException(
            status_code=409,
            detail="Complete the Student's programme and university guidance before printing a report.",
        )
    return row


def _school_name(school_id: str) -> Optional[str]:
    try:
        s = _svc().table("schools").select("name, institution_type").eq("id", school_id).limit(1).execute()
        return full_name((s.data or [{}])[0]) or None
    except Exception:  # noqa: BLE001
        return None


@router.patch("/students/{user_id}/guidance", response_model=ResponseModel)
async def save_student_guidance(
    user_id: str,
    payload: GuidanceUpdate = Body(...),
    current_user: dict = Depends(Auth.require_admin),
):
    """Save the Student's selected direction before a report can be printed.

    The administrator may guide a provisioned Student before the Student claims
    the account. Only the direction is persisted; subjects and grades remain
    transient inputs and are never copied into the account.
    """
    school_id = _require_school_role(current_user, GUIDANCE_WRITE_ROLES)
    direction = payload.chosen_direction.model_dump(exclude_none=True)
    if not direction:
        raise HTTPException(status_code=400, detail="Choose a programme or career direction first.")
    _load_school_student(user_id, school_id)
    try:
        result = _users().update({"chosen_direction": direction}).eq("id", user_id).execute()
        if not result.data:
            raise RuntimeError("Student guidance update matched no account")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: Student guidance save failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not save Student guidance.")
    return ResponseModel(
        data={
            "user_id": user_id,
            "chosen_direction": direction,
            "guidance_complete": True,
        },
    )


def _clear_direction_of_removed_programme(user_id: str, before: dict, after: dict) -> None:
    """A plan that lost its programme no longer counts as completed guidance.

    Only a direction that is exactly the removed programme and nothing else, as the
    save below writes it, is cleared. A field, a role or another programme was chosen
    elsewhere (at import, or with PATCH .../guidance) and stays. The comparison is
    part of the update, so another direction saved in the meantime is not lost.
    """
    removed, chosen = before.get("programme"), after.get("programme")
    removed_id = removed.get("id") if isinstance(removed, dict) else None
    if not removed_id or (isinstance(chosen, dict) and (chosen.get("id") or chosen.get("name"))):
        return
    _users().update({"chosen_direction": None}).eq("id", user_id).eq(
        "chosen_direction", json.dumps({"programme_id": removed_id})
    ).execute()


@router.put("/students/{user_id}/guidance-path", response_model=ResponseModel)
async def save_student_guidance_path(
    user_id: str,
    payload: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.require_admin),
):
    """Save a selected path or an unfinished resume checkpoint for one Student."""
    school_id = _require_school_role(current_user, GUIDANCE_WRITE_ROLES)
    _load_school_student(user_id, school_id)  # 404s unless the student belongs to this school
    raw_path = payload.get("path") if isinstance(payload.get("path"), dict) else {}
    path = _guidance_path_snapshot(raw_path)
    if not path:
        raise HTTPException(status_code=400, detail="Choose a guidance path before saving it.")
    source = payload.get("source") if payload.get("source") in {"admin_guidance", "explore"} else "admin_guidance"
    continues = guidance_path.read_continues(payload.get("continuesSnapshotIds"))
    expected = guidance_path.read_expected(payload.get("expectedUpdatedAt"))

    replaced: dict[str, Any] = {}

    def build(stored: dict[str, Any]) -> dict[str, Any]:
        nonlocal replaced
        replaced = stored  # the last one read is the one this save went over
        if guidance_path.is_resume_checkpoint(raw_path):
            return guidance_path.merge_checkpoint(stored, raw_path)
        return guidance_path.merge_paths(stored, raw_path, full_resume=True, continues=continues)

    try:
        row = guidance_path.write_path(
            _svc(), user_id, current_user["id"], build, source=source, expected=expected,
        )
        programme = path.get("programme") if isinstance(path.get("programme"), dict) else {}
        direction = {"programme_id": programme.get("id")} if programme.get("id") else None
        if direction:
            _users().update({"chosen_direction": direction}).eq("id", user_id).execute()
        else:
            _clear_direction_of_removed_programme(user_id, replaced, row["path"])
        return ResponseModel(data={
            "student_id": user_id, "saved": True,
            "path": guidance_path.path_for_client(row["path"]), "updated_at": row["updated_at"],
        })
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: selected guidance path save failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not save Student guidance yet.")


@router.get("/students/{user_id}/guidance-path", response_model=ResponseModel)
async def get_student_guidance_path(
    user_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Return the saved guidance path/checkpoint for a Student this admin may guide."""
    school_id = _require_school(current_user)
    _load_school_student(user_id, school_id)
    try:
        row = (_svc().table("guidance_report_paths").select("path, source, updated_at")
               .eq("student_id", user_id).limit(1).execute().data or [None])[0]
        return ResponseModel(data={
            "student_id": user_id,
            "path": guidance_path.path_for_client((row or {}).get("path")),
            "source": (row or {}).get("source"),
            "updated_at": (row or {}).get("updated_at"),
        })
    except Exception as exc:  # noqa: BLE001
        log.error("provisioning: Student guidance path read failed", error=str(exc))
        raise HTTPException(status_code=500, detail="Could not load this Student's guidance yet.")


@router.get("/students/{user_id}/report.docx")
async def get_report_docx(
    user_id: str,
    snapshot_id: Optional[str] = Query(None, min_length=1, max_length=180),
    current_user: dict = Depends(Auth.require_admin),
):
    """Editable .docx career report — shareable to email/WhatsApp."""
    _require_career_report_exports_enabled()
    school_id = _require_school(current_user)
    u = _require_guided_student(_load_school_student(user_id, school_id), snapshot_id)
    _require_confirmed_report_path(user_id, snapshot_id)
    ctx = _resolve_report_context(u, _school_name(school_id), _now()[:10], snapshot_id)
    data = build_report_docx(ctx)
    safe = (ctx.student_name or "student").replace(" ", "_")[:40]
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="career_report_{safe}.docx"'},
    )


@router.get("/students/{user_id}/report.html")
async def get_report_html(
    user_id: str,
    snapshot_id: Optional[str] = Query(None, min_length=1, max_length=180),
    current_user: dict = Depends(Auth.require_admin),
):
    """HTML career report — print-to-PDF in any browser."""
    _require_career_report_exports_enabled()
    school_id = _require_school(current_user)
    u = _require_guided_student(_load_school_student(user_id, school_id), snapshot_id)
    _require_confirmed_report_path(user_id, snapshot_id)
    ctx = _resolve_report_context(u, _school_name(school_id), _now()[:10], snapshot_id)
    return Response(content=build_report_html(ctx), media_type="text/html")


@router.get("/students/{user_id}/login-card.html")
async def get_login_card(
    user_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """The detachable login card carrying the live claim code (unclaimed only)."""
    school_id = _require_school_role(current_user, PROVISIONING_WRITE_ROLES)
    u = _load_school_student(user_id, school_id, for_claim_card=True)
    cres = _svc().table("claim_codes").select("code").eq(
        "student_id", user_id
    ).is_("redeemed_at", "null").is_("revoked_at", "null").order(
        "created_at", desc=True
    ).limit(1).execute()
    cc = (cres.data or [None])[0]
    if not cc:
        raise HTTPException(status_code=409, detail="No active claim code — the account is already claimed.")
    card = build_login_card_html(
        student_name=u.get("username") or "Student",
        claim_code=cc["code"],
        school_name=_school_name(school_id),
        student_class=u.get("student_class"),
        stream=u.get("stream"),
    )
    return Response(content=card, media_type="text/html")
