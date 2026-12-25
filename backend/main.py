# ============================================
# Sifter LevelUp - FastAPI Backend v2
# All routers registered, all middleware wired
# ============================================
import uuid
import bcrypt
import secrets
import re
from contextlib import asynccontextmanager
from datetime import datetime, date, timedelta, timezone
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks, Body, Request, Header, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import email_codes
import db_email_codes
import email_delivery
from config import settings
from database import db, require_saved
from models import (
    GameState,
    LegalAcceptanceInput,
    LevelComplete,
    ResponseModel,
    TrackType,
    UserUpdate,
)
from auth import Auth, _is_missing_table
from logger import log
from middleware.session_middleware import DeviceSessionMiddleware
import auth_rate_limit
import avatar_storage
from earlier_sign_ins import ending_update, forget_devices
from user_sanitize import sanitize_user_row
from privacy import (
    cooldown_row,
    deletion_user_fields,
    device_cooldown_active,
    normalize_device_id,
    scrub_deleted_sessions,
)
from profile_validation import DisplayNameError, validate_display_name
from legal_versions import CURRENT_PRIVACY_VERSION, CURRENT_TERMS_VERSION
from services.points import payable, points_change, points_enabled, starting_points
from services.streaks import paused_streak_answer, streak_for_badges, streaks_enabled

# App setup
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"Starting {settings.APP_NAME} v{settings.APP_VERSION}")
    yield
    log.info("Application shutdown")

app = FastAPI(title=settings.APP_NAME, version=settings.APP_VERSION, lifespan=lifespan)


def _is_supabase_service_restriction(exc: Exception) -> bool:
    """Identify the provider response that otherwise gets misreported as CORS."""
    message = str(exc).lower()
    return (
        "exceed_egress_quota" in message
        or "service for this project is restricted" in message
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Return a CORS-compatible JSON error for failed upstream services.

    Starlette's CORS middleware cannot add headers after an exception escapes
    the application stack. Without this handler, a Supabase 402 appears in a
    browser as a misleading CORS/Failed-to-fetch error.
    """
    log.error(
        "Unhandled API exception",
        error=exc,
        endpoint=request.url.path,
        method=request.method,
    )
    # Exception responses can be generated outside the normal CORS response
    # path. Mirror the same allow-list here so the browser can read the useful
    # error instead of reducing it to a generic CORS failure.
    origin = request.headers.get("origin")
    cors_headers = {}
    if origin and origin in settings.ALLOWED_ORIGINS:
        cors_headers = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    if _is_supabase_service_restriction(exc):
        return JSONResponse(
            status_code=503,
            content={
                "detail": (
                    "The connected data service is temporarily unavailable. "
                    "Please restore the Supabase project quota and try again."
                )
            },
            headers=cors_headers,
        )
    return JSONResponse(
        status_code=500,
        content={"detail": "The server could not complete this request. Please try again."},
        headers=cors_headers,
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # Lets cross-origin web builds read the 429 backoff hint.
    expose_headers=["Retry-After"],
)
app.add_middleware(DeviceSessionMiddleware)

@app.middleware("http")
async def logging_middleware(request: Request, call_next):
    start_time = datetime.now()
    try:
        response = await call_next(request)
        duration = (datetime.now() - start_time).total_seconds() * 1000
        log.info("Request completed",
                 endpoint=request.url.path, method=request.method,
                 duration=f"{duration:.2f}ms", status=response.status_code)
        return response
    except Exception as e:
        duration = (datetime.now() - start_time).total_seconds() * 1000
        log.error("Request failed", error=e, endpoint=request.url.path,
                  method=request.method, duration=f"{duration:.2f}ms")
        raise


# Health
@app.get("/health")
async def health():
    # Unauthenticated: never report proxy / rate-limit configuration here. The
    # address-limit warnings are logged only (see auth_rate_limit).
    return {"status": "ok", "version": settings.APP_VERSION, "timestamp": datetime.now().isoformat()}


def _normalise_email(value: str) -> str:
    return (value or "").strip().lower()


def _hydrate_account_type_selection(user: dict) -> dict:
    """Read the selection marker from the compatibility settings fallback."""
    if user.get("account_type_selected_at"):
        return user
    settings_value = user.get("settings")
    if isinstance(settings_value, dict) and settings_value.get("account_type_selected_at"):
        user["account_type_selected_at"] = settings_value["account_type_selected_at"]
    return user


def _is_dev_account_email(email: str) -> bool:
    return settings.DEBUG and email.startswith("levelup.dev+") and email.endswith(
        ("@student.test", "@educator.test")
    )


_CODE_FAILURE_DETAIL = {
    email_codes.MISSING: "Request a verification code first.",
    email_codes.EXPIRED: "Verification code expired. Request a new code.",
    email_codes.TOO_MANY_ATTEMPTS: "Too many attempts. Request a new code.",
    email_codes.INVALID: "Invalid verification code.",
}

_RESET_FAILURE_DETAIL = {
    email_codes.MISSING: "Request a new reset code first.",
    email_codes.EXPIRED: "Reset code expired. Request a new code.",
    email_codes.TOO_MANY_ATTEMPTS: "Too many attempts. Request a new code.",
    email_codes.INVALID: "Invalid reset code.",
}


def _validated_signup_legal_acceptance(body: dict) -> dict:
    """Require the current legal versions at the account-creation boundary.

    The UI presents the review/checkbox flow, but the API must enforce the
    same invariant because clients can call the endpoint without the UI.
    Analytics remains an explicit opt-in and is never inferred from omission.
    """
    terms_version = str(body.get("terms_version") or body.get("termsVersion") or "").strip()
    privacy_version = str(body.get("privacy_version") or body.get("privacyVersion") or "").strip()
    if not terms_version or not privacy_version:
        raise HTTPException(
            status_code=400,
            detail="Review and accept the current Terms and Privacy Policy before creating an account.",
        )
    if terms_version != CURRENT_TERMS_VERSION or privacy_version != CURRENT_PRIVACY_VERSION:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "The Terms and Privacy Policy have changed. Review the current versions before creating an account.",
                "terms_version": CURRENT_TERMS_VERSION,
                "privacy_version": CURRENT_PRIVACY_VERSION,
            },
        )
    return {
        "termsVersion": CURRENT_TERMS_VERSION,
        "privacyVersion": CURRENT_PRIVACY_VERSION,
        "acceptedAt": datetime.now().isoformat(),
        "analyticsConsent": body.get("analytics_consent", body.get("analyticsConsent", False)) is True,
    }


def _attach_legal_acceptance(service, user: dict, acceptance: dict) -> dict:
    """Persist signup acceptance without replacing unrelated settings."""
    settings_value = dict(user.get("settings") or {})
    settings_value["legalAcceptance"] = dict(acceptance)
    try:
        updated = _update_user_returning(service, user["id"], {"settings": settings_value})
        updated.pop("password_hash", None)
        return updated
    except Exception as exc:
        # Keep compatibility with older local schemas; the authenticated legal
        # gate will require the record to be written before account features
        # continue, while signup itself remains recoverable.
        log.warning("Could not persist signup legal acceptance", error=str(exc), user_id=user.get("id"))
        user["settings"] = settings_value
        return user


async def _issue_email_code(email: str, purpose: str) -> str:
    """Generate, store and send a code. Raises HTTPException if delivery fails."""
    code = f"{secrets.randbelow(1000000):06d}"

    # Stored BEFORE sending. The reverse order can deliver a code that was
    # never recorded and therefore can never be verified; a stored code that
    # was never delivered merely expires unused.
    if settings.EMAIL_CODE_STORAGE == "database" and purpose in (
        email_codes.PURPOSE_SIGNUP,
        email_codes.PURPOSE_ADMIN_MFA,
    ):
        await db_email_codes.store_code(email, code, purpose=purpose)
    else:
        await email_codes.store_code(email, code, purpose=purpose)

    if purpose == email_codes.PURPOSE_PASSWORD_RESET:
        send = email_delivery.send_password_reset_code
    elif purpose == email_codes.PURPOSE_ADMIN_MFA:
        send = email_delivery.send_admin_mfa_code
    else:
        send = email_delivery.send_verification_code
    try:
        await send(email, code)
    except email_delivery.EmailDeliveryError as exc:
        # Never answer sent:true for mail that was not accepted -- that was the
        # original defect and is indistinguishable from success in the UI.
        log.error("Email code delivery failed", email=email, purpose=purpose, error=str(exc))
        raise HTTPException(
            status_code=502,
            detail="Could not send the email. Please try again shortly.",
        )
    return code


async def _require_valid_email_code(email: str, code: str):
    submitted = str(code or "").strip()
    if settings.EMAIL_VERIFICATION_DEV_CODES and submitted == "000000":
        return

    if settings.EMAIL_CODE_STORAGE == "database":
        outcome = await db_email_codes.verify_code(
            email, submitted, purpose=email_codes.PURPOSE_SIGNUP
        )
    else:
        outcome = await email_codes.verify_code(
            email, submitted, purpose=email_codes.PURPOSE_SIGNUP
        )
    if outcome == email_codes.OK:
        # verify_code consumes the record, so the code cannot be replayed and
        # callers have nothing left to clean up.
        return

    raise HTTPException(status_code=400, detail=_CODE_FAILURE_DETAIL[outcome])


async def _issue_signup_code_quietly(email: str) -> None:
    """Send the signup code after the response has gone out.

    Done in a background task for registered and unknown addresses alike, so
    neither the latency nor a delivery failure (502) tells a caller which
    addresses have accounts.
    """
    try:
        await _issue_email_code(email, email_codes.PURPOSE_SIGNUP)
    except Exception as exc:  # noqa: BLE001 - never surfaces to the requester
        log.warning("Signup code delivery failed", error=type(exc).__name__)


async def _send_account_exists_notice(email: str) -> None:
    """Tell a registered address that someone asked to sign up with it.

    No code is sent. The owner is pointed at sign-in and password reset.
    """
    await email_delivery.send_account_exists_notice(email)


async def _send_account_exists_notice_quietly(email: str) -> None:
    try:
        await _send_account_exists_notice(email)
    except Exception as exc:  # noqa: BLE001 - never surfaces to the requester
        log.warning("Account-exists notice failed", error=type(exc).__name__)


@app.post("/api/auth/email-code/request", response_model=ResponseModel)
async def request_email_code(body: dict, request: Request, background_tasks: BackgroundTasks):
    email = _normalise_email(body.get("email", ""))
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required")

    # Limit before doing any work (and before any lookup), per email and, when
    # the real client address is known, per (email, address) and per address.
    ip = auth_rate_limit.client_ip(request)
    may_send = auth_rate_limit.request_gate("email_code", email, ip)

    data = {"sent": True, "expiresInMinutes": settings.EMAIL_CODE_TTL_MINUTES}
    if not may_send:
        # Per-email ceiling reached: send nothing, answer exactly as before, so a
        # flood cannot make a real owner's own request fail with a 429.
        return ResponseModel(data=data)
    existing = db.get_service_client().table("users").select("id,password_hash").eq("email", email).execute()
    registered = bool(existing.data and existing.data[0].get("password_hash"))

    if settings.EMAIL_VERIFICATION_DEV_CODES and not registered:
        # Development only: the code is returned in the response, so it must be
        # issued before answering. Production never takes this branch.
        code = await _issue_email_code(email, email_codes.PURPOSE_SIGNUP)
        data["devCode"] = code
        return ResponseModel(data=data)

    # Same answer, same work shape for both cases: a background task and a
    # uniform response. A registered address gets a notice with no code; signup
    # itself still refuses a duplicate, but only after a valid code, which an
    # outsider cannot obtain.
    if registered:
        # At most one notice per address per day, so the notice cannot be used to
        # flood a registered owner. The response is the same either way; the limit
        # is per worker process (see auth_rate_limit).
        if auth_rate_limit.allow_once("account_exists_notice_email", email):
            background_tasks.add_task(_send_account_exists_notice_quietly, email)
    else:
        background_tasks.add_task(_issue_signup_code_quietly, email)
    return ResponseModel(data=data)


@app.post("/api/auth/password-reset/request", response_model=ResponseModel)
async def request_password_reset_code(body: dict, request: Request):
    """Start a password reset without revealing whether an email exists."""
    email = _normalise_email(body.get("email", ""))
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required")
    ip = auth_rate_limit.client_ip(request)
    may_send = auth_rate_limit.request_gate("reset_request", email, ip)
    data = {"sent": True, "expiresInMinutes": settings.EMAIL_CODE_TTL_MINUTES}
    if not may_send:
        return ResponseModel(data=data)

    code = await _issue_email_code(email, email_codes.PURPOSE_PASSWORD_RESET)
    if settings.EMAIL_VERIFICATION_DEV_CODES:
        data["devCode"] = code
    return ResponseModel(data=data)


@app.post("/api/auth/password-reset/confirm", response_model=ResponseModel)
async def confirm_password_reset(body: dict, request: Request):
    email = _normalise_email(body.get("email", ""))
    code = str(body.get("code") or "").strip()
    password = body.get("password") or ""
    if not email or "@" not in email or not code:
        raise HTTPException(status_code=400, detail="Email and reset code are required")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=400, detail="Password must be at most 72 bytes.")

    ip = auth_rate_limit.client_ip(request)
    auth_rate_limit.enforce("reset_confirm_fail_email", email)
    auth_rate_limit.enforce("reset_confirm_fail_ip", ip or "")  # skipped when the address is unknown

    if not (settings.EMAIL_VERIFICATION_DEV_CODES and code == "000000"):
        outcome = await email_codes.verify_code(
            email, code, purpose=email_codes.PURPOSE_PASSWORD_RESET
        )
        if outcome != email_codes.OK:
            auth_rate_limit.record("reset_confirm_fail_email", email)
            auth_rate_limit.record("reset_confirm_fail_ip", ip or "")
            raise HTTPException(status_code=400, detail=_RESET_FAILURE_DETAIL[outcome])
    auth_rate_limit.clear("reset_confirm_fail_email", email)

    service = db.get_service_client()
    existing = service.table("users").select("*").eq("email", email).limit(1).execute()
    if existing.data:
        user = existing.data[0]
        password_hash = await Auth.hash_password(password)
        update = {"password_hash": password_hash}
        # Revoke every session issued before the reset. The counter column is
        # added by migration_token_version_2026-11-21.sql; until it exists the
        # device-session revocation below is the only effect.
        if not user.get("password_hash"):
            # The first password of the account: only it opens the account from now on.
            update.update(ending_update(user))
        elif "token_version" in user:
            update["token_version"] = Auth.token_version_of(user) + 1
        try:
            service.table("users").update(update).eq("id", user["id"]).execute()
        except Exception as exc:
            if "token_version" not in update or "token_version" not in str(exc):
                raise
            log.warning("token_version column unavailable; reset without token revocation")
            update.pop("token_version")
            service.table("users").update(update).eq("id", user["id"]).execute()
        try:
            service.table("active_sessions").update({
                "is_active": False, "revoked_at": datetime.now().isoformat(),
            }).eq("user_id", user["id"]).execute()
        except Exception as exc:
            log.warning("Could not revoke device sessions after password reset", error=str(exc))
    return ResponseModel(data={"updated": True})


def _admin_user(current_user: dict) -> dict:
    if current_user.get("account_type") not in ("institution_admin", "educator"):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@app.get("/api/auth/mfa", response_model=ResponseModel)
async def get_admin_mfa(current_user: dict = Depends(Auth.get_current_user)):
    _admin_user(current_user)
    try:
        rows = db.get_service_client().table("user_mfa_settings").select(
            "status,method,last_verified_at,deferred_until"
        ).eq("user_id", current_user["id"]).limit(1).execute().data or []
    except Exception as exc:
        if not _is_missing_table(exc):
            log.error("MFA status lookup failed: %s", exc)
            raise HTTPException(status_code=503, detail="Could not check admin security right now.")
        rows = []  # table not created yet (pre-migration)
    return ResponseModel(data=rows[0] if rows else {
        "status": "recommended", "method": "email_otp",
        "last_verified_at": None, "deferred_until": None,
    })


def _admin_mfa_status(user_id: str) -> Optional[str]:
    """The stored MFA status; one shared lookup (see Auth.admin_mfa_status).

    None only when there is genuinely no row, or the security migration has not
    created the table yet. A failed lookup is a 503, never "not enabled".
    """
    return Auth.admin_mfa_status(user_id)


@app.post("/api/auth/mfa/request", response_model=ResponseModel)
async def request_admin_mfa(current_user: dict = Depends(Auth.get_current_user)):
    _admin_user(current_user)
    email = (current_user.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="An email address is required for admin MFA.")
    auth_rate_limit.enforce("mfa_request_user", current_user["id"])
    auth_rate_limit.record("mfa_request_user", current_user["id"])
    already_enabled = _admin_mfa_status(current_user["id"]) == "enabled"
    code = await _issue_email_code(email, email_codes.PURPOSE_ADMIN_MFA)
    if not already_enabled:
        # First-time setup (or setup after a deferral). An account whose MFA is
        # already enabled keeps that status: asking for a code must never turn
        # enforcement off.
        try:
            db.get_service_client().table("user_mfa_settings").upsert({
                "user_id": current_user["id"], "status": "pending_setup",
                "method": "email_otp", "updated_at": datetime.now().isoformat(),
            }, on_conflict="user_id").execute()
        except Exception as exc:
            log.warning("Admin MFA state update skipped", error=str(exc), user_id=current_user["id"])
    data = {"sent": True, "expiresInMinutes": settings.EMAIL_CODE_TTL_MINUTES}
    if settings.EMAIL_VERIFICATION_DEV_CODES:
        data["devCode"] = code
    return ResponseModel(data=data)


@app.post("/api/auth/mfa/verify", response_model=ResponseModel)
async def verify_admin_mfa(body: dict, current_user: dict = Depends(Auth.get_current_user)):
    _admin_user(current_user)
    code = str(body.get("code") or "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="Admin MFA code is required.")
    auth_rate_limit.enforce("mfa_verify_fail_user", current_user["id"])
    if settings.EMAIL_VERIFICATION_DEV_CODES and code == "000000":
        outcome = email_codes.OK
    elif settings.EMAIL_CODE_STORAGE == "database":
        outcome = await db_email_codes.verify_code(
            (current_user.get("email") or "").strip().lower(), code,
            purpose=email_codes.PURPOSE_ADMIN_MFA,
        )
    else:
        outcome = await email_codes.verify_code(
            (current_user.get("email") or "").strip().lower(), code,
            purpose=email_codes.PURPOSE_ADMIN_MFA,
        )
    if outcome != email_codes.OK:
        auth_rate_limit.record("mfa_verify_fail_user", current_user["id"])
        raise HTTPException(status_code=400, detail="Invalid or expired admin MFA code.")
    auth_rate_limit.clear("mfa_verify_fail_user", current_user["id"])
    try:
        db.get_service_client().table("user_mfa_settings").upsert({
            "user_id": current_user["id"], "status": "enabled", "method": "email_otp",
            "last_verified_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        }, on_conflict="user_id").execute()
    except Exception:
        raise HTTPException(status_code=503, detail="Admin MFA storage is not ready. Apply the security migration first.")
    token = Auth.create_jwt(current_user["id"], mfa_verified=True, token_version=Auth.token_version_of(current_user))
    return ResponseModel(data={"token": token, "status": "enabled"})


@app.post("/api/auth/mfa/defer", response_model=ResponseModel)
async def defer_admin_mfa(body: Optional[dict] = Body(default=None), current_user: dict = Depends(Auth.get_current_user)):
    _admin_user(current_user)
    # A session that has not proved MFA must not be able to switch MFA off.
    if _admin_mfa_status(current_user["id"]) == "enabled" and not current_user.get("_mfa_verified"):
        raise HTTPException(status_code=428, detail="Admin MFA verification required.")
    # Deferring is a security downgrade: ask for the password again, so a stolen
    # token alone cannot do it.
    stored_hash = current_user.get("password_hash")
    if stored_hash:
        auth_rate_limit.enforce("mfa_defer_fail_user", current_user["id"])
        password = str((body or {}).get("password") or "")
        if not password or not await Auth.verify_password(password, stored_hash):
            auth_rate_limit.record("mfa_defer_fail_user", current_user["id"])
            raise HTTPException(status_code=403, detail="Enter your password to defer admin security.")
        auth_rate_limit.clear("mfa_defer_fail_user", current_user["id"])
    deferred_until = datetime.now() + timedelta(days=30)
    try:
        db.get_service_client().table("user_mfa_settings").upsert({
            "user_id": current_user["id"], "status": "deferred", "method": "email_otp",
            "deferred_until": deferred_until.isoformat(), "updated_at": datetime.now().isoformat(),
        }, on_conflict="user_id").execute()
    except Exception:
        raise HTTPException(status_code=503, detail="Admin MFA storage is not ready. Apply the security migration first.")
    return ResponseModel(data={"status": "deferred", "deferredUntil": deferred_until.isoformat()})


def _onboarding_draft_out(row: dict) -> dict:
    """Convert the server draft columns to the client-owned draft shape."""
    return {
        "userId": row.get("user_id"),
        "mode": row.get("mode"),
        "choice": row.get("choice"),
        "step": row.get("step") or 0,
        "checkpoint": row.get("checkpoint"),
        "studentProfile": row.get("student_profile") or {},
        "educatorProfile": row.get("educator_profile") or {},
        "admissionContext": row.get("admission_context") or {},
        "updatedAt": row.get("updated_at"),
    }


def _draft_object(value, field: str) -> dict:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise HTTPException(status_code=400, detail=f"{field} must be an object.")
    # Drafts are UI state, not an arbitrary persistence endpoint. Keep nested
    # JSON values but reject an accidentally huge payload before it reaches DB.
    if len(str(value)) > 200_000:
        raise HTTPException(status_code=413, detail="Onboarding draft is too large.")
    return value


@app.get("/api/users/onboarding-draft", response_model=ResponseModel)
async def get_onboarding_draft(current_user: dict = Depends(Auth.get_current_user)):
    try:
        result = (
            db.get_service_client()
            .table("onboarding_drafts")
            .select("user_id,mode,choice,step,checkpoint,student_profile,educator_profile,admission_context,updated_at")
            .eq("user_id", current_user["id"])
            .limit(1)
            .execute()
        )
        row = (result.data or [None])[0]
        return ResponseModel(data=_onboarding_draft_out(row) if row else None)
    except Exception as exc:
        log.warning("Onboarding draft read unavailable", error=str(exc), user_id=current_user.get("id"))
        raise HTTPException(status_code=503, detail="Onboarding resume is temporarily unavailable.")


@app.put("/api/users/onboarding-draft", response_model=ResponseModel)
async def save_onboarding_draft(
    body: dict,
    current_user: dict = Depends(Auth.get_current_user),
):
    mode = body.get("mode")
    if mode not in (None, "student", "educator"):
        raise HTTPException(status_code=400, detail="Onboarding draft mode is invalid.")
    try:
        step = int(body.get("step") or 0)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Onboarding draft step is invalid.")
    if step < 0 or step > 100:
        raise HTTPException(status_code=400, detail="Onboarding draft step is invalid.")
    choice = body.get("choice")
    if choice is not None and (not isinstance(choice, str) or len(choice) > 80):
        raise HTTPException(status_code=400, detail="Onboarding draft choice is invalid.")
    checkpoint = body.get("checkpoint")
    if checkpoint is not None and (not isinstance(checkpoint, str) or len(checkpoint) > 120):
        raise HTTPException(status_code=400, detail="Onboarding draft checkpoint is invalid.")

    payload = {
        "user_id": current_user["id"],
        "mode": mode,
        "choice": choice,
        "step": step,
        "checkpoint": checkpoint,
        "student_profile": _draft_object(body.get("studentProfile", body.get("student_profile")), "studentProfile"),
        "educator_profile": _draft_object(body.get("educatorProfile", body.get("educator_profile")), "educatorProfile"),
        "admission_context": _draft_object(body.get("admissionContext", body.get("admission_context")), "admissionContext"),
        "updated_at": datetime.now().isoformat(),
    }
    try:
        result = (
            db.get_service_client()
            .table("onboarding_drafts")
            .upsert(payload, on_conflict="user_id")
            .execute()
        )
        row = (result.data or [payload])[0]
        return ResponseModel(data=_onboarding_draft_out(row))
    except HTTPException:
        raise
    except Exception as exc:
        log.warning("Onboarding draft write unavailable", error=str(exc), user_id=current_user.get("id"))
        raise HTTPException(status_code=503, detail="Onboarding resume is temporarily unavailable.")


@app.delete("/api/users/onboarding-draft", response_model=ResponseModel)
async def delete_onboarding_draft(current_user: dict = Depends(Auth.get_current_user)):
    try:
        db.get_service_client().table("onboarding_drafts").delete().eq("user_id", current_user["id"]).execute()
        return ResponseModel(data={"deleted": True})
    except Exception as exc:
        log.warning("Onboarding draft delete unavailable", error=str(exc), user_id=current_user.get("id"))
        raise HTTPException(status_code=503, detail="Onboarding resume is temporarily unavailable.")


# AUTH ROUTES (unchanged from original)

@app.post("/api/auth/telegram", response_model=ResponseModel)
async def auth_telegram(body: dict, request: Request):
    init_data = body.get("initData", "")
    tg_user = Auth.verify_telegram_init_data(init_data)
    telegram_id = str(tg_user.get("id"))
    username = tg_user.get("username") or tg_user.get("first_name", f"user_{telegram_id}")
    avatar_url = tg_user.get("photo_url")
    existing = db.get_service_client().table("users").select("*").eq("telegram_id", telegram_id).execute()
    if existing.data:
        user = existing.data[0]
        db.get_service_client().table("users").update({"last_login": datetime.now().isoformat()}).eq("id", user["id"]).execute()
    else:
        user = _create_user(telegram_id=telegram_id, username=username, avatar_url=avatar_url, auth_provider="telegram")
    token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
    await _post_auth_device_register(user["id"], body, request)
    return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})


@app.post("/api/auth/base-wallet", response_model=ResponseModel)
async def auth_base_wallet(body: dict, request: Request):
    wallet_address = body.get("walletAddress", "").lower()
    signature = body.get("signature", "")
    message = body.get("message", "Sign in to Sifter LevelUp")
    if not Auth.verify_base_wallet(wallet_address, signature, message):
        raise HTTPException(status_code=401, detail="Invalid wallet signature")
    existing = db.get_service_client().table("users").select("*").eq("wallet_address", wallet_address).execute()
    if existing.data:
        user = existing.data[0]
    else:
        # Per-address cap on NEW wallet accounts (fresh keypairs are free). Skipped
        # when the address is unknown; existing wallets are never limited.
        ip = auth_rate_limit.client_ip(request)
        auth_rate_limit.enforce("wallet_create_ip", ip or "")
        user = _create_user(wallet_address=wallet_address, username=f"0x{wallet_address[2:6]}...{wallet_address[-4:]}", auth_provider="base")
        # Count only after the account exists, so a failed creation (DB error)
        # does not consume allowance. Small race between enforce and record is accepted.
        auth_rate_limit.record("wallet_create_ip", ip or "")
    token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
    await _post_auth_device_register(user["id"], body, request)
    return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})


@app.post("/api/auth/guest", response_model=ResponseModel)
async def auth_guest(request: Request):
    # Per-address cap on guest creation (skipped when the address is unknown).
    ip = auth_rate_limit.client_ip(request)
    auth_rate_limit.enforce("guest_create_ip", ip or "")
    uid = uuid.uuid4().hex[:8]
    user = _create_user(username=f"Guest_{uid}", auth_provider="guest")
    # Count only after the account exists, so a failed creation (DB error)
    # does not consume allowance. Small race between enforce and record is accepted.
    auth_rate_limit.record("guest_create_ip", ip or "")
    token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
    # Guest was the only auth route that skipped device registration: telegram,
    # base-wallet, signup and login all call this. Without it no active_sessions
    # row exists, so validate_device_header rejects ("no session row at all")
    # and EVERY authenticated request afterwards 401s with device_mismatch.
    # Guest is the web app's main entry point, so browsing was dead end-to-end.
    body: dict = {}
    try:
        parsed = await request.json()
        if isinstance(parsed, dict):
            body = parsed
    except Exception:  # noqa: BLE001 - empty or non-JSON body is fine here
        pass
    await _post_auth_device_register(user["id"], body, request)
    return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})


@app.post("/api/auth/signup", response_model=ResponseModel)
async def auth_signup(body: dict, request: Request):
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    email_code = (body.get("email_code") or body.get("emailCode") or "").strip()
    device_id = (body.get("device_id") or request.headers.get("X-Device-Id") or "").strip()
    first_name = (body.get("first_name") or "").strip()
    middle_name = (body.get("middle_name") or "").strip()
    last_name = (body.get("last_name") or "").strip()
    date_of_birth = (body.get("date_of_birth") or "").strip() or None
    username = " ".join(part for part in (first_name, middle_name, last_name) if part) or email.split("@")[0]
    # Optional, additive: old clients omit it and behave exactly as before.
    try:
        display_name = validate_display_name(body.get("display_name"))
    except DisplayNameError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    legal_acceptance = _validated_signup_legal_acceptance(body)
    await _require_valid_email_code(email, email_code)
    if device_id:
        cooldown = device_cooldown_active(
            db.get_service_client(), device_id, datetime.now().isoformat()
        )
        if cooldown:
            raise HTTPException(status_code=429, detail="This device must wait before creating another account.")
    try:
        existing = db.get_service_client().table("users").select("*").eq("email", email).execute()
        existing.data = [row for row in (existing.data or []) if row.get("is_deleted") is not True]
        if existing.data:
            existing_user = existing.data[0]
            # Built-in development presets are reusable fixtures. Reset only
            # their known dev password so repeated preset clicks can sign in;
            # never apply this behavior to real accounts or production.
            if _is_dev_account_email(email) and existing_user.get("password_hash"):
                password_hash = await Auth.hash_password(password)
                user = _update_user_returning(db.get_service_client(), existing_user["id"], {
                    "password_hash": password_hash,
                    "last_login": datetime.now().isoformat(),
                })
                user = _attach_legal_acceptance(db.get_service_client(), user, legal_acceptance)
                user.pop("password_hash", None)
                token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
                await _post_auth_device_register(user["id"], body, request)
                return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})
            # A failed post-signup step can leave the user row without credentials.
            # Complete that partial row instead of making the user retry into a 409.
            # The new password replaces every way the row could be opened before.
            if not existing_user.get("password_hash"):
                password_hash = await Auth.hash_password(password)
                user = _update_user_returning(db.get_service_client(), existing_user["id"], {
                    "username": username,
                    "first_name": first_name or None,
                    "middle_name": middle_name or None,
                    "last_name": last_name or None,
                    "date_of_birth": date_of_birth,
                    **({"display_name": display_name} if display_name else {}),
                    "password_hash": password_hash,
                    "auth_provider": "email",
                    "onboarding_completed": False,
                    "account_type": "pending",
                    "last_login": datetime.now().isoformat(),
                    **ending_update(existing_user),
                })
                forget_devices(db.get_service_client(), existing_user["id"])
                user = _attach_legal_acceptance(db.get_service_client(), user, legal_acceptance)
                user["onboarding_completed"] = False
                token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
                await _post_auth_device_register(user["id"], body, request)
                return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})
            raise HTTPException(status_code=409, detail="Email already registered. Try Log in instead.")
        password_hash = await Auth.hash_password(password)
        user = _create_user(username=username, auth_provider="email", email=email, password_hash=password_hash,
                            first_name=first_name, middle_name=middle_name, last_name=last_name,
                            date_of_birth=date_of_birth, display_name=display_name)
        user = _attach_legal_acceptance(db.get_service_client(), user, legal_acceptance)
        user["onboarding_completed"] = False
        token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
        await _post_auth_device_register(user["id"], body, request)
        return ResponseModel(data={"token": token, "user": sanitize_user_row(user)})
    except HTTPException:
        raise
    except Exception as exc:
        log.error(
            "Signup account creation failed",
            error=exc,
            email=email,
            has_first_name=bool(first_name),
            has_last_name=bool(last_name),
            has_date_of_birth=bool(date_of_birth),
        )
        # The exception text stays in the server log above; echoing it back to
        # the client leaks internals whenever DEBUG is left on.
        raise HTTPException(
            status_code=500,
            detail="We could not create your account right now. Please try again.",
        )


# bcrypt hash of a random throwaway string. Never matches a real password; it
# exists so a login for an unknown address costs the same as a real check.
_DUMMY_PASSWORD_HASH = bcrypt.hashpw(secrets.token_bytes(24), bcrypt.gensalt()).decode()


@app.post("/api/auth/login", response_model=ResponseModel)
async def auth_login(body: dict, request: Request):
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    # Online guessing: count FAILURES per account and, when the real client
    # address is known, per address. A correct password is never counted.
    ip = auth_rate_limit.client_ip(request)
    login_buckets = auth_rate_limit.login_buckets(email, ip)
    auth_rate_limit.enforce_all(login_buckets)
    result = db.get_service_client().table("users").select("*").eq("email", email).execute()
    result.data = [row for row in (result.data or []) if row.get("is_deleted") is not True]
    user = result.data[0] if result.data else None
    # Always run exactly one bcrypt comparison, against a fixed dummy hash when
    # there is no usable account, so unknown and known addresses take the same
    # time and the response cannot be used to find registered emails.
    stored_hash = (user or {}).get("password_hash") or _DUMMY_PASSWORD_HASH
    password_ok = await Auth.verify_password(password, stored_hash)
    if not user or not user.get("password_hash") or not password_ok:
        auth_rate_limit.record_all(login_buckets)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    auth_rate_limit.clear_login(email, ip)
    db.get_service_client().table("users").update({"last_login": datetime.now().isoformat()}).eq("id", user["id"]).execute()
    token = Auth.create_jwt(user["id"], token_version=Auth.token_version_of(user))
    _hydrate_account_type_selection(user)
    user = sanitize_user_row(user)
    await _post_auth_device_register(user["id"], body, request)
    return ResponseModel(data={"token": token, "user": user})


SEAT_KEEPS_WORKSPACE = (
    "This account belongs to an organisation workspace, so it cannot become a student account. "
    "Choose \"Back to my workspace\" to return to it. To use LevelUp as a student, create a separate "
    "account with another email address."
)


def _active_seat(current_user: dict) -> dict | None:
    """The caller's active organisation seat, or None. The seat is the stored
    fact; account_type only says which side of the app opens."""
    from routes.institutions_routes import _is_missing_table_error, _membership_for_user
    try:
        return _membership_for_user(current_user, strict=True)
    except Exception as exc:
        if _is_missing_table_error(exc):
            return None
        log.warning("Organisation seat could not be read", error=str(exc))
        if current_user.get("account_type") not in ("educator", "institution_admin"):
            # Setting up a student must not depend on the organisation tables.
            return None
        raise HTTPException(
            status_code=503,
            detail="We could not check your organisation right now, so nothing was changed. Please try again.",
        ) from None


@app.post("/api/users/onboarding-complete", response_model=ResponseModel)
async def complete_onboarding(body: dict, current_user: dict = Depends(Auth.get_current_user)):
    updates = {"onboarding_completed": True}
    requested_account_type = body.get("account_type")
    if requested_account_type:
        if requested_account_type == "student":
            if _active_seat(current_user):
                raise HTTPException(status_code=409, detail=SEAT_KEEPS_WORKSPACE)
            updates["account_type"] = "student"
        elif requested_account_type in ("educator", "institution_admin"):
            if current_user.get("account_type") != requested_account_type:
                # An account that was switched away gets back the type its own
                # active seat gives, never the type asked for.
                seat = _active_seat(current_user)
                if not seat:
                    raise HTTPException(status_code=403, detail="Finish educator verification before completing admin onboarding.")
                from routes.institutions_routes import _normal_account_type
                requested_account_type = _normal_account_type(None, seat.get("role"))
            updates["account_type"] = requested_account_type
        else:
            raise HTTPException(status_code=400, detail="Choose a valid account type.")
        updates["account_type_selected_at"] = datetime.now().isoformat()
    elif current_user.get("account_type") == "pending":
        # Do not silently turn an unselected legacy account into a student.
        # It must return to the account-type gate on the next route decision.
        pass
    if body.get("active_track"):
        updates["active_track"] = body["active_track"]
        updates["current_track_id"] = body["active_track"]
    if body.get("active_field_id"):
        updates["active_field_id"] = body["active_field_id"]
    svc = db.get_service_client()
    try:
        user = _update_user_returning(svc, current_user["id"], updates)
    except Exception as exc:
        # Older live projects may have the settings column but not the newer
        # selection marker yet. Persist the same fact in settings so the
        # account does not return to the gate after the user chooses a type.
        if "account_type_selected_at" not in str(exc):
            raise
        compatibility_settings = dict(current_user.get("settings") or {})
        compatibility_settings["account_type_selected_at"] = updates["account_type_selected_at"]
        fallback_updates = dict(updates)
        fallback_updates.pop("account_type_selected_at", None)
        fallback_updates["settings"] = compatibility_settings
        user = _update_user_returning(svc, current_user["id"], fallback_updates)
    if updates.get("account_type_selected_at"):
        user["account_type_selected_at"] = updates["account_type_selected_at"]
    if updates.get("account_type") in ("educator", "institution_admin"):
        # /api/institutions/verify, which changes the type, already did this; it
        # is a second attempt in case the row could not be read then.
        from routes.student_pipeline_routes import clear_professional_stack
        from services.professional_stack import NotRemovedError
        try:
            clear_professional_stack(current_user["id"])
        except NotRemovedError as exc:
            log.error("Professional stack not cleared for an educator account", error=str(exc))
            raise HTTPException(
                status_code=503,
                detail="Your workspace is ready, but we could not remove your saved work stack. Please try again.",
            ) from None
    return ResponseModel(data=sanitize_user_row(user))



async def _post_auth_device_register(user_id: str, body: dict, request: Request):
    """Register/refresh device session after any successful auth."""
    from middleware.device_sessions import register_device_for_user
    device_id   = body.get("device_id") or request.headers.get("X-Device-Id", "")
    device_name = body.get("device_name") or request.headers.get("X-Device-Name", "Unknown")
    platform    = body.get("platform")   or request.headers.get("X-Platform", "unknown")
    app_version = body.get("app_version") or request.headers.get("X-App-Version", "unknown")
    push_token  = body.get("push_token")
    if device_id:
        await register_device_for_user(user_id, device_id, device_name, platform, app_version, push_token)


def _create_user(telegram_id=None, wallet_address=None, username="Student",
                 avatar_url=None, auth_provider="guest", email=None, password_hash=None,
                 first_name=None, middle_name=None, last_name=None, date_of_birth=None,
                 display_name=None) -> dict:
    onboarding_completed = auth_provider == "guest"
    account_type = "student" if auth_provider == "guest" else "pending"
    payload = {
        "id": str(uuid.uuid4()), "telegram_id": telegram_id,
        "wallet_address": wallet_address, "email": email, "password_hash": password_hash,
        "username": username, "avatar_url": avatar_url, "auth_provider": auth_provider,
        "first_name": first_name, "middle_name": middle_name, "last_name": last_name,
        "date_of_birth": date_of_birth,
        "onboarding_completed": onboarding_completed,
        "is_deleted": False,
        "account_type": account_type,
        "points": starting_points(), "streak": 1,
        "last_played": date.today().isoformat(), "current_level": 1,
        "completed_levels": [], "perfect_levels": [], "python_chapters_completed": [],
        "active_track": "crypto", "boosters": {"hammer": 3, "lightning": 2, "shuffle": 5},
        "achievements": [], "settings": {"notifications": True, "sound": True, "haptics": True},
        "created_at": datetime.now().isoformat(), "last_login": datetime.now().isoformat(),
    }
    if display_name:
        # Only written when provided. A pre-migration schema drops it via the
        # missing-column retry below.
        payload["display_name"] = display_name
    # Keep signup usable against older local schemas while migrations are
    # being applied. PostgREST names the missing column in PGRST204 errors;
    # remove only that optional field and retry. Required auth fields still
    # fail normally and are not silently fabricated.
    pending = dict(payload)
    for _ in range(8):
        try:
            result = db.get_service_client().table("users").insert(pending).execute()
            return result.data[0]
        except Exception as exc:
            match = re.search(r"'([^']+)' column", str(exc))
            missing = match.group(1) if match else None
            if not missing or missing not in pending or missing in {"id", "email", "password_hash", "username"}:
                raise
            pending.pop(missing, None)
    raise RuntimeError("Could not create user with the available schema")


def _soft_delete_user_compat(service, user_id: str, updates: dict) -> None:
    """Apply deletion fields across pre- and post-lifecycle schemas.

    The lifecycle migration is additive, but deletion must not become
    impossible while an older local/deployed schema is being upgraded. When
    PostgREST identifies a missing optional column, remove only that field and
    retry. Email anonymisation and password clearing remain required fields.
    """
    pending = dict(updates)
    required = {"email", "password_hash"}
    for _ in range(len(pending) + 1):
        try:
            service.table("users").update(pending).eq("id", user_id).execute()
            return
        except Exception as exc:
            match = re.search(r"(?:'([^']+)' column|column '([^']+)')", str(exc))
            missing = next((value for value in (match.groups() if match else ()) if value), None)
            if not missing or missing not in pending or missing in required:
                raise
            pending.pop(missing, None)
    raise RuntimeError("Could not apply compatible account deletion update")


def _update_user_returning(service, user_id: str, updates: dict) -> dict:
    """Update a user and read it back using the deployed PostgREST API.

    The installed Supabase client exposes ``execute`` on an update filter but
    does not expose ``select`` after that filter. Read-after-write keeps the
    response stable across local and deployed client versions.
    """
    require_saved(service.table("users").update(dict(updates)).eq("id", user_id).execute())
    result = service.table("users").select("*").eq("id", user_id).limit(1).execute()
    return (result.data or [{}])[0]


# USER ROUTES

@app.get("/api/users/me", response_model=ResponseModel)
async def get_me(current_user: dict = Depends(Auth.get_current_user)):
    # Session restoration must not depend on the legacy game leaderboard RPC.
    # That function is absent or slow on some deployed databases, while rank
    # is unrelated to the identity/profile data needed to open the workspace.
    # Guild/leaderboard routes can resolve rank when those screens are opened.
    current_user["rank"] = None
    current_user.pop("password_hash", None)
    current_user.pop("token_version", None)
    # Legacy accounts may have completed the old flow without a persona.
    # Keep them pending so the client routes them to user-type selection.
    current_user.setdefault("account_type", "pending")
    _hydrate_account_type_selection(current_user)
    current_user["avatar_display_url"] = avatar_storage.avatar_display_url(
        current_user.get("avatar_url"), current_user["id"])
    return ResponseModel(data=current_user)


# Columns that gate authorisation or are otherwise server-managed.
# Never writable through the self-service profile update, regardless of
# what the UserUpdate model accepts (defense in depth against model drift).
_PRIVILEGED_USER_COLUMNS = frozenset({
    "id", "account_type", "is_internal_staff", "password_hash",
})
# Keys inside ``settings`` that only the server records: consent, the stage a school
# recorded and when the account type was chosen. The profile update keeps them as stored.
_SERVER_SETTINGS_KEYS = ("legalAcceptance", "provisionedUserType", "account_type_selected_at")


def _with_server_settings(sent: Optional[dict], stored: Optional[dict]) -> dict:
    kept = {k: v for k, v in (sent or {}).items() if k not in _SERVER_SETTINGS_KEYS}
    return {**kept, **{k: v for k, v in (stored or {}).items() if k in _SERVER_SETTINGS_KEYS}}


@app.put("/api/users/me", response_model=ResponseModel)
async def update_me(updates: UserUpdate, current_user: dict = Depends(Auth.get_current_user)):
    payload = {
        k: v for k, v in updates.model_dump(exclude_unset=True).items()
        if k not in _PRIVILEGED_USER_COLUMNS
    }
    if not payload:
        current_user.pop("password_hash", None)
        return ResponseModel(data=current_user)
    if "avatar_url" in payload:
        try:
            payload["avatar_url"] = avatar_storage.validate_avatar_url(
                payload["avatar_url"], current_user["id"])
        except avatar_storage.AvatarError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    if "display_name" in payload:
        try:
            payload["display_name"] = validate_display_name(payload["display_name"])
        except DisplayNameError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    if "settings" in payload:
        payload["settings"] = _with_server_settings(payload["settings"], current_user.get("settings"))
    try:
        user = _update_user_returning(db.get_service_client(), current_user["id"], payload)
    except HTTPException:
        raise
    except Exception as exc:
        if "display_name" in payload and "display_name" in str(exc):
            # Column not migrated yet: do not crash; tell the client it is unavailable.
            raise HTTPException(status_code=409, detail="Name to show is not available yet.")
        raise
    user.update(payload)
    user = sanitize_user_row(user)
    if "avatar_url" in payload:
        old_key = avatar_storage.uploaded_key(current_user.get("avatar_url"))
        if old_key and old_key != avatar_storage.uploaded_key(payload["avatar_url"]):
            _purge_avatar_objects([old_key])
        user["avatar_display_url"] = avatar_storage.avatar_display_url(
            user.get("avatar_url"), current_user["id"])
    return ResponseModel(data=user)


def _purge_avatar_objects(keys: list) -> None:
    """Best-effort removal; a storage outage never fails the request."""
    try:
        avatar_storage.get_storage().delete(list(keys))
    except Exception as exc:
        log.warning("Avatar object removal failed", error=str(exc))


@app.post("/api/users/me/avatar", response_model=ResponseModel)
async def upload_avatar(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Replace the profile photo. Only the owner can ever see it."""
    user_id = current_user["id"]
    wait = avatar_storage.upload_limiter.check(user_id)
    if wait:
        raise HTTPException(
            status_code=429,
            detail="You have changed your photo too many times. Try again later.",
            headers={"Retry-After": str(wait)},
        )
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > avatar_storage.MAX_UPLOAD_BYTES + 64 * 1024:
        raise HTTPException(status_code=413, detail="That photo is larger than 2 MB. Choose a smaller one.")
    raw = await file.read(avatar_storage.MAX_UPLOAD_BYTES + 1)
    try:
        webp = avatar_storage.process_avatar_image(raw)
    except avatar_storage.AvatarError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    key = avatar_storage.new_object_key(user_id)
    storage = avatar_storage.get_storage()
    try:
        storage.upload(key, webp, "image/webp")
    except Exception as exc:
        log.error("Avatar upload to storage failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Photo upload is temporarily unavailable. Try again later.")
    value = f"{avatar_storage.UPLOAD_PREFIX}{key}"
    try:
        db.get_service_client().table("users").update({"avatar_url": value}).eq("id", user_id).execute()
    except Exception as exc:
        log.error("Avatar reference save failed", error=str(exc))
        _purge_avatar_objects([key])
        raise HTTPException(status_code=500, detail="Could not save your photo. Try again.")
    avatar_storage.upload_limiter.record(user_id)
    old_key = avatar_storage.uploaded_key(current_user.get("avatar_url"))
    if old_key and old_key != key:
        _purge_avatar_objects([old_key])
    return ResponseModel(data={
        "avatar_url": value,
        "avatar_display_url": avatar_storage.avatar_display_url(value, user_id),
    })


@app.delete("/api/users/me/avatar", response_model=ResponseModel)
async def remove_avatar(current_user: dict = Depends(Auth.get_current_user)):
    """Remove the uploaded photo and fall back to the initial."""
    user_id = current_user["id"]
    try:
        keys = avatar_storage.get_storage().list_keys(user_id)
    except Exception:
        keys = []
    current_key = avatar_storage.uploaded_key(current_user.get("avatar_url"))
    if current_key and current_key not in keys:
        keys.append(current_key)
    if avatar_storage.is_uploaded(current_user.get("avatar_url")):
        try:
            db.get_service_client().table("users").update({"avatar_url": None}).eq("id", user_id).execute()
        except Exception as exc:
            log.error("Avatar reference clear failed", error=str(exc))
            raise HTTPException(status_code=500, detail="Could not remove your photo. Try again.")
    _purge_avatar_objects(keys)
    return ResponseModel(data={"avatar_url": None, "avatar_display_url": None})


@app.post("/api/users/legal-acceptance", response_model=ResponseModel)
async def record_legal_acceptance(
    acceptance: LegalAcceptanceInput,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Record current terms/privacy acceptance without replacing user settings."""
    if (
        acceptance.terms_version != CURRENT_TERMS_VERSION
        or acceptance.privacy_version != CURRENT_PRIVACY_VERSION
    ):
        raise HTTPException(
            status_code=409,
            detail={
                "message": "This legal document version is no longer current.",
                "terms_version": CURRENT_TERMS_VERSION,
                "privacy_version": CURRENT_PRIVACY_VERSION,
            },
        )
    recorded_at = datetime.now().isoformat()
    next_settings = dict(current_user.get("settings") or {})
    next_settings["legalAcceptance"] = {
        "termsVersion": acceptance.terms_version,
        "privacyVersion": acceptance.privacy_version,
        "acceptedAt": recorded_at,
        "analyticsConsent": acceptance.analytics_consent,
        "recordedAt": recorded_at,
    }
    user = _update_user_returning(
        db.get_service_client(), current_user["id"], {"settings": next_settings}
    )
    user.pop("password_hash", None)
    return ResponseModel(data={"accepted": True, "user": sanitize_user_row(user)})


@app.delete("/api/users/me", response_model=ResponseModel)
async def delete_me(
    request: Request,
    current_user: dict = Depends(Auth.get_current_user),
    x_device_id: Optional[str] = Header(None, alias="X-Device-Id"),
):
    """Soft-delete the account, revoke its sessions and start the device cooldown."""
    device_id = normalize_device_id(x_device_id)
    deleted_at = datetime.now().isoformat()
    available_at = (datetime.now() + timedelta(hours=24)).isoformat()
    service = db.get_service_client()
    # Resetting settings and setting is_deleted withdraws analytics consent; the users-row trigger
    # trg_clear_learning_interest_snapshot_on_consent_change then clears the learner's snapshot.
    deletion_updates = deletion_user_fields(current_user["id"], device_id, deleted_at, available_at)
    # Purge the stored photo immediately (it is personal data); best effort so
    # a storage outage never leaves the account active.
    try:
        _purge_avatar_objects(avatar_storage.get_storage().list_keys(current_user["id"]))
    except Exception as exc:
        log.warning("Avatar purge skipped during deletion", error=str(exc))
    try:
        _soft_delete_user_compat(service, current_user["id"], deletion_updates)
    except Exception as exc:
        # The exception text stays in the log; echoing it back to the client
        # leaks internals whenever DEBUG is left on.
        log.error("Account deletion update failed", error=str(exc))
        raise HTTPException(
            status_code=500, detail="Account deletion is temporarily unavailable."
        ) from exc
    # The cooldown row is written only after the account is really soft-deleted, so a failed
    # deletion (500) leaves no cooldown behind, and a retry does not add a second row.
    try:
        existing = (
            service.table("account_deletion_cooldowns").select("user_id")
            .eq("user_id", current_user["id"]).limit(1).execute().data
        )
        if not existing:
            # Only a hashed device id is kept (and no email, in any form) after deletion.
            service.table("account_deletion_cooldowns").insert(
                cooldown_row(current_user["id"], device_id, deleted_at, available_at)
            ).execute()
    except Exception as exc:
        # Lifecycle migrations are additive. Account deletion must still work
        # against an older local schema; the cooldown is an extra safeguard.
        log.warning("Account deletion cooldown table unavailable", error=type(exc).__name__)
    try:
        service.table("active_sessions").update({
            "is_active": False,
            "revoked_at": deleted_at,
        }).eq("user_id", current_user["id"]).execute()
    except Exception as exc:
        log.warning("Active session revocation skipped during deletion", error=str(exc))
    # Scrub device names/ids and push tokens, and drop the push token row.
    scrub_deleted_sessions(service, current_user["id"])
    # My World collections are purged immediately (best effort, never fails deletion).
    from routes.collections_routes import purge_user_collections
    purge_user_collections(current_user["id"])
    # So is a professional's self-described stack (free text; best effort). The hard
    # delete later removes the whole starting-point row.
    from routes.student_pipeline_routes import purge_professional_stack
    purge_professional_stack(current_user["id"])
    # And saved career plans, which can hold work details; ordinary notes keep their rule.
    from career_plans import purge_user_plans
    purge_user_plans(current_user["id"])
    # A deleted sole admin must not keep an active institution seat.
    try:
        from routes.institutions_routes import revoke_user_seats
        revoke_user_seats(current_user["id"])
    except Exception as exc:  # noqa: BLE001
        log.warning("Institution seat revocation skipped during deletion", error=type(exc).__name__)
    return ResponseModel(data={"deleted": True, "available_at": available_at})


@app.post("/api/users/streak", response_model=ResponseModel)
async def check_streak(current_user: dict = Depends(Auth.get_current_user)):
    if not streaks_enabled():
        return ResponseModel(data=paused_streak_answer(current_user))
    today = date.today().isoformat()
    last = current_user.get("last_played") or today
    diff = (date.today() - date.fromisoformat(last)).days
    new_streak = current_user.get("streak", 1)
    if diff <= 0:
        # The app asks every time it opens; today is counted, and its bonus paid, once.
        return ResponseModel(data={"streak": new_streak, "bonus_earned": 0})
    if diff == 1:
        new_streak += 1
    elif diff > 1:
        new_streak = 1
    bonus = 0
    if new_streak <= len(settings.STREAK_BONUS):
        bonus = payable(settings.STREAK_BONUS[new_streak - 1])
    require_saved(db.get_service_client().table("users").update({
        "streak": new_streak, "last_played": today,
        **points_change(current_user["points"], bonus),
    }).eq("id", current_user["id"]).execute())
    return ResponseModel(data={"streak": new_streak, "bonus_earned": bonus})


# GAME / PROGRESS (unchanged from original)

@app.post("/api/game/complete-level", response_model=ResponseModel)
async def complete_level(level_data: LevelComplete, background_tasks: BackgroundTasks, current_user: dict = Depends(Auth.get_current_user)):
    user_id = current_user["id"]
    level_id = level_data.level_id
    completed = current_user.get("completed_levels", [])
    perfect = current_user.get("perfect_levels", [])
    is_new = str(level_id) not in completed
    award = f"{'Completed' if is_new else 'Replayed'} level {level_id}"
    xp = settings.LEVEL_COMPLETE_XP if is_new else settings.LEVEL_REPLAY_XP
    if not is_new and db.get_service_client().table("transactions").select("id").eq("user_id", user_id).eq(
        "description", award
    ).gte("created_at", datetime.now(timezone.utc).date().isoformat()).limit(1).execute().data:
        xp = 0  # A replay is paid once per level per day, as in the offline queue.
    if level_data.is_perfect and str(level_id) not in perfect:
        xp += settings.PERFECT_LEVEL_BONUS
    xp = payable(xp)
    if is_new:
        completed.append(str(level_id))
    if level_data.is_perfect and str(level_id) not in perfect:
        perfect.append(str(level_id))
    python_chapters = current_user.get("python_chapters_completed", [])
    if level_data.track == TrackType.PYTHON:
        chapter = _get_python_chapter(level_id)
        if chapter and str(chapter) not in python_chapters:
            if _chapter_fully_complete(chapter, completed):
                python_chapters.append(str(chapter))
    new_points = current_user["points"] + xp
    next_level = max(current_user["current_level"], level_id + 1)
    # One row per person and level, so playing a level again replaces its score.
    # It is saved before the points: a retry after a failure then pays the level in full, once.
    require_saved(db.get_service_client().table("level_scores").upsert({
        "user_id": user_id, "level": level_id, "score": level_data.score,
        "stars": 3 if level_data.is_perfect else (2 if level_data.score > 150 else 1),
    }, on_conflict="user_id,level").execute())
    require_saved(db.get_service_client().table("users").update({
        **points_change(current_user["points"], xp), "completed_levels": completed, "perfect_levels": perfect,
        "current_level": next_level, "python_chapters_completed": python_chapters,
        "active_track": level_data.track,
    }).eq("id", user_id).execute())
    if xp:
        db.get_service_client().table("transactions").insert({
            "user_id": user_id, "type": "earn", "amount": xp, "balance_after": new_points, "description": award,
        }).execute()
    if not points_enabled():
        background_tasks.add_task(settle_unpaid_level, user_id, level_id, level_data.is_perfect)
    background_tasks.add_task(_check_achievements, user_id, completed, streak_for_badges(current_user))
    return ResponseModel(data={"xp_earned": xp, "new_points": new_points, "next_level": next_level, "python_chapters_completed": python_chapters, "quant_unlocked": len(python_chapters) >= settings.QUANT_DEV_PYTHON_GATE_CHAPTERS})


@app.get("/api/game/state", response_model=ResponseModel)
async def get_game_state(current_user: dict = Depends(Auth.get_current_user)):
    result = db.get_service_client().table("game_states").select("state").eq("user_id", current_user["id"]).execute()
    return ResponseModel(data=result.data[0]["state"] if result.data else {})


@app.post("/api/game/state", response_model=ResponseModel)
async def save_game_state(game_state: GameState, current_user: dict = Depends(Auth.get_current_user)):
    # One row per person (a database rule), so a single write covers first and later saves.
    require_saved(db.get_service_client().table("game_states").upsert({
        "user_id": current_user["id"], "state": game_state.state, "updated_at": datetime.now().isoformat(),
    }, on_conflict="user_id").execute())
    return ResponseModel(success=True)


@app.get("/api/game/quant-gate", response_model=ResponseModel)
async def quant_gate_status(current_user: dict = Depends(Auth.get_current_user)):
    completed_chapters = current_user.get("python_chapters_completed", [])
    dev_unlocked = len(completed_chapters) >= settings.QUANT_DEV_PYTHON_GATE_CHAPTERS
    return ResponseModel(data={"quant_trader_unlocked": True, "quant_researcher_unlocked": True, "quant_developer_unlocked": dev_unlocked, "python_chapters_completed": len(completed_chapters), "python_chapters_required_for_dev": settings.QUANT_DEV_PYTHON_GATE_CHAPTERS, "chapters_done": completed_chapters})




# HELPERS
def _get_python_chapter(level_id: int) -> Optional[int]:
    if 2001 <= level_id <= 2080:
        return ((level_id - 2001) // 10) + 1
    return None

def _chapter_fully_complete(chapter: int, completed: list) -> bool:
    start = 2001 + (chapter - 1) * 10
    return all(str(lid) in completed for lid in range(start, start + 10))

async def _check_achievements(user_id: str, completed: list, streak: int):
    count = len(completed)
    milestones = {1: "first_level", 15: "island_1", 30: "island_2", 45: "island_3", 60: "island_4"}
    user = db.get_service_client().table("users").select("achievements").eq("id", user_id).single().execute()
    if not user.data:
        return
    current = set(user.data.get("achievements", []))
    new_ach = []
    for threshold, aid in milestones.items():
        if count >= threshold and aid not in current:
            new_ach.append(aid)
    streak_milestones = {7: "streak_7", 30: "streak_30", 100: "streak_100"}
    for s, aid in streak_milestones.items():
        if streak >= s and aid not in current:
            new_ach.append(aid)
    if new_ach:
        db.get_service_client().table("users").update({"achievements": list(current | set(new_ach))}).eq("id", user_id).execute()


# INCLUDE ALL ROUTERS

from routes.portfolio_routes import portfolio_router
app.include_router(portfolio_router)

from routes.missing_routes import (
    position_router, flags_router, reviews_router,
    analytics_extra_router, social_blast_router,
    notifications_router, community_router, social_router,
)
app.include_router(position_router)
app.include_router(flags_router)
app.include_router(reviews_router)
app.include_router(analytics_extra_router)
app.include_router(social_blast_router)
app.include_router(notifications_router)
app.include_router(community_router)
app.include_router(social_router)

from routes.community_routes import community_v2_router, ai_router, scenarios_router
app.include_router(community_v2_router)
app.include_router(ai_router)
app.include_router(scenarios_router)

from services.offline_sync import router as offline_router, settle_unpaid_level
app.include_router(offline_router)

from middleware.device_sessions import router as device_router
app.include_router(device_router)

from routes.starknet_routes import router as starknet_router
app.include_router(starknet_router)

from routes.guild_routes import guild_router
app.include_router(guild_router)

from routes.boss_routes import boss_router
app.include_router(boss_router)

from services.airtable_sync import router as airtable_router
app.include_router(airtable_router)

from routes.phase5_routes import router as phase5_router
app.include_router(phase5_router)

from routes.feed_routes import router as feed_router
app.include_router(feed_router)

from routes.social_rewards_routes import router as social_rewards_router
app.include_router(social_rewards_router)


from routes.interview_routes import router as interview_router
app.include_router(interview_router)

from routes.content_routes import router as content_router
app.include_router(content_router)

from routes.game_extra_routes import game_extra_router, users_extra_router
app.include_router(game_extra_router)
app.include_router(users_extra_router)

from routes.career_routes import router as career_router
app.include_router(career_router)

from routes.collections_routes import router as collections_router
app.include_router(collections_router)

from routes.plans_routes import router as plans_router
app.include_router(plans_router)

from routes.institutions_routes import router as institutions_router
from routes.organisation_registration_routes import registration_gate, router as organisation_registration_router
app.include_router(institutions_router, dependencies=[Depends(registration_gate)])
app.include_router(organisation_registration_router)

from routes.organisation_review_routes import router as organisation_review_router
app.include_router(organisation_review_router)

from routes.provisioning_routes import router as provisioning_router
app.include_router(provisioning_router)

from routes.admission_routes import router as admission_router
app.include_router(admission_router)

from routes.student_pipeline_routes import router as student_pipeline_router
app.include_router(student_pipeline_router)

from routes.student_subject_grades_routes import router as student_subject_grades_router
app.include_router(student_subject_grades_router)

from routes.student_score_indication_routes import router as student_score_indication_router
app.include_router(student_score_indication_router)

from routes.entrepreneurship_routes import router as entrepreneurship_router
app.include_router(entrepreneurship_router)

from routes.feedback_routes import router as feedback_router
app.include_router(feedback_router)

from routes.learning_analytics_routes import router as learning_analytics_router
app.include_router(learning_analytics_router)

from routes.class_subjects_routes import router as class_subjects_router
app.include_router(class_subjects_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=settings.DEBUG)
