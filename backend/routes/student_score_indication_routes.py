# ============================================================
# Sifter - UTME score indication (stateless, authenticated)
#
# Compares a student's self-reported UTME total with the VERIFIED published
# cut-off for one university + JAMB programme. It is an indication, never an
# admission decision.
#
# Privacy: the score arrives in a POST body only. It is never stored, never
# logged, never put in an error message and never sent to the database; the DB
# is only asked for the cut-off row. No migration is needed.
#
# Data gap: no programme_school_cutoff row is verified today (verified_at is
# NULL for the seeded rows), so every answer is "not_available" until a
# sourced, human-verified cut-off exists. See score-outcomes design notes.
# ============================================================
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, Body, Depends, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from services.utme_score import (
    UTME_SCORE_MAX,
    UTME_SCORE_MIN,
    not_available,
    score_indication,
)



class _NoEchoValidationRoute(APIRoute):
    """Return a 422 that never carries the submitted value.

    FastAPI's default 422 body copies each offending value into ``input`` (and
    pydantic's ``hide_input_in_errors`` does not reach it), so the UTME score
    would be echoed. For this route only, keep ``type``/``loc``/``msg`` and drop
    ``input``/``ctx``. Other routes keep FastAPI's default error shape. A
    non-finite float (NaN/Infinity) is also answered here as an ordinary 422
    instead of failing while the default handler serialises it.
    """

    def get_route_handler(self) -> Callable:
        original = super().get_route_handler()

        async def handler(request: Request) -> Response:
            try:
                return await original(request)
            except RequestValidationError as exc:
                detail = [
                    {"type": e.get("type"), "loc": list(e.get("loc", ())), "msg": e.get("msg")}
                    for e in exc.errors()
                ]
                return JSONResponse(status_code=422, content={"detail": detail})

        return handler


router = APIRouter(
    prefix="/api/student",
    tags=["student-score-indication"],
    route_class=_NoEchoValidationRoute,
)

_SCHEMA = "skillup_dev"
_TABLE = "programme_school_cutoff"
_MAX_ROWS = 10


class ScoreIndicationIn(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    # repr is suppressed so a stray debug print of the model cannot leak it.
    utme_score: StrictInt = Field(..., ge=UTME_SCORE_MIN, le=UTME_SCORE_MAX, repr=False)
    school_id: str = Field(..., min_length=1, max_length=64)
    jamb_programme_id: str = Field(..., min_length=1, max_length=64)

    @field_validator("school_id", "jamb_programme_id")
    @classmethod
    def _strip(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _response(status: str, data: dict) -> dict:
    return {"status": status, "data": data, "meta": None}


@router.post("/score-indication", response_model=ResponseModel)
async def post_score_indication(
    payload: ScoreIndicationIn = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Indication of a UTME total against a verified published cut-off."""
    try:
        rows: list[dict[str, Any]] = (
            _svc()
            .table(_TABLE)
            .select("year, form, jamb_cutoff, source_url, verified_at")
            .eq("school_id", payload.school_id)
            .eq("jamb_programme_id", payload.jamb_programme_id)
            .eq("form", "UTME")
            .not_.is_("verified_at", "null")
            .order("year", desc=True)
            .limit(_MAX_ROWS)
            .execute()
            .data
            or []
        )
    except Exception as exc:  # noqa: BLE001
        # The score is never part of this call, so the exception text cannot carry it.
        log.error("student score indication lookup failed", error=type(exc).__name__)
        return ResponseModel(data=_response("coming_soon", not_available("unavailable")))
    try:
        result = score_indication(payload.utme_score, rows)
    except Exception as exc:  # noqa: BLE001
        # The logger runs with diagnose=True, which prints frame variables (the
        # score) for a traceback. Log only the exception class, never exc_info.
        log.error("student score indication comparison failed", error=type(exc).__name__)
        return ResponseModel(data=_response("coming_soon", not_available("unavailable")))
    return ResponseModel(data=_response("real", result))
