# ============================================================
# Sifter LevelUp — saved career plans
#
#   GET    /api/career/plans        own plans, newest change first, targetStatus
#   POST   /api/career/plans        {id, plan}            create (safe to repeat)
#   PATCH  /api/career/plans/{id}   {revision, changes}   edit
#   DELETE /api/career/plans/{id}   delete (safe to repeat)
#
# Invariants
#   * Owner only. Every query filters by the caller's id AND the plan type, so
#     another person's plan, or one of the caller's notes, is "not found".
#   * Graduates and professionals only. Guests are refused everywhere. A JS1-JS3
#     learner cannot create or edit; they can still read and delete a plan saved
#     before their user type changed, so nothing is stuck in the account.
#   * No plan content in logs: only the type of an error is logged, and no
#     storage exception leaves this module (the logger prints local values).
#   * No school, admin, report or analytics code reads these rows.
#   * Stored in user_notes; see career_plans.py. No migration.
# ============================================================
from typing import Any, Callable, Optional

from fastapi import APIRouter, Body, Depends, HTTPException

import career_plans as cp
from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from routes.learning_analytics_routes import _learner_stage_status

router = APIRouter(prefix="/api/career/plans", tags=["plans"])

_UNAVAILABLE = "Plans are temporarily unavailable. Try again."
_NOT_FOUND = "Plan not found."
_ID_TAKEN = "This plan could not be saved with that id."
_STALE = "This plan was changed somewhere else. Reload it before saving."
_NOT_ELIGIBLE = "Saved plans are for graduates and professionals."
_MISSING_TABLE_CODES = {"PGRST205", "42P01"}


def _svc():
    return db.get_service_client().schema("skillup_dev")


def _run(label: str, fn: Callable[[], Any]) -> ResponseModel:
    """Map failures to HTTP errors without letting a storage error escape."""
    try:
        return ResponseModel(data={"status": "real", "data": fn(), "meta": None})
    except HTTPException:
        raise
    except cp.PlanError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except Exception as exc:  # noqa: BLE001
        log.error("career plans request failed", action=label, error=type(exc).__name__)
        if label == "list" and getattr(exc, "code", None) in _MISSING_TABLE_CODES:
            return ResponseModel(data={
                "status": "coming_soon", "data": None, "meta": {"notice": "Plans are not available yet."}})
        raise HTTPException(status_code=503, detail=_UNAVAILABLE) from None


def _member(current_user: dict = Depends(Auth.get_current_user)) -> dict:
    if current_user.get("auth_provider") == "guest":
        raise HTTPException(status_code=403, detail="Create an account to save a plan.")
    return current_user


def _refuse_js(user: dict) -> None:
    status = _learner_stage_status(user)
    if status == "js":
        raise HTTPException(status_code=403, detail=_NOT_ELIGIBLE)
    if status != "clear":
        raise HTTPException(status_code=503, detail=_UNAVAILABLE)


def _require_user_type(svc, user: dict, plan_user_type: str) -> None:
    """The caller's own saved starting point decides who may create a plan."""
    _refuse_js(user)
    rows = (
        svc.table("student_starting_points").select("user_type")
        .eq("user_id", user["id"]).limit(1).execute().data or []
    )
    saved = rows[0].get("user_type") if rows else None
    if saved not in ("graduate", "professional"):
        raise HTTPException(status_code=403, detail=_NOT_ELIGIBLE)
    if saved != plan_user_type:
        raise HTTPException(status_code=409, detail="Your profile has changed. Reload and try again.")


def _own(query, user_id: str):
    return query.eq("user_id", user_id).eq("entity_type", cp.PLAN_ENTITY_TYPE)


def _own_row(svc, user_id: str, plan_id: Optional[str]) -> Optional[dict]:
    if not plan_id:
        return None
    rows = _own(svc.table("user_notes").select("*"), user_id).eq("id", plan_id).limit(1).execute().data or []
    return rows[0] if rows else None


def _out(rows: list[dict], svc) -> list[dict]:
    read = []
    for row in rows:
        try:
            read.append((row, *cp.decode(row.get("body")), None))
        except cp.PlanError as exc:
            read.append((row, None, None, "newer_version" if isinstance(exc, cp.NewerPlan) else "damaged"))
    targets = iter(cp.resolve_targets(svc, [plan["target"] for _, _, plan, _ in read if plan]))
    out = []
    for row, revision, plan, problem in read:
        if problem:
            out.append({"id": row["id"], "unreadable": True, "reason": problem})
            continue
        found = next(targets)
        saved = (plan["target"] or {}).get("label")
        out.append({
            "id": row["id"],
            "revision": revision,
            "createdAt": row.get("created_at"),
            "updatedAt": row.get("updated_at"),
            "plan": plan,
            "targetStatus": {
                "status": found["status"],
                "currentLabel": found["name"] if found["name"] != saved else None,
            },
        })
    return out


def _checked_target(svc, target: Optional[dict]) -> Optional[dict]:
    """A new target with the catalogue's own name, or an error."""
    if target is None:
        return None
    found = cp.resolve_targets(svc, [target])[0]
    if found["status"] == "unknown":
        raise HTTPException(status_code=503, detail="We could not check this target. Try again.")
    if found["status"] != "available":
        raise cp.PlanError("That target is not in the catalogue. Choose another one.")
    if target["domainId"] not in (None, found["domainId"]):
        raise cp.PlanError("domainId does not match this target.")
    if target["areaId"] != found["areaId"]:
        # Refused, not dropped: dropping it would make a repeat of this save
        # look like different content.
        raise cp.PlanError("That area is not part of this role's field. Choose the role again.")
    return {**target, "label": found["name"]}


def _repeat_of(row: dict, plan: dict) -> bool:
    try:
        return cp.same_content(cp.decode(row.get("body"))[1], plan)
    except cp.PlanError:
        return False


def _request(body: Any, fields: set) -> dict:
    if not isinstance(body, dict) or set(body) != fields:
        raise cp.PlanError(f"Send exactly these fields: {', '.join(sorted(fields))}.")
    return body


@router.get("", response_model=ResponseModel)
async def list_plans(user: dict = Depends(_member)):
    def work():
        svc = _svc()
        rows = _own(svc.table("user_notes").select("*"), user["id"]).order("updated_at", desc=True).execute().data
        return _out(rows or [], svc)

    return _run("list", work)


@router.post("", response_model=ResponseModel)
async def create_plan(body: Any = Body(None), user: dict = Depends(_member)):
    """Create, or return the plan an earlier attempt with this id already saved."""
    def work():
        request = _request(body, {"id", "plan"})
        plan_id = cp.as_uuid(request["id"])
        if not plan_id:
            raise cp.PlanError("id must be a UUID.")
        plan = cp.clean_plan(request["plan"])
        if plan["state"] != "active":
            raise cp.PlanError("A new plan starts as active.")
        svc, uid = _svc(), user["id"]
        _require_user_type(svc, user, plan["startingContext"]["userType"])

        def earlier() -> Optional[dict]:
            row = _own_row(svc, uid, plan_id)
            if row and not _repeat_of(row, plan):
                raise HTTPException(status_code=409, detail=_ID_TAKEN)
            return row

        row = earlier()
        if not row:
            count = len(_own(svc.table("user_notes").select("id"), uid).execute().data or [])
            if count >= cp.MAX_PLANS_PER_USER:
                raise cp.PlanError(f"You can have up to {cp.MAX_PLANS_PER_USER} plans. Delete one to add another.")
            plan["target"] = _checked_target(svc, plan["target"])
            plan["startingContext"]["capturedAt"] = cp.now_iso()
            try:
                row = svc.table("user_notes").insert({
                    "id": plan_id, "user_id": uid, "entity_type": cp.PLAN_ENTITY_TYPE,
                    "body": cp.encode(1, plan),
                }).execute().data[0]
            except Exception as exc:
                if getattr(exc, "code", None) != "23505":
                    raise
                # The id exists: this save racing itself, one of the caller's
                # notes, or another person's row. Only the first is a success.
                row = earlier()
                if not row:
                    raise HTTPException(status_code=409, detail=_ID_TAKEN) from None
        return _out([row], svc)[0]

    return _run("create", work)


@router.patch("/{plan_id}", response_model=ResponseModel)
async def update_plan(plan_id: str, body: Any = Body(None), user: dict = Depends(_member)):
    def work():
        request = _request(body, {"revision", "changes"})
        if type(request["revision"]) is not int:
            raise cp.PlanError("revision must be a number.")
        svc, uid = _svc(), user["id"]
        _refuse_js(user)
        row = _own_row(svc, uid, cp.as_uuid(plan_id))
        if not row:
            raise HTTPException(status_code=404, detail=_NOT_FOUND)
        try:
            revision, stored = cp.decode(row.get("body"))
        except cp.PlanError:
            raise HTTPException(status_code=409, detail="This plan cannot be edited here.") from None
        if request["revision"] != revision:
            raise HTTPException(status_code=409, detail=_STALE)
        plan = cp.apply_changes(stored, request["changes"])
        if stored["state"] == "closed" and plan["state"] == "closed":
            raise HTTPException(status_code=409, detail="Reopen this plan to edit it.")
        if cp.same_target(plan["target"], stored["target"]):
            plan["target"] = stored["target"]
        else:
            plan["target"] = _checked_target(svc, plan["target"])
        if "startingContext" in request["changes"]:
            plan["startingContext"]["capturedAt"] = cp.now_iso()
        # updated_at is the lock: if another device saved since the read above,
        # nothing matches and nothing is written.
        saved = (
            _own(svc.table("user_notes").update({
                "body": cp.encode(revision + 1, plan), "updated_at": cp.now_iso(),
            }), uid)
            .eq("id", row["id"]).eq("updated_at", row["updated_at"]).execute().data
        )
        if not saved:
            raise HTTPException(status_code=409, detail=_STALE)
        return _out([saved[0]], svc)[0]

    return _run("update", work)


@router.delete("/{plan_id}", response_model=ResponseModel)
async def delete_plan(plan_id: str, user: dict = Depends(_member)):
    """Repeating it succeeds; an id that is not the caller's plan is untouched."""
    def work():
        target = cp.as_uuid(plan_id)
        if target:
            _own(_svc().table("user_notes").delete(), user["id"]).eq("id", target).execute()
        return {"deleted": True}

    return _run("delete", work)
