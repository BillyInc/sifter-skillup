# ============================================================
# Sifter LevelUp — Institutional / Administrator Routes
#
# SCAFFOLDING for the institutional (educator / institution-admin)
# side. NO institutional data exists yet — every endpoint returns a
# well-typed EMPTY / "coming_soon" response. NOTHING is fabricated:
# lists come back empty, the summary comes back zeroed-but-honest,
# and a `data_status: "coming_soon"` flag tells the client the
# underlying market data has not been ingested.
#
# When institutional ingestion lands, only these method bodies change
# (they start reading skillup_dev.organizations / market tables) — the
# paths, query params and field names already mirror src/types/institution.ts
# (the canonical frontend contract) so the UI needs no changes.
#
# PRIVACY MODEL (enforced here and in institutions-schema.sql):
#   - Institutional Intelligence is AGGREGATE only. No student PII is
#     ever returned by any endpoint in this module.
#   - There is INTENTIONALLY no endpoint that returns an individual
#     student roster. Individual visibility is consent-gated and stays
#     gated (aggregate-only until a guardian consent is recorded).
#   - Affiliation counts are k-anonymised: suppressed below threshold.
#
# Endpoints (all auth-protected via Auth.get_current_user), prefix /api/institutions:
#   GET  /me                              — current educator's Organization
#   POST /verify                          — accept a verification claim (status -> pending/claimed)
#   POST /me/invitations/code             — email a code to the caller's own address
#   POST /me/invitations/open             — that code -> open invitations + a short-lived email proof
#   POST /me/invitations/{id}/accept      — email proof -> the invited seat, no access code
#   GET  /{institution_id}/summary        — InstitutionSummary
#   GET  /{institution_id}/programme-demand   — list[ProgrammeDemandRow]
#   GET  /{institution_id}/domain-ranking?scope=nigerian|global|remote — list[DomainRankItem]
#   GET  /{institution_id}/alerts         — list[IntelligenceAlert]
#   GET  /{institution_id}/programme-skill-coverage — programme → domain → resource bridge
#   GET  /{institution_id}/skills-gap     — legacy demand-shaped compatibility route (empty)
#   GET  /{institution_id}/role-demand    — list[RoleDemandRow]
#   GET  /{institution_id}/peers          — list[PeerInstitutionRow]
#   GET  /{institution_id}/affiliation    — AffiliationStats (aggregate, k-anonymised)
#   GET  /{institution_id}/domain-reach   — DomainReachAudit (§5.1)
#   GET  /{institution_id}/domain-reach/leaderboard?filter=all|federal|state|private
#   GET  /{institution_id}/student-intelligence — StudentIntelligence rollup (§5.5)
# ============================================================
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone
import hmac
import re
from uuid import UUID, uuid4
from typing import Any, Callable, List, Literal, Optional

import jwt
from fastapi import APIRouter, Body, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, ConfigDict, Field

import auth_rate_limit
from auth import Auth
from avatar_storage import UploadRateLimiter
from config import settings
from earlier_sign_ins import can_end_sessions, ending_update, forget_devices
from database import db
from logger import log
from models import ResponseModel
from routes.student_pipeline_routes import _same_university
from services.organisation_status import REGISTRATION_NOT_CHECKED, status_is_open
from university_names import SECOND_SPELLINGS, full_name, listed_ids, main_name, school_named, typed_row, unlisted_message

router = APIRouter(prefix="/api/institutions", tags=["institutions"])

_SCHEMA = "skillup_dev"
_K_ANON_THRESHOLD = 5
_SPARKLINE_BUCKETS = 6
_VERIFICATION_BUCKET = "verification-proofs"
_MAX_VERIFICATION_PROOF_BYTES = 10 * 1024 * 1024
_ALLOWED_VERIFICATION_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
}

# The live rows are taxonomy-derived baselines, not source-backed labour-market
# ingestion. Keep demand-only institution views unavailable until that pipeline
# is explicitly approved and enabled.
_DEMAND_INGESTION_READY = False


# ─────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────

def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _resolve_org(current_user: dict) -> Optional[str]:
    """Return the school id the current user administers, or None.

    Resolves via institution_members (educator/institution_admin → school). The
    name is kept as _resolve_org for call-site stability, but the identity it
    returns is a skillup_dev.schools id.
    """
    member = _membership_for_user(current_user)
    return (member or {}).get("school_id")


def _is_missing_column_error(exc: Exception, column: str = "seat_status") -> bool:
    """True only when the database says the column itself does not exist.

    The "older schema" fallbacks below may relax a seat_status filter ONLY for
    this error. An empty result, a timeout or any other failure must never widen
    access (a revoked member used to be found again by the unfiltered retry).
    """
    text = str(exc).lower()
    return column in text and any(
        marker in text for marker in ("column", "schema cache", "does not exist", "not found")
    )


def _is_missing_table_error(exc: Exception) -> bool:
    """True only when the database says the TABLE itself is absent (schema not applied)."""
    text = f"{type(exc).__name__} {exc} {getattr(exc, 'code', '')}".lower()
    return any(m in text for m in ("pgrst205", "42p01", "could not find the table"))


def _is_check_violation(exc: Exception) -> bool:
    """True for a CHECK/constraint violation (a bad value, not a missing schema)."""
    text = f"{type(exc).__name__} {exc} {getattr(exc, 'code', '')}".lower()
    return "23514" in text or "violates check constraint" in text


_ACTIVE_SEAT = "active"
# A pending claim on a school nobody administers yet. It carries no admin scope.
_PENDING_SEAT = "invited"
_REVOKED_SEAT = "revoked"


def _seat_is_active(row: Optional[dict]) -> bool:
    """Active seat; rows from a schema without seat_status count as active."""
    return bool(row) and (row.get("seat_status") in (None, _ACTIVE_SEAT))


def _membership_for_user(
    current_user: dict, *, include_pending: bool = False, strict: bool = False
) -> Optional[dict]:
    """The user's institution_members row, or None.

    Only an ACTIVE seat carries admin scope. ``include_pending=True`` also returns
    a pending claim (seat_status 'invited'), which exists only so the claimant can
    submit verification proof for review. Revoked and suspended seats never
    resolve. The unfiltered retry runs only for a schema without seat_status.

    A failed read returns None, so every access check treats it as "no seat".
    ``strict=True`` raises it instead, for a caller that must not report a
    failure as "you have no organisation".
    """
    seats = [_ACTIVE_SEAT, _PENDING_SEAT] if include_pending else [_ACTIVE_SEAT]
    try:
        res = (
            _svc()
            .table("institution_members")
            .select("*")
            .eq("user_id", current_user["id"])
            .in_("seat_status", seats)
            .order("verified", desc=True)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        return (res.data or [None])[0]
    except Exception as exc:
        if not _is_missing_column_error(exc):
            log.warning("institutions: membership lookup failed", error=str(exc))
            if strict:
                raise
            return None
        log.warning("institutions: seat_status column missing, using the older lookup", error=str(exc))
    try:
        res = (
            _svc()
            .table("institution_members")
            .select("*")
            .eq("user_id", current_user["id"])
            .order("verified", desc=True)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        return (res.data or [None])[0]
    except Exception as exc:
        log.warning("institutions: membership lookup skipped", error=str(exc))
        if strict:
            raise
        return None


def _can_invite_members(member: Optional[dict], current_user: dict) -> bool:
    if member and not _seat_is_active(member):
        return False  # a pending, suspended or revoked seat can invite nobody
    role = (member or {}).get("role") or current_user.get("account_type")
    return role in {"owner", "institution_admin", "admin"}


def _org_from_school(school_id: str, *, strict: bool = False) -> Optional["Organization"]:
    """The organisation, or None when there is no such school or it could not be
    read. ``strict=True`` raises a failed read instead of returning None."""
    try:
        row = (_svc().table("schools").select("*").eq("id", school_id).limit(1).execute().data or [None])[0]
        if not row:
            return None
        raw_type = row.get("institution_type") or "university"
        org_type = raw_type if raw_type in {"secondary_school", "university", "tutorial_centre", "jamb_cafe"} else "university"
        return Organization(
            id=row.get("id") or school_id,
            type=org_type,
            name=full_name({**row, "institution_type": org_type}),
            official_name=row.get("official_name") or row.get("full_name"),
            short_name=row.get("short_name") or row.get("abbreviation"),
            jamb_code=row.get("jamb_code"),
            nuc_code=row.get("nuc_code"),
            state=row.get("state"),
            address=row.get("address"),
            city=row.get("city"),
            country=row.get("country"),
            school_code=row.get("school_code"),
            verification_status=row.get("verification_status") or "unverified",
            provider_session_only=bool(row.get("provider_session_only") or org_type in {"tutorial_centre", "jamb_cafe"}),
            verification_proof_submitted_at=row.get("verification_proof_submitted_at"),
        )
    except Exception as exc:
        log.warning("institutions: school profile read skipped", error=str(exc))
        if strict:
            raise
        return None


def _normal_org_type(raw: Optional[str]) -> str:
    if raw in {"secondary_school", "university", "tutorial_centre", "jamb_cafe"}:
        return raw
    return "university"


def _normal_account_type(raw: Optional[str], role: Optional[str]) -> str:
    if raw in {"educator", "institution_admin"}:
        return raw
    if role in {"owner", "dean", "institution_admin", "admin"}:
        return "institution_admin"
    return "educator"


def _code_slug(value: str) -> str:
    words = re.findall(r"[a-z0-9]+", (value or "").lower())
    compact = "".join(words)
    return (compact[:12] or "school").upper()


def _school_affiliation_code(svc, name: str, address: str, school_id: str) -> str:
    """Create a readable but record-scoped code.

    The UUID-derived suffix prevents same-name/same-initial schools from ever
    sharing a live code. The name prefix remains useful in referral links and
    printed cards; the address is part of the school identity, not the code.
    """
    prefix = _code_slug(name)
    suffix = re.sub(r"[^A-F0-9]", "", school_id.replace("-", "").upper())[:8]
    return f"{prefix}-{suffix}"


def _require_school_identity_schema(svc) -> None:
    """Fail clearly when the address/code migration is not applied.

    Admin identity must never be accepted while the database silently drops the
    address or school-code fields. The migration is intentionally checked before
    any school lookup or insert so a stale environment returns an actionable
    setup error instead of a misleading generic signup failure.
    """
    try:
        (
            svc.table("schools")
            .select("id, name, institution_type, address, city, state, country, school_code")
            .limit(1)
            .execute()
        )
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: school identity migration is unavailable", error=str(exc))
        raise HTTPException(
            status_code=503,
            detail="School identity setup is unavailable. Apply the school identity migration before creating admin access.",
        ) from exc


# ─────────────────────────────────────────────────────────────
# Joining an existing school
# ─────────────────────────────────────────────────────────────
#
# The owner access code is shared, so holding it proves nothing about WHICH
# school a caller administers. Without the check below, POST /verify with
# another school's name and address (or organization_id) linked the caller to
# that school, and the admin and provisioning routes only check that a
# membership row exists: roster, login cards with live claim codes and student
# deletion were then reachable. A school that already has an active member can
# only be joined through a pending, unexpired invitation to the caller's email
# (institution_member_invites, created by an owner or admin).

def _is_unexpired(value: Any) -> bool:
    if not value:
        return True
    try:
        text = str(value).replace("Z", "+00:00")
        expires = datetime.fromisoformat(text)
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        return expires > datetime.now(timezone.utc)
    except (TypeError, ValueError):
        return False


def _refuse_join(detail: str, status_code: int = 409) -> None:
    raise HTTPException(status_code=status_code, detail=detail)


def _like_escape(value: str) -> str:
    """Escape ILIKE wildcards so an address is matched literally."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _email_key(value: Any) -> str:
    return str(value or "").strip().lower()


_EMAIL_PROOF_USE = "invitation-email"
_EMAIL_PROOF_MINUTES = 30


def _email_proof(user: dict) -> str:
    """A short-lived, signed note that this account just proved it reads its mailbox.

    Tied to the account AND the address, so it is worth nothing after the address
    changes or on another account. It has no ``sub``, so it is never a session.
    """
    return jwt.encode(
        {
            "use": _EMAIL_PROOF_USE,
            "uid": user["id"],
            "email": _email_key(user.get("email")),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=_EMAIL_PROOF_MINUTES),
        },
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )


def confirmed_email(user: dict, proof: Optional[str]) -> str:
    """The account's email when ``proof`` shows its owner reads that mailbox, else "".

    An address on an account proves nothing by itself (a claim form can write
    one), and the database does not record which address was confirmed.
    """
    email = _email_key(user.get("email"))
    if not email or not proof:
        return ""
    try:
        note = jwt.decode(
            proof, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "use", "uid", "email"]},
        )
    except jwt.PyJWTError:
        return ""
    matches = note["use"] == _EMAIL_PROOF_USE and note["uid"] == user.get("id") and note["email"] == email
    return email if matches else ""


def _pending_invite(svc, school_id: str, email: str) -> Optional[dict]:
    """The caller's pending, unexpired invitation, looked up by address.

    Looked up by the (escaped) address rather than by scanning the school's first
    200 pending rows, so a school with many invitations cannot hide one. The match
    is re-checked exactly after lower-casing.
    """
    wanted = _email_key(email)
    if not wanted:
        return None
    rows = (
        svc.table("institution_member_invites")
        .select("*")
        .eq("school_id", school_id)
        .eq("status", "pending")
        .ilike("invited_email", _like_escape(wanted))
        .limit(50)
        .execute()
        .data
        or []
    )
    for row in rows:
        if _email_key(row.get("invited_email")) == wanted and _is_unexpired(
            row.get("expires_at")
        ):
            return row
    return None


def _authorize_join(
    current_user: dict, school_id: str, email_proof: Optional[str] = None
) -> Optional[dict]:
    """Allow a caller to be linked to ``school_id`` or raise.

    Returns the pending invitation being used (so the caller can close it), or
    None when no invitation is needed: the school has no active member yet, or
    the caller is already a member. Fails closed on any lookup error.
    """
    try:
        svc = _svc()
        members = (
            svc.table("institution_members")
            .select("user_id, seat_status")
            .eq("school_id", school_id)
            .limit(500)
            .execute()
            .data
            or []
        )
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: join check could not read members", error=str(exc))
        _refuse_join("Could not check this organisation right now. Please try again.", 503)
    # Only an ACTIVE seat is an administrator. Pending claims (seat 'invited'),
    # suspended and revoked seats do not block or open a school.
    active = [m for m in members if _seat_is_active(m)]
    if not active or any(m.get("user_id") == current_user.get("id") for m in active):
        return None
    invite = _invite_for_user(current_user, school_id, email_proof)
    if invite:
        return invite
    log.warning(
        "institutions: join refused, organisation already has members and no invitation",
        user_id=current_user.get("id"),
        school_id=school_id,
    )
    _refuse_join(
        "This organisation already has administrators. Ask an owner or admin "
        "to invite you from their team page. If they already did, confirm your "
        "email address and accept the invitation at the start of this form."
    )


def _invite_for_user(
    current_user: dict, school_id: str, email_proof: Optional[str] = None
) -> Optional[dict]:
    """The caller's pending, unexpired invitation for ``school_id`` (read only).

    None means there is none (or no invitations table yet). A read that fails is a
    503: it must not turn an invited person's request into a claim or a refusal.
    """
    try:
        return _pending_invite(_svc(), school_id, confirmed_email(current_user, email_proof))
    except Exception as exc:  # noqa: BLE001
        if _is_missing_table_error(exc):
            log.warning("institutions: invitations table missing", error=type(exc).__name__)
            return None
        log.error("institutions: invitations could not be read", error=str(exc))
        raise HTTPException(
            status_code=503, detail="Could not check your invitations right now. Please try again."
        ) from exc


TRY_JOINING_AGAIN = "Could not accept the invitation right now. Please try again."
INVITATION_CHANGED = (
    "This invitation was used or changed a moment ago, so nothing was saved. "
    "Leave this page, then open your invitations again to see it."
)


def _taken_by_this_request(query, current_user: dict, invite: dict, taken_at: str):
    """Limit ``query`` to the invitation as this very request took it, not as another tab did."""
    return query.eq("id", invite["id"]).eq("accepted_by", current_user["id"]).eq("accepted_at", taken_at)


def _consume_invite(current_user: dict, invite: dict) -> str:
    """Take a pending invitation, once, or fail the join. Returns when it was taken.

    The update is conditional on status 'pending' and on the role that was
    checked, and must return the row. Two requests racing for the same
    invitation cannot both win, one whose role changed is not taken, and a
    write that failed fails the join and leaves the invitation open.
    """
    taken_at = datetime.now(timezone.utc).isoformat()

    def take() -> list:
        return (
            _svc()
            .table("institution_member_invites")
            .update({"status": "accepted", "accepted_by": current_user["id"], "accepted_at": taken_at})
            .eq("id", invite["id"])
            .eq("status", "pending")
            .eq("role", invite["role"])
            .execute()
            .data
            or []
        )

    def was_taken() -> bool:
        """The write may have arrived although its answer did not: the row says so."""
        query = _svc().table("institution_member_invites").select("id")
        return bool(_taken_by_this_request(query, current_user, invite, taken_at).limit(1).execute().data)

    try:
        try:
            taken = take()
        except Exception as exc:  # noqa: BLE001
            if "23505" in f"{getattr(exc, 'code', '')} {exc}":
                # The database keeps one accepted invitation per address and organisation, so
                # the used one of a member who left and was invited again makes way for this one.
                _svc().table("institution_member_invites").delete().eq("school_id", invite["school_id"]).eq(
                    "invited_email", invite["invited_email"]
                ).eq("status", "accepted").neq("id", invite["id"]).execute()
                taken = take()
            elif was_taken():
                taken = [invite]
            else:
                raise
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: invitation could not be consumed", error=str(exc))
        _restore_invite(current_user, invite, taken_at)
        raise HTTPException(status_code=503, detail=TRY_JOINING_AGAIN) from exc
    if not taken:
        raise HTTPException(status_code=409, detail=INVITATION_CHANGED)
    return taken_at


def _restore_invite(current_user: dict, invite: dict, taken_at: str) -> None:
    """Put the invitation this request took back to pending when it gave no seat."""
    try:
        _taken_by_this_request(
            _svc().table("institution_member_invites").update(
                {"status": "pending", "accepted_by": None, "accepted_at": None}
            ),
            current_user, invite, taken_at,
        ).execute()
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: invitation could not be restored", error=str(exc))


_ADMIN_ROLES = frozenset({"owner", "institution_admin", "admin"})
# Higher number = more privilege. An invitation may raise a member's role, never lower it.
_ROLE_RANK = {
    "owner": 100,
    "institution_admin": 90,
    "admin": 80,
    "educator": 60,
    "provisioning_manager": 55,
    "dean": 40,
    "hod": 40,
    "admissions_officer": 35,
    "course_advisor": 30,
    "counsellor": 20,
    "data_viewer": 10,
}


def _role_rank(role: Optional[str]) -> int:
    return _ROLE_RANK.get(role or "", 0)


def _inviter_row(school_id: str, invited_by: Optional[str]) -> Optional[dict]:
    """The inviter's seat in this school, or None. A read that fails raises: it is not an answer."""
    return _existing_member_row(invited_by, school_id) if invited_by else None


def _inviter_is_authorised(school_id: str, invited_by: Optional[str]) -> bool:
    """True when the inviter still holds an active admin-level seat in the school."""
    row = _inviter_row(school_id, invited_by)
    return bool(row) and _seat_is_active(row) and row.get("role") in _ADMIN_ROLES


def _invite_is_honourable(school_id: str, invite: dict, invitee_id: str) -> bool:
    """Whether this invitation may still grant a seat.

    The inviter must STILL hold an active admin seat (a revoked or suspended admin's
    pending invitations die with their access), nobody can invite themselves, and
    only an active OWNER can issue an `owner` invitation (so an admin cannot
    promote themselves by inviting their own address as owner).
    """
    inviter = _inviter_row(school_id, invite.get("invited_by"))
    if not inviter or not _seat_is_active(inviter) or inviter.get("role") not in _ADMIN_ROLES:
        return False
    if inviter.get("user_id") == invitee_id:
        return False
    if invite.get("role") == "owner" and inviter.get("role") != "owner":
        return False
    # The seat's role comes from the stored invitation and nowhere else.
    return invite.get("role") in _ROLE_RANK


def _invitee_is_verified(school_id: str, invite: dict, school_status: Optional[str]) -> bool:
    """Whether an invited seat counts as verified.

    The inviter's own seat must be verified AND the school itself must have been
    verified by a reviewer. An unverified school creator therefore cannot mint verified
    (analytics-capable) access for an alternate account just by inviting it.
    """
    inviter = _inviter_row(school_id, invite.get("invited_by"))
    if not inviter or not inviter.get("verified", True):
        return False
    return (school_status or "") == "verified"


def _void_invite(invite: dict) -> None:
    """Mark an invitation that can no longer be honoured as revoked (best effort).

    One that was renewed since it was read is a new invitation and stays open.
    """
    try:
        query = _svc().table("institution_member_invites").update({"status": "revoked"}).eq(
            "id", invite["id"]
        ).eq("status", "pending")
        for column in ("role", "invited_by", "expires_at"):
            if invite.get(column):
                query = query.eq(column, invite[column])
        query.execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: could not void a dead invitation", error=str(exc))


INVITATION_CLOSED = "This invitation is no longer open. Ask an owner or admin to invite you again."
INVITING_NOT_READY = "Team invitations are not available yet, so nothing was saved. Please contact the Sifter team."
JOINING_NOT_READY = (
    "Joining by invitation is not available yet, and nothing was changed. "
    "Please ask your organisation to contact the Sifter team."
)


def _organisation_is_open(org: Optional["Organization"]) -> bool:
    return org is not None and status_is_open(org.verification_status)


def _require_joining_ready(current_user: dict) -> None:
    """A seat is given only where the account's earlier sessions can be ended."""
    if not can_end_sessions(current_user):
        log.error("institutions: joining needs migration_token_version_2026-11-21.sql")
        raise HTTPException(status_code=503, detail=JOINING_NOT_READY)


def _session_token(current_user: dict, token_version: int) -> str:
    return Auth.create_jwt(
        current_user["id"],
        mfa_verified=bool(current_user.get("_mfa_verified")),
        token_version=token_version,
    )


def _check_other_organisations(current_user: dict, invite: dict) -> None:
    """Ask about the very invitation that is taken next: it may have been renewed since the first check."""
    from routes.organisation_registration_routes import _reason_against_invite  # it imports this module

    try:
        reason = _reason_against_invite(current_user, invite)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: registration check failed", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=REGISTRATION_NOT_CHECKED) from exc
    if reason:
        raise HTTPException(status_code=409, detail=reason)


def _seat_as_invited(user_id: str, school_id: str, role: str, verified: bool) -> Optional[bool]:
    """Whether the seat is there after a write that raised; None when that cannot be read."""
    try:
        seat = _existing_member_row(user_id, school_id)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: seat not read again", error=type(exc).__name__)
        return None
    return _seat_is_active(seat) and seat.get("role") == role and bool(seat.get("verified") or not verified)


def _seat_from_invite(
    current_user: dict, org: "Organization", invite: dict, existing_member: Optional[dict]
) -> tuple[str, str]:
    """Use the invitation up and give the caller its seat: (the seat's role, a new session).

    The role and the organisation come from the stored invitation, never from the
    request. The invitation is taken first and only once, so two requests at the
    same time give one seat. The seat belongs to the person who just proved the
    address, so every earlier sign-in of the account ends before it is given.
    """
    if not _organisation_is_open(org):
        raise HTTPException(status_code=409, detail=INVITATION_CLOSED)
    _require_joining_ready(current_user)
    try:
        honourable = _invite_is_honourable(org.id, invite, current_user["id"])
        verified = honourable and _invitee_is_verified(org.id, invite, org.verification_status)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: inviter could not be read", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=TRY_JOINING_AGAIN) from exc
    if not honourable:
        # The inviter lost their seat, is not an owner inviting an owner, or is
        # inviting themselves: the invitation dies and grants nothing.
        _void_invite(invite)
        raise HTTPException(
            status_code=403,
            detail="This invitation is no longer valid. Ask an owner or admin to invite you again.",
        )
    _check_other_organisations(current_user, invite)
    role = invite["role"]
    # An invitation never lowers a role the member already holds.
    if _seat_is_active(existing_member) and _role_rank(role) <= _role_rank(existing_member.get("role")):
        role = existing_member.get("role")
    account_type = _normal_account_type(None, role)
    ending = ending_update(current_user)
    ended = False
    seat_given: Optional[bool] = False

    def write_sign_ins(values: dict, version: int) -> bool:
        return bool(
            _svc().table("users").update(values).eq("id", current_user["id"])
            .eq("token_version", version).execute().data
        )

    taken_at = _consume_invite(current_user, invite)
    try:
        _clear_work_stack(current_user)
        ended = write_sign_ins(ending, current_user["token_version"])
        if not ended:
            raise HTTPException(status_code=503, detail=TRY_JOINING_AGAIN)
        try:
            _attach_member(
                current_user,
                org.id,
                account_type,
                role,
                seat_status=_ACTIVE_SEAT,
                verified=verified,
                update_existing=True,
                invited_by=invite.get("invited_by"),
            )
        except Exception:
            # Only its answer may be missing. A seat that is there is the answer.
            seat_given = _seat_as_invited(current_user["id"], org.id, role, verified)
            if not seat_given:
                raise
    except Exception:
        # With the invitation open again, trying again finishes a seat that may be there.
        _restore_invite(current_user, invite, taken_at)
        if ended and seat_given is False:  # no seat was given: leave the account as it was, still signed in
            try:
                write_sign_ins({key: current_user.get(key) for key in ending}, ending["token_version"])
            except Exception as exc:  # noqa: BLE001
                log.error("institutions: sign-ins not restored", error=type(exc).__name__)
        raise
    return role, _session_token(current_user, ending["token_version"])


def _clear_work_stack(current_user: dict) -> None:
    """Remove a professional's stack, as the chooser says another starting point does.

    It goes before the account type changes: if a stack is known to be there and
    cannot be removed, the type is not changed.
    """
    from routes.student_pipeline_routes import clear_professional_stack
    from services.professional_stack import NotRemovedError
    try:
        clear_professional_stack(current_user["id"])
    except NotRemovedError as exc:
        log.error("institutions: professional stack not cleared", error=str(exc))
        raise HTTPException(
            status_code=503,
            detail="We could not remove your saved work stack, so your account type was not changed. Please try again.",
        ) from None


def _make_staff_account(current_user: dict, account_type: str) -> None:
    """Open the account on the organisation side."""
    try:
        _svc().table("users").update(
            {
                "account_type": account_type,
                "account_type_selected_at": datetime.now(timezone.utc).isoformat(),
                "onboarding_completed": True,
            }
        ).eq("id", current_user["id"]).execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: user account_type update skipped", error=str(exc))


def revoke_user_seats(user_id: str) -> None:
    """Revoke every institution seat the user holds (called when the account is deleted).

    Best effort and never raises: account deletion must not fail because of this. A schema
    without ``seat_status`` cannot represent a revoked seat, so nothing is changed there.
    """
    try:
        # No `neq` filter: SQL `NULL <> 'revoked'` is NULL, which would skip older rows
        # whose seat_status was never set.
        _svc().table("institution_members").update({"seat_status": _REVOKED_SEAT}).eq(
            "user_id", user_id
        ).execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: seat revocation on deletion skipped", error=type(exc).__name__)


def _may_submit_proof(member: Optional[dict]) -> bool:
    """A pending claimant submits proof for review; an active seat needs an admin role."""
    if not member:
        return False
    if member.get("seat_status") == _PENDING_SEAT:
        return True
    return _seat_is_active(member) and member.get("role") in _ADMIN_ROLES


def _start_review(school_id: str, method: str, submitted_at: str, *, pending_seat: bool) -> bool:
    """Move the organisation to ``pending`` for a new document; False when its status stays.

    Only the Sifter team lifts a suspension, and a pending claimant's proof never
    overwrites a status someone already decided. The rule is part of the update,
    so a status set while the file was uploading is respected too.
    """
    may_change = "in.(unverified,claimed)" if pending_seat else "neq.suspended"
    changed = (
        _svc()
        .table("schools")
        .update({
            "verification_status": "pending",
            "verification_method": method,
            "verification_proof_submitted_at": submitted_at,
        })
        .eq("id", school_id)
        .or_(f"verification_status.is.null,verification_status.{may_change}")
        .execute()
    )
    return bool(changed.data)


def _review_after_failed_update(school_id: str, submitted_at: str) -> Optional[bool]:
    """The answer of a status update that raised, read from the row itself.

    True or False as from ``_start_review`` when the update was applied (or a later
    document's was) and only its reply was lost; None when it was not applied.
    """
    rows = (
        _svc()
        .table("schools")
        .select("verification_status, verification_proof_submitted_at")
        .eq("id", school_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    stored = rows[0].get("verification_proof_submitted_at") if rows else None
    if not stored:
        return None
    recorded = datetime.fromisoformat(str(stored).replace("Z", "+00:00"))
    if recorded.tzinfo is None:
        recorded = recorded.replace(tzinfo=timezone.utc)
    if recorded < datetime.fromisoformat(submitted_at):
        return None
    return rows[0].get("verification_status") == "pending"


def _existing_member_row(user_id: str, school_id: str) -> Optional[dict]:
    """The user's row in this school whatever its seat status, or None."""
    rows = (
        _svc()
        .table("institution_members")
        .select("*")
        .eq("user_id", user_id)
        .eq("school_id", school_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    return rows[0] if rows else None


# Schools created by THIS request. The creator of a brand-new organisation is
# its first administrator; the claimant of a pre-existing row (seeded registry,
# or a school whose administrators were all removed) is not.
_created_schools: ContextVar[frozenset] = ContextVar("institution_created_schools", default=frozenset())


def _note_created_school(school_id: Optional[str]) -> None:
    if school_id:
        _created_schools.set(_created_schools.get() | {school_id})


def _refuse_unlisted_name(row: dict, current_user: Optional[dict] = None) -> None:
    """Refuse to set up a university under a name the lists do not offer.

    A stored row stays open to people who have a seat in it. When it has an active
    administrator, ``_authorize_join`` decides, so an invitation still works.
    """
    message = unlisted_message(row)
    if not message:
        return
    if row.get("id"):
        members = _svc().table("institution_members").select("user_id, seat_status").eq(
            "school_id", row["id"]
        ).limit(500).execute().data or []
        own_id = (current_user or {}).get("id")
        if any(_seat_is_active(member) or member.get("user_id") == own_id for member in members):
            return
    raise HTTPException(status_code=409, detail=message)


def _listed_school_id(svc, name: str, org_type: str) -> Optional[str]:
    """The row of the university on the approved list that was typed by its name, or None."""
    listed = school_named(name) if org_type == "university" else None
    if not listed:
        return None
    rows = svc.table("schools").select("id").eq("name", listed).eq("institution_type", org_type).limit(1).execute().data
    return rows[0]["id"] if rows else None


def _find_or_create_school(
    claim: "VerificationClaim", current_user: Optional[dict] = None
) -> Optional["Organization"]:
    name = (claim.organization_name or "").strip()
    if not name:
        return None
    org_type = _normal_org_type(claim.organization_type)
    address = (claim.address or "").strip()
    # The address requirement applies to the developer access code too.
    #
    # This flipped three times: #98 dropped the dev bypass (leaving
    # _is_developer_admin_route defined but uncalled), #100 restored it, and
    # #103 wrote tests asserting the bypass is gone -- but its route change was
    # lost to a merge conflict resolution, so the tests failed against the
    # restored bypass. Settled here in favour of no bypass, and the helper is
    # deleted rather than left dangling so it cannot come back a fourth time.
    #
    # The cost is dev-only: the bypass never applied in production, since it
    # required DEVELOPER_ACCESS_ENABLED. A local admin now supplies an address
    # like everyone else.
    if not claim.organization_id and len(address) < 8:
        raise HTTPException(
            status_code=400,
            detail="A full organisation address is required for admin access.",
        )
    svc = _svc()
    _require_school_identity_schema(svc)
    if claim.organization_id:
        selected = (
            svc.table("schools")
            .select("*")
            .eq("id", claim.organization_id)
            .eq("institution_type", org_type)
            .limit(1)
            .execute()
            .data
            or []
        )
        if selected:
            selected_row = selected[0]
            _refuse_unlisted_name(selected_row, current_user)
            if current_user is not None:
                _authorize_join(current_user, selected_row.get("id"), claim.email_proof)
            existing_address = (selected_row.get("address") or "").strip()
            effective_address = address or existing_address
            # Selecting an existing school creates no row, but an admin grant
            # against a school with no address on file is still an unverified
            # claim, so it is refused here as well as on the create path.
            if len(effective_address) < 8:
                raise HTTPException(
                    status_code=400,
                    detail="A full organisation address is required for admin access.",
                )
            if address and existing_address and existing_address.casefold() != address.casefold():
                raise HTTPException(status_code=409, detail="That school name is registered at a different address. Select the matching school or use its exact address.")
            school_id = selected_row.get("id")
            updates = {}
            if address and not existing_address:
                updates["address"] = address
            for key, value in (("city", claim.city), ("state", claim.state), ("country", claim.country)):
                if (value or "").strip():
                    updates[key] = value.strip()
            if updates:
                try:
                    svc.table("schools").update(updates).eq("id", school_id).execute()
                except Exception as exc:  # noqa: BLE001
                    log.warning("institutions: selected school metadata update skipped", error=str(exc))
            if not selected_row.get("school_code"):
                code = _school_affiliation_code(
                    svc,
                    selected_row.get("name") or name,
                    effective_address,
                    school_id,
                )
                try:
                    svc.table("schools").update({"school_code": code}).eq("id", school_id).execute()
                except Exception as exc:  # noqa: BLE001
                    log.warning("institutions: selected school code update skipped", error=str(exc))
            return _org_from_school(school_id, strict=True)
    _refuse_unlisted_name(typed_row(name, org_type))
    existing_rows = (
        svc.table("schools")
        .select("*")
        .ilike("name", name)
        .eq("institution_type", org_type)
        .limit(50)
        .execute()
        .data
        or []
    )
    normalized_address = address.casefold()
    row = next(
        (
            candidate for candidate in existing_rows
            if (candidate.get("address") or "").strip().casefold() == normalized_address
        ),
        None,
    )
    if row is None and (listed_id := _listed_school_id(svc, name, org_type)):
        # A listed university typed in full is that school, with the rules of choosing it from the list.
        return _find_or_create_school(claim.model_copy(update={"organization_id": listed_id}), current_user)
    existing_address = (row.get("address") or "").strip() if row else ""
    if row is not None and current_user is not None:
        _authorize_join(current_user, row.get("id"), claim.email_proof)
    created_here = False
    if not row:
        created_here = True
        row = (
            svc.table("schools")
            .insert(
                {
                    "name": name,
                    "institution_type": org_type,
                    "address": address or None,
                    "city": (claim.city or "").strip() or None,
                    "state": (claim.state or "").strip() or None,
                    "country": (claim.country or "Nigeria").strip() or "Nigeria",
                    "ibass_verified": False,
                }
            )
            .execute()
            .data
            or [None]
        )[0]
    elif address and not existing_address:
        try:
            svc.table("schools").update({
                "address": address,
                "city": (claim.city or "").strip() or None,
                "state": (claim.state or "").strip() or None,
                "country": (claim.country or "Nigeria").strip() or "Nigeria",
            }).eq("id", row.get("id")).execute()
            row["address"] = address
        except Exception as exc:  # noqa: BLE001
            log.warning("institutions: organisation metadata update skipped", error=str(exc))
    if not row:
        return None
    school_id = row.get("id")
    if created_here:
        _note_created_school(school_id)
    if not row.get("school_code"):
        try:
            code = _school_affiliation_code(svc, row.get("name") or name, row.get("address") or address, school_id)
            svc.table("schools").update({"school_code": code}).eq("id", school_id).execute()
            row["school_code"] = code
        except Exception as exc:  # noqa: BLE001
            log.warning("institutions: school code generation skipped", error=str(exc))
    if claim.provider_session_only:
        try:
            svc.table("schools").update({"provider_session_only": True}).eq(
                "id", school_id
            ).execute()
            row["provider_session_only"] = True
        except Exception as exc:  # noqa: BLE001
            log.warning("institutions: provider flag update skipped", error=str(exc))
    return _org_from_school(school_id, strict=True)


def _attach_member(
    current_user: dict,
    school_id: str,
    account_type: str,
    role: Optional[str],
    *,
    seat_status: str = _ACTIVE_SEAT,
    verified: bool = False,
    update_existing: bool = False,
    invited_by: Optional[str] = None,
) -> Optional[dict]:
    """Create the caller's seat, or (only for a consumed invitation) update it.

    An EXISTING seat is never changed from a request body: role, seat status and
    verified stay as stored unless ``update_existing`` is set, which the caller
    does only after consuming an invitation. ``verified`` is only ever raised
    here, never lowered, so re-submitting does not demote a verified member.
    """
    svc = _svc()
    existing = (
        svc.table("institution_members")
        .select("*")
        .eq("user_id", current_user["id"])
        .eq("school_id", school_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    member_role = role or account_type
    if existing:
        if not update_existing:
            return existing[0]
        update = {"role": member_role, "seat_status": seat_status}
        if verified:
            update["verified"] = True
        if invited_by:
            update["invited_by"] = invited_by
        try:
            svc.table("institution_members").update(update).eq("id", existing[0]["id"]).execute()
        except Exception as exc:  # noqa: BLE001
            if not _is_missing_column_error(exc):
                raise
            log.warning("institutions: member update without seat_status", error=str(exc))
            fallback = {"role": account_type}
            if verified:
                fallback["verified"] = True
            svc.table("institution_members").update(fallback).eq("id", existing[0]["id"]).execute()
        return {**existing[0], **update}
    row = {
        "user_id": current_user["id"],
        "school_id": school_id,
        "role": member_role,
        "verified": bool(verified),
        "seat_status": seat_status,
    }
    if invited_by:
        row["invited_by"] = invited_by
    try:
        svc.table("institution_members").insert(row).execute()
    except Exception as exc:  # noqa: BLE001
        if not _is_missing_column_error(exc) and not _is_missing_column_error(exc, "invited_by"):
            raise
        if seat_status != _ACTIVE_SEAT:
            # A schema without seat_status cannot represent a pending claim.
            # Never turn it into an active seat: fail closed.
            raise HTTPException(
                status_code=503,
                detail="Organisation claims are not available yet. Please try again later.",
            ) from exc
        log.warning("institutions: member insert without optional columns", error=str(exc))
        svc.table("institution_members").insert(
            {
                "user_id": current_user["id"],
                "school_id": school_id,
                "role": account_type,
                "verified": bool(verified),
            }
        ).execute()
    return row


def _institution_programme_ids(school_id: Optional[str]) -> Optional[list]:
    """CCMAS programme ids reachable from a school, or None for the all-programmes
    fallback.

    Chain: school → school_programmes (jamb_programme_id) → programme_mapping
    (jamb_programme_id → CCMAS programme_id) → programmes. The domain links
    (programme_domain) hang off the CCMAS programme, so this is the join that
    turns "the school's offered programmes" into "the CCMAS programmes that
    carry domain data".
    """
    if not school_id:
        return None
    try:
        svc = _svc()
        # The courses of every row of the university, as in the national reach index.
        sp = (
            svc.table("school_programmes")
            .select("jamb_programme_id")
            .in_("school_id", _same_university(svc).row_ids(school_id))
            .limit(2000)
            .execute()
        )
        jamb_ids = [r["jamb_programme_id"] for r in (sp.data or []) if r.get("jamb_programme_id")]
        if not jamb_ids:
            return None
        pm = (
            svc.table("programme_mapping")
            .select("programme_id")
            .in_("jamb_programme_id", jamb_ids)
            .limit(2000)
            .execute()
        )
        prog_ids = list({r["programme_id"] for r in (pm.data or []) if r.get("programme_id")})
        return prog_ids or None
    except Exception as exc:
        log.warning("institutions: school→CCMAS programme join skipped", error=str(exc))
        return None


def _latest_demand(domain_id: str, rank_lens: str) -> dict:
    """Latest populated demand row for (domain, lens); {} when none ingested."""
    try:
        res = _svc().table("domain_demand_metrics").select(
            "postings_count, postings_yoy, remote_pct, "
            "entry_salary_local_ngn, entry_salary_remote_usd, "
            "top_employers, top_certs, plain_label, month, "
            "value_band, quadrant, interpretation, source_confidence"
        ).eq("domain_id", domain_id).eq("rank_lens", rank_lens).order(
            "month", desc=True
        ).limit(1).execute()
        return (res.data or [{}])[0]
    except Exception as exc:
        log.warning("institutions: demand read skipped", error=str(exc))
        return {}


def _latest_role_demand(role_key: str, rank_lens: str) -> dict:
    """Latest populated role demand row; {} when none ingested."""
    try:
        res = _svc().table("role_demand_metrics").select(
            "postings_count, postings_yoy, remote_pct, salary_min, salary_max, "
            "top_employers, top_certs, trend_pct, value_band, "
            "quadrant, interpretation, source_confidence, month"
        ).eq("role_id", role_key).eq("rank_lens", rank_lens).order(
            "month", desc=True
        ).limit(1).execute()
        return (res.data or [{}])[0]
    except Exception as exc:
        log.warning("institutions: role demand read skipped", error=str(exc))
        return {}


def _demand_series(domain_id: str, rank_lens: str, buckets: int = _SPARKLINE_BUCKETS) -> List[float]:
    """Last N monthly postings counts (oldest first) for a sparkline; [] if none."""
    try:
        res = _svc().table("domain_demand_metrics").select(
            "postings_count, month"
        ).eq("domain_id", domain_id).eq("rank_lens", rank_lens).order(
            "month", desc=True
        ).limit(buckets).execute()
        pts = [float((r.get("postings_count") or 0)) for r in (res.data or [])]
        pts.reverse()
        return pts
    except Exception:
        return []


def _trend_from_series(series: List[float]) -> tuple:
    """Derive (trendPct, trendDirection) from a sparkline; (None, 'flat') if
    insufficient points. Never invents."""
    if len(series) < 2 or not series[-1]:
        return None, "flat"
    prev = series[-2] or 0
    cur = series[-1] or 0
    if prev == 0:
        return (None, "up" if cur > 0 else "flat")
    pct = round(((cur - prev) / prev) * 100.0, 2)
    direction = "up" if pct > 0 else "down" if pct < 0 else "flat"
    return pct, direction


def _domain_map(domain_ids: list) -> dict:
    """id -> {domain_key, name, cluster} for a list of domain ids."""
    if not domain_ids:
        return {}
    res = _svc().table("domains").select("id, domain_key, name, cluster").in_(
        "id", list(set(domain_ids))
    ).execute()
    return {d["id"]: d for d in (res.data or [])}


def _assert_own_institution(institution_id: str, current_user: dict) -> str:
    """Resolve the caller's institution, refusing to serve anyone else's id.

    These routes take an `{institution_id}` path parameter that the handlers
    then ignored entirely — every read resolved the org from `current_user`.
    That is not a data leak (you always got your own institution back), but the
    API lied: a request for institution X returned the caller's own numbers
    stamped `institution_code: "X"`, which is worse than an error because it
    reads as real cross-institution data.

    Now the parameter means what it says. "me" is accepted as the caller's own
    institution — the frontend has always called `/api/institutions/me/...`,
    which only ever worked because the value was discarded.
    """
    org_id = _resolve_org(current_user)
    if institution_id in ("me", "self"):
        if not org_id:
            raise HTTPException(
                status_code=403,
                detail="You must be linked to an institution before viewing its intelligence.",
            )
        return org_id
    if org_id and str(institution_id) == str(org_id):
        return org_id
    # Deliberately 403, not 404: whether an institution id exists is not a
    # secret, but which one the caller administers is not the requester's to
    # probe either. A caller with no org at all also lands here.
    raise HTTPException(
        status_code=403,
        detail="You can only read data for the institution you administer.",
    )


def _school_programmes(current_user: dict, cap: int = 100) -> list:
    """Programme rows for the current admin's institution.

    Resolves via org membership. It never falls back to an all-programmes sample:
    institution intelligence must remain institution-scoped.

    NOTE: this used to take an `institution_id` argument that it never read.
    Callers must gate on _assert_own_institution first; the identity used here
    is always the caller's own.
    """
    svc = _svc()
    org_id = _resolve_org(current_user)
    if not org_id:
        return []
    prog_ids = _institution_programme_ids(org_id)
    # An institution with no mapped JAMB programmes has no programme records
    # to report. Never turn an empty mapping into the national catalogue.
    if not prog_ids:
        return []
    try:
        query = svc.table("programmes").select("id, name, discipline, qualification")
        query = query.in_("id", prog_ids)
        return (query.limit(cap).execute().data) or []
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: school programmes read skipped", error=str(exc))
        return []


def _programme_domain_rows(programme_ids: list, cap: int = 4000) -> list:
    """programme_domain rows, with the closest relationship first.

    This ordering is part of the programme-intelligence contract: direct
    connections are reviewed before functional extensions and adjacent
    exploration. Consumers still retain ``match_type`` and must not infer a
    curriculum requirement from ordering alone.
    """
    if not programme_ids:
        return []
    try:
        rows = _every_row(
            lambda: _svc()
            .table("programme_domain")
            .select("programme_id, domain_id, match_type, elite_flag")
            .in_("programme_id", programme_ids),
            cap,
        )
        priority = {"direct": 0, "functional": 1, "adjacent": 2}
        return sorted(
            rows,
            key=lambda row: (
                priority.get(str(row.get("match_type") or ""), 3),
                str(row.get("domain_id") or ""),
            ),
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: programme_domain read skipped", error=str(exc))
        return []


# ─────────────────────────────────────────────────────────────
# Domain Reach Audit helpers (§5.1)
#
# SCHEMA NOTE — the spec's SQL names three tables that DO NOT EXIST in
# skillup_dev. The real chain, verified against migration_career_pilot.sql and
# migration_career_v2.sql, is:
#
#   spec name                  real name
#   ─────────────────────────  ─────────────────────────────────────────────
#   institution_programmes     school_programmes(school_id, jamb_programme_id)
#   programme_domain_mappings  programme_domain(programme_id, domain_id, match_type)
#   (spec joins pdm straight   programme_mapping(jamb_programme_id → programme_id)
#    to jamb_programme_id)     is the missing hop: programme_domain hangs off the
#                              CCMAS programme, never off the JAMB programme.
#
# `domains` and `schools` DO exist; `domains` carries `cluster` (singular), not
# `cluster_name`, and `domain_key` ('D001…'), not `domain_code`. `schools` has
# NO `state` column and NO federal/state/private ownership column at all — see
# _leaderboard_rows for how that is reported honestly rather than guessed.
# ─────────────────────────────────────────────────────────────

# Documented size of the CCMAS 2022–2023 domain universe. Only used as a
# fallback label when the domains table cannot be read; the live row count wins.
_CCMAS_DOMAIN_UNIVERSE = 168
_NATIONAL_SCAN_CAP = 20000
_PAGE = 1000  # one request returns at most this many rows


def _every_row(query: Callable[[], Any], cap: int) -> list[dict]:
    """Up to ``cap`` rows of a query, page by page.

    A list cut at the first page would leave universities out of a count.
    """
    rows: list[dict] = []
    while len(rows) < cap:
        page = query().order("id").range(len(rows), len(rows) + _PAGE - 1).execute().data or []
        rows.extend(page)
        if len(page) < _PAGE:
            break
    return rows[:cap]


def _all_domains(cap: int = 1000) -> list:
    """Every domain row (id, domain_key, name, cluster); [] when unreadable."""
    try:
        return (
            _svc()
            .table("domains")
            .select("id, domain_key, name, cluster")
            .limit(cap)
            .execute()
            .data
        ) or []
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: domains read skipped", error=str(exc))
        return []


def _reach_buckets(pd_rows: list) -> dict:
    """Split programme_domain rows into distinct-domain sets per match_type.

    Mirrors the spec's COUNT(DISTINCT CASE WHEN match_type = …) — a domain
    reached by one programme directly and another functionally counts in BOTH
    buckets, so direct+functional+adjacent can exceed `all`.
    """
    buckets = {"direct": set(), "functional": set(), "adjacent": set(), "all": set()}
    for r in pd_rows:
        did = r.get("domain_id")
        if not did:
            continue
        buckets["all"].add(did)
        mt = r.get("match_type")
        if mt in buckets:
            buckets[mt].add(did)
    return buckets


def _national_reach_index() -> tuple:
    """(reach_by_school, schools_by_id) for every school in the registry.

    Rows that are not schools are left out, and a second spelling counts as its main
    school, with the courses of both rows (university_names.py).

    Computed with four bounded bulk reads rather than per-school queries:
    school_programmes → programme_mapping → programme_domain, plus the school
    registry itself. Returns ({}, {}) when any leg is unreadable — an empty
    index means "we could not rank", never a fabricated ranking.
    """
    try:
        svc = _svc()
        sp = _every_row(
            lambda: svc.table("school_programmes").select("school_id, jamb_programme_id"),
            _NATIONAL_SCAN_CAP,
        )
        if not sp:
            return {}, {}
        jamb_ids = list({r["jamb_programme_id"] for r in sp if r.get("jamb_programme_id")})
        pm = (
            svc.table("programme_mapping")
            .select("jamb_programme_id, programme_id")
            .in_("jamb_programme_id", jamb_ids)
            .limit(_NATIONAL_SCAN_CAP)
            .execute()
            .data
        ) or []
        ccmas_by_jamb = {
            r["jamb_programme_id"]: r["programme_id"]
            for r in pm
            if r.get("jamb_programme_id") and r.get("programme_id")
        }
        prog_ids = list(set(ccmas_by_jamb.values()))
        pd_rows = _programme_domain_rows(prog_ids, cap=_NATIONAL_SCAN_CAP)
        links_by_prog: dict = {}
        for r in pd_rows:
            links_by_prog.setdefault(r.get("programme_id"), []).append(r)

        # select("*"): `state` is read opportunistically because the column is
        # not in any migration — naming it explicitly would 400 on a schema
        # that never had it.
        schools = (
            svc.table("schools").select("*").limit(5000).execute().data
        ) or []
        schools_by_id = {s["id"]: s for s in schools if s.get("id")}
        stands_for = listed_ids(schools_by_id.values())

        reach: dict = {}
        for row in sp:
            school_id = stands_for.get(row.get("school_id"), row.get("school_id"))
            ccmas_id = ccmas_by_jamb.get(row.get("jamb_programme_id"))
            if not school_id or not ccmas_id:
                continue
            reach.setdefault(school_id, []).extend(links_by_prog.get(ccmas_id, []))
        reach_by_school = {sid: _reach_buckets(rows) for sid, rows in reach.items()}
        return reach_by_school, schools_by_id
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: national reach index skipped", error=str(exc))
        return {}, {}


def _rank_of(school_id: Optional[str], reach_by_school: dict) -> tuple:
    """(national_rank, total_institutions) by distinct domain reach.

    Standard competition ranking (ties share a rank). (None, count) when the
    school has no reach row — we know the cohort size but not its place in it.
    """
    if not reach_by_school:
        return None, None
    totals = sorted(
        ((sid, len(b["all"])) for sid, b in reach_by_school.items()),
        key=lambda kv: kv[1],
        reverse=True,
    )
    total_institutions = len(totals)
    if not school_id or school_id not in reach_by_school:
        return None, total_institutions
    mine = len(reach_by_school[school_id]["all"])
    rank = sum(1 for _sid, n in totals if n > mine) + 1
    return rank, total_institutions


# ─────────────────────────────────────────────────────────────
# Pydantic v2 response models — field-compatible with
# src/types/institution.ts. Internally we keep snake_case; over the wire we
# accept and emit camelCase so the TypeScript contracts line up.
# ─────────────────────────────────────────────────────────────

def _to_camel(name: str) -> str:
    head, *tail = name.split("_")
    return head + "".join(part[:1].upper() + part[1:] for part in tail)


def _canonical_item_key(value: str) -> str:
    """Return a conservative identity key for curriculum comparisons.

    This only normalises punctuation, spacing and the common ``&`` spelling.
    It deliberately does not invent semantic synonyms: an unrecognised
    equivalent remains reviewable instead of being silently counted as taught.
    """
    text = value.casefold().replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _source_aliases(row: dict) -> list[str]:
    """Read aliases only when the source row explicitly provides them."""
    for key in ("aliases", "source_aliases", "also_known_as"):
        value = row.get(key)
        if isinstance(value, str) and value.strip():
            return [value.strip()]
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
    return []


def _provenance_value(row: dict, *keys: str) -> Optional[str]:
    provenance = row.get("source_provenance")
    for key in keys:
        value = row.get(key)
        if value not in (None, ""):
            return str(value)
        if isinstance(provenance, dict) and provenance.get(key) not in (None, ""):
            return str(provenance[key])
    return None


def _provenance_json(row: dict, *keys: str) -> Any:
    """Return a structured provenance value without flattening audit evidence.

    Admin consumers need the original references/locators to review a row.
    Student-facing adapters may choose a short label, but this route must not
    discard the source payload while building the institution evidence ledger.
    """
    provenance = row.get("source_provenance")
    for key in keys:
        value = row.get(key)
        if value not in (None, "", [], {}):
            return value
        if isinstance(provenance, dict) and provenance.get(key) not in (None, "", [], {}):
            return provenance[key]
    return None


def _optional_rows(builder) -> list[dict]:
    """Read an additive evidence layer without turning absence into data.

    The institution contract is also used while the live project is being
    migrated.  A missing additive table therefore becomes an unavailable
    layer, not a reason to fall back to a guessed or legacy student record.
    Keeping this helper at module scope also makes the ordering explicit for
    the programme-coverage route.
    """
    try:
        return builder().execute().data or []
    except Exception as resource_exc:  # noqa: BLE001
        log.debug("institutions evidence layer unavailable", error=str(resource_exc))
        return []


def _json_list(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value
    if value in (None, "", {}):
        return []
    return [value]


def _admin_evidence_state(row: dict, context_level: str) -> str:
    """Classify an admin row without promoting it to student guidance.

    The database has separate link, ownership and data-state fields. The
    admin ledger exposes their intersection as one queue state so missing or
    ambiguous evidence cannot look approved merely because it has a name.
    """
    owner = str(row.get("guidance_owner") or "").strip().casefold()
    link_state = str(row.get("link_state") or "").strip().casefold()
    data_state = str(row.get("data_state") or "").strip().casefold()
    relationship_state = str(row.get("relationship_status") or "").strip().casefold()
    if relationship_state == "not_established" or data_state == "not_established":
        return "not_established"
    if "excluded" in {data_state, str(row.get("claim_review_state") or "").strip().casefold()}:
        # A reviewer has set it aside, so it is kept for the record only.
        return "audit_only"
    if owner in {"audit_only", "role_aggregated", "review_only"}:
        return "audit_only"
    if link_state == "no_link":
        return "no_link"
    if link_state in {"review_required", "review-only"}:
        return "review_required"
    if data_state in {"review_required", "review", "partial", "unsourced", "source_review"}:
        return "review_required"
    if owner != context_level:
        return "review_required"
    if (
        str(row.get("item_type") or "").strip().casefold() == "relationship"
        and relationship_state == "source_backed"
        and data_state == "source_backed"
    ):
        return "verified"
    if link_state == "linked" and data_state in {"", "source_backed"}:
        return "verified"
    return "review_required"


class _InstitutionBase(BaseModel):
    model_config = ConfigDict(
        alias_generator=_to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class Organization(_InstitutionBase):
    id: str
    type: str  # secondary_school | university | tutorial_centre | jamb_cafe
    name: str
    official_name: Optional[str] = None
    short_name: Optional[str] = None
    jamb_code: Optional[str] = None
    nuc_code: Optional[str] = None
    moe_approval_no: Optional[str] = None
    cac_no: Optional[str] = None
    state: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    school_code: Optional[str] = None
    verification_status: str = "unverified"  # unverified|claimed|pending|verified|rejected
    verification_method: Optional[str] = None
    verification_proof_submitted_at: Optional[str] = None
    # True for tutorial_centre/jamb_cafe: provider/session only, never a roster.
    provider_session_only: bool = False


class OrganizationMember(_InstitutionBase):
    id: str
    organization_id: str
    user_id: str
    role: str
    seat_status: str = "active"
    display_name: Optional[str] = None
    email: Optional[str] = None
    title: Optional[str] = None
    invited_by: Optional[str] = None
    accepted_at: Optional[str] = None
    last_active_at: Optional[str] = None


class OrganizationInvite(_InstitutionBase):
    id: str
    organization_id: str
    invited_email: str
    role: str
    status: str = "pending"
    invited_by: Optional[str] = None
    expires_at: Optional[str] = None
    created_at: str


class OrganizationTeam(_InstitutionBase):
    organization: Optional[Organization] = None
    members: List[OrganizationMember] = Field(default_factory=list)
    invites: List[OrganizationInvite] = Field(default_factory=list)
    can_invite: bool = False


class InviteMemberInput(_InstitutionBase):
    invited_email: str
    role: str = "counsellor"


class VerificationClaim(_InstitutionBase):
    """Payload mirroring EducatorProfile from institution.ts."""
    account_type: Optional[str] = None  # educator | institution_admin
    organization_type: Optional[str] = None
    organization_name: Optional[str] = None
    organization_id: Optional[str] = None
    role: Optional[str] = None
    work_email: Optional[str] = None
    registry_code: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    provider_session_only: bool = False
    verification_method: Optional[str] = None
    access_code: Optional[str] = None
    # From POST /me/invitations/open; without it no invitation is used.
    email_proof: Optional[str] = None


class AdminAccessCodeRequest(_InstitutionBase):
    """Owner-issued gate code for educator/institution admin mode.

    This is deliberately separate from verification proof, school codes, and
    student claim codes. It allows controlled admin-mode access while the full
    verification review pipeline is still manual.
    """

    code: str
    organization_type: Optional[str] = None
    organization_name: Optional[str] = None


class InstitutionSummary(_InstitutionBase):
    institution_name: str
    institution_official_name: Optional[str] = None
    institution_short_name: Optional[str] = None
    institution_address: Optional[str] = None
    institution_city: Optional[str] = None
    institution_state: Optional[str] = None
    institution_country: Optional[str] = None
    institution_type: Optional[str] = None
    verification_status: Optional[str] = None
    institution_code: str
    active_programmes: int = 0
    faculty_count: Optional[int] = None
    domains_accessible: int = 0
    domains_delta: Optional[int] = None
    ng_postings_per_month: int = 0
    ng_postings_yoy_pct: Optional[float] = None
    skills_gaps_flagged: int = 0
    skills_gap_programmes: Optional[int] = None
    remote_eligible_pct: float = 0
    remote_eligible_prev_pct: Optional[float] = None
    data_as_of: Optional[str] = None
    # Honest scaffolding flag: numbers above are zeroed, not real, until ingestion.
    data_status: Literal["coming_soon"] = "coming_soon"


class ProgrammeDomainBadge(_InstitutionBase):
    domain_id: str
    short_label: str
    match_type: str  # direct | functional | adjacent


class DemandSkill(_InstitutionBase):
    name: str
    in_curriculum: bool
    note: Optional[str] = None


class ProgrammeDemandDetail(_InstitutionBase):
    top_skills: List[DemandSkill] = Field(default_factory=list)
    top_certifications: List[DemandSkill] = Field(default_factory=list)
    top_employers: List[str] = Field(default_factory=list)


class ProgrammeDemandRow(_InstitutionBase):
    id: str
    programme_name: str
    jamb_name: str
    qualification: Optional[str] = None
    mapping_source: str  # ccmas | custom
    domains: List[ProgrammeDomainBadge] = Field(default_factory=list)
    domain_overflow: Optional[int] = None
    ng_postings_per_month: int = 0
    sparkline: Optional[List[float]] = None
    trend_pct: Optional[float] = None
    trend_direction: Optional[str] = None  # up | down | flat
    entry_salary_min: Optional[int] = None
    entry_salary_max: Optional[int] = None
    skills_gap_count: int = 0
    detail: Optional[ProgrammeDemandDetail] = None


class ProgrammeIntelligenceRow(_InstitutionBase):
    """Institution-scoped programme structure, independent of labour demand."""

    id: str
    programme_name: str
    discipline: Optional[str] = None
    qualification: Optional[str] = None
    mapping_source: str = "ccmas"
    domains: List[ProgrammeDomainBadge] = Field(default_factory=list)
    domain_overflow: Optional[int] = None
    direct_domains: int = 0
    functional_domains: int = 0
    adjacent_domains: int = 0
    source_status: str = "recorded"


class DomainRankItem(_InstitutionBase):
    rank: int
    domain_id: str
    domain_name: str
    route_note: Optional[str] = None
    postings_per_month: int = 0
    bar_ratio: Optional[float] = None
    trend_pct: Optional[float] = None
    trend_direction: Optional[str] = None
    value_band: Optional[str] = None
    quadrant: Optional[str] = None
    interpretation: Optional[str] = None


class IntelligenceAlert(_InstitutionBase):
    id: str
    severity: str  # info | opportunity | warning | critical
    title: str
    body: str


class SkillGapRow(_InstitutionBase):
    programme_name: str
    domain_name: str
    skill: str
    demand_pct: Optional[float] = None
    in_curriculum: bool = False


class ProgrammeResourceEvidence(_InstitutionBase):
    """One sourced market/practice item compared with CCMAS teaching."""

    name: str
    kind: Literal["skill", "tool", "competency", "ability", "certification", "resource", "relationship"]
    source: Literal["programme", "domain", "subgroup", "role"]
    scope_name: Optional[str] = None
    role_name: Optional[str] = None
    canonical_key: Optional[str] = None
    aliases: List[str] = Field(default_factory=list)
    state: Literal["covered", "bridge"]
    curriculum_state: Literal["taught", "partly_evidenced", "not_evidenced", "source_review"] = "source_review"
    market_state: Literal["market_practice_evidence", "insufficient_evidence", "source_review"] = "source_review"
    url: Optional[str] = None
    provider: Optional[str] = None
    description: Optional[str] = None
    explanation: Optional[str] = None
    resource_type: Optional[str] = None
    source_confidence: Optional[str] = None
    data_state: Optional[str] = None
    evidence_source: Optional[str] = None
    observed_at: Optional[str] = None
    geography: Optional[str] = None
    # Admin-only evidence ledger fields. These are retained separately from
    # the compact comparison fields above so a reviewer can resolve an item
    # without the student payload inheriting raw source metadata.
    context_key: Optional[str] = None
    programme_key: Optional[str] = None
    guidance_owner: Optional[str] = None
    evidence_state: Literal[
        "verified", "approved", "review_required", "no_link",
        "not_established", "audit_only", "unavailable"
    ] = "review_required"
    source_locator: Any = None
    source_accessed_at: Optional[str] = None
    source_references: List[Any] = Field(default_factory=list)
    source_locators: List[Any] = Field(default_factory=list)
    link_state: Optional[str] = None
    link_url: Optional[str] = None
    no_link_reason: Optional[str] = None
    source_ids: List[str] = Field(default_factory=list)
    relationship_type: Optional[str] = None
    relationship_status: Optional[str] = None
    from_item_type: Optional[str] = None
    to_item_type: Optional[str] = None
    to_item_key: Optional[str] = None
    to_name: Optional[str] = None


class ProgrammeDomainSkillCoverage(_InstitutionBase):
    """A programme-first skill bridge for one mapped domain.

    ``bridge`` means a sourced market/practice item not evidenced by the
    programme's recorded CCMAS/JAMB outcome list. It is not an accreditation
    instruction. Employment postings remain a separate signal.
    """

    domain_id: str
    domain_name: str
    match_type: str
    curriculum_skills: List[str] = Field(default_factory=list)
    resources: List[ProgrammeResourceEvidence] = Field(default_factory=list)
    covered_count: int = 0
    bridge_count: int = 0
    coverage_status: Literal["complete", "source_missing", "review_only"] = "source_missing"
    explanation: str
    priority: Optional[Literal[1, 2, 3]] = None
    market_state: Literal["market_practice_evidence", "insufficient_evidence", "source_review"] = "source_review"


class ProgrammeCurriculumEvidence(_InstitutionBase):
    """One raw-but-reviewed programme curriculum row for administrators."""

    outcome_id: Optional[str] = None
    course_code: Optional[str] = None
    course_title: Optional[str] = None
    course_level: Optional[int] = None
    display_group: Optional[str] = None
    outcome_index: Optional[int] = None
    source_text: Optional[str] = None
    student_text: Optional[str] = None
    source_locator: Any = None
    student_display: bool = False
    data_state: str = "unavailable"


class ProgrammeSkillCoverage(_InstitutionBase):
    """Programme intelligence arranged as programme → mapped domains."""

    programme_id: str
    programme_name: str
    jamb_programme_id: Optional[str] = None
    jamb_programme_name: Optional[str] = None
    jamb_faculty: Optional[str] = None
    # Institution-specific JAMB offering row; different from the CCMAS programme id.
    offering_id: Optional[str] = None
    jamb_anchor_state: Optional[Literal["mapped", "unmapped"]] = None
    comparison_scope: Literal["institution_programme", "jamb_ccmas_baseline"] = "institution_programme"
    curriculum_skills: List[str] = Field(default_factory=list)
    curriculum_technical: List[str] = Field(default_factory=list)
    curriculum_transferable: List[str] = Field(default_factory=list)
    curriculum_status: Literal["complete", "source_missing"] = "source_missing"
    curriculum_contract_state: Literal["available", "unavailable"] = "unavailable"
    curriculum_evidence: List[ProgrammeCurriculumEvidence] = Field(default_factory=list)
    programme_abilities: List[ProgrammeResourceEvidence] = Field(default_factory=list)
    programme_evidence: List[ProgrammeResourceEvidence] = Field(default_factory=list)
    domains: List[ProgrammeDomainSkillCoverage] = Field(default_factory=list)


def _coverage_reports_for_offerings(
    reports: list[ProgrammeSkillCoverage], offerings: list[dict]
) -> list[ProgrammeSkillCoverage]:
    """Expand canonical curriculum reports without collapsing JAMB offerings."""
    reports_by_programme = {report.programme_id: report for report in reports}
    expanded: list[ProgrammeSkillCoverage] = []
    for offering in offerings:
        jamb = offering.get("jamb") or {}
        jamb_id = str(offering.get("jamb_programme_id") or "")
        canonical_id = offering.get("programme_id")
        template = reports_by_programme.get(str(canonical_id)) if canonical_id else None
        offering_id = str(offering.get("offering_id") or "") or None
        jamb_name = str(jamb.get("jamb_name") or "JAMB programme")
        jamb_faculty = str(jamb.get("jamb_faculty") or "").strip() or None
        if template:
            expanded.append(template.model_copy(update={
                "programme_id": f"offering:{offering_id or jamb_id}:{canonical_id}",
                "programme_name": jamb_name,
                "jamb_programme_id": jamb_id or None,
                "jamb_programme_name": jamb_name,
                "jamb_faculty": jamb_faculty,
                "offering_id": offering_id,
                "jamb_anchor_state": "mapped",
                "comparison_scope": "jamb_ccmas_baseline",
            }))
        else:
            expanded.append(ProgrammeSkillCoverage(
                programme_id=f"offering:{offering_id or jamb_id}:{canonical_id or 'unmapped'}",
                programme_name=jamb_name,
                jamb_programme_id=jamb_id or None,
                jamb_programme_name=jamb_name,
                jamb_faculty=jamb_faculty,
                offering_id=offering_id,
                jamb_anchor_state="mapped" if canonical_id else "unmapped",
                comparison_scope="jamb_ccmas_baseline",
                curriculum_status="source_missing",
                curriculum_contract_state="unavailable",
            ))
    return expanded


class JambProgrammeOption(_InstitutionBase):
    id: str
    name: str
    faculty: Optional[str] = None
    has_ccmas_anchor: bool = False


def _jamb_programme_option_rows(jamb_rows: list[dict], mapping_rows: list[dict]) -> list[JambProgrammeOption]:
    """Shape all canonical identities; an absent mapping never filters a JAMB row."""
    anchored = {
        str(row.get("jamb_programme_id"))
        for row in mapping_rows
        if row.get("jamb_programme_id")
    }
    return [JambProgrammeOption(
        id=str(row["id"]),
        name=str(row.get("jamb_name") or "Unnamed JAMB programme"),
        faculty=str(row.get("jamb_faculty") or "").strip() or None,
        has_ccmas_anchor=str(row["id"]) in anchored,
    ) for row in jamb_rows if row.get("id")]


class RoleDemandRow(_InstitutionBase):
    role_id: str
    role_name: str
    domain_name: Optional[str] = None
    ng_postings: Optional[int] = None
    global_postings: Optional[int] = None
    remote_pct: Optional[float] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    trend_pct: Optional[float] = None
    rank_lens: Optional[str] = None
    value_band: Optional[str] = None
    quadrant: Optional[str] = None
    interpretation: Optional[str] = None
    top_employers: List[str] = Field(default_factory=list)
    top_certifications: List[str] = Field(default_factory=list)


class PeerInstitutionRow(_InstitutionBase):
    institution_id: str
    institution_name: str
    programmes_accessible: int = 0
    domains_accessible: int = 0
    specializations_accessible: int = 0
    unique_domains: Optional[List[str]] = None
    roles_accessible: int = 0
    is_self: bool = False


class PeerOfferingReach(_InstitutionBase):
    offering_id: Optional[str] = None
    jamb_programme_id: str
    programme_name: str
    jamb_faculty: Optional[str] = None
    curriculum_anchor: Literal["mapped", "unmapped"] = "unmapped"
    domains_accessible: int = 0
    specializations_accessible: int = 0
    roles_accessible: int = 0


class InstitutionPortfolioReach(_InstitutionBase):
    institution_id: str
    institution_name: str
    programmes_accessible: int = 0
    domains_accessible: int = 0
    specializations_accessible: int = 0
    roles_accessible: int = 0
    offerings: List[PeerOfferingReach] = Field(default_factory=list)
    demand_status: Literal["coming_soon", "available"] = "coming_soon"
    domains_in_demand: Optional[int] = None
    specializations_in_demand: Optional[int] = None
    roles_in_demand: Optional[int] = None


class PeerSharedOffering(_InstitutionBase):
    """A shared national JAMB identity with each university's own offering row."""
    current: PeerOfferingReach
    peer: PeerOfferingReach


class PeerProgrammeComparison(_InstitutionBase):
    current: InstitutionPortfolioReach
    peer: InstitutionPortfolioReach
    programmes_peer_teaches_not_current: List[PeerOfferingReach] = Field(default_factory=list)
    programmes_current_teaches_not_peer: List[PeerOfferingReach] = Field(default_factory=list)
    # Retain both institutional rows; never reduce shared offerings to names.
    programmes_both_teach: List[PeerSharedOffering] = Field(default_factory=list)
    demand_note: str = "Demand counts are unavailable until source-backed labour-market ingestion is active."


class AffiliationStats(_InstitutionBase):
    organization_id: str
    # Self-reported affiliations; suppressed below the k-anonymity threshold.
    affiliated_students: Optional[int] = None
    below_threshold: bool = True
    school_code: str


class DomainRef(_InstitutionBase):
    domain_key: str
    name: str


class ProgrammeDomainReachRow(_InstitutionBase):
    programme_id: str
    programme_name: str
    direct: int = 0
    functional: int = 0
    adjacent: int = 0
    total: int = 0


class UnreachedClusterRow(_InstitutionBase):
    cluster: str
    domains: List[DomainRef] = Field(default_factory=list)


class DomainReachAudit(_InstitutionBase):
    institution_id: str
    programme_count: int = 0
    total_domains: int = 0
    direct_domains: int = 0
    functional_domains: int = 0
    adjacent_domains: int = 0
    unreached_domains: int = 0
    # Size of the CCMAS domain universe the counts above are "out of" — the
    # live domains row count when readable, else the documented 168.
    domain_universe: int = _CCMAS_DOMAIN_UNIVERSE
    # None (not 0, not 1) when the national index could not be built: an
    # unknown rank is reported as unknown.
    national_rank: Optional[int] = None
    total_institutions: Optional[int] = None
    programme_breakdown: List[ProgrammeDomainReachRow] = Field(default_factory=list)
    unreached_by_cluster: List[UnreachedClusterRow] = Field(default_factory=list)


class DomainReachLeaderboardRow(_InstitutionBase):
    institution_id: str
    institution_name: str
    # `control` is federal|state|private. NOT RECORDED in skillup_dev.schools —
    # always None until an ownership column exists. institution_type is the
    # registry's real column (university|secondary_school|…).
    control: Optional[str] = None
    institution_type: Optional[str] = None
    state: Optional[str] = None
    total_domains: int = 0
    direct_domains: int = 0
    functional_domains: int = 0
    adjacent_domains: int = 0
    national_rank: int
    is_self: bool = False


class StudentIntelligenceDomain(_InstitutionBase):
    domain_key: str
    label: str
    pct: float


class StudentIntelligenceStage(_InstitutionBase):
    """Counts only: affiliated students by the stage they recorded in their own
    starting point, split by how they joined. No per-student field."""

    stage: str
    total: int = 0
    self_signed_up: int = 0
    provisioned_by_you: int = 0


class StudentIntelligence(_InstitutionBase):
    """AGGREGATE rollup only — §5.5. Never carries a student id, name, class,
    claim code or any other per-row field."""

    organization_id: str
    total_affiliated: int = 0
    self_signed_up: int = 0
    provisioned_by_you: int = 0
    unclaimed_codes: int = 0
    # Additive: affiliated students by recorded stage (counts only). Students
    # who have not saved a starting point are counted under "not_recorded".
    stage_counts: List[StudentIntelligenceStage] = Field(default_factory=list)
    top_domains: List[StudentIntelligenceDomain] = Field(default_factory=list)
    # True when the cohort is under the k-anonymity threshold; the mix is
    # suppressed rather than published.
    below_threshold: bool = True
    # Additive KPI denominators. None means "could not be computed", which is
    # different from a real zero.
    #  - claimed_count: of provisioned_by_you, accounts whose claim_state is
    #    'claimed'. Self-signed-up students are not part of this count.
    #  - active_in_window: affiliated students whose last sign-in
    #    (users.last_login) falls inside the trailing active_window_days.
    #    Unclaimed provisioned accounts never count: their last_login is the
    #    creation time, not a sign-in. This is a sign-in signal, not usage.
    claimed_count: Optional[int] = None
    active_in_window: Optional[int] = None
    active_window_days: Optional[int] = None


class NationalBenchmarkRow(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")
    metric: str
    label: str
    myValue: Optional[float] = Field(default=None, alias="my_value")
    nationalAvg: Optional[float] = Field(default=None, alias="national_avg")
    unit: Optional[str] = None
    direction: Optional[Literal["up", "down", "flat"]] = None


# ─────────────────────────────────────────────────────────────
# Institution context (educator-owned)
# ─────────────────────────────────────────────────────────────

@router.get("/me", response_model=ResponseModel)
async def get_my_organization(current_user: dict = Depends(Auth.get_current_user)):
    """The current educator's organisation.

    Scaffolding: no organisations exist yet, so this returns data=None with a
    coming_soon notice. Returns 200 (not 404) so the client can branch cleanly.
    """
    member = _membership_for_user(current_user)
    school_id = (member or {}).get("school_id")
    if school_id:
        org = _org_from_school(school_id)
        if org:
            return ResponseModel(data=org.model_dump(by_alias=True))
    log.info("Institution /me empty", user_id=current_user["id"])
    return ResponseModel(
        data=None,
        message="Claim or verify an institution to create your organisation profile.",
    )


@router.get("/me/team", response_model=ResponseModel)
async def get_my_team(current_user: dict = Depends(Auth.require_admin)):
    """Organisation profile + team seats for the current admin context.

    The admin app decides which pages exist from this answer, so "no
    organisation" (200, null) is said only when the database says so. A lookup
    that fails is a 503, never an empty team.
    """
    unavailable = HTTPException(status_code=503, detail="We could not read your organisation right now. Try again.")
    try:
        member = _membership_for_user(current_user, strict=True)
    except Exception:  # noqa: BLE001 - logged where it failed
        raise unavailable from None
    school_id = (member or {}).get("school_id")
    if not school_id:
        team = OrganizationTeam(organization=None, members=[], invites=[], can_invite=False)
        return ResponseModel(data=team.model_dump(by_alias=True))

    try:
        org = _org_from_school(school_id, strict=True)
    except Exception:  # noqa: BLE001 - logged where it failed
        raise unavailable from None
    can_invite = _can_invite_members(member, current_user)

    members: List[OrganizationMember] = []
    try:
        rows = _svc().table("institution_members").select("*").eq(
            "school_id", school_id
        ).order("created_at", desc=False).limit(200).execute().data or []
        user_ids = [r.get("user_id") for r in rows if r.get("user_id")]
        users_by_id = {}
        if user_ids:
            user_rows = _svc().table("users").select(
                "id, username, email, last_login"
            ).in_("id", user_ids).limit(200).execute().data or []
            users_by_id = {u.get("id"): u for u in user_rows}
        for row in rows:
            user_row = users_by_id.get(row.get("user_id"), {})
            members.append(
                OrganizationMember(
                    id=row.get("id") or f"{school_id}:{row.get('user_id')}",
                    organization_id=school_id,
                    user_id=row.get("user_id") or "",
                    role=row.get("role") or "educator",
                    seat_status=row.get("seat_status") or ("active" if row.get("verified", True) else "invited"),
                    display_name=user_row.get("username"),
                    email=user_row.get("email"),
                    title=row.get("title"),
                    invited_by=row.get("invited_by"),
                    accepted_at=row.get("accepted_at"),
                    last_active_at=user_row.get("last_login"),
                )
            )
    except Exception as exc:
        log.warning("institutions: team members read failed", error=str(exc))
        raise unavailable from None

    invites: List[OrganizationInvite] = []
    try:
        rows = _svc().table("institution_member_invites").select("*").eq(
            "school_id", school_id
        ).order("created_at", desc=True).limit(100).execute().data or []
        for row in rows:
            invites.append(
                OrganizationInvite(
                    id=row.get("id"),
                    organization_id=school_id,
                    invited_email=row.get("invited_email") or "",
                    role=row.get("role") or "counsellor",
                    status=row.get("status") or "pending",
                    invited_by=row.get("invited_by"),
                    expires_at=row.get("expires_at"),
                    created_at=row.get("created_at") or "",
                )
            )
    except Exception as exc:
        log.warning("institutions: team invites read skipped", error=str(exc))

    team = OrganizationTeam(
        organization=org,
        members=members,
        invites=invites,
        can_invite=can_invite,
    )
    return ResponseModel(data=team.model_dump(by_alias=True))


# One address: something before the @, then a domain with at least one dot.
_EMAIL_ADDRESS = re.compile(
    r"[^\s@,;:<>()\"\\]+@(?:(?!-)[^\s@,;:<>()\"\\._]+(?<!-)\.)+(?!-)[^\s@,;:<>()\"\\._]{2,}(?<!-)"
)


@router.post("/me/invites", response_model=ResponseModel)
async def invite_team_member(
    payload: InviteMemberInput,
    current_user: dict = Depends(Auth.require_admin),
):
    """Create an invitation for another official from the same organisation."""
    member = _membership_for_user(current_user)
    school_id = (member or {}).get("school_id")
    if not school_id or not _can_invite_members(member, current_user):
        return ResponseModel(
            data=None,
            message="Only verified owners/admins can invite officials.",
        )

    invited_email = (payload.invited_email or "").strip().lower()
    if not invited_email:
        return ResponseModel(data=None, message="Invitation email is required.")
    if len(invited_email) > 254 or not _EMAIL_ADDRESS.fullmatch(invited_email):
        raise HTTPException(
            status_code=422, detail="Enter one full email address, for example name@school.edu.ng."
        )

    # The role is validated HERE, not only when the invitation is accepted: it must be one
    # the database allows (the same list as the table's CHECK constraint) and may never rank
    # above the inviter's own seat.
    if payload.role not in _ROLE_RANK:
        raise HTTPException(status_code=422, detail="That role is not available for invitations.")
    inviter_role = (member or {}).get("role") or current_user.get("account_type")
    if _role_rank(payload.role) > _role_rank(inviter_role):
        raise HTTPException(
            status_code=403,
            detail="You cannot invite someone to a role above your own.",
        )

    if not can_end_sessions(current_user):
        # The colleague could not accept it, so the inviter is told now.
        log.warning("institutions: invitations need migration_token_version_2026-11-21.sql")
        raise HTTPException(status_code=503, detail=INVITING_NOT_READY)

    expires = datetime.now(timezone.utc) + timedelta(days=14)
    row = {
        "school_id": school_id,
        "invited_email": invited_email,
        "role": payload.role,
        "status": "pending",
        "invited_by": current_user["id"],
        "expires_at": expires.isoformat(),
    }
    try:
        # One pending invitation per address and organisation (a database rule), so
        # inviting again renews it: an expired one could otherwise never be replaced.
        # One for a role above the inviter's own is not theirs to change.
        def pending(query):
            return query.eq("school_id", school_id).eq("invited_email", invited_email).eq("status", "pending")

        may_change = [name for name, rank in _ROLE_RANK.items() if rank <= _role_rank(inviter_role)]
        waiting = pending(_svc().table("institution_member_invites").select("role")).execute().data or []
        if any(invite.get("role") not in may_change for invite in waiting):
            raise HTTPException(status_code=403, detail=INVITATION_ABOVE_YOURS)
        renewed = pending(
            _svc().table("institution_member_invites").update(row).in_("role", may_change)
        ).execute().data
        created = (renewed or _svc().table("institution_member_invites").insert(row).execute().data)[0]
        invite = OrganizationInvite(
            id=created.get("id"),
            organization_id=school_id,
            invited_email=created.get("invited_email") or invited_email,
            role=created.get("role") or payload.role,
            status=created.get("status") or "pending",
            invited_by=created.get("invited_by"),
            expires_at=created.get("expires_at"),
            created_at=created.get("created_at") or "",
        )
        return ResponseModel(data=invite.model_dump(by_alias=True))
    except HTTPException:
        raise
    except Exception as exc:
        if _is_missing_table_error(exc):
            log.warning("institutions: team invite table missing", error=type(exc).__name__)
            raise HTTPException(status_code=503, detail=INVITING_NOT_READY) from exc
        if _is_check_violation(exc):
            log.warning("institutions: team invite rejected by a constraint", error=type(exc).__name__)
            raise HTTPException(
                status_code=422, detail="That role is not available for invitations."
            ) from exc
        log.error("institutions: team invite create failed", error=type(exc).__name__)
        raise HTTPException(
            status_code=503, detail="Could not create the invitation right now. Try again."
        ) from exc


# ─────────────────────────────────────────────────────────────
# Accepting an invitation, without an access code
# ─────────────────────────────────────────────────────────────

INVITATION_ABOVE_YOURS = (
    "This address already has an invitation to a role above your own, so it was not "
    "changed. Ask an owner to change it."
)
CONFIRM_EMAIL_FIRST = (
    "Confirm your email address first. An invitation can only be opened by the "
    "account whose confirmed email address it was sent to."
)
# One answer for an unknown id and for someone else's invitation.
NOT_YOUR_INVITATION = (
    "We could not find an open invitation for your email address. Check that you signed "
    "in with the address your organisation invited, or ask them to invite you again."
)


def _own_email(current_user: dict) -> str:
    email = _email_key(current_user.get("email"))
    if "@" not in email:
        raise HTTPException(
            status_code=400,
            detail="This account has no email address. Sign up, or sign in, with the address your organisation invited.",
        )
    return email


class ReceivedInvitation(_InstitutionBase):
    """What the invited person needs to decide. Not who sent it, nor who else works there."""

    id: str
    organization_name: str
    organization_type: str
    role: str
    expires_at: Optional[str] = None


class EmailCode(_InstitutionBase):
    code: str = ""


class InvitationAcceptance(_InstitutionBase):
    email_proof: Optional[str] = None


@router.post("/me/invitations/code", response_model=ResponseModel)
async def send_invitation_code(request: Request, current_user: dict = Depends(Auth.get_current_user)):
    """Email a code to the signed-in account's own address, never to one from the request.

    The answer is the same whether or not that address was invited.
    """
    import main  # sign-up's own code sending and checking; main imports this module

    email = _own_email(current_user)
    _require_joining_ready(current_user)
    data: dict = {"sent": True, "expiresInMinutes": settings.EMAIL_CODE_TTL_MINUTES}
    if auth_rate_limit.request_gate("email_code", email, auth_rate_limit.client_ip(request)):
        code = await main._issue_email_code(email, main.email_codes.PURPOSE_SIGNUP)
        if settings.EMAIL_VERIFICATION_DEV_CODES:
            data["devCode"] = code
    return ResponseModel(data=data)


@router.post("/me/invitations/open", response_model=ResponseModel)
async def open_my_invitations(payload: EmailCode, current_user: dict = Depends(Auth.get_current_user)):
    """The open invitations for the caller's address, once the emailed code proves it is theirs."""
    import main

    email = _own_email(current_user)
    guesses = f"invitation:{current_user['id']}"
    auth_rate_limit.enforce("mfa_verify_fail_user", guesses)
    try:
        await main._require_valid_email_code(email, payload.code)
    except HTTPException:
        auth_rate_limit.record("mfa_verify_fail_user", guesses)
        raise
    found = []
    try:
        rows = (
            _svc()
            .table("institution_member_invites")
            .select("*")
            .eq("status", "pending")
            .ilike("invited_email", _like_escape(email))
            .limit(50)
            .execute()
            .data
            or []
        )
        for row in rows:
            if _email_key(row.get("invited_email")) != email or not _is_unexpired(row.get("expires_at")):
                continue
            org = _org_from_school(row["school_id"], strict=True)
            if not _organisation_is_open(org) or not _invite_is_honourable(org.id, row, current_user["id"]):
                continue
            found.append(ReceivedInvitation(
                id=row["id"],
                organization_name=org.official_name or org.name,
                organization_type=org.type,
                role=row["role"],
                expires_at=row.get("expires_at"),
            ).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        if not _is_missing_table_error(exc):
            log.error("institutions: invitations could not be read", error=type(exc).__name__)
            raise HTTPException(
                status_code=503,
                detail="Could not check your invitations right now. Ask for a new code and try again.",
            ) from exc
        found = []
    return ResponseModel(data={"emailProof": _email_proof(current_user), "invitations": found})


@router.post("/me/invitations/{invitation_id}/accept", response_model=ResponseModel)
async def accept_invitation(
    invitation_id: str,
    payload: InvitationAcceptance = Body(default_factory=InvitationAcceptance),
    current_user: dict = Depends(Auth.get_current_user),
    x_device_id: Optional[str] = Header(None, alias="X-Device-Id"),
):
    """Join the organisation that invited the caller's confirmed email address.

    Only the email proof is read from the request: the organisation and the role
    are read from the invitation. Accepting again after it worked returns the
    same seat. Every answer carries the session to use from now on.
    """
    email = confirmed_email(current_user, payload.email_proof)
    if not email:
        raise HTTPException(status_code=403, detail=CONFIRM_EMAIL_FIRST)
    try:
        wanted_id = str(UUID(invitation_id))
    except ValueError:
        raise HTTPException(status_code=404, detail=NOT_YOUR_INVITATION) from None

    def read() -> Optional[dict]:
        rows = (
            _svc().table("institution_member_invites").select("*").eq("id", wanted_id).limit(1).execute().data
            or []
        )
        return rows[0] if rows and _email_key(rows[0].get("invited_email")) == email else None

    def seat_already_given(row: Optional[dict]) -> Optional[str]:
        """The role of the seat this caller got from this invitation, if they still hold it."""
        if not row or row.get("status") != "accepted" or row.get("accepted_by") != current_user["id"]:
            return None
        seat = _existing_member_row(current_user["id"], row["school_id"])
        return seat.get("role") if _seat_is_active(seat) else None

    try:
        invite = read()
        if not invite:
            raise HTTPException(status_code=404, detail=NOT_YOUR_INVITATION)
        org = _org_from_school(invite["school_id"], strict=True)
        if not _organisation_is_open(org):
            raise HTTPException(status_code=409, detail=INVITATION_CLOSED)
        role, token = seat_already_given(invite), ""
        if not role:
            if invite.get("status") != "pending" or not _is_unexpired(invite.get("expires_at")):
                raise HTTPException(status_code=409, detail=INVITATION_CLOSED)
            try:
                role, token = _seat_from_invite(
                    current_user, org, invite, _existing_member_row(current_user["id"], org.id)
                )
            except HTTPException as refused:
                # A second tab may have used it a moment ago; that seat is the answer.
                latest = read() if refused.status_code == 409 else None
                role = seat_already_given(latest)
                if not role and latest and latest.get("accepted_by") == current_user["id"]:
                    raise HTTPException(
                        status_code=409,
                        detail="This invitation is already being accepted. Try again in a moment. "
                        "If you see this again, ask to be invited again.",
                    ) from None
                if not role:
                    raise
        account_type = _normal_account_type(None, role)
        _make_staff_account(current_user, account_type)
        if token:
            forget_devices(_svc(), current_user["id"], keep_device=x_device_id)
        else:  # another request of this person gave the seat: use the session it left
            now = _svc().table("users").select("*").eq("id", current_user["id"]).limit(1).execute().data[0]
            token = _session_token(current_user, Auth.token_version_of(now))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: invitation could not be accepted", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=TRY_JOINING_AGAIN) from exc
    log.info("Institution invitation accepted", user_id=current_user["id"], school_id=org.id)
    return ResponseModel(
        data={**org.model_dump(by_alias=True), "accountType": account_type, "role": role, "token": token}
    )


# Failed access-code attempts. Only failures are recorded, so a legitimate code
# holder is never locked out by their own successes.
#
# Two limiters on purpose. The per-user limit is strict: it is what stops
# guessing of the shared owner code. The per-address limit is much looser,
# because behind the nginx reverse proxy request.client.host is the proxy's
# address for EVERY caller (the app does not read X-Forwarded-For, which a
# client can spoof). A strict address limit would let one account's failures
# lock every educator out of validation for the whole window.
ACCESS_CODE_FAILURES_PER_WINDOW = 10
ACCESS_CODE_IP_FAILURES_PER_WINDOW = 100
access_code_limiter = UploadRateLimiter(
    limits=((900, ACCESS_CODE_FAILURES_PER_WINDOW, "15 minutes"),
            (86400, ACCESS_CODE_FAILURES_PER_WINDOW * 5, "day")),
)
access_code_ip_limiter = UploadRateLimiter(
    limits=((900, ACCESS_CODE_IP_FAILURES_PER_WINDOW, "15 minutes"),
            (86400, ACCESS_CODE_IP_FAILURES_PER_WINDOW * 5, "day")),
)


def _access_code_scopes(request: Optional[Request], current_user: dict) -> list:
    """(limiter, key) pairs that apply to this caller."""
    scopes = [(access_code_limiter, f"user:{current_user.get('id')}")]
    client = getattr(request, "client", None)
    host = getattr(client, "host", None)
    if host:
        scopes.append((access_code_ip_limiter, f"ip:{host}"))
    return scopes


@router.post("/access-code/validate", response_model=ResponseModel)
async def validate_admin_access_code(
    payload: AdminAccessCodeRequest = Body(...),
    request: Request = None,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Validate an owner-issued admin access code.

    The code unlocks controlled admin-mode entry for institutions/tutorial
    centres while proof review remains manual. It does not verify ownership,
    create an institution membership, or replace school/student claim codes.
    """
    scopes = _access_code_scopes(request, current_user)
    waits = [w for w in (limiter.check(key) for limiter, key in scopes) if w]
    if waits:
        raise HTTPException(
            status_code=429,
            detail="Too many incorrect access codes. Try again later.",
            headers={"Retry-After": str(max(waits))},
        )
    submitted = (payload.code or "").strip().upper()
    ok = bool(submitted) and any(
        hmac.compare_digest(submitted, configured)
        for configured in settings.EDUCATOR_ACCESS_CODES
    )
    if not ok:
        for limiter, key in scopes:
            limiter.record(key)
        log.info(
            "Institution access code rejected",
            user_id=current_user["id"],
            organization_type=payload.organization_type,
        )
        return ResponseModel(
            success=False,
            message="Invalid or expired admin access code.",
            data=None,
        )

    # PERSIST the grant. This endpoint used to validate the code and then store
    # nothing — the "accepted" flag lived only in the client's local state, so
    # the documented "owner-issued code required before entering admin mode"
    # gate could be skipped entirely by calling POST /verify directly. The
    # server now remembers, and /verify refuses without it.
    try:
        svc = _svc()
        # PostgREST does not raise when an UPDATE matches no row — it returns an
        # empty result. Catching only exceptions would therefore report
        # accepted=true for a write that changed nothing, and /verify would then
        # refuse the same user: exactly the contradiction this block exists to
        # prevent. An empty result is a failure.
        #
        # The check must read the UPDATE's own result. A follow-up SELECT for
        # the user only proves the row exists, which it always does for an
        # authenticated caller — so the grant appeared to succeed even when
        # nothing was written.
        written = svc.table("users").update(
            {"admin_access_granted_at": datetime.now(timezone.utc).isoformat()}
        ).eq("id", current_user["id"]).execute()
        if not (getattr(written, "data", None) or []):
            raise RuntimeError("admin access grant matched no user row")
    except Exception as exc:  # noqa: BLE001
        # A local developer can continue before the optional grant migration is
        # applied. Production still fails closed because the persisted grant is
        # required for every later verification request.
        if settings.DEVELOPER_ACCESS_ENABLED and submitted == "LEVELUP-EDU-DEV":
            log.warning(
                "institutions: admin access grant persistence skipped in debug",
                user_id=current_user["id"],
                error=str(exc),
            )
            return ResponseModel(
                data={
                    "accepted": True,
                    "accessTier": "owner_code",
                    "notice": "Development access accepted; apply the admin access migration before production use.",
                },
            )
        # Fail CLOSED: if we cannot record the grant we must not report success,
        # or the user is told they are unlocked while /verify will refuse them.
        log.error(
            "institutions: could not record admin access grant",
            user_id=current_user["id"],
            error=str(exc),
        )
        return ResponseModel(
            success=False,
            message="Could not unlock admin access right now. Please try again.",
            data=None,
        )

    log.info(
        "Institution access code accepted",
        user_id=current_user["id"],
        organization_type=payload.organization_type,
        organization_name=payload.organization_name,
    )
    return ResponseModel(
        data={
            "accepted": True,
            "accessTier": "owner_code",
            "notice": (
                "Admin access unlocked by owner code. Organisation is claimed; "
                "submit proof when you are ready to request review."
            ),
        }
    )


@router.post("/verify", response_model=ResponseModel)
async def submit_verification(
    claim: VerificationClaim = Body(default_factory=VerificationClaim),
    current_user: dict = Depends(Auth.get_current_user),
    x_device_id: Optional[str] = Header(None, alias="X-Device-Id"),
):
    """Accept a verification claim payload.

    Owner-code access and proof review stay separate: this creates/reuses the
    organisation shell and links the current user so admin/provisioning routes
    can scope correctly. Selecting a method alone does not start review; the
    organisation remains claimed until a proof file is submitted.
    """
    # ── The owner-code gate, enforced server-side ──────────────
    # Without this, /verify is a one-request privilege escalation: any
    # authenticated account could post an arbitrary organisation name, receive
    # account_type 'educator', and thereby satisfy Auth.require_admin on every
    # institution endpoint — including the eight gated in this same change.
    # The code itself has always been validated by
    # POST /access-code/validate; it simply was not remembered.
    has_persisted_grant = bool(current_user.get("admin_access_granted_at"))
    debug_code_valid = bool(
        settings.DEVELOPER_ACCESS_ENABLED
        and claim.access_code
        and claim.access_code.strip().upper() == "LEVELUP-EDU-DEV"
        and any(
            hmac.compare_digest(claim.access_code.strip().upper(), configured)
            for configured in settings.EDUCATOR_ACCESS_CODES
        )
    )
    if not has_persisted_grant and not debug_code_valid:
        log.warning(
            "institutions: verify claim refused, no owner-code grant",
            user_id=current_user["id"],
        )
        raise HTTPException(
            status_code=403,
            detail=(
                "Admin access requires an owner-issued access code. "
                "Enter your code first, then claim your organisation."
            ),
        )

    # Selecting a verification method is not submitting proof. Keep the
    # organisation claimed until the proof-upload endpoint records a file;
    # only that endpoint is allowed to move the school to pending review.
    status = "claimed"
    account_type = _normal_account_type(claim.account_type, claim.role)
    pending_claim = False
    _created_schools.set(frozenset())
    try:
        org = _find_or_create_school(claim, current_user)
        if not org:
            return ResponseModel(
                data=None,
                message="Organisation name is required to create the admin workspace.",
            )
        # What the caller may become is decided HERE, from stored state, never
        # from the request body:
        #   * an invitation: its role and its inviter decide the seat
        #   * an existing seat: it is left exactly as stored
        #   * a school created by this request: its creator is the first admin
        #   * any other school with no active administrator (seeded registry row,
        #     all administrators removed): a PENDING claim with no admin scope
        #     until a reviewer activates it
        is_new = org.id in _created_schools.get()  # nobody can have been invited to it yet
        invite = None if is_new else _invite_for_user(current_user, org.id, claim.email_proof)
        existing_member = _existing_member_row(current_user["id"], org.id)
        if not (is_new or invite or existing_member):
            # The invitation this request came with may have just been used by someone else.
            invite = _authorize_join(current_user, org.id, claim.email_proof)
        token = ""
        if invite:
            role, token = _seat_from_invite(current_user, org, invite, existing_member)
            account_type = _normal_account_type(None, role)
            forget_devices(_svc(), current_user["id"], keep_device=x_device_id)
        elif existing_member:
            seat = existing_member.get("seat_status") or _ACTIVE_SEAT
            if seat in {"revoked", "suspended"}:
                raise HTTPException(
                    status_code=403,
                    detail="Your access to this organisation was removed. Ask an owner to invite you again.",
                )
            pending_claim = seat == _PENDING_SEAT
            account_type = _normal_account_type(None, existing_member.get("role"))
        elif is_new:
            _attach_member(current_user, org.id, account_type, claim.role)
        else:
            # A claim on a school nobody administers: never keep the role the body
            # asked for. The reviewer decides the role when they activate the seat.
            account_type = "educator"
            _attach_member(
                current_user, org.id, account_type, "educator", seat_status=_PENDING_SEAT
            )
            pending_claim = True
        if not token:  # joining has already cleared it
            _clear_work_stack(current_user)
        _make_staff_account(current_user, account_type)

        org.verification_status = status
        org.verification_method = claim.verification_method
        org.provider_session_only = claim.provider_session_only or org.provider_session_only
        log.info(
            "Institution verify claim linked",
            user_id=current_user["id"],
            school_id=org.id,
            account_type=account_type,
        )
        return ResponseModel(
            # The type decided above, which may differ from the one asked for.
            # An accepted invitation ends the session it was sent with: "token" replaces it.
            data={
                **org.model_dump(by_alias=True),
                "accountType": account_type,
                **({"token": token} if token else {}),
            },
            message=(
                "Claim received. Submit verification proof; access to this "
                "organisation's workspace starts after it is reviewed."
                if pending_claim
                else "Admin workspace linked. Submit verification proof to request review."
            ),
        )
    except HTTPException:
        # Authorisation refusals (e.g. an organisation that already has
        # administrators) must reach the client, not become a generic failure.
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("Institution verify claim failed", user_id=current_user["id"], error=str(exc))
        return ResponseModel(
            success=False,
            message="Could not create the institution workspace.",
            data=None,
        )


def _proof_org_for_user(current_user: dict) -> tuple[dict, Optional[dict]]:
    """Resolve the caller's own school before accepting a proof file.

    A pending claim counts here: submitting proof is how it gets reviewed.
    """
    member = _membership_for_user(current_user, include_pending=True)
    school_id = (member or {}).get("school_id")
    if not school_id:
        raise HTTPException(status_code=409, detail="Link your organisation before submitting verification proof.")
    org = _org_from_school(school_id)
    if not org:
        raise HTTPException(status_code=404, detail="Your organisation could not be found.")
    return {
        "id": school_id,
        "type": org.type,
        "name": org.name,
        "verification_status": org.verification_status,
    }, member


def _proof_filename(filename: Optional[str], content_type: str) -> str:
    raw = (filename or "proof").replace("\\", "/").split("/")[-1]
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", raw).strip("._")[:120]
    if safe and "." in safe:
        return safe
    extension = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}.get(content_type, ".bin")
    return f"{safe or 'proof'}{extension}"


@router.get("/verification-proof", response_model=ResponseModel)
async def get_verification_proof(current_user: dict = Depends(Auth.get_current_user)):
    """Return metadata for the caller's latest private proof submission."""
    org, member = _proof_org_for_user(current_user)
    try:
        query = (
            _svc()
            .table("institution_verification_submissions")
            .select("id, file_name, content_type, file_size, verification_method, status, submitted_at, reviewed_at, review_note")
            .eq("school_id", org["id"])
        )
        if (member or {}).get("seat_status") == _PENDING_SEAT:
            # A pending claimant is not part of the school's team: it sees only what
            # it submitted itself, never another claimant's submission or reviewer note.
            query = query.eq("submitted_by", current_user["id"])
        row = query.order("submitted_at", desc=True).limit(1).execute().data or []
        return ResponseModel(data=row[0] if row else None)
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: verification proof metadata unavailable", error=str(exc))
        raise HTTPException(status_code=503, detail="Verification proof storage is not ready. Apply the institution verification migration first.")


@router.post("/verification-proof", response_model=ResponseModel)
async def submit_verification_proof(
    proof: UploadFile = File(...),
    verification_method: str = Form("document_upload"),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Store one private proof file and, where the status allows it, start a review."""
    org, member = _proof_org_for_user(current_user)
    if not _may_submit_proof(member):
        raise HTTPException(status_code=403, detail="Only an organisation owner or administrator can submit verification proof.")
    pending_seat = (member or {}).get("seat_status") == _PENDING_SEAT

    content_type = (proof.content_type or "").lower().strip()
    if content_type not in _ALLOWED_VERIFICATION_TYPES:
        raise HTTPException(status_code=415, detail="Upload a PDF, JPG, PNG, or WEBP proof document.")
    method = (verification_method or "document_upload").strip().lower()
    if method not in {"document_upload", "email_domain", "cac_registration", "registry_match", "manual"}:
        raise HTTPException(status_code=422, detail="Unsupported verification method.")

    content = await proof.read(_MAX_VERIFICATION_PROOF_BYTES + 1)
    if not content:
        raise HTTPException(status_code=422, detail="The proof file is empty.")
    if len(content) > _MAX_VERIFICATION_PROOF_BYTES:
        raise HTTPException(status_code=413, detail="Verification proof must be 10 MB or smaller.")

    filename = _proof_filename(proof.filename, content_type)
    storage_path = f"{org['id']}/{current_user['id']}/{uuid4().hex}_{filename}"
    storage = db.get_service_client().storage.from_(_VERIFICATION_BUCKET)
    try:
        storage.upload(storage_path, content, {"content-type": content_type, "upsert": "false"})
    except Exception as exc:  # noqa: BLE001
        log.error("institutions: verification proof upload failed", error=str(exc), school_id=org["id"])
        raise HTTPException(status_code=503, detail="Verification proof storage is unavailable. Try again after the backend migration is applied.")

    submitted_at = datetime.now(timezone.utc).isoformat()
    inserted: List[dict] = []
    try:
        inserted = (
            _svc()
            .table("institution_verification_submissions")
            .insert({
                "school_id": org["id"],
                "submitted_by": current_user["id"],
                "storage_path": storage_path,
                "file_name": filename,
                "content_type": content_type,
                "file_size": len(content),
                "verification_method": method,
                "status": "pending",
                "submitted_at": submitted_at,
            })
            .execute()
            .data
            or []
        )
        if not inserted:
            raise RuntimeError("verification proof insert returned no row")
        try:
            in_review = _start_review(org["id"], method, submitted_at, pending_seat=pending_seat)
        except Exception as exc:  # noqa: BLE001
            try:
                applied = _review_after_failed_update(org["id"], submitted_at)
            except Exception:  # noqa: BLE001
                # Not known, so the document and its record stay.
                log.error("institutions: verification status unknown", error=str(exc), school_id=org["id"])
                raise HTTPException(
                    status_code=503,
                    detail="Your document was stored, but we could not check your organisation's status. Open this page again to see it before you send another document.",
                )
            if applied is None:
                raise
            in_review = applied
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        try:
            # The record goes first: a record must never name a file that is gone.
            if inserted:
                _svc().table("institution_verification_submissions").delete().eq("id", inserted[0]["id"]).execute()
            storage.remove([storage_path])
        except Exception:
            pass
        log.error("institutions: verification proof record failed", error=str(exc), school_id=org["id"])
        raise HTTPException(status_code=503, detail="The proof could not be recorded. No review was started; please try again.")

    row = inserted[0]
    return ResponseModel(
        data={
            "id": row.get("id"),
            "file_name": filename,
            "content_type": content_type,
            "file_size": len(content),
            "verification_method": method,
            "status": "pending",
            "submitted_at": submitted_at,
        },
        message=(
            "Proof submitted. Your organisation is now under review."
            if in_review
            else "Proof stored for the Sifter team."
        ),
    )


# ─────────────────────────────────────────────────────────────
# Aggregate intelligence (AGGREGATE ONLY — no student PII)
# Each GET reads from Supabase when data exists; until then it
# returns empty collections / a zeroed-but-honest summary. No
# demand numbers are invented.
# ─────────────────────────────────────────────────────────────

@router.get("/{institution_id}/summary", response_model=ResponseModel)
async def get_institution_summary(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """InstitutionSummary — the boardroom stat cards.

    Programme + domain counts are REAL (from the taxonomy); demand/salary/gap
    numbers stay zeroed with data_status='coming_soon' until ingestion.
    """
    # The RESOLVED org, never the raw path value. Echoing the URL back is how
    # `institution_code: "me"` used to reach the client as if it were real.
    org_id = _assert_own_institution(institution_id, current_user)
    org = _org_from_school(org_id) if org_id else None
    institution_name = (org.official_name or org.name) if org else ""
    institution_code = (org.school_code or org_id or "") if org else (org_id or "")
    try:
        programmes = _school_programmes(current_user, cap=1000)
        prog_ids = [p["id"] for p in programmes]
        pd_rows = _programme_domain_rows(prog_ids)
        domains_accessible = len({r["domain_id"] for r in pd_rows})
        summary = InstitutionSummary(
            institution_name=institution_name,
            institution_official_name=org.official_name if org else None,
            institution_short_name=org.short_name if org else None,
            institution_address=org.address if org else None,
            institution_city=org.city if org else None,
            institution_state=org.state if org else None,
            institution_country=org.country if org else None,
            institution_type=org.type if org else None,
            verification_status=org.verification_status if org else None,
            institution_code=institution_code,
            active_programmes=len(programmes),
            domains_accessible=domains_accessible,
        )
        return ResponseModel(data=summary.model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        log.error("institutions summary failed", error=str(exc))
        summary = InstitutionSummary(
            institution_name=institution_name,
            institution_official_name=org.official_name if org else None,
            institution_short_name=org.short_name if org else None,
            institution_address=org.address if org else None,
            institution_city=org.city if org else None,
            institution_state=org.state if org else None,
            institution_country=org.country if org else None,
            institution_type=org.type if org else None,
            verification_status=org.verification_status if org else None,
            institution_code=institution_code,
        )
        return ResponseModel(data=summary.model_dump(by_alias=True))


@router.get("/{institution_id}/programme-demand", response_model=ResponseModel)
async def get_programme_demand(
    institution_id: str,
    discipline: Optional[str] = None,
    has_gaps: Optional[bool] = None,
    high_demand: Optional[bool] = None,
    custom_mapping: Optional[bool] = None,
    query: Optional[str] = None,
    current_user: dict = Depends(Auth.require_admin),
):
    """list[ProgrammeDemandRow] — real programme→domain structure; demand fields
    stay 0/None until ingestion (no fabricated numbers)."""
    _assert_own_institution(institution_id, current_user)
    if not _DEMAND_INGESTION_READY:
        return ResponseModel(data=[])
    try:
        programmes = _school_programmes(current_user, cap=100)
        if discipline:
            programmes = [p for p in programmes if (p.get("discipline") or "") == discipline]
        if query:
            ql = query.lower()
            programmes = [p for p in programmes if ql in (p.get("name") or "").lower()]
        prog_ids = [p["id"] for p in programmes]
        pd_rows = _programme_domain_rows(prog_ids)
        dmap = _domain_map([r["domain_id"] for r in pd_rows])
        by_prog: dict = {}
        for r in pd_rows:
            by_prog.setdefault(r["programme_id"], []).append(r)

        rows: List[ProgrammeDemandRow] = []
        for p in programmes:
            links = by_prog.get(p["id"], [])
            badges = [
                ProgrammeDomainBadge(
                    domain_id=(dmap.get(link["domain_id"], {}).get("domain_key") or link["domain_id"]),
                    short_label=(dmap.get(link["domain_id"], {}).get("name") or "—"),
                    match_type=link.get("match_type") or "adjacent",
                )
                for link in links[:6]
            ]
            rows.append(
                ProgrammeDemandRow(
                    id=p["id"],
                    programme_name=p.get("name") or "",
                    jamb_name=p.get("name") or "",
                    qualification=p.get("qualification"),
                    mapping_source="ccmas",
                    domains=badges,
                    domain_overflow=(len(links) - 6) if len(links) > 6 else None,
                )
            )
        return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions programme_demand failed", error=str(exc))
        return ResponseModel(data=[])


@router.get("/{institution_id}/programme-intelligence", response_model=ResponseModel)
async def get_programme_intelligence(
    institution_id: str,
    query: Optional[str] = None,
    discipline: Optional[str] = None,
    current_user: dict = Depends(Auth.require_admin),
):
    """Return recorded programme-to-domain structure, not labour demand."""
    _assert_own_institution(institution_id, current_user)
    try:
        programmes = _school_programmes(current_user, cap=2000)
        if query:
            q = query.strip().casefold()
            programmes = [row for row in programmes if q in str(row.get("name") or "").casefold()]
        if discipline:
            programmes = [row for row in programmes if str(row.get("discipline") or "") == discipline]
        programme_ids = [str(row["id"]) for row in programmes if row.get("id")]
        links = _programme_domain_rows(programme_ids, cap=20000)
        by_programme: dict[str, list[dict]] = {}
        for link in links:
            if link.get("programme_id"):
                by_programme.setdefault(str(link["programme_id"]), []).append(link)
        domain_map = _domain_map([str(link["domain_id"]) for link in links if link.get("domain_id")])
        rows: list[ProgrammeIntelligenceRow] = []
        for programme in programmes:
            programme_id = str(programme.get("id"))
            programme_links = by_programme.get(programme_id, [])
            badges = [
                ProgrammeDomainBadge(
                    domain_id=(domain_map.get(str(link.get("domain_id")), {}).get("domain_key") or str(link.get("domain_id") or "")),
                    short_label=(domain_map.get(str(link.get("domain_id")), {}).get("name") or "Unlabelled domain"),
                    match_type=str(link.get("match_type") or "adjacent"),
                )
                for link in programme_links
                if link.get("domain_id")
            ]
            counts = {
                kind: sum(1 for link in programme_links if str(link.get("match_type") or "adjacent") == kind)
                for kind in ("direct", "functional", "adjacent")
            }
            rows.append(
                ProgrammeIntelligenceRow(
                    id=programme_id,
                    programme_name=str(programme.get("name") or ""),
                    discipline=programme.get("discipline"),
                    qualification=programme.get("qualification"),
                    domains=badges[:8],
                    domain_overflow=max(len(badges) - 8, 0) or None,
                    direct_domains=counts["direct"],
                    functional_domains=counts["functional"],
                    adjacent_domains=counts["adjacent"],
                    source_status="recorded" if programme_links else "no_mapping_recorded",
                )
            )
        return ResponseModel(data=[row.model_dump(by_alias=True) for row in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions programme_intelligence failed", error=str(exc))
        return ResponseModel(data=[], message="Programme intelligence is temporarily unavailable.")


@router.get("/{institution_id}/domain-ranking", response_model=ResponseModel)
async def get_domain_ranking(
    institution_id: str,
    scope: Literal["nigerian", "global", "remote"] = "nigerian",
    current_user: dict = Depends(Auth.require_admin),
):
    """list[DomainRankItem] — ranked by a structural PROXY (how many of the
    school's programmes feed each domain), since posting volume isn't ingested.
    postings_per_month stays 0; bar_ratio comes from the feeder count."""
    _assert_own_institution(institution_id, current_user)
    if not _DEMAND_INGESTION_READY:
        return ResponseModel(data=[])
    try:
        programmes = _school_programmes(current_user, cap=1000)
        rank_lens = _RANK_LENS[scope]
        prog_ids = [p["id"] for p in programmes]
        pd_rows = _programme_domain_rows(prog_ids)
        # Structural feeder count per domain. This is not a demand ranking.
        feeders: dict = {}
        for r in pd_rows:
            did = r["domain_id"]
            feeders[did] = feeders.get(did, 0) + 1
        if not feeders:
            return ResponseModel(data=[])
        dmap = _domain_map(list(feeders.keys()))
        max_feeders = max(feeders.values())
        ranked = sorted(
            feeders.items(),
            key=lambda kv: kv[1],
            reverse=True,
        )[:50]
        rows = []
        for i, (did, n) in enumerate(ranked):
            latest = _latest_demand(did, rank_lens)
            postings = int(latest.get("postings_count") or 0)
            rows.append(
                DomainRankItem(
                    rank=i + 1,
                    domain_id=(dmap.get(did, {}).get("domain_key") or did),
                    domain_name=(dmap.get(did, {}).get("name") or "—"),
                    route_note=f"{n} programme(s) feed this domain",
                    postings_per_month=postings,
                    bar_ratio=round(n / max_feeders, 3) if max_feeders else None,
                    trend_pct=latest.get("postings_yoy"),
                    trend_direction=(
                        "up"
                        if (latest.get("postings_yoy") or 0) > 0
                        else "down"
                        if (latest.get("postings_yoy") or 0) < 0
                        else "flat"
                    ) if latest else None,
                    value_band=latest.get("value_band"),
                    quadrant=latest.get("quadrant"),
                    interpretation=latest.get("interpretation") or latest.get("plain_label"),
                )
            )
        return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions domain_ranking failed", error=str(exc))
        return ResponseModel(data=[])


@router.get("/{institution_id}/alerts", response_model=ResponseModel)
async def get_alerts(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """list[IntelligenceAlert] — empty until ingestion."""
    _assert_own_institution(institution_id, current_user)
    # TODO(institutions): surface gaps / drift / opportunity signals
    rows: List[IntelligenceAlert] = []
    return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])


@router.get("/{institution_id}/jamb-programme-options", response_model=ResponseModel)
async def get_jamb_programme_options(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Return the national JAMB catalogue, retaining identities without CCMAS anchors."""
    _assert_own_institution(institution_id, current_user)
    try:
        svc = _svc()
        jamb_rows = (svc.table("jamb_programmes")
            .select("id, jamb_name, jamb_faculty")
            .order("jamb_name")
            .limit(1000)
            .execute().data) or []
        jamb_ids = [str(row.get("id")) for row in jamb_rows if row.get("id")]
        mappings = (svc.table("programme_mapping")
            .select("jamb_programme_id")
            .in_("jamb_programme_id", jamb_ids)
            .limit(2000)
            .execute().data) or [] if jamb_ids else []
        options = _jamb_programme_option_rows(jamb_rows, mappings)
        return ResponseModel(data=[option.model_dump(by_alias=True) for option in options])
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("institutions JAMB programme options failed", error=str(exc))
        raise HTTPException(status_code=503, detail="The national JAMB programme list is unavailable.") from exc


@router.get("/{institution_id}/programme-skill-coverage", response_model=ResponseModel)
async def get_programme_skill_coverage(
    institution_id: str,
    jamb_programme_id: Optional[str] = Query(default=None),
    current_user: dict = Depends(Auth.require_admin),
):
    """Return CCMAS teaching versus sourced market/practice evidence.

    The programme curriculum is the teaching baseline. Domain, subgroup and
    role skills, tools and certifications are the sourced market/practice
    comparison layer. A ``bridge`` item is therefore a gap candidate when it
    is not evidenced in the programme profile; it is not an accreditation
    instruction. Employment-posting, salary and vacancy metrics remain owned
    by the separate Market Intelligence route.
    """
    _assert_own_institution(institution_id, current_user)
    try:
        svc = _svc()
        requested_jamb: dict | None = None
        institution_offerings: list[dict] = []
        if jamb_programme_id:
            requested_jamb_rows = (svc.table("jamb_programmes")
                .select("id, jamb_name, jamb_faculty")
                .eq("id", jamb_programme_id)
                .limit(1).execute().data) or []
            if not requested_jamb_rows:
                raise HTTPException(status_code=404, detail="JAMB programme not found.")
            requested_jamb = requested_jamb_rows[0]
            mapping_rows = (svc.table("programme_mapping")
                .select("programme_id")
                .eq("jamb_programme_id", jamb_programme_id)
                .limit(1).execute().data) or []
            if not mapping_rows or not mapping_rows[0].get("programme_id"):
                return ResponseModel(data=[ProgrammeSkillCoverage(
                    programme_id=f"jamb:{jamb_programme_id}",
                    programme_name=str(requested_jamb.get("jamb_name") or "JAMB programme"),
                    jamb_programme_id=jamb_programme_id,
                    jamb_programme_name=str(requested_jamb.get("jamb_name") or "JAMB programme"),
                    jamb_faculty=str(requested_jamb.get("jamb_faculty") or "").strip() or None,
                    jamb_anchor_state="unmapped",
                    comparison_scope="jamb_ccmas_baseline",
                    curriculum_status="source_missing",
                    curriculum_contract_state="unavailable",
                ).model_dump(by_alias=True)])
            canonical_programme_id = str(mapping_rows[0]["programme_id"])
            programmes = (svc.table("programmes")
                .select("id, name, discipline, qualification")
                .eq("id", canonical_programme_id)
                .limit(1).execute().data) or []
        else:
            org_id = _resolve_org(current_user)
            offering_rows = (svc.table("school_programmes")
                .select("id, jamb_programme_id")
                .in_("school_id", _same_university(svc).row_ids(org_id))
                .order("jamb_programme_id")
                .limit(2000).execute().data) or [] if org_id else []
            # A course that two rows of the university hold is one course.
            offering_rows = list({row.get("jamb_programme_id"): row for row in offering_rows}.values())
            jamb_ids = list(dict.fromkeys(
                str(row.get("jamb_programme_id"))
                for row in offering_rows
                if row.get("jamb_programme_id")
            ))
            jamb_rows = (svc.table("jamb_programmes")
                .select("id, jamb_name, jamb_faculty")
                .in_("id", jamb_ids).limit(2000).execute().data) or [] if jamb_ids else []
            jamb_by_id = {str(row.get("id")): row for row in jamb_rows if row.get("id")}
            mapping_rows = (svc.table("programme_mapping")
                .select("jamb_programme_id, programme_id")
                .in_("jamb_programme_id", jamb_ids).limit(2000).execute().data) or [] if jamb_ids else []
            programme_by_jamb = {
                str(row.get("jamb_programme_id")): str(row.get("programme_id"))
                for row in mapping_rows
                if row.get("jamb_programme_id") and row.get("programme_id")
            }
            institution_offerings = [
                {
                    "offering_id": str(offering.get("id") or ""),
                    "jamb_programme_id": jamb_id,
                    "jamb": jamb_by_id.get(jamb_id, {}),
                    "programme_id": programme_by_jamb.get(jamb_id),
                }
                for offering in offering_rows
                if (jamb_id := str(offering.get("jamb_programme_id") or ""))
            ]
            programmes = _school_programmes(current_user, cap=2000)
        programme_ids = [str(row.get("id")) for row in programmes if row.get("id")]
        if not programme_ids:
            if requested_jamb:
                return ResponseModel(data=[ProgrammeSkillCoverage(
                    programme_id=f"jamb:{jamb_programme_id}",
                    programme_name=str(requested_jamb.get("jamb_name") or "JAMB programme"),
                    jamb_programme_id=jamb_programme_id,
                    jamb_programme_name=str(requested_jamb.get("jamb_name") or "JAMB programme"),
                    jamb_faculty=str(requested_jamb.get("jamb_faculty") or "").strip() or None,
                    jamb_anchor_state="mapped",
                    comparison_scope="jamb_ccmas_baseline",
                    curriculum_status="source_missing",
                    curriculum_contract_state="unavailable",
                ).model_dump(by_alias=True)])
            return ResponseModel(data=[])

        # The cleaned curriculum contract is the authoritative admin teaching
        # record when it has been deployed. Keep this optional for older
        # databases: absence is an unavailable evidence layer, never a reason
        # to promote legacy skills arrays as source-backed curriculum.
        curriculum_outcome_rows = _optional_rows(
            lambda: svc.table("programme_curriculum_outcomes")
            .select("*")
            .in_("programme_id", programme_ids)
            .limit(200000)
        ) if programme_ids else []
        programme_ability_rows = _optional_rows(
            lambda: svc.table("programme_abilities")
            .select("*")
            .in_("programme_id", programme_ids)
            .limit(50000)
        ) if programme_ids else []

        domain_links = _programme_domain_rows(programme_ids, cap=20000)
        domain_ids = list({str(row.get("domain_id")) for row in domain_links if row.get("domain_id")})
        domain_rows = (
            svc.table("domains")
            .select("id, domain_key, name, foundation_skills")
            .in_("id", domain_ids)
            .limit(20000)
            .execute()
            .data
        ) or [] if domain_ids else []
        domain_by_id = {str(row.get("id")): row for row in domain_rows if row.get("id")}
        domain_keys = [
            str(row.get("domain_key"))
            for row in domain_rows
            if row.get("domain_key")
        ]

        subgroup_rows = (
            svc.table("domain_subgroups")
            .select("id, domain_id, label, cluster_skills")
            .in_("domain_id", domain_ids)
            .limit(20000)
            .execute()
            .data
        ) or [] if domain_ids else []
        subgroup_by_domain: dict[str, list[dict]] = {}
        subgroup_names: dict[str, str] = {}
        for row in subgroup_rows:
            if row.get("id"):
                subgroup_names[str(row["id"])] = str(row.get("label") or "")
            if row.get("domain_id"):
                subgroup_by_domain.setdefault(str(row["domain_id"]), []).append(row)

        role_rows = (
            svc.table("domain_roles")
            .select("id, role_key, domain_id, subgroup_id, role_name, essential_skills, optional_skills")
            .in_("domain_id", domain_ids)
            .limit(40000)
            .execute()
            .data
        ) or [] if domain_ids else []
        roles_by_domain: dict[str, list[dict]] = {}
        for row in role_rows:
            if row.get("domain_id"):
                roles_by_domain.setdefault(str(row["domain_id"]), []).append(row)

        # The domain, subgroup and role resource tables are already consumed by
        # the public detail routes. Read them here as optional evidence layers;
        # if an additive table is absent on an older test database, that layer
        # stays unavailable instead of becoming invented data.
        domain_bridge_rows = _optional_rows(lambda: svc.table("domain_bridge_skills").select("domain_id, skill_name, category").in_("domain_id", domain_ids).limit(40000)) if domain_ids else []
        role_bridge_rows = _optional_rows(lambda: svc.table("role_bridge_skills").select("domain_id, role_id, skill_name, category").in_("domain_id", domain_ids).limit(80000)) if domain_ids else []
        tool_rows = _optional_rows(lambda: svc.table("domain_tools").select("*").in_("domain_id", domain_ids).limit(80000)) if domain_ids else []
        certification_rows = _optional_rows(lambda: svc.table("domain_certifications").select("*").in_("domain_id", domain_ids).limit(80000)) if domain_ids else []
        role_tool_rows = _optional_rows(lambda: svc.table("domain_tools").select("*").in_("domain_id", domain_ids).eq("scope", "role").limit(80000)) if domain_ids else []
        role_cert_rows = _optional_rows(lambda: svc.table("role_certifications").select("*").limit(80000))
        learning_resource_rows = _optional_rows(
            lambda: svc.table("career_learning_resources")
            .select("*")
            .in_("domain_id", domain_ids)
            .limit(150000)
        ) if domain_ids else []
        # Contextual items and relationships are the source-backed contract
        # for skills, tools, competencies, certifications and their explicit
        # relationships. They are read for the selected institution's mapped
        # domains and remain admin evidence until the student gate is met.
        contextual_item_rows = _optional_rows(
            lambda: svc.table("career_context_items")
            .select("*")
            .in_("domain_key", domain_keys)
            .limit(200000)
        ) if domain_keys else []
        relationship_rows = _optional_rows(
            lambda: svc.table("career_item_relationships")
            .select("*")
            .in_("domain_key", domain_keys)
            .limit(250000)
        ) if domain_keys else []

        curriculum_by_programme: dict[str, list[dict]] = {}
        for row in curriculum_outcome_rows:
            programme_key = str(row.get("programme_id") or "").strip()
            if programme_key:
                curriculum_by_programme.setdefault(programme_key, []).append(row)
        abilities_by_programme: dict[str, list[dict]] = {}
        for row in programme_ability_rows:
            programme_key = str(row.get("programme_id") or "").strip()
            if programme_key:
                abilities_by_programme.setdefault(programme_key, []).append(row)

        programme_names = {str(row.get("id")): str(row.get("name") or "") for row in programmes if row.get("id")}
        links_by_programme: dict[str, list[dict]] = {}
        for link in domain_links:
            if link.get("programme_id") and link.get("domain_id"):
                links_by_programme.setdefault(str(link["programme_id"]), []).append(link)

        def skill_names(value: object) -> list[str]:
            if not isinstance(value, list):
                return []
            return [str(item).strip() for item in value if isinstance(item, str) and item.strip()]

        def unique(values: list[str]) -> list[str]:
            seen: set[str] = set()
            result: list[str] = []
            for value in values:
                key = " ".join(value.casefold().split())
                if key and key not in seen:
                    seen.add(key)
                    result.append(value)
            return result

        def resource_details(kind: str, value: str, row: dict | None = None) -> dict:
            """Build the comparison metadata without inventing equivalence."""
            source_row = row or {}
            aliases = _source_aliases(source_row)
            identities = {_canonical_item_key(value)} | {
                _canonical_item_key(alias) for alias in aliases
            }
            taught = kind in {"skill", "competency", "tool", "certification"} and bool(identities & curriculum_keys)
            data_state = str(source_row.get("data_state") or "").strip() or None
            source_confidence = str(source_row.get("source_confidence") or "").strip() or None
            market_state = (
                "source_review"
                if data_state in {"unsourced", "partial", "review", "source_review"}
                else "market_practice_evidence"
            )
            curriculum_state = "taught" if taught else "not_evidenced"
            if market_state == "source_review":
                curriculum_state = "source_review"
            explanation = (
                "This canonical skill identity is evidenced in the CCMAS outcome profile."
                if taught
                else "This sourced market/practice item is not evidenced by the programme outcome profile. Review the curriculum and source before treating it as a teaching change."
            )
            return {
                "canonical_key": _canonical_item_key(value) or None,
                "aliases": aliases,
                "state": "covered" if taught else "bridge",
                "curriculum_state": curriculum_state,
                "market_state": market_state,
                "explanation": explanation,
                "source_confidence": source_confidence,
                "data_state": data_state,
                "evidence_source": _provenance_value(source_row, "source_url", "provider", "source"),
                "observed_at": _provenance_value(source_row, "observed_at", "as_of", "checked_at", "updated_at", "price_as_of"),
                "geography": str(source_row.get("region") or source_row.get("geography") or "").strip() or None,
            }

        def resource_state(kind: str, value: str) -> Literal["covered", "bridge"]:
            return resource_details(kind, value)["state"]

        def make_resource(
            name: str,
            kind: Literal["skill", "tool", "competency", "ability", "certification", "resource", "relationship"],
            source: Literal["programme", "domain", "subgroup", "role"],
            *,
            row: dict | None = None,
            scope_name: str | None = None,
            role_name: str | None = None,
            url: str | None = None,
            provider: str | None = None,
            description: str | None = None,
            resource_type: str | None = None,
            context_level: str | None = None,
            programme_key: str | None = None,
            relationship_type: str | None = None,
            relationship_status: str | None = None,
            from_item_type: str | None = None,
            to_item_type: str | None = None,
            to_item_key: str | None = None,
            to_name: str | None = None,
        ) -> ProgrammeResourceEvidence:
            source_row = row or {}
            details = resource_details(kind, name, source_row)
            level = context_level or source
            row_for_state = dict(source_row)
            row_for_state.setdefault("item_type", kind)
            row_for_state.setdefault("guidance_owner", level)
            row_for_state.setdefault("context_key", source_row.get("context_key") or scope_name or programme_key)
            if relationship_type:
                row_for_state.setdefault("relationship_type", relationship_type)
            if relationship_status:
                row_for_state.setdefault("relationship_status", relationship_status)
            evidence_state = str(source_row.get("evidence_state") or "").strip()
            if evidence_state not in {"verified", "approved", "review_required", "no_link", "not_established", "audit_only", "unavailable"}:
                evidence_state = _admin_evidence_state(row_for_state, level)
            link_state = str(source_row.get("link_state") or "").strip() or None
            link_url = str(source_row.get("link_url") or source_row.get("url") or url or "").strip() or None
            source_locator = _provenance_json(source_row, "source_locator", "sourceLocator", "locator")
            source_references = _json_list(_provenance_json(source_row, "source_references", "sourceReferences"))
            source_locators = _json_list(_provenance_json(source_row, "source_locators", "sourceLocators"))
            source_ids = [str(item).strip() for item in _json_list(source_row.get("source_ids")) if str(item).strip()]
            return ProgrammeResourceEvidence(
                name=name,
                kind=kind,
                source=source,
                scope_name=scope_name,
                role_name=role_name,
                url=link_url,
                provider=provider,
                description=description,
                resource_type=resource_type,
                **details,
                context_key=str(row_for_state.get("context_key") or "").strip() or None,
                programme_key=programme_key or str(source_row.get("programme_key") or source_row.get("programme_id") or "").strip() or None,
                guidance_owner=str(source_row.get("guidance_owner") or level).strip() or None,
                evidence_state=evidence_state,
                source_locator=source_locator,
                source_accessed_at=_provenance_value(source_row, "source_accessed_at", "sourceAccessedAt", "accessed_at", "observed_at", "verified_at"),
                source_references=source_references,
                source_locators=source_locators,
                link_state=link_state,
                link_url=link_url,
                no_link_reason=str(source_row.get("no_link_reason") or "").strip() or None,
                source_ids=source_ids,
                relationship_type=relationship_type or str(source_row.get("relationship_type") or "").strip() or None,
                relationship_status=relationship_status or str(source_row.get("relationship_status") or "").strip() or None,
                from_item_type=from_item_type or str(source_row.get("from_item_type") or "").strip() or None,
                to_item_type=to_item_type or str(source_row.get("to_item_type") or "").strip() or None,
                to_item_key=to_item_key or str(source_row.get("to_item_key") or "").strip() or None,
                to_name=to_name or str(source_row.get("to_name") or "").strip() or None,
            )

        def learning_kind(resource_type: object) -> Literal["skill", "tool", "certification"] | None:
            kind = str(resource_type or "").strip().casefold()
            if kind in {"skill_reference", "skill_learning", "competency_reference"}:
                return "skill"
            if kind == "tool_learning":
                return "tool"
            if kind in {"certification_exam", "professional_body"}:
                return "certification"
            # Domain and role overview links explain the route but are not one
            # of the three resource kinds in this coverage report.
            return None

        reports: list[ProgrammeSkillCoverage] = []
        for programme_id in programme_ids:
            contract_rows = curriculum_by_programme.get(programme_id, [])
            clean_rows = [
                row for row in contract_rows
                if str(row.get("data_state") or "").strip() == "source_backed"
                and bool(row.get("student_display", True))
            ]
            curriculum_evidence = [
                ProgrammeCurriculumEvidence(
                    outcome_id=str(row.get("outcome_id") or "").strip() or None,
                    course_code=str(row.get("course_code") or "").strip() or None,
                    course_title=str(row.get("course_title") or "").strip() or None,
                    course_level=row.get("course_level"),
                    display_group=str(row.get("display_group") or "").strip() or None,
                    outcome_index=row.get("outcome_index"),
                    source_text=str(row.get("source_text") or "").strip() or None,
                    student_text=str(row.get("student_text") or "").strip() or None,
                    source_locator=_provenance_json(row, "source_locator", "sourceLocator", "locator"),
                    student_display=bool(row.get("student_display", False)),
                    data_state=str(row.get("data_state") or "unavailable"),
                )
                for row in contract_rows
            ]
            # The cleaned programme contract is the only teaching baseline.
            # Legacy JAMB skill arrays remain available to older catalogue
            # routes, but cannot masquerade as reviewed curriculum evidence.
            curriculum = unique([
                str(row.get("student_text") or "").strip()
                for row in clean_rows
                if str(row.get("student_text") or "").strip()
            ])
            technical = []
            transferable = []
            curriculum_keys = {_canonical_item_key(value) for value in curriculum}
            coverage_domains: list[ProgrammeDomainSkillCoverage] = []
            programme_abilities: list[ProgrammeResourceEvidence] = []
            for ability in abilities_by_programme.get(programme_id, []):
                ability_row = dict(ability)
                ability_row.setdefault("guidance_owner", "programme")
                ability_row.setdefault("context_key", programme_id)
                ability_row.setdefault("item_type", "ability")
                if not ability_row.get("link_state"):
                    ability_row["link_state"] = "no_link"
                    ability_row.setdefault("no_link_reason", "No item-specific learning link is recorded for this programme ability.")
                title = str(ability.get("display_title") or ability.get("ability_id") or "Programme ability").strip()
                programme_abilities.append(make_resource(
                    title,
                    "ability",
                    "programme",
                    row=ability_row,
                    programme_key=programme_id,
                    description=str(ability.get("student_text") or ability.get("source_text") or "").strip() or None,
                ))

            programme_evidence_rows: list[ProgrammeResourceEvidence] = list(programme_abilities)
            for link in links_by_programme.get(programme_id, []):
                domain_id = str(link["domain_id"])
                domain = domain_by_id.get(domain_id) or {}
                domain_resources: list[ProgrammeResourceEvidence] = []

                def add_learning_resource(row: dict, source: Literal["domain", "subgroup", "role"], *, scope_name: str | None = None, role_name: str | None = None) -> None:
                    kind = learning_kind(row.get("resource_type"))
                    value = str(row.get("target_name") or "").strip()
                    url = str(row.get("url") or "").strip()
                    if not kind or not value or not url:
                        return
                    domain_resources.append(make_resource(
                        value,
                        kind,
                        source,
                        row=row,
                        scope_name=scope_name,
                        role_name=role_name,
                        url=url,
                        provider=str(row.get("provider") or "").strip() or None,
                        description=str(row.get("description") or "").strip() or None,
                        resource_type=str(row.get("resource_type") or "").strip() or None,
                    ))

                for value in skill_names(domain.get("foundation_skills")):
                    domain_resources.append(make_resource(value, "skill", "domain"))
                for row in domain_bridge_rows:
                    if str(row.get("domain_id")) == domain_id and row.get("skill_name"):
                        value = str(row["skill_name"]).strip()
                        domain_resources.append(make_resource(value, "skill", "domain", row=row))
                for row in tool_rows:
                    if str(row.get("domain_id")) == domain_id and row.get("scope") == "domain" and row.get("tool_name"):
                        value = str(row["tool_name"]).strip()
                        domain_resources.append(make_resource(value, "tool", "domain", row=row, url=str(row.get("tool_url") or "").strip() or None, provider=str(row.get("source") or "").strip() or None))
                for row in certification_rows:
                    if str(row.get("domain_id")) == domain_id and row.get("placement") in {"gateway", "role_hint"} and row.get("name"):
                        value = str(row["name"]).strip()
                        domain_resources.append(make_resource(value, "certification", "domain", row=row, url=str(row.get("official_url") or "").strip() or None, description=str(row.get("body") or "").strip() or None))
                for row in learning_resource_rows:
                    if str(row.get("domain_id")) == domain_id and not row.get("subgroup_id") and not row.get("role_id"):
                        add_learning_resource(row, "domain")

                # The contextual contract is the canonical typed item layer.
                # Keep all owned and review-only rows visible to admins; the
                # student renderer applies the stricter exposure gate later.
                for row in contextual_item_rows:
                    if str(row.get("domain_key") or "") != str(domain.get("domain_key") or ""):
                        continue
                    level = str(row.get("context_level") or "").strip()
                    if level not in {"domain", "subgroup", "role"}:
                        continue
                    scope_name = str(row.get("context_key") or "").strip() or None
                    programme_evidence_rows.append(make_resource(
                        str(row.get("name") or row.get("item_key") or "Unnamed item").strip(),
                        str(row.get("item_type") or "resource").strip() if str(row.get("item_type") or "resource").strip() in {"skill", "tool", "competency", "certification", "resource", "relationship"} else "resource",
                        level,
                        row=row,
                        scope_name=scope_name,
                        programme_key=programme_id,
                        context_level=level,
                        url=str(row.get("link_url") or "").strip() or None,
                        provider=str(row.get("link_title") or "").strip() or None,
                        description=str(row.get("plain_meaning") or "").strip() or None,
                    ))
                for row in relationship_rows:
                    if str(row.get("domain_key") or "") != str(domain.get("domain_key") or ""):
                        continue
                    level = str(row.get("context_level") or "").strip()
                    if level not in {"domain", "subgroup", "role"}:
                        continue
                    programme_evidence_rows.append(make_resource(
                        str(row.get("from_name") or row.get("from_item_key") or "Relationship").strip(),
                        "relationship",
                        level,
                        row=row,
                        scope_name=str(row.get("context_key") or "").strip() or None,
                        programme_key=programme_id,
                        context_level=level,
                        description=(
                            f"{row.get('relationship_type') or 'Relationship'} → "
                            f"{row.get('to_name') or 'target not established'}"
                        ),
                        relationship_type=str(row.get("relationship_type") or "").strip() or None,
                        relationship_status=str(row.get("relationship_status") or "").strip() or None,
                        from_item_type=str(row.get("from_item_type") or "").strip() or None,
                        to_item_type=str(row.get("to_item_type") or "").strip() or None,
                        to_item_key=str(row.get("to_item_key") or "").strip() or None,
                        to_name=str(row.get("to_name") or "").strip() or None,
                    ))
                for subgroup in subgroup_by_domain.get(domain_id, []):
                    subgroup_name = str(subgroup.get("label") or "") or None
                    for value in skill_names(subgroup.get("cluster_skills")):
                        domain_resources.append(make_resource(value, "skill", "subgroup", row=subgroup, scope_name=subgroup_name))
                    for row in tool_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("subgroup_id")) == str(subgroup.get("id")) and row.get("tool_name"):
                            value = str(row["tool_name"]).strip()
                            domain_resources.append(make_resource(value, "tool", "subgroup", row=row, scope_name=subgroup_name, url=str(row.get("tool_url") or "").strip() or None, provider=str(row.get("source") or "").strip() or None))
                    for row in certification_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("subgroup_id")) == str(subgroup.get("id")) and row.get("placement") == "subgroup" and row.get("name"):
                            value = str(row["name"]).strip()
                            domain_resources.append(make_resource(value, "certification", "subgroup", row=row, scope_name=subgroup_name, url=str(row.get("official_url") or "").strip() or None, description=str(row.get("body") or "").strip() or None))
                    for row in learning_resource_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("subgroup_id")) == str(subgroup.get("id")) and not row.get("role_id"):
                            add_learning_resource(row, "subgroup", scope_name=subgroup_name)
                for role in roles_by_domain.get(domain_id, []):
                    role_name = str(role.get("role_name") or "") or None
                    subgroup_name = subgroup_names.get(str(role.get("subgroup_id"))) or None
                    for value in skill_names(role.get("essential_skills")) + skill_names(role.get("optional_skills")):
                        domain_resources.append(make_resource(value, "skill", "role", scope_name=subgroup_name, role_name=role_name))
                    for row in role_bridge_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("role_id")) in {str(role.get("id")), str(role.get("role_key"))} and row.get("skill_name"):
                            value = str(row["skill_name"]).strip()
                            domain_resources.append(make_resource(value, "skill", "role", row=row, scope_name=subgroup_name, role_name=role_name))
                    for row in role_tool_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("role_id")) == str(role.get("id")) and row.get("tool_name"):
                            value = str(row["tool_name"]).strip()
                            domain_resources.append(make_resource(value, "tool", "role", row=row, scope_name=subgroup_name, role_name=role_name, url=str(row.get("tool_url") or "").strip() or None, provider=str(row.get("source") or "").strip() or None))
                    role_key = str(role.get("role_key") or "")
                    for row in role_cert_rows:
                        if str(row.get("role_key")) == role_key and row.get("name"):
                            value = str(row["name"]).strip()
                            domain_resources.append(make_resource(value, "certification", "role", row=row, scope_name=subgroup_name, role_name=role_name, url=str(row.get("official_url") or "").strip() or None, description=str(row.get("body") or "").strip() or None, provider=str(row.get("source") or "").strip() or None))
                    for row in learning_resource_rows:
                        if str(row.get("domain_id")) == domain_id and str(row.get("role_id")) == str(role.get("id")):
                            add_learning_resource(row, "role", scope_name=subgroup_name, role_name=role_name)

                # Keep the evidence list readable without losing the domain
                # grouping. The same skill can legitimately appear at more
                # than one level, so dedupe by skill + evidence scope.
                seen_evidence: set[tuple[str, str, str, str, str]] = set()
                deduped: list[ProgrammeResourceEvidence] = []
                for evidence in domain_resources:
                    key = (evidence.canonical_key or _canonical_item_key(evidence.name), evidence.kind, evidence.source, evidence.scope_name or "", evidence.role_name or "")
                    if key not in seen_evidence:
                        seen_evidence.add(key)
                        deduped.append(evidence)
                covered_count = sum(1 for evidence in deduped if evidence.state == "covered")
                bridge_count = sum(1 for evidence in deduped if evidence.state == "bridge")
                match_type = str(link.get("match_type") or "review_only")
                status = "complete" if curriculum and deduped else "source_missing"
                if match_type not in {"direct", "functional", "adjacent"}:
                    status = "review_only"
                if not curriculum:
                    explanation = "The programme learning-outcome profile is not recorded, so no bridge can be calculated yet."
                elif not deduped:
                    explanation = "This mapped domain does not yet have source-backed skill evidence to compare."
                else:
                    explanation = "Sourced market/practice resources are domain, subgroup and role skills, tools and certifications. Items not evidenced by the programme outcome profile are gap candidates for review; exact-name skill overlap is only an initial evidence check, and tools/certifications remain candidates unless programme evidence is added."
                coverage_domains.append(ProgrammeDomainSkillCoverage(
                    domain_id=str(domain.get("domain_key") or domain_id),
                    domain_name=str(domain.get("name") or "Domain not named"),
                    match_type=match_type,
                    curriculum_skills=curriculum,
                    resources=deduped,
                    covered_count=covered_count,
                    bridge_count=bridge_count,
                    coverage_status=status,
                    explanation=explanation,
                    priority={"direct": 1, "functional": 2, "adjacent": 3}.get(match_type),
                    market_state=(
                        "market_practice_evidence"
                        if any(evidence.market_state == "market_practice_evidence" for evidence in deduped)
                        else "source_review" if deduped else "insufficient_evidence"
                    ),
                ))
            seen_programme_evidence: set[tuple[str, str, str, str, str, str]] = set()
            deduped_programme_evidence: list[ProgrammeResourceEvidence] = []
            for evidence in programme_evidence_rows:
                key = (
                    evidence.kind,
                    evidence.name.casefold(),
                    evidence.source,
                    evidence.context_key or "",
                    evidence.role_name or "",
                    evidence.relationship_type or "",
                )
                if key not in seen_programme_evidence:
                    seen_programme_evidence.add(key)
                    deduped_programme_evidence.append(evidence)
            reports.append(ProgrammeSkillCoverage(
                programme_id=programme_id,
                programme_name=(str(requested_jamb.get("jamb_name")) if requested_jamb else programme_names.get(programme_id)) or "Programme not named",
                jamb_programme_id=jamb_programme_id,
                jamb_programme_name=str(requested_jamb.get("jamb_name")) if requested_jamb else None,
                jamb_faculty=str(requested_jamb.get("jamb_faculty") or "").strip() or None if requested_jamb else None,
                jamb_anchor_state="mapped" if requested_jamb else None,
                comparison_scope="jamb_ccmas_baseline" if requested_jamb else "institution_programme",
                curriculum_skills=curriculum,
                curriculum_technical=technical,
                curriculum_transferable=transferable,
                curriculum_status="complete" if curriculum else "source_missing",
                curriculum_contract_state="available" if contract_rows else "unavailable",
                curriculum_evidence=curriculum_evidence,
                programme_abilities=programme_abilities,
                programme_evidence=deduped_programme_evidence,
                domains=coverage_domains,
            ))
        if requested_jamb:
            return ResponseModel(data=[report.model_dump(by_alias=True) for report in reports])

        # Preserve one report row per university ↔ JAMB offering. Several
        # JAMB identities may share a CCMAS curriculum, but the institution's
        # offering context and faculty must not disappear in a canonical-id
        # aggregation. CCMAS evidence is reused as supporting curriculum, not
        # relabelled as a university-authored curriculum.
        offering_reports = _coverage_reports_for_offerings(reports, institution_offerings)
        return ResponseModel(data=[report.model_dump(by_alias=True) for report in offering_reports])
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        # An empty list would say that this institution has no programmes.
        log.error("institutions curriculum skill coverage failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Programme skill coverage could not be loaded. Please try again.") from exc


@router.get("/{institution_id}/skills-gap", response_model=ResponseModel)
async def get_legacy_skills_gap(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """Retained compatibility route for the former demand-shaped response.

    It intentionally returns no rows: demand-shaped skill gaps are not the
    programme curriculum view and there is no approved labour-market feed.
    Clients should use ``programme-skill-coverage`` instead.
    """
    _assert_own_institution(institution_id, current_user)
    return ResponseModel(data=[])


@router.get("/{institution_id}/role-demand", response_model=ResponseModel)
async def get_role_demand(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """list[RoleDemandRow] — roles reachable from the school's domains. Demand
    and salary fields stay None until ingestion (no fabricated numbers)."""
    _assert_own_institution(institution_id, current_user)
    if not _DEMAND_INGESTION_READY:
        return ResponseModel(data=[])
    try:
        programmes = _school_programmes(current_user, cap=1000)
        prog_ids = [p["id"] for p in programmes]
        pd_rows = _programme_domain_rows(prog_ids)
        domain_ids = list({r["domain_id"] for r in pd_rows})
        if not domain_ids:
            return ResponseModel(data=[])
        dmap = _domain_map(domain_ids)
        rres = (
            _svc()
            .table("domain_roles")
            .select("role_key, role_name, domain_id")
            .in_("domain_id", domain_ids)
            .limit(200)
            .execute()
        )
        rows = []
        for r in (rres.data or []):
            role_key = r.get("role_key") or ""
            local = _latest_role_demand(role_key, "ng_local")
            global_row = _latest_role_demand(role_key, "global")
            remote = _latest_role_demand(role_key, "ng_remote")
            primary = local or remote or global_row or {}
            rows.append(
                RoleDemandRow(
                    role_id=role_key,
                    role_name=r.get("role_name") or "",
                    domain_name=(dmap.get(r.get("domain_id"), {}).get("name")),
                    ng_postings=local.get("postings_count"),
                    global_postings=global_row.get("postings_count"),
                    remote_pct=remote.get("remote_pct") or local.get("remote_pct"),
                    salary_min=primary.get("salary_min"),
                    salary_max=primary.get("salary_max"),
                    trend_pct=primary.get("trend_pct") or primary.get("postings_yoy"),
                    rank_lens="nigerian" if local else "remote" if remote else "global" if global_row else None,
                    value_band=primary.get("value_band"),
                    quadrant=primary.get("quadrant"),
                    interpretation=primary.get("interpretation"),
                    top_employers=primary.get("top_employers") or [],
                    top_certifications=primary.get("top_certs") or [],
                )
            )
        return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions role_demand failed", error=str(exc))
        return ResponseModel(data=[])


@router.get("/{institution_id}/peers", response_model=ResponseModel)
async def get_peers(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """All-university aggregate index; detailed offering diffs use the route below."""
    _assert_own_institution(institution_id, current_user)
    try:
        svc = _svc()
        self_school_id = _resolve_org(current_user)
        schools_res = (
            svc.table("schools")
            .select("id, name, institution_type")
            .eq("institution_type", "university")
            .order("name")
            .limit(2000)
            .execute()
        )
        peer_schools = schools_res.data or []
        if self_school_id and all(str(s.get("id")) != str(self_school_id) for s in peer_schools):
            me = svc.table("schools").select("id, name, institution_type").eq("id", self_school_id).limit(1).execute()
            if me.data:
                peer_schools.append(me.data[0])
        peer_schools = _peer_list(peer_schools, str(self_school_id or ""))
        portfolios, entity_sets = _peer_institution_portfolios(peer_schools)
        my_domains = entity_sets.get(str(self_school_id), {}).get("domains", set())
        dmeta = _domain_map(list(my_domains))
        rows: List[PeerInstitutionRow] = []
        for s in peer_schools:
            school_id = str(s.get("id") or "")
            portfolio = portfolios.get(school_id)
            if not portfolio:
                continue
            peer_domains = entity_sets.get(school_id, {}).get("domains", set())
            unique = None if school_id == str(self_school_id) else [
                dmeta.get(did, {}).get("name")
                for did in sorted(my_domains - peer_domains)
                if dmeta.get(did, {}).get("name")
            ] or None
            rows.append(PeerInstitutionRow(
                institution_id=school_id,
                institution_name=portfolio.institution_name,
                programmes_accessible=portfolio.programmes_accessible,
                domains_accessible=portfolio.domains_accessible,
                specializations_accessible=portfolio.specializations_accessible,
                roles_accessible=portfolio.roles_accessible,
                unique_domains=unique,
                is_self=school_id == str(self_school_id),
            ))
        return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions peers failed", error=str(exc))
        return ResponseModel(data=[])


# ─────────────────────────────────────────────────────────────
# University programme portfolio comparison
# ─────────────────────────────────────────────────────────────

def _peer_list(rows: list[dict], own_id: str) -> list[dict]:
    """One row per university, by name; ``memberIds`` holds the row ids it joins.

    The caller's own row stays, whatever it is, and speaks for its university. The name
    ends with the JAMB code, because the pages search this list by name only.
    """
    stands_for = listed_ids(rows)
    own_main = stands_for.get(own_id) or own_id
    groups: dict[str, list[dict]] = {}
    for row in rows:
        school_id = str(row["id"])
        main = own_id if school_id == own_id else stands_for[school_id]
        if main:
            groups.setdefault(own_id if main == own_main else main, []).append(row)
    listed = []
    for school_id, members in groups.items():
        row = next(member for member in members if str(member["id"]) == school_id)
        name, code = full_name(row), main_name(row) or row.get("name")
        listed.append({
            **row,
            "name": name if name == code else f"{name} ({code})",
            "memberIds": [str(member["id"]) for member in members],
        })
    return sorted(listed, key=lambda row: str(row["name"]).casefold())


def _with_other_spellings(svc: Any, school: dict) -> dict:
    """This university with its full name and the ids of every row that is the same school."""
    main = main_name(school) or school.get("name")
    names = [name for name, of in SECOND_SPELLINGS.items() if of == main]
    rows = [school]
    if names:
        found = svc.table("schools").select("id, name, institution_type").in_(
            "name", [main, *names]
        ).eq("institution_type", "university").limit(100).execute().data or []
        rows += [row for row in found if str(row.get("id")) != str(school.get("id"))]
    stands_for = listed_ids(rows)
    own = stands_for[str(school["id"])]
    return {
        **school,
        "name": full_name(school),
        "memberIds": [str(school["id"]), *(
            school_id for school_id, listed in stands_for.items()
            if own and listed == own and school_id != str(school["id"])
        )],
    }


def _peer_institution_portfolios(
    schools: list[dict],
) -> tuple[dict[str, InstitutionPortfolioReach], dict[str, dict[str, set[str]]]]:
    """Build structural portfolio summaries from university-scoped offers.

    Counts derive from each school's own JAMB offering rows and current
    JAMB→CCMAS→domain links. Demand is not inferred from taxonomy reach.
    A course that several rows of one school list (``memberIds``) counts once.
    """
    svc = _svc()
    owner = {
        member: str(row["id"])
        for row in schools if row.get("id")
        for member in row.get("memberIds") or [str(row["id"])]
    }
    school_ids = list(owner)
    if not school_ids:
        return {}, {}
    offers: dict[tuple[str, str], dict] = {}
    for start in range(0, len(school_ids), 100):  # a few ids at a time keep the address short
        batch = school_ids[start : start + 100]
        for row in _every_row(
            lambda batch=batch: svc.table("school_programmes").select(
                "id, school_id, jamb_programme_id"
            ).in_("school_id", batch),
            50000,
        ):
            school_id = owner[str(row["school_id"])]
            key = (school_id, str(row.get("jamb_programme_id") or ""))
            offers.setdefault(key, {**row, "school_id": school_id})
    offer_rows = list(offers.values())
    jamb_ids = list({str(row.get("jamb_programme_id")) for row in offer_rows if row.get("jamb_programme_id")})
    jamb_by_id: dict[str, dict] = {}
    mappings: dict[str, list[str]] = {}
    domains_by_programme: dict[str, set[str]] = {}
    subgroups_by_domain: dict[str, set[str]] = {}
    roles_by_domain: dict[str, set[str]] = {}
    if jamb_ids:
        jamb_rows = svc.table("jamb_programmes").select(
            "id, jamb_name, jamb_faculty"
        ).in_("id", jamb_ids).limit(5000).execute().data or []
        jamb_by_id = {str(row["id"]): row for row in jamb_rows if row.get("id")}
        mapping_rows = svc.table("programme_mapping").select(
            "jamb_programme_id, programme_id"
        ).in_("jamb_programme_id", jamb_ids).limit(5000).execute().data or []
        programme_ids = list({str(row["programme_id"]) for row in mapping_rows if row.get("programme_id")})
        for row in mapping_rows:
            if row.get("jamb_programme_id") and row.get("programme_id"):
                mappings.setdefault(str(row["jamb_programme_id"]), []).append(str(row["programme_id"]))
        domain_rows = _programme_domain_rows(programme_ids, cap=20000)
        domain_ids: set[str] = set()
        for row in domain_rows:
            if row.get("programme_id") and row.get("domain_id"):
                domains_by_programme.setdefault(str(row["programme_id"]), set()).add(str(row["domain_id"]))
                domain_ids.add(str(row["domain_id"]))
        if domain_ids:
            subgroup_rows = svc.table("domain_subgroups").select("id, domain_id").in_(
                "domain_id", list(domain_ids)
            ).limit(30000).execute().data or []
            role_rows = svc.table("domain_roles").select("id, domain_id").in_(
                "domain_id", list(domain_ids)
            ).limit(50000).execute().data or []
            for row in subgroup_rows:
                if row.get("id") and row.get("domain_id"):
                    subgroups_by_domain.setdefault(str(row["domain_id"]), set()).add(str(row["id"]))
            for row in role_rows:
                if row.get("id") and row.get("domain_id"):
                    roles_by_domain.setdefault(str(row["domain_id"]), set()).add(str(row["id"]))

    offers_by_school: dict[str, list[PeerOfferingReach]] = {}
    sets_by_school: dict[str, dict[str, set[str]]] = {}
    for row in offer_rows:
        school_id = str(row.get("school_id") or "")
        jamb_id = str(row.get("jamb_programme_id") or "")
        jamb = jamb_by_id.get(jamb_id, {})
        reached_domains = {
            domain_id
            for programme_id in mappings.get(jamb_id, [])
            for domain_id in domains_by_programme.get(programme_id, set())
        }
        reached_subgroups = {
            subgroup_id for domain_id in reached_domains
            for subgroup_id in subgroups_by_domain.get(domain_id, set())
        }
        reached_roles = {
            role_id for domain_id in reached_domains
            for role_id in roles_by_domain.get(domain_id, set())
        }
        offering = PeerOfferingReach(
            offering_id=str(row.get("id") or "") or None,
            jamb_programme_id=jamb_id,
            programme_name=str(jamb.get("jamb_name") or "JAMB programme"),
            jamb_faculty=str(jamb.get("jamb_faculty") or "").strip() or None,
            curriculum_anchor="mapped" if mappings.get(jamb_id) else "unmapped",
            domains_accessible=len(reached_domains),
            specializations_accessible=len(reached_subgroups),
            roles_accessible=len(reached_roles),
        )
        offers_by_school.setdefault(school_id, []).append(offering)
        totals = sets_by_school.setdefault(school_id, {"domains": set(), "specializations": set(), "roles": set()})
        totals["domains"].update(reached_domains)
        totals["specializations"].update(reached_subgroups)
        totals["roles"].update(reached_roles)

    portfolios: dict[str, InstitutionPortfolioReach] = {}
    for school in schools:
        school_id = str(school.get("id") or "")
        offerings = sorted(
            offers_by_school.get(school_id, []),
            key=lambda row: (row.programme_name.casefold(), row.jamb_programme_id),
        )
        totals = sets_by_school.get(school_id, {"domains": set(), "specializations": set(), "roles": set()})
        portfolios[school_id] = InstitutionPortfolioReach(
            institution_id=school_id,
            institution_name=str(school.get("name") or "University"),
            programmes_accessible=len({row.jamb_programme_id for row in offerings}),
            domains_accessible=len(totals["domains"]),
            specializations_accessible=len(totals["specializations"]),
            roles_accessible=len(totals["roles"]),
            offerings=offerings,
            demand_status="coming_soon",
        )
    return portfolios, sets_by_school


@router.get("/me/peer-programme-comparison", response_model=ResponseModel)
async def get_peer_programme_comparison(
    peer_school_id: str,
    compare_school_id: Optional[str] = None,
    current_user: dict = Depends(Auth.require_admin),
):
    """Compare two public JAMB portfolios while respecting caller scope."""
    own_school_id = _assert_own_institution("me", current_user)
    org = _org_from_school(own_school_id)
    if org and org.type == "university":
        left_id, right_id = own_school_id, peer_school_id
    else:
        if not compare_school_id:
            raise HTTPException(status_code=422, detail="Select two universities to compare.")
        left_id, right_id = compare_school_id, peer_school_id
    if str(left_id) == str(right_id):
        raise HTTPException(status_code=422, detail="Choose two different universities.")
    rows = _svc().table("schools").select(
        "id, name, institution_type"
    ).in_("id", [left_id, right_id]).eq("institution_type", "university").limit(2).execute().data or []
    schools = {str(row.get("id")): row for row in rows if row.get("id")}
    if set(schools) != {str(left_id), str(right_id)}:
        raise HTTPException(status_code=404, detail="One or both university records are unavailable.")
    left, right = (_with_other_spellings(_svc(), schools[str(key)]) for key in (left_id, right_id))
    if str(right_id) in left["memberIds"]:
        raise HTTPException(status_code=422, detail="Choose two different universities.")
    portfolios, _sets = _peer_institution_portfolios([left, right])
    current, peer = portfolios[str(left_id)], portfolios[str(right_id)]
    current_by_jamb = {row.jamb_programme_id: row for row in current.offerings}
    peer_by_jamb = {row.jamb_programme_id: row for row in peer.offerings}
    peer_only = [peer_by_jamb[key] for key in sorted(peer_by_jamb.keys() - current_by_jamb.keys())]
    current_only = [current_by_jamb[key] for key in sorted(current_by_jamb.keys() - peer_by_jamb.keys())]
    shared = [
        PeerSharedOffering(current=current_by_jamb[key], peer=peer_by_jamb[key])
        for key in sorted(current_by_jamb.keys() & peer_by_jamb.keys())
    ]
    comparison = PeerProgrammeComparison(
        current=current,
        peer=peer,
        programmes_peer_teaches_not_current=peer_only,
        programmes_current_teaches_not_peer=current_only,
        programmes_both_teach=shared,
    )
    return ResponseModel(data=comparison.model_dump(by_alias=True))


# ─────────────────────────────────────────────────────────────
# Affiliation (aggregate attribution, self-reported, k-anonymised)
# NOTE: this exposes a COUNT only. No individual student rows are
# ever returned — by design there is no roster endpoint.
# ─────────────────────────────────────────────────────────────

@router.get("/{institution_id}/affiliation", response_model=ResponseModel)
async def get_affiliation_stats(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """AffiliationStats — aggregate, k-anonymised.

    Until ingestion: affiliated_students=None + below_threshold=True placeholder.
    No individual student data is exposed here or anywhere in this module.
    """
    org_id = _assert_own_institution(institution_id, current_user)
    school_row = (
        _svc()
        .table("schools")
        .select("school_code")
        .eq("id", org_id or institution_id)
        .limit(1)
        .execute()
        .data
        or [None]
    )[0]
    # Keep the aggregate endpoint honest when an older/mocked registry client
    # returns an unexpected value instead of a school row.
    school = school_row if isinstance(school_row, dict) else {}
    count = 0
    try:
        result = _svc().table("student_affiliations").select("student_id", count="exact", head=True).eq("school_id", org_id or institution_id).execute()
        count = int(result.count or 0)
    except Exception as exc:  # noqa: BLE001
        log.warning("institutions: affiliation count unavailable", error=str(exc))
    stats = AffiliationStats(
        # The caller's resolved org, not the raw path value — echoing back
        # whatever was in the URL is how "me" ended up as an institution code.
        organization_id=org_id or institution_id,
        affiliated_students=count if count >= 5 else None,
        below_threshold=count < 5,
        school_code=school.get("school_code") or "",
    )
    return ResponseModel(data=stats.model_dump(by_alias=True))


# ─────────────────────────────────────────────────────────────
# Domain Reach Audit (§5.1) — CURRICULUM STRUCTURE ONLY.
# Every number here comes from the CCMAS mapping tables. Nothing in
# this section is market/demand data, and nothing is estimated: when a
# table cannot be read the counts stay 0 and rank stays None, with a
# message saying so.
# ─────────────────────────────────────────────────────────────

@router.get("/{institution_id}/domain-reach", response_model=ResponseModel)
async def get_domain_reach(
    institution_id: str,
    current_user: dict = Depends(Auth.require_admin),
):
    """DomainReachAudit — how much of the CCMAS domain universe this
    institution's programme portfolio reaches, and what it misses."""
    org_id = _assert_own_institution(institution_id, current_user)
    try:
        programmes = _school_programmes(current_user, cap=1000)
        prog_ids = [p["id"] for p in programmes]
        pd_rows = _programme_domain_rows(prog_ids)
        buckets = _reach_buckets(pd_rows)
        reached = buckets["all"]

        domains = _all_domains()
        universe = len(domains) or _CCMAS_DOMAIN_UNIVERSE

        by_prog: dict = {}
        for r in pd_rows:
            by_prog.setdefault(r.get("programme_id"), []).append(r)
        breakdown: List[ProgrammeDomainReachRow] = []
        for p in programmes:
            b = _reach_buckets(by_prog.get(p["id"], []))
            breakdown.append(
                ProgrammeDomainReachRow(
                    programme_id=p["id"],
                    programme_name=p.get("name") or "",
                    direct=len(b["direct"]),
                    functional=len(b["functional"]),
                    adjacent=len(b["adjacent"]),
                    total=len(b["all"]),
                )
            )
        breakdown.sort(key=lambda r: r.total, reverse=True)

        clusters: dict = {}
        for d in domains:
            if d.get("id") in reached:
                continue
            clusters.setdefault(d.get("cluster") or "Unclassified", []).append(
                DomainRef(domain_key=d.get("domain_key") or "", name=d.get("name") or "")
            )
        unreached_by_cluster = [
            UnreachedClusterRow(
                cluster=cluster,
                domains=sorted(refs, key=lambda x: x.domain_key),
            )
            for cluster, refs in sorted(clusters.items())
        ]
        unreached_count = (
            sum(len(c.domains) for c in unreached_by_cluster)
            if domains
            else max(universe - len(reached), 0)
        )

        reach_by_school, schools_by_id = _national_reach_index()
        ranked_id = listed_ids(schools_by_id.values()).get(org_id, org_id)
        national_rank, total_institutions = _rank_of(ranked_id, reach_by_school)

        audit = DomainReachAudit(
            institution_id=org_id or "",
            programme_count=len(programmes),
            total_domains=len(reached),
            direct_domains=len(buckets["direct"]),
            functional_domains=len(buckets["functional"]),
            adjacent_domains=len(buckets["adjacent"]),
            unreached_domains=unreached_count,
            domain_universe=universe,
            national_rank=national_rank,
            total_institutions=total_institutions,
            programme_breakdown=breakdown,
            unreached_by_cluster=unreached_by_cluster,
        )
        message = None
        if not reached:
            message = (
                "No CCMAS domain mappings are linked to this institution's "
                "programmes yet, so domain reach cannot be computed."
            )
        elif national_rank is None:
            message = (
                "National rank is unavailable: the cross-institution reach "
                "index could not be built."
                if ranked_id
                else "This record is not one university, so it has no national rank. "
                "Ask the Sifter team to connect you to your university's own record."
            )
        return ResponseModel(data=audit.model_dump(by_alias=True), message=message)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions domain_reach failed", error=str(exc))
        audit = DomainReachAudit(institution_id=org_id or "")
        return ResponseModel(
            data=audit.model_dump(by_alias=True),
            message="Domain reach is temporarily unavailable.",
        )


@router.get("/{institution_id}/domain-reach/leaderboard", response_model=ResponseModel)
async def get_domain_reach_leaderboard(
    institution_id: str,
    filter_: Literal["all", "federal", "state", "private"] = Query(
        "all", alias="filter"
    ),
    current_user: dict = Depends(Auth.require_admin),
):
    """National leaderboard by domain reach.

    IMPORTANT — the federal/state/private filter cannot be honoured: the
    `schools` registry records `institution_type` (university /
    secondary_school / …) but has NO ownership/control column and no `state`
    column. Rather than guess a control from the name, those filters return an
    empty list with a message, and `control`/`state` stay None on every row.
    """
    org_id = _assert_own_institution(institution_id, current_user)
    if filter_ != "all":
        return ResponseModel(
            data=[],
            message=(
                "Institution control (federal/state/private) is not recorded "
                "in the school registry, so this filter cannot be applied. "
                "Use filter=all."
            ),
        )
    try:
        reach_by_school, schools_by_id = _national_reach_index()
        if not reach_by_school:
            return ResponseModel(
                data=[],
                message=(
                    "The cross-institution domain reach index could not be "
                    "built, so no leaderboard is available."
                ),
            )

        ordered = sorted(
            reach_by_school.items(), key=lambda kv: len(kv[1]["all"]), reverse=True
        )
        # Standard competition ranking in one pass: equal totals share a rank.
        ranks: dict = {}
        prev_total = None
        for idx, (_sid, b) in enumerate(ordered):
            total = len(b["all"])
            if total != prev_total:
                ranks[total] = idx + 1
                prev_total = total

        own_id = listed_ids(schools_by_id.values()).get(org_id, org_id)
        rows: List[DomainReachLeaderboardRow] = []
        for school_id, b in ordered[:200]:
            school = schools_by_id.get(school_id) or {}
            total = len(b["all"])
            rank = ranks.get(total, 1)
            rows.append(
                DomainReachLeaderboardRow(
                    institution_id=school_id,
                    institution_name=full_name(school),
                    control=None,  # not recorded — see docstring
                    institution_type=school.get("institution_type"),
                    state=school.get("state"),
                    total_domains=total,
                    direct_domains=len(b["direct"]),
                    functional_domains=len(b["functional"]),
                    adjacent_domains=len(b["adjacent"]),
                    national_rank=rank,
                    is_self=bool(own_id and school_id == own_id),
                )
            )
        return ResponseModel(data=[r.model_dump(by_alias=True) for r in rows])
    except Exception as exc:  # noqa: BLE001
        log.error("institutions domain_reach_leaderboard failed", error=str(exc))
        return ResponseModel(
            data=[], message="The domain reach leaderboard is temporarily unavailable."
        )


# ─────────────────────────────────────────────────────────────
# Student Intelligence (§5.5) — AGGREGATE ROLLUP ONLY.
# Groups the existing affiliation/roster data by users.provenance. There
# is deliberately no per-student field on the response model, so no
# individual record can leak through this endpoint even by accident;
# the domain mix is additionally suppressed below the k threshold.
# ─────────────────────────────────────────────────────────────

def _signed_in_since(value, cutoff: datetime) -> bool:
    """True when ``value`` (an ISO timestamp from users.last_login) is at or
    after ``cutoff``. Naive timestamps are read as UTC. Missing or unparseable
    values are not activity."""
    if not value:
        return False
    try:
        text = str(value).strip().replace("Z", "+00:00")
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return False
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed >= cutoff


# A stage the school recorded for an account it created -> the stage a student
# records in their own starting point.
_SCHOOL_STAGE_AS_RECORDED = {
    "ss1": "senior_secondary",
    "ss2": "senior_secondary",
    "ss3": "ss3_secondary",
    "jamb": "jamb",
}


@router.get("/{institution_id}/student-intelligence", response_model=ResponseModel)
async def get_student_intelligence(
    institution_id: str,
    days: int = Query(default=30, ge=7, le=365),
    current_user: dict = Depends(Auth.require_admin),
):
    """StudentIntelligence — affiliated / self-signed-up / provisioned counts
    plus the aggregate domain mix. No individual student data, ever.

    ``days`` only sets the trailing window for ``activeInWindow``."""
    org_id = _assert_own_institution(institution_id, current_user)
    from routes import provisioning_routes as _prov

    try:
        svc = _svc()
        aff = (
            svc.table("student_affiliations")
            .select("student_id")
            .eq("school_id", org_id)
            .limit(20000)
            .execute()
            .data
        ) or []
        student_ids = [a["student_id"] for a in aff if a.get("student_id")]
        total_affiliated = len(student_ids)
        if not total_affiliated:
            stats = StudentIntelligence(
                organization_id=org_id or "",
                claimed_count=0,
                active_in_window=0,
                active_window_days=days,
            )
            return ResponseModel(
                data=stats.model_dump(by_alias=True),
                message="No students are affiliated with this institution yet.",
            )

        self_count = 0
        provisioned_count = 0
        claimed_count = 0
        active_in_window = 0
        active_cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        domain_counts: dict = {}
        directions_seen = 0
        joined_by: dict = {}
        # The JS stage the school itself recorded for an account it provisioned
        # (users.provisioned stage / class label). Used only for a student with
        # no starting point yet, so an unclaimed JS account is not counted as
        # "stage not recorded". Nothing else about the account leaves here.
        school_js_stage: dict = {}
        # The same for SS1 to SS3 and JAMB, in the words students use for themselves.
        school_other_stage: dict = {}
        deleted_ids: set = set()
        for i in range(0, len(student_ids), 500):
            chunk = student_ids[i:i + 500]
            rows = (
                svc.table("users")
                .select(
                    "id, provenance, chosen_direction, claim_state, last_login, is_deleted, "
                    "student_class, settings, provisioning_school_id"
                )
                .in_("id", chunk)
                .execute()
                .data
            ) or []
            for u in rows:
                if (u.get("provenance") or "self") == "provisioned":
                    provisioned_count += 1
                    joined_by[u.get("id")] = "provisioned"
                    # Only this school's own provisioned accounts: an account
                    # provisioned by another school but also affiliated here
                    # carries that school's stage, not ours.
                    if str(u.get("provisioning_school_id") or "") == str(org_id):
                        _school_stage = _prov._stored_provisioned_type(u)
                        if _school_stage not in _prov._JS_STAGES:
                            _school_stage = _prov._js_stage_from_class(u.get("student_class"))
                        if _school_stage in _prov._JS_STAGES:
                            school_js_stage[u.get("id")] = _school_stage
                        else:
                            _school_stage = _prov._stored_provisioned_type(u) or _prov._class_stage_label(
                                u.get("student_class")
                            )
                            if _school_stage in _SCHOOL_STAGE_AS_RECORDED:
                                school_other_stage[u.get("id")] = _SCHOOL_STAGE_AS_RECORDED[_school_stage]
                    if u.get("claim_state") == "claimed":
                        claimed_count += 1
                else:
                    self_count += 1
                    joined_by[u.get("id")] = "self"
                if u.get("is_deleted") is True:
                    deleted_ids.add(u.get("id"))
                # Soft-deleted accounts are never "signed in"; totalAffiliated is
                # the affiliation count and is unchanged, so the ratio stays a subset.
                if u.get("is_deleted") is not True and u.get("claim_state") != "unclaimed" and _signed_in_since(
                    u.get("last_login"), active_cutoff
                ):
                    active_in_window += 1
                direction = u.get("chosen_direction") or {}
                key = direction.get("domain_key") if isinstance(direction, dict) else None
                if key:
                    directions_seen += 1
                    domain_counts[key] = domain_counts.get(key, 0) + 1

        # Stage rollup: the stage each affiliated student recorded themselves
        # (student_starting_points.user_type). Aggregated here; ids never leave.
        stage_buckets: dict = {}
        stage_of: dict = {}
        stage_read_ok = True
        try:
            for i in range(0, len(student_ids), 500):
                chunk = student_ids[i:i + 500]
                sp_rows = (
                    svc.table("student_starting_points")
                    .select("user_id, user_type")
                    .in_("user_id", chunk)
                    .execute()
                    .data
                ) or []
                for sp in sp_rows:
                    if sp.get("user_id") and sp.get("user_type"):
                        stage_of[sp["user_id"]] = str(sp["user_type"])
        except Exception as exc:  # noqa: BLE001
            log.warning("institutions: stage read skipped", error=str(exc))
            stage_of = {}
            stage_read_ok = False
        # If the starting-point read failed, no stage is known: keep the
        # earlier behaviour (no stage buckets) instead of a partial rollup.
        if stage_read_ok and (stage_of or school_js_stage or school_other_stage):
            for sid, stage in school_other_stage.items():
                stage_of.setdefault(sid, stage)
            # JS1-JS3 are visible only to a write-role seat (owner, institution
            # admin, admin, educator, provisioning manager) in an explicit
            # secondary school. Never show a JS bucket (or count a JS learner)
            # for any other organisation type or a read-only seat, and fail
            # closed when the type or the role cannot be read. Filter only:
            # the response shape is unchanged.
            _org_type = _prov._school_org_type(org_id)
            _js_visible = _prov._org_allows_js_stages(
                _org_type, _org_type is not None
            ) and (
                _prov._member_role(current_user, org_id) in _prov.PROVISIONING_WRITE_ROLES
            )
            if _js_visible:
                # A provisioned account that has not saved a starting point yet
                # is counted at the JS stage its school recorded for it.
                for sid, js in school_js_stage.items():
                    if sid in joined_by and not stage_of.get(sid):
                        stage_of[sid] = js
                # A deleted account is not a student to count at a JS stage.
                joined_by = {
                    sid: how for sid, how in joined_by.items()
                    if not (
                        sid in deleted_ids
                        and _prov._normalise_org_type(stage_of.get(sid)) in _prov._JS_STAGES
                    )
                }
            else:
                joined_by = {
                    sid: how for sid, how in joined_by.items()
                    if _prov._normalise_org_type(stage_of.get(sid)) not in _prov._JS_STAGES
                    and sid not in school_js_stage
                }
            for sid, how in joined_by.items():
                bucket = stage_buckets.setdefault(
                    stage_of.get(sid) or "not_recorded",
                    {"total": 0, "self": 0, "provisioned": 0},
                )
                bucket["total"] += 1
                bucket["self" if how == "self" else "provisioned"] += 1
        stage_counts = [
            StudentIntelligenceStage(
                stage=name,
                total=b["total"],
                self_signed_up=b["self"],
                provisioned_by_you=b["provisioned"],
            )
            for name, b in sorted(stage_buckets.items(), key=lambda kv: (-kv[1]["total"], kv[0]))
        ]

        unclaimed_codes = 0
        try:
            codes = (
                svc.table("claim_codes")
                .select("id")
                .eq("school_id", org_id)
                .is_("redeemed_at", "null")
                .is_("revoked_at", "null")
                .limit(20000)
                .execute()
                .data
            ) or []
            unclaimed_codes = len(codes)
        except Exception as exc:  # noqa: BLE001
            log.warning("institutions: unclaimed claim_codes read skipped", error=str(exc))

        below_threshold = total_affiliated < _K_ANON_THRESHOLD
        top_domains: List[StudentIntelligenceDomain] = []
        if not below_threshold and directions_seen:
            labels: dict = {}
            try:
                drows = (
                    svc.table("domains")
                    .select("domain_key, name")
                    .in_("domain_key", list(domain_counts.keys()))
                    .execute()
                    .data
                ) or []
                labels = {d["domain_key"]: d.get("name") for d in drows if d.get("domain_key")}
            except Exception as exc:  # noqa: BLE001
                log.warning("institutions: domain label read skipped", error=str(exc))
            ranked = sorted(domain_counts.items(), key=lambda kv: kv[1], reverse=True)[:5]
            top_domains = [
                StudentIntelligenceDomain(
                    domain_key=key,
                    label=labels.get(key) or key,
                    pct=round((n / directions_seen) * 100.0, 1),
                )
                for key, n in ranked
            ]

        stats = StudentIntelligence(
            organization_id=org_id or "",
            total_affiliated=total_affiliated,
            self_signed_up=self_count,
            provisioned_by_you=provisioned_count,
            unclaimed_codes=unclaimed_codes,
            stage_counts=stage_counts,
            top_domains=top_domains,
            below_threshold=below_threshold,
            claimed_count=claimed_count,
            active_in_window=active_in_window,
            active_window_days=days,
        )
        message = None
        if below_threshold:
            # The counts themselves are already visible to this admin via the
            # roster totals; it is the per-domain mix that re-identifies a tiny
            # cohort, so only that is withheld.
            message = (
                f"Fewer than {_K_ANON_THRESHOLD} affiliated students — the "
                "domain mix is suppressed."
            )
        elif not directions_seen:
            message = "No affiliated student has chosen a career direction yet."
        return ResponseModel(data=stats.model_dump(by_alias=True), message=message)
    except Exception as exc:  # noqa: BLE001
        log.error("institutions student_intelligence failed", error=str(exc))
        stats = StudentIntelligence(organization_id=org_id or "")
        return ResponseModel(
            data=stats.model_dump(by_alias=True),
            message="Student intelligence is temporarily unavailable.",
        )


# ─────────────────────────────────────────────────────────────
# Vs National — institution aggregate vs national benchmark
# ─────────────────────────────────────────────────────────────

_RANK_LENS = {
    "nigerian": "ng_local",
    "global": "global",
    "remote": "ng_remote",
}


@router.get("/me/vs-national", response_model=ResponseModel)
async def get_vs_national(
    scope: Literal["nigerian", "global", "remote"] = "nigerian",
    current_user: dict = Depends(Auth.require_admin),
):
    """NationalBenchmarkRow rows — institution vs national aggregate.

    Computes three comparisons (postings per month, entry salary, remote %)
    across the institution's reachable domains vs the national average for
    the given scope. Returns empty rows with a notice when no demand data
    has been ingested — never fabricated.
    """
    if not _DEMAND_INGESTION_READY:
        return ResponseModel(
            data=[],
            message="National market benchmarks are unavailable until source-backed labour-market ingestion is added.",
        )
    try:
        org_id = _resolve_org(current_user)
        rank_lens = _RANK_LENS[scope]

        # Resolve the institution's reachable domain ids.
        reachable_domain_ids: list = []
        if org_id:
            prog_ids = _institution_programme_ids(org_id) or []
            if prog_ids:
                pd = _svc().table("programme_domain").select("domain_id").in_(
                    "programme_id", prog_ids
                ).execute().data or []
                reachable_domain_ids = list({x["domain_id"] for x in pd})

        if not reachable_domain_ids:
            return ResponseModel(
                data=[
                    NationalBenchmarkRow(
                        metric="postings_per_month",
                        label="Monthly Job Postings",
                        my_value=None,
                        national_avg=None,
                        unit="postings",
                        direction=None,
                    ).model_dump(by_alias=True),
                    NationalBenchmarkRow(
                        metric="salary_min",
                        label="Entry Salary (NGN)",
                        my_value=None,
                        national_avg=None,
                        unit=chr(8358),
                        direction=None,
                    ).model_dump(by_alias=True),
                    NationalBenchmarkRow(
                        metric="remote_pct",
                        label="Remote Eligible (%)",
                        my_value=None,
                        national_avg=None,
                        unit="%",
                        direction=None,
                    ).model_dump(by_alias=True),
                ],
                message="Link your institution's programmes to see how your demand coverage compares to the national aggregate.",
            )

        # Pull latest demand row per domain for the given scope, deduped.
        q = _svc().table("domain_demand_metrics").select(
            "domain_id, postings_count, entry_salary_local_ngn, "
            "entry_salary_remote_usd, remote_pct"
        ).eq("rank_lens", rank_lens).order("month", desc=True).limit(2000).execute()
        my_deduped: dict = {}
        for r in (q.data or []):
            did = r["domain_id"]
            if did in my_deduped:
                continue
            if did not in reachable_domain_ids:
                continue
            my_deduped[did] = r

        # Also pull the national aggregate (all domains, same scope + deduped).
        q_nat = _svc().table("domain_demand_metrics").select(
            "domain_id, postings_count, entry_salary_local_ngn, "
            "entry_salary_remote_usd, remote_pct"
        ).eq("rank_lens", rank_lens).order("month", desc=True).limit(2000).execute()
        nat_deduped: dict = {}
        for r in (q_nat.data or []):
            did = r["domain_id"]
            if did in nat_deduped:
                continue
            nat_deduped[did] = r

        if not my_deduped or not nat_deduped:
            return ResponseModel(
                data=[
                    NationalBenchmarkRow(
                        metric="postings_per_month",
                        label="Monthly Job Postings",
                        my_value=None,
                        national_avg=None,
                        unit="postings",
                        direction=None,
                    ).model_dump(by_alias=True),
                    NationalBenchmarkRow(
                        metric="salary_min",
                        label="Entry Salary (NGN)",
                        my_value=None,
                        national_avg=None,
                        unit=chr(8358),
                        direction=None,
                    ).model_dump(by_alias=True),
                    NationalBenchmarkRow(
                        metric="remote_pct",
                        label="Remote Eligible (%)",
                        my_value=None,
                        national_avg=None,
                        unit="%",
                        direction=None,
                    ).model_dump(by_alias=True),
                ],
                message="National benchmark data is being populated this month.",
            )

        # Compute benchmarks.
        # 1. Postings per month: sum of my domain postings vs national avg per domain
        my_postings_sum = sum(
            int(r.get("postings_count") or 0) for r in my_deduped.values()
        )
        nat_postings_sum = sum(
            int(r.get("postings_count") or 0) for r in nat_deduped.values()
        )
        nat_postings_avg = round(
            nat_postings_sum / len(nat_deduped), 1
        ) if nat_deduped else 0.0

        # 2. Salary min: average of entry salary (local NGN for nigerian/remote, USD for global)
        my_salaries = []
        for r in my_deduped.values():
            s = r.get("entry_salary_local_ngn" if scope in ("nigerian", "remote") else "entry_salary_remote_usd")
            if s is not None:
                my_salaries.append(float(s))
        my_salary_avg = round(sum(my_salaries) / len(my_salaries), 0) if my_salaries else None

        nat_salaries = []
        for r in nat_deduped.values():
            s = r.get("entry_salary_local_ngn" if scope in ("nigerian", "remote") else "entry_salary_remote_usd")
            if s is not None:
                nat_salaries.append(float(s))
        nat_salary_avg = round(sum(nat_salaries) / len(nat_salaries), 0) if nat_salaries else None

        # 3. Remote %: average remote_pct for my domains vs national average
        my_remote_pcts = [
            float(r.get("remote_pct") or 0) for r in my_deduped.values()
            if r.get("remote_pct") is not None
        ]
        my_remote_avg = round(
            sum(my_remote_pcts) / len(my_remote_pcts), 1
        ) if my_remote_pcts else None

        nat_remote_pcts = [
            float(r.get("remote_pct") or 0) for r in nat_deduped.values()
            if r.get("remote_pct") is not None
        ]
        nat_remote_avg = round(
            sum(nat_remote_pcts) / len(nat_remote_pcts), 1
        ) if nat_remote_pcts else None

        # Derive direction for each metric (my value vs national average).
        def _direction(my: Optional[float], nat: Optional[float]) -> Optional[Literal["up", "down", "flat"]]:
            if my is None or nat is None or nat == 0:
                return None
            ratio = (my - nat) / nat
            if ratio > 0.05:
                return "up"
            if ratio < -0.05:
                return "down"
            return "flat"

        salary_unit = "$" if scope == "global" else chr(8358)
        salary_label = "Entry Salary (USD)" if scope == "global" else "Entry Salary (NGN)"

        rows = [
            NationalBenchmarkRow(
                metric="postings_per_month",
                label="Monthly Job Postings",
                my_value=float(my_postings_sum),
                national_avg=nat_postings_avg,
                unit="postings",
                direction=_direction(float(my_postings_sum), nat_postings_avg),
            ).model_dump(by_alias=True),
            NationalBenchmarkRow(
                metric="salary_min",
                label=salary_label,
                my_value=my_salary_avg,
                national_avg=nat_salary_avg,
                unit=salary_unit,
                direction=_direction(my_salary_avg, nat_salary_avg),
            ).model_dump(by_alias=True),
            NationalBenchmarkRow(
                metric="remote_pct",
                label="Remote Eligible (%)",
                my_value=my_remote_avg,
                national_avg=nat_remote_avg,
                unit="%",
                direction=_direction(my_remote_avg, nat_remote_avg),
            ).model_dump(by_alias=True),
        ]
        return ResponseModel(data=rows)
    except Exception as exc:
        log.error("institutions /me/vs-national failed", error=str(exc))
        return ResponseModel(
            data=[
                NationalBenchmarkRow(
                    metric="postings_per_month",
                    label="Monthly Job Postings",
                    my_value=None, national_avg=None, unit="postings", direction=None,
                ).model_dump(by_alias=True),
                NationalBenchmarkRow(
                    metric="salary_min",
                    label="Entry Salary (NGN)",
                    my_value=None, national_avg=None, unit=chr(8358), direction=None,
                ).model_dump(by_alias=True),
                NationalBenchmarkRow(
                    metric="remote_pct",
                    label="Remote Eligible (%)",
                    my_value=None, national_avg=None, unit="%", direction=None,
                ).model_dump(by_alias=True),
            ],
            message="National benchmark is temporarily unavailable.",
        )
