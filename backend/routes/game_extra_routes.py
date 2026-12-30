# ============================================================
# Sifter LevelUp — Game Extra Routes
# Fixes endpoint mismatch: frontend calls /api/game/last-position
# but missing_routes.py registered on /api/users/last-position
#
# Also adds:
#   GET  /api/users/progress  — full progress for new-device restore
#   POST /api/users/active-field — set active field + color
# ============================================================
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from services.points import payable, points_change

# ── /api/game/last-position (matches what api.ts actually calls) ──
game_extra_router = APIRouter(prefix="/api/game", tags=["game-extra"])

@game_extra_router.post("/last-position", response_model=ResponseModel)
async def save_last_position_game(
    body: dict,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Save resume position. Called by useResume.savePosition()."""
    position = body.get("position", body)
    updates = {
        "last_position": position,
    }

    track_id = position.get("trackId") or position.get("track_id")
    track_name = position.get("trackName") or position.get("track_name")
    if track_id:
        updates["current_track_id"] = track_id
        updates["active_track"] = track_id
    if track_name:
        updates["current_track_name"] = track_name
    if track_id and str(track_id).startswith("starknet"):
        updates["active_field_id"] = "starknet"
        updates["active_field_color"] = "#EC4899"

    db.get_service_client().table("users").update(updates).eq("id", current_user["id"]).execute()
    return ResponseModel(data={"saved": True})


@game_extra_router.delete("/last-position", response_model=ResponseModel)
async def clear_last_position_game(current_user: dict = Depends(Auth.get_current_user)):
    """Clear resume position when user completes a track or starts fresh."""
    db.get_service_client().table("users").update({
        "last_position": None,
    }).eq("id", current_user["id"]).execute()
    return ResponseModel(data={"cleared": True})


@game_extra_router.get("/last-position", response_model=ResponseModel)
async def get_last_position_game(current_user: dict = Depends(Auth.get_current_user)):
    """Get resume position for the current user."""
    return ResponseModel(data=current_user.get("last_position"))


# ── /api/users/progress — full progress restore for new device ──
users_extra_router = APIRouter(prefix="/api/users", tags=["users-extra"])

@users_extra_router.get("/progress", response_model=ResponseModel)
async def get_full_progress(current_user: dict = Depends(Auth.get_current_user)):
    """
    Return full progress snapshot for offline restore on new device.
    Called by offlineStorage.onLoginSync().
    """
    return ResponseModel(data={
        "userId":            current_user["id"],
        "completedLevels":   current_user.get("completed_levels", []),
        "currentTrack":      current_user.get("current_track_id") or current_user.get("active_track", "crypto"),
        "currentTrackName":  current_user.get("current_track_name", ""),
        "lastPosition":      current_user.get("last_position"),
        "xp":                current_user.get("points", 0),
        "streak":            current_user.get("streak", 0),
        "lastActiveDate":    current_user.get("last_played", ""),
        "achievements":      current_user.get("achievements", []),
        "guildId":           current_user.get("guild_id"),
        "settings":          current_user.get("settings", {}),
        "updatedAt":         current_user.get("last_login", datetime.utcnow().isoformat()),
        "xpStage":           current_user.get("xp_stage", 1),
        "activeFieldId":     current_user.get("active_field_id"),
        "starknetAddress":   current_user.get("starknet_address"),
        "starknetAuth":      current_user.get("starknet_auth", False),
    })


@users_extra_router.post("/active-field", response_model=ResponseModel)
async def set_active_field(
    body: dict,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Set the user's active field and field color. Drives HomeScreen artwork."""
    updates = {}
    if body.get("active_field_id"):
        updates["active_field_id"] = body["active_field_id"]
    if body.get("active_field_color"):
        updates["active_field_color"] = body["active_field_color"]
    if body.get("current_track_id"):
        updates["current_track_id"] = body["current_track_id"]
    if body.get("current_track_name"):
        updates["current_track_name"] = body["current_track_name"]

    if updates:
        db.get_service_client().table("users").update(updates) \
            .eq("id", current_user["id"]).execute()

    return ResponseModel(data={"updated": True, **updates})


@users_extra_router.post("/push-token", response_model=ResponseModel)
async def register_push_token(
    body: dict,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Register/update push notification token. Called on app open."""
    token = body.get("token", "")
    if not token:
        raise HTTPException(400, "token required")

    # Upsert into push_tokens table
    db.get_service_client().table("push_tokens").upsert({
        "user_id":    current_user["id"],
        "token":      token,
        "platform":   body.get("platform", "unknown"),
        "updated_at": datetime.utcnow().isoformat(),
    }).execute()

    # Also update device session push_token if exists
    from middleware.device_sessions import _get_existing_session
    session = _get_existing_session(current_user["id"])
    if session:
        db.get_service_client().table("active_sessions").update({
            "push_token": token,
        }).eq("id", session["id"]).execute()

    return ResponseModel(data={"registered": True})


# ── Lab boss completion (DeFi Navigator) ─────────────────────────────────────
# Called when user completes a navigator lab boss.
# Registers a special level ID (3001-3011) so locking logic can check it.

@game_extra_router.post("/navigator-lab-complete", response_model=ResponseModel)
async def navigator_lab_complete(
    body: dict,
    current_user: dict = Depends(Auth.get_current_user),
):
    """
    Record completion of a DeFi Navigator lab.
    lab_number: 1-11
    Awards XP and registers boss level ID 3000 + lab_number.
    """
    lab_number = int(body.get("lab_number", 0))
    if lab_number < 1 or lab_number > 11:
        raise HTTPException(400, "lab_number must be 1-11")

    boss_level_id = 3000 + lab_number
    user_id = current_user["id"]

    # Add boss level to completed
    completed = current_user.get("completed_levels", [])
    if str(boss_level_id) not in completed:
        completed.append(str(boss_level_id))

    # XP scale: junior labs = 200, intermediate = 300, senior = 500, final boss = 1000
    xp_map = {1:200,2:200,3:200,4:200,5:200, 6:300,7:300,8:300,9:300, 10:500,11:1000}
    xp = payable(xp_map.get(lab_number, 200))

    fresh = db.get_service_client().table("users").select("points").eq("id", user_id).single().execute().data
    balance = (fresh["points"] if fresh else current_user["points"])
    new_pts = balance + xp

    db.get_service_client().table("users").update({
        "completed_levels": completed,
        **points_change(balance, xp),
    }).eq("id", user_id).execute()

    # Record XP event
    db.get_service_client().table("xp_events").insert({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "event_type": "lab_complete",
        "xp_amount": xp,
        "source_id": f"navigator-lab-{lab_number}",
        "metadata": {"lab_number": lab_number, "track": "starknet-defi-navigator"},
        "created_at": datetime.utcnow().isoformat(),
    }).execute()

    log.info("Navigator lab completed", user_id=user_id, lab=lab_number, xp=xp)

    return ResponseModel(data={
        "lab_number": lab_number,
        "boss_level_id": boss_level_id,
        "xp_awarded": xp,
        "new_points": new_pts,
        "completed_labs": [int(lab) - 3000 for lab in completed if lab.isdigit() and 3001 <= int(lab) <= 3011],
    })


# ─────────────────────────────────────────────────────────────
# Cairo Builder lab complete
# Boss IDs: 5001–5020  (lab N boss = 5000 + N)
# ─────────────────────────────────────────────────────────────

class CairoLabCompleteRequest(BaseModel):
    lab: int  # 1–20


@game_extra_router.post("/cairo-lab-complete", response_model=ResponseModel)
async def cairo_lab_complete(
    body: CairoLabCompleteRequest,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Record Cairo Builder lab boss completion and unlock next lab."""
    lab_number  = body.lab
    user_id     = current_user["id"]
    boss_level  = 5000 + lab_number

    if not 1 <= lab_number <= 20:
        raise HTTPException(400, "lab must be 1–20")

    completed = list(current_user.get("completed_levels") or [])
    boss_str  = str(boss_level)
    if boss_str not in completed:
        completed.append(boss_str)

    xp_map = {1: 250, 2: 300, 3: 350, 4: 400, 5: 450,
               6: 500, 7: 550, 8: 600, 9: 650, 10: 700,
               11: 750, 12: 800}
    xp = payable(xp_map.get(lab_number, 300))

    fresh   = db.get_service_client().table("users").select("points").eq("id", user_id).single().execute().data
    balance = (fresh["points"] if fresh else current_user["points"])
    new_pts = balance + xp

    db.get_service_client().table("users").update({
        "completed_levels": completed,
        **points_change(balance, xp),
    }).eq("id", user_id).execute()

    try:
        db.get_service_client().table("xp_events").insert({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "event_type": "lab_complete",
            "xp_amount": xp,
            "source_id": f"cairo-lab-{lab_number}",
            "metadata": {"lab_number": lab_number, "track": "cairo-builder"},
            "created_at": datetime.utcnow().isoformat(),
        }).execute()
    except Exception:
        pass

    log.info("Cairo lab completed", user_id=user_id, lab=lab_number, xp=xp)

    return ResponseModel(data={
        "lab_number": lab_number,
        "boss_level_id": boss_level,
        "xp_awarded": xp,
        "new_points": new_pts,
        "completed_cairo_labs": [int(lab) - 5000 for lab in completed if lab.isdigit() and 5001 <= int(lab) <= 5020],
    })


# ─────────────────────────────────────────────────────────────
# Ecosystem Deep Dive lab complete
# Boss IDs: 4001–4015  (lab N boss = 4000 + N)
# ─────────────────────────────────────────────────────────────

class EcosystemLabCompleteRequest(BaseModel):
    lab: int  # 1–15


@game_extra_router.post("/ecosystem-lab-complete", response_model=ResponseModel)
async def ecosystem_lab_complete(
    body: EcosystemLabCompleteRequest,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Record Ecosystem Deep Dive lab boss completion and unlock next lab."""
    lab_number = body.lab
    user_id    = current_user["id"]
    boss_level = 4000 + lab_number

    if not 1 <= lab_number <= 15:
        raise HTTPException(400, "lab must be 1–15")

    completed = list(current_user.get("completed_levels") or [])
    boss_str  = str(boss_level)
    if boss_str not in completed:
        completed.append(boss_str)

    xp_map = {1: 200, 2: 250, 3: 280, 4: 300, 5: 320,
               6: 350, 7: 380, 8: 400, 9: 500}
    xp = payable(xp_map.get(lab_number, 250))

    fresh   = db.get_service_client().table("users").select("points").eq("id", user_id).single().execute().data
    balance = (fresh["points"] if fresh else current_user["points"])
    new_pts = balance + xp

    db.get_service_client().table("users").update({
        "completed_levels": completed,
        **points_change(balance, xp),
    }).eq("id", user_id).execute()

    try:
        db.get_service_client().table("xp_events").insert({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "event_type": "lab_complete",
            "xp_amount": xp,
            "source_id": f"ecosystem-lab-{lab_number}",
            "metadata": {"lab_number": lab_number, "track": "starknet-ecosystem-deep-dive"},
            "created_at": datetime.utcnow().isoformat(),
        }).execute()
    except Exception:
        pass

    log.info("Ecosystem lab completed", user_id=user_id, lab=lab_number, xp=xp)

    return ResponseModel(data={
        "lab_number": lab_number,
        "boss_level_id": boss_level,
        "xp_awarded": xp,
        "new_points": new_pts,
        "completed_ecosystem_labs": [int(lab) - 4000 for lab in completed if lab.isdigit() and 4001 <= int(lab) <= 4015],
    })
