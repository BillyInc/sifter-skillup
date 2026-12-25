# ============================================
# Sifter LevelUp — Authentication
# Handles: Telegram WebApp, Base wallet, email, guest
# ============================================
import hashlib
import asyncio
import hmac
import json
import os
import re
import urllib.parse
import weakref
from datetime import datetime, timedelta, timezone
from typing import Optional

import anyio
import anyio.to_thread
import bcrypt
import jwt
from jwt import PyJWTError
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from config import settings
from database import db
from logger import log

security = HTTPBearer(auto_error=False)

# BotFather issues "<bot id>:<secret>".
_TELEGRAM_BOT_TOKEN = re.compile(r"\d+:[A-Za-z0-9_-]{20,}")
# First words of every wallet sign-in message the apps have used.
_WALLET_MESSAGE_START = "Sign in to Sifter "


_MISSING_TABLE_CODES = {"PGRST205", "42P01"}


def _error_code(exc: Exception) -> str:
    """The structured Postgres/PostgREST code, or "" when the error has none."""
    code = getattr(exc, "code", None)
    if not code and exc.args and isinstance(exc.args[0], dict):
        code = exc.args[0].get("code")
    return str(code or "").upper()


def _is_missing_table(exc: Exception) -> bool:
    """True only for a structured "table absent" code (pre-migration).

    Message text is never matched: a missing COLUMN (42703/PGRST204) or a dropped
    connection must not read as "MFA not configured", which would skip the check.
    """
    return _error_code(exc) in _MISSING_TABLE_CODES


_bcrypt_limiters: "weakref.WeakKeyDictionary" = weakref.WeakKeyDictionary()


def _bcrypt_limiter() -> "anyio.CapacityLimiter":
    """One limiter per running event loop, so bcrypt cannot occupy every worker thread."""
    loop = asyncio.get_running_loop()
    limiter = _bcrypt_limiters.get(loop)
    if limiter is None:
        limiter = anyio.CapacityLimiter(Auth.bcrypt_capacity())
        _bcrypt_limiters[loop] = limiter
    return limiter


async def _in_bcrypt_thread(fn, *args):
    return await anyio.to_thread.run_sync(fn, *args, limiter=_bcrypt_limiter())


class Auth:

    @staticmethod
    def bcrypt_capacity() -> int:
        return max(2, os.cpu_count() or 2)

    # ── Passwords (bcrypt runs in a worker thread, never on the event loop) ──
    @staticmethod
    async def hash_password(password: str) -> str:
        raw = password.encode("utf-8")
        if len(raw) > 72:
            raise HTTPException(status_code=400, detail="Password must be at most 72 bytes.")
        return (await _in_bcrypt_thread(bcrypt.hashpw, raw, bcrypt.gensalt())).decode("utf-8")

    @staticmethod
    async def verify_password(password: str, hashed: str) -> bool:
        raw = password.encode("utf-8")
        if len(raw) > 72:
            # bcrypt cannot hash this, so it cannot be the stored password; burn the
            # same time as a normal check and answer False (a counted failure).
            await _in_bcrypt_thread(bcrypt.checkpw, b"x", hashed.encode("utf-8"))
            return False
        return bool(await _in_bcrypt_thread(bcrypt.checkpw, raw, hashed.encode("utf-8")))

    # ── Telegram ────────────────────────────────────────────────
    @staticmethod
    def verify_telegram_init_data(init_data: str) -> dict:
        """Verify Telegram WebApp initData HMAC signature.

        Available only where the bot token is configured.
        """
        bot_token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
        if not _TELEGRAM_BOT_TOKEN.fullmatch(bot_token):
            log.warning("Telegram sign-in requested but TELEGRAM_BOT_TOKEN is not configured")
            raise HTTPException(status_code=503, detail="Telegram sign-in is not available.")
        parsed = urllib.parse.parse_qs(init_data, keep_blank_values=True)
        received_hash = parsed.pop("hash", [None])[0]
        if not received_hash:
            raise HTTPException(status_code=400, detail="Missing hash in initData")

        data_check = "\n".join(
            f"{k}={v[0]}" for k, v in sorted(parsed.items())
        )
        secret_key = hmac.new(
            b"WebAppData",
            bot_token.encode(),
            hashlib.sha256
        ).digest()
        expected = hmac.new(secret_key, data_check.encode(), hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected, received_hash):
            raise HTTPException(status_code=401, detail="Invalid Telegram signature")

        user_raw = parsed.get("user", [None])[0]
        if not user_raw:
            raise HTTPException(status_code=400, detail="No user in initData")
        return json.loads(user_raw)

    # ── Base wallet ─────────────────────────────────────────────
    @staticmethod
    def verify_base_wallet(wallet_address: str, signature: str, message: str) -> bool:
        """
        Verify EIP-191 signed message from Base wallet.
        Returns True if the wallet signed this app's sign-in message.
        """
        if not isinstance(message, str) or not message.startswith(_WALLET_MESSAGE_START):
            return False
        try:
            from eth_account import Account
            from eth_account.messages import encode_defunct
            msg = encode_defunct(text=message)
            recovered = Account.recover_message(msg, signature=signature)
            return recovered.lower() == wallet_address.lower()
        except Exception:
            return False

    # ── JWT ─────────────────────────────────────────────────────
    @staticmethod
    def create_jwt(user_id: str, mfa_verified: bool = False, token_version: int = 0) -> str:
        """Issue a session token.

        ``token_version`` is the user's current revocation counter (the ``tv``
        claim). A password reset bumps the counter, which invalidates every
        token issued before it. Tokens without the claim count as version 0,
        so sessions issued before this existed keep working until a reset.
        """
        expire = datetime.now(timezone.utc) + timedelta(hours=settings.JWT_EXPIRE_HOURS)
        return jwt.encode(
            {
                "sub": user_id,
                "exp": expire,
                "mfa_verified": bool(mfa_verified),
                "tv": int(token_version or 0),
            },
            settings.JWT_SECRET,
            algorithm=settings.JWT_ALGORITHM,
        )

    @staticmethod
    def token_version_of(user: dict | None) -> int:
        """The user's revocation counter; 0 when the column is not migrated.

        Only a real integer on a real row counts. Anything else (a missing
        column, NULL, a non-dict row) reads as 0, so a database that has not been
        migrated yet behaves exactly as before.
        """
        if not isinstance(user, dict):
            return 0
        value = user.get("token_version")
        if isinstance(value, bool) or not isinstance(value, int):
            return 0
        return value

    @staticmethod
    def token_matches_user(payload: dict | None, user: dict | None) -> bool:
        """True only if a decoded token still belongs to this user's live session.

        The one rule every code path that turns a JWT into a user must apply:
        the subject is the user, the account is not deleted, and the ``tv``
        claim equals the user's current revocation counter (a password reset
        bumps it). A row without the counter column reads as 0, so tokens
        issued before the migration keep working until the first reset.
        """
        if not isinstance(payload, dict) or not isinstance(user, dict):
            return False
        if not payload.get("sub") or str(payload.get("sub")) != str(user.get("id")):
            return False
        if user.get("is_deleted") is True:
            return False
        try:
            token_tv = int(payload.get("tv") or 0)
        except (TypeError, ValueError):
            return False
        return token_tv == Auth.token_version_of(user)

    @staticmethod
    def decode_jwt(token: str) -> dict:
        return jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "sub"]},
        )

    @staticmethod
    async def get_current_user(
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    ) -> dict:
        if not credentials:
            raise HTTPException(status_code=401, detail="Not authenticated")
        try:
            payload = Auth.decode_jwt(credentials.credentials)
            user_id = payload.get("sub")
            if not user_id:
                raise HTTPException(status_code=401, detail="Invalid token")
            # Older development databases may not have the lifecycle column
            # yet. Read the user first and apply the optional soft-delete flag
            # in Python; the lifecycle migration still enforces it once run.
            result = db.get_service_client().table("users").select("*").eq("id", user_id).single().execute()
            if not result.data:
                raise HTTPException(status_code=401, detail="User not found")
            user = result.data
            if user.get("is_deleted") is True:
                raise HTTPException(status_code=401, detail="User not found")
            # Legacy rows can be onboarding-complete without ever selecting a
            # persona. Keep that state pending so the client can send only
            # those accounts back through the account-type gate.
            user.setdefault("account_type", "pending")
            # A password reset bumps users.token_version; older tokens stop
            # working. Without the column both sides read as 0 (unchanged).
            if not Auth.token_matches_user(payload, user):
                raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
            user["_mfa_verified"] = bool(payload.get("mfa_verified"))
            return user
        except PyJWTError:
            raise HTTPException(status_code=401, detail="Invalid token")

    @staticmethod
    def admin_mfa_status(user_id: str) -> Optional[str]:
        """The stored admin MFA status; None when there is no row or no table yet.

        ONE lookup for every caller. A table that does not exist yet (the
        security migration has not been applied) reads as "not configured",
        exactly as before. Any other error must NOT read as "not enabled": the
        callers use this to decide whether a session may act as an admin or
        change MFA, so an outage would turn into a downgrade. It is a 503.
        """
        try:
            rows = db.get_service_client().table("user_mfa_settings").select(
                "status"
            ).eq("user_id", user_id).limit(1).execute().data or []
        except Exception as exc:  # noqa: BLE001
            if _is_missing_table(exc):
                return None
            log.warning("Admin MFA status lookup failed", error=type(exc).__name__)
            raise HTTPException(
                status_code=503, detail="Admin security status is unavailable. Try again shortly."
            ) from exc
        return rows[0].get("status") if rows else None

    @staticmethod
    async def require_admin(
        # .__func__: unwrap the staticmethod so FastAPI sees the async function,
        # not the descriptor — otherwise the dependency injects an un-awaited
        # coroutine and every guarded endpoint 500s (same fix as below).
        current_user: dict = Depends(get_current_user.__func__),
    ) -> dict:
        """Guard for admin-only endpoints.

        Admin surfaces (feedback inbox, cross-school coverage/peer benchmark)
        are restricted to institution admins and educators. Students must not
        see other institutions' comparative data. `account_type` is set on the
        user row ('student' | 'educator' | 'institution_admin').
        """
        if current_user.get("account_type") not in ("institution_admin", "educator"):
            raise HTTPException(status_code=403, detail="Admin access required")
        if Auth.admin_mfa_status(current_user["id"]) == "enabled" and not current_user.get("_mfa_verified"):
            raise HTTPException(status_code=428, detail="Admin MFA verification required.")
        return current_user

    @staticmethod
    async def require_internal_staff(
        # NOTE: .__func__ (not the bare name): in the class body
        # `get_current_user` is the staticmethod wrapper, which FastAPI
        # treats as a sync callable and injects an un-awaited coroutine
        # (crashes on Python 3.13 / FastAPI 0.111). Unwrapping restores
        # proper async resolution and keeps dependency_overrides keyed on
        # Auth.get_current_user working.
        current_user: dict = Depends(get_current_user.__func__),
    ) -> dict:
        """Guard for internal Sifter-team-only endpoints (spec §7.8/§6A.4/§6A.5).

        Stricter than require_admin: institution admins and educators do NOT
        qualify. Access requires the `is_internal_staff` boolean on the user's
        row in skillup_dev.users (default false — see
        migration_internal_staff.sql). Used for platform-wide tooling such as
        the feedback inbox, which must never leak cross-organisation data to
        institution-level admins.
        """
        if current_user.get("is_internal_staff") is not True:
            raise HTTPException(status_code=403, detail="Internal staff access required")
        return current_user
