"""End every sign-in an account already had.

Used when somebody proves, with an emailed code or through a provider that
confirmed it, that the account's address is theirs: from then on only the session given to them opens the account.

A session is a token that carries ``users.token_version``; raising that number
ends all of them (there are no refresh tokens). The linked sign-ins open the
account without its password, so they are unlinked in the same write.
"""
from datetime import datetime, timezone
from typing import Any, Optional

from auth import Auth
from logger import log

# Every column a sign-in route looks an account up by, besides the email address.
_SIGN_IN_LOOKUPS = ("telegram_id", "wallet_address", "privy_did", "starknet_address")

# Those, plus what describes the linked wallet. The email address itself stays:
# it is what was just proved.
_LINKED_SIGN_INS = (
    *_SIGN_IN_LOOKUPS,
    "starknet_wallet_id",
    "starknet_public_key",
    "starknet_email",
)


def can_end_sessions(user: dict) -> bool:
    """False until ``migration_token_version_2026-11-21.sql`` has added the counter."""
    return "token_version" in user


def can_sign_in_again(user: dict) -> bool:
    """True when the account opens without the session in use now.

    An address is enough without a password: the emailed code of sign-up or of a
    password reset sets one. Nothing signs in with a phone number.
    """
    return bool(user.get("email")) or any(user.get(column) for column in _SIGN_IN_LOOKUPS)


def ending_update(user: dict) -> dict[str, Any]:
    """The users columns to write. Only columns this row has are named."""
    update: dict[str, Any] = {column: None for column in _LINKED_SIGN_INS if user.get(column) is not None}
    if user.get("starknet_auth"):
        update["starknet_auth"] = False
    if can_end_sessions(user):
        update["token_version"] = Auth.token_version_of(user) + 1
    return update


def forget_devices(service, user_id: str, keep_device: Optional[str] = None) -> None:
    """Sign the account's other devices out and stop their notifications (best effort)."""
    try:
        query = service.table("active_sessions").update(
            {"is_active": False, "revoked_at": datetime.now(timezone.utc).isoformat()}
        ).eq("user_id", user_id)
        (query.neq("device_id", keep_device) if keep_device else query).execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("Device sessions not ended", error=type(exc).__name__)
    try:
        service.table("push_tokens").delete().eq("user_id", user_id).execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("Push token not removed", error=type(exc).__name__)
