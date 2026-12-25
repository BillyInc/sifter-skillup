"""Setting up, claiming or coming to own another organisation follows the status of the ones a person has.

``registration_gate`` goes in front of the institutions router (see main.py) and
answers before anything is written. The rule itself is ``registration_hold``.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import ValidationError

import routes.institutions_routes as ir
from auth import Auth
from logger import log
from models import ResponseModel
from services.organisation_status import REGISTRATION_NOT_CHECKED, registration_hold
from university_names import typed_row, unlisted_message

router = APIRouter(prefix="/api/institutions", tags=["institutions"])


def _hold(current_user: dict, apart_from: Optional[str] = None) -> tuple[Optional[str], bool]:
    """(why the caller cannot set up another organisation, whether a document they send helps)."""
    hold = registration_hold(ir._svc(), current_user["id"], apart_from=apart_from)
    if not hold:
        return None, False
    # Verification sends to one organisation, which may be another of the caller's.
    opens = ir._membership_for_user(current_user, include_pending=True, strict=True) or {}
    can_send = hold.status == "rejected" and hold.speaks_for_it and opens.get("school_id") == hold.school_id
    return hold.message(can_send_document=can_send), can_send


def _seat_in(current_user: dict, school_id: str) -> dict:
    return ir._existing_member_row(current_user["id"], school_id) or {}


def _claimed_school(claim: "ir.VerificationClaim") -> Optional[str]:
    """The listed organisation this claim opens, found as the claim itself finds it, or None for a new one."""
    schools = ir._svc().table("schools").select("*").eq("institution_type", ir._normal_org_type(claim.organization_type))
    if claim.organization_id:
        chosen = schools.eq("id", claim.organization_id).limit(1).execute().data or []
        if chosen:
            return chosen[0]["id"]
        schools = ir._svc().table("schools").select("*").eq(
            "institution_type", ir._normal_org_type(claim.organization_type)
        )
    if unlisted_message(typed_row(claim.organization_name, ir._normal_org_type(claim.organization_type))):
        return None  # the claim does not match such a name to a listed row either
    address = (claim.address or "").strip().casefold()
    named = schools.ilike("name", (claim.organization_name or "").strip()).limit(50).execute().data or []
    at_address = next((row["id"] for row in named if (row.get("address") or "").strip().casefold() == address), None)
    return at_address or ir._listed_school_id(
        ir._svc(), (claim.organization_name or "").strip(), ir._normal_org_type(claim.organization_type)
    )


def _reason_against_claim(current_user: dict, claim: "ir.VerificationClaim") -> Optional[str]:
    """Decided by the seat the caller would have afterwards: an open invitation sets it, even over an earlier one."""
    reason, _ = _hold(current_user)
    if not reason:
        return None
    school_id = _claimed_school(claim)
    if not school_id:
        return reason
    # Read directly, so that a read that fails is answered with 503 and nothing is saved.
    invite = ir._pending_invite(ir._svc(), school_id, ir.confirmed_email(current_user, claim.email_proof))
    if invite:
        return _reason_against_invite(current_user, invite)
    # Without an invitation an earlier seat stays exactly as it is; without a seat this is a new claim.
    return None if _seat_in(current_user, school_id) else reason


def _reason_against_invite(current_user: dict, invite: dict) -> Optional[str]:
    """Why this open invitation may not be used now, or None when it makes nobody a new owner."""
    if invite.get("role") != "owner":
        return None
    seat = _seat_in(current_user, invite["school_id"])
    if ir._seat_is_active(seat) and seat.get("role") == "owner":
        return None
    return _hold(current_user, apart_from=invite["school_id"])[0]


def _reason_against_accepting(current_user: dict, invitation_id: str, email_proof: Optional[str]) -> Optional[str]:
    rows = (
        ir._svc().table("institution_member_invites").select("*").eq("id", invitation_id).limit(1).execute().data or []
    )
    email = ir.confirmed_email(current_user, email_proof)
    if not rows or ir._email_key(rows[0].get("invited_email")) != email:
        return None  # not this person's invitation: the route answers that
    return _reason_against_invite(current_user, rows[0])


async def registration_gate(request: Request, current_user: dict = Depends(Auth.get_current_user)) -> None:
    """Refuse a new organisation, a new claim or an owner's seat while an organisation of the caller is closed."""
    route = request.scope.get("endpoint")
    if route not in (ir.submit_verification, ir.accept_invitation):
        return
    try:
        body = (await request.json() if await request.body() else None) or {}
        if route is ir.submit_verification:
            claim = ir.VerificationClaim.model_validate(body)
        else:
            proof = ir.InvitationAcceptance.model_validate(body).email_proof
            invitation_id = str(ir.UUID(request.path_params["invitation_id"]))
    except (ValidationError, ValueError):
        return  # the route says what is wrong with the request
    try:
        if route is ir.submit_verification:
            reason = _reason_against_claim(current_user, claim)
        else:
            reason = _reason_against_accepting(current_user, invitation_id, proof)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: registration check failed", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=REGISTRATION_NOT_CHECKED) from exc
    if reason:
        raise HTTPException(status_code=409, detail=reason)


@router.get("/me/registration", response_model=ResponseModel)
async def get_my_registration(current_user: dict = Depends(Auth.get_current_user)):
    """Whether the caller may set up or claim another organisation, and if not, why."""
    try:
        reason, can_send_document = _hold(current_user)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: registration check failed", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=REGISTRATION_NOT_CHECKED) from exc
    return ResponseModel(data={"allowed": reason is None, "reason": reason, "canSendDocument": can_send_document})
