# ============================================================
# Class subjects: what a secondary school teaches in its Science, Art and
# Commercial classes.
#
# Owner side: only a seat that already sees JS students (an explicit
# secondary_school and a student-managing role) may read or change the lists.
# The school always comes from the seat, never from the request.
#
# Student side: the list of the student's own linked secondary school, and only
# once that school is verified. No role, staff detail or reason is sent.
#
# Rollout safety: backend/migration_school_class_subjects_2026-12-23.sql is
# PROPOSED and may not be applied. While the table is missing the owner read
# says "not available yet", a save is refused, and students get the same
# "not_confirmed" answer as for a school that has entered nothing.
#
# No subject list is suggested or defaulted anywhere in this file.
# ============================================================
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from routes import provisioning_routes as prov
from routes.institutions_routes import _is_missing_column_error, _is_missing_table_error

router = APIRouter(prefix="/api", tags=["class-subjects"])

_SCHEMA = "skillup_dev"
_TABLE = "school_class_subjects"
CLASS_KEYS = ("science", "art", "commercial")

NOT_AVAILABLE = "Class subjects are not available yet."
NOT_ALLOWED = "Class subjects are for secondary school accounts that manage students."
CHANGED_SINCE = "This class has changed since you opened it. Load the latest before saving."
READ_FAILED = "Could not load your class subjects. Try again."
SAVE_FAILED = "Could not confirm the save. Try again."


class ClassSubjectsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    offered: StrictBool
    subjectCodes: List[str] = Field(default_factory=list, max_length=200)
    listComplete: StrictBool = False
    # 0 = nothing saved yet when the form was opened.
    expectedVersion: StrictInt = Field(ge=0)


def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _class_subjects_seat(current_user: dict = Depends(Auth.require_admin)) -> dict:
    """The caller's school and role. A dependency, so a refused caller is told
    nothing about the body they sent."""
    school_id = prov._require_school(current_user)
    if not prov._sees_js_students(current_user, school_id):
        raise HTTPException(status_code=403, detail=NOT_ALLOWED)
    role = prov._member_role(current_user, school_id)
    if role not in prov.PROVISIONING_WRITE_ROLES:  # the seat changed in between
        raise HTTPException(status_code=403, detail=NOT_ALLOWED)
    return {"school_id": school_id, "role": role}


def _catalogue() -> List[dict]:
    """Active O-level subjects in name order. Raises when it cannot be read."""
    rows = (
        _svc().table("subject_catalog")
        .select("id, code, name, aliases")
        .eq("active", True)
        .contains("exam_types", ["olevel"])
        .order("name")
        .execute()
        .data
    ) or []
    if not rows:
        raise RuntimeError("the subject catalogue is empty")
    return rows


def _rows(school_id: str) -> dict:
    rows = (
        _svc().table(_TABLE)
        .select("class_key, offered, subject_codes, list_complete, confirmed_by_role, confirmed_at, version")
        .eq("school_id", school_id)
        .execute()
        .data
    ) or []
    return {row["class_key"]: row for row in rows}


def _is_verified(school_id: str) -> bool:
    """Only the exact recorded state 'verified' counts. Raises on a failed read."""
    try:
        rows = _svc().table("schools").select("verification_status").eq("id", school_id).limit(1).execute().data or []
    except Exception as exc:  # noqa: BLE001
        if _is_missing_column_error(exc, "verification_status"):
            return False
        raise
    return bool(rows) and rows[0].get("verification_status") == "verified"


def _class_out(class_key: str, row: Optional[dict], catalogue: List[dict]) -> dict:
    """One class as stored. A code that has left the catalogue is counted, not
    named, and its list no longer counts as finished."""
    codes = set((row or {}).get("subject_codes") or [])
    subjects = [{"code": s["code"], "name": s["name"]} for s in catalogue if s["code"] in codes]
    unavailable = len(codes) - len(subjects)
    if row and not row.get("offered"):
        state = "not_offered"
    else:
        state = "listed" if subjects else "not_filled"
    return {
        "classKey": class_key,
        "state": state,
        "listComplete": bool(state == "listed" and row and row.get("list_complete") and not unavailable),
        "subjects": subjects,
        "unavailableCount": unavailable,
        "confirmedByRole": (row or {}).get("confirmed_by_role"),
        "confirmedAt": (row or {}).get("confirmed_at"),
        "version": (row or {}).get("version") or 0,
    }


# ── School side ──────────────────────────────────────────────────────────────


@router.get("/institutions/me/class-subjects", response_model=ResponseModel)
async def get_class_subjects(seat: dict = Depends(_class_subjects_seat)):
    try:
        rows = _rows(seat["school_id"])
        catalogue = _catalogue()
        verified = _is_verified(seat["school_id"])
    except Exception as exc:  # noqa: BLE001
        if _is_missing_table_error(exc) and _TABLE in str(exc):
            return ResponseModel(data={"status": "coming_soon", "data": None, "meta": {"notice": NOT_AVAILABLE}})
        # Never an empty form: the owner could save it over a real list.
        log.warning("class subjects: read failed", error=str(exc))
        raise HTTPException(status_code=503, detail=READ_FAILED)
    return ResponseModel(data={"status": "real", "meta": None, "data": {
        "schoolVerified": verified,
        "classes": [_class_out(key, rows.get(key), catalogue) for key in CLASS_KEYS],
        # The same rows a save is checked against, so the form can offer nothing
        # that would be refused. In name order, with no stream tag: which
        # subjects "belong" to a class is for the school to say.
        "catalogue": [
            {"id": s["id"], "code": s["code"], "name": s["name"], "aliases": s.get("aliases") or []}
            for s in catalogue
        ],
    }})


@router.put("/institutions/me/class-subjects/{class_key}", response_model=ResponseModel)
async def save_class_subjects(class_key: str, body: ClassSubjectsIn, seat: dict = Depends(_class_subjects_seat)):
    if class_key not in CLASS_KEYS:
        raise HTTPException(status_code=422, detail="Choose Science, Art or Commercial.")
    wanted = {code.strip().upper() for code in body.subjectCodes}
    if not body.offered and (wanted or body.listComplete):
        raise HTTPException(status_code=422, detail="A class your school does not offer cannot have subjects.")
    if body.listComplete and not wanted:
        raise HTTPException(status_code=422, detail="Pick at least one subject before marking this list as full.")
    try:
        catalogue = _catalogue()
    except Exception as exc:  # noqa: BLE001
        log.warning("class subjects: catalogue read failed on save", error=str(exc))
        raise HTTPException(status_code=503, detail="Could not save. The subject list could not be read. Try again.")
    codes = [s["code"] for s in catalogue if s["code"] in wanted]
    if len(codes) != len(wanted):
        raise HTTPException(status_code=422, detail="One of these subjects is not in the subject list. Load the latest and pick again.")

    values = {
        "offered": body.offered,
        "subject_codes": codes,
        "list_complete": body.listComplete,
        "confirmed_by_role": seat["role"],
        "confirmed_at": datetime.now(timezone.utc).isoformat(),
        "version": body.expectedVersion + 1,
        # What the owner saves is the school's own answer.
        "prefilled_from": None,
    }
    table = _svc().table(_TABLE)
    try:
        if body.expectedVersion == 0:
            saved = table.insert({"school_id": seat["school_id"], "class_key": class_key, **values}).execute().data
        else:
            saved = (
                table.update(values)
                .eq("school_id", seat["school_id"])
                .eq("class_key", class_key)
                .eq("version", body.expectedVersion)
                .execute()
                .data
            )
            if not saved:
                raise HTTPException(status_code=409, detail=CHANGED_SINCE)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        if _is_missing_table_error(exc):
            raise HTTPException(status_code=503, detail=f"{NOT_AVAILABLE} Nothing was saved.")
        if "23505" in f"{getattr(exc, 'code', '')} {exc}":
            raise HTTPException(status_code=409, detail=CHANGED_SINCE)
        log.warning("class subjects: save failed", error=str(exc))
        raise HTTPException(status_code=503, detail=SAVE_FAILED)
    if not saved:
        raise HTTPException(status_code=503, detail=SAVE_FAILED)
    return ResponseModel(data={"status": "real", "meta": None, "data": _class_out(class_key, saved[0], catalogue)})


# ── Student side ─────────────────────────────────────────────────────────────


def _student_school_id(user_id: str) -> Optional[str]:
    """The one secondary school shown to this student as "your school".

    Only a school in ``student_affiliations`` whose recorded type is exactly
    secondary_school. With several, the one on the starting point, else the
    newest link. Raises on a failed read."""
    links = (
        _svc().table("student_affiliations")
        .select("school_id, created_at")
        .eq("student_id", user_id)
        .order("created_at", desc=True)
        .execute()
        .data
    ) or []
    ids = [link["school_id"] for link in links if link.get("school_id")]
    if not ids:
        return None
    schools = _svc().table("schools").select("id, institution_type").in_("id", ids).execute().data or []
    secondary = {s["id"] for s in schools if prov._org_allows_js_stages(s.get("institution_type"))}
    ids = [i for i in ids if i in secondary]
    if len(ids) < 2:
        return ids[0] if ids else None
    points = _svc().table("student_starting_points").select("raw_profile").eq("user_id", user_id).limit(1).execute().data or []
    chosen = ((points[0].get("raw_profile") if points else None) or {}).get("secondarySchoolId")
    return chosen if chosen in ids else ids[0]


@router.get("/student/class-subjects", response_model=ResponseModel)
async def get_my_school_class_subjects(current_user: dict = Depends(Auth.get_current_user)):
    not_confirmed = ResponseModel(data={
        "status": "real", "meta": None, "data": {"state": "not_confirmed", "schoolId": None, "classes": []},
    })
    try:
        school_id = _student_school_id(current_user["id"])
        # An unverified, unlinked or silent school all read the same, so the
        # answer does not tell a student which it is.
        if not school_id or not _is_verified(school_id):
            return not_confirmed
        rows = _rows(school_id)
        if not rows:
            return not_confirmed
        catalogue = _catalogue()
    except Exception as exc:  # noqa: BLE001
        if _is_missing_table_error(exc):
            return not_confirmed
        log.warning("class subjects: student read failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Could not load your school's classes. Try again.")
    classes: List[dict[str, Any]] = []
    for key in CLASS_KEYS:
        row = _class_out(key, rows.get(key), catalogue)
        classes.append({
            "classKey": key,
            "state": row["state"],
            "listComplete": row["listComplete"],
            "subjects": row["subjects"],
            "updatedAt": None if row["state"] == "not_filled" else row["confirmedAt"],
        })
    if all(c["state"] == "not_filled" for c in classes):
        return not_confirmed
    return ResponseModel(data={"status": "real", "meta": None, "data": {
        "state": "ready", "schoolId": school_id, "classes": classes,
    }})
