# ============================================================
# Organisation reviews: the Sifter team reads the documents an organisation
# sent and approves, rejects, suspends or restores it.
#
# Internal staff only (users.is_internal_staff). Everyone else gets the answer
# of an address that does not exist.
#
# A decision is two writes, the document's mark and the organisation's status.
# Each one only applies to what the reviewer saw. The first write is always the
# one that leaves the organisation no more open than before, and the same
# decision can be sent again until the second is saved too. What a decision
# does is one rule, in services/organisation_review.py. After its writes every
# decision reads the organisation again and settles the status with that rule,
# because someone else may have decided in the same moment.
#
# review_note is sent to the organisation by GET /api/institutions/verification-proof,
# so the reason is written for the organisation. There is no internal note.
# ============================================================
from __future__ import annotations

import re
import uuid
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Callable, Iterator, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from services.organisation_review import DOCUMENT_ONLY, SUSPENDED, Case, Review, about_document_only, decided_at, reason_in
from university_names import FULL_NAMES, SECOND_SPELLINGS, SHORT_NAMES, full_name, search_key
from university_search import university_options


async def review_staff(current_user: dict = Depends(Auth.get_current_user)) -> dict:
    """The repository's internal-staff rule, without telling anyone else that this address exists."""
    try:
        await Auth.require_internal_staff(current_user)
    except HTTPException as exc:
        raise HTTPException(status_code=404, detail="Not Found") from exc
    if Auth.admin_mfa_status(current_user["id"]) == "enabled" and not current_user.get("_mfa_verified"):
        raise HTTPException(status_code=428, detail="Admin MFA verification required.")
    return current_user


router = APIRouter(prefix="/api/staff/organisation-reviews", tags=["organisation-reviews"], include_in_schema=False)

PAGE = 50
READ_AT_ONCE = 1000  # rows of one answer
IDS_AT_ONCE = 100  # ids in one address
LINK_SECONDS = 60
SHORT_NOTE = 200  # characters of a note that can be part of an address
SETTLE_TRIES = 5
_BUCKET = "verification-proofs"
_DOCUMENTS = "institution_verification_submissions"
_LIST_COLUMNS = "id, name, official_name, institution_type, city, state, verification_status"
_SCHOOL_COLUMNS = f"{_LIST_COLUMNS}, address, country, verification_method, verification_proof_submitted_at"
_DOCUMENT_COLUMNS = (
    "id, school_id, submitted_by, storage_path, file_name, content_type, file_size, verification_method, "
    "status, submitted_at, reviewed_at, reviewed_by, review_note"
)

NOT_READ = "We could not load this. Please try again."
NOT_FOUND = "We could not find this organisation."
OWN_SEAT = "You have a seat in this organisation, so another member of the Sifter team has to decide."
NOT_OFFERED = "This decision is not available for the organisation as it is now."
CHANGED = "This organisation changed since you opened it, so nothing was saved. Read the latest details before you decide."
NO_REASON = "Write a reason first."
NEW_STATUS = "the organisation's new status"
FIRST_UNCLEAR = "We could not confirm that your decision was saved. Read the latest details, then try again if needed."

Status = Literal["waiting", "all", "verified", "rejected", "suspended", "unverified"]


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["approve", "reject", "suspend", "lift"]
    version: str = Field(max_length=100)
    documentId: Optional[str] = Field(default=None, max_length=100)
    reason: str = Field(default="", max_length=1000)


def _svc():
    return db.get_service_client().schema("skillup_dev")


def _rows(query) -> list:
    return query.execute().data or []


def _all(query: Callable) -> list:
    """Every row, read in parts. ``query`` makes a new, ordered query for each part."""
    rows: list = []
    while True:
        part = _rows(query().range(len(rows), len(rows) + READ_AT_ONCE - 1))
        rows += part
        if len(part) < READ_AT_ONCE:
            return rows


def _in_parts(ids) -> Iterator[list]:
    ids = sorted(ids)
    return (ids[i : i + IDS_AT_ONCE] for i in range(0, len(ids), IDS_AT_ONCE))


def _unavailable(what: str, exc: Exception) -> HTTPException:
    log.error(f"organisation reviews: {what} failed", error=type(exc).__name__)
    return HTTPException(status_code=503, detail=NOT_READ)


def _exactly(query, column: str, value):
    return query.is_(column, "null") if value is None else query.eq(column, value)


# ── Reading ──────────────────────────────────────────────────────────────────


def _oldest_waiting(school_ids: Optional[list] = None) -> dict:
    """School id -> when its longest-waiting document was sent."""

    def query():
        found = _svc().table(_DOCUMENTS).select("school_id, submitted_at").eq("status", "pending")
        if school_ids is not None:
            found = found.in_("school_id", school_ids)
        return found.order("submitted_at").order("id")

    since: dict = {}
    for row in _all(query):
        since.setdefault(row["school_id"], row["submitted_at"])
    return since


def _shown_name(school: dict) -> str:
    """The organisation's full name. A university's short name, usually the stored one, follows in brackets."""
    stored = school["name"]
    full = full_name(school)
    if full == stored:
        return school.get("official_name") or stored
    if search_key(stored) not in search_key(full):
        return f"{full} ({stored})"
    known = next((short.upper() for short, name in SHORT_NAMES.items() if name == full), None)
    return f"{full} ({known})" if known else full


@lru_cache(maxsize=1)
def _names_as_shown() -> dict[str, str]:
    """The name in this list, without its capitals and punctuation -> the stored name of the university."""
    return {
        search_key(_shown_name({"name": name, "institution_type": "university"})): SECOND_SPELLINGS.get(name, name)
        for name in (*SECOND_SPELLINGS, *FULL_NAMES)
    }


def _university_names(search: str) -> list[str]:
    """The stored names of the universities that this search finds by their full, well-known or shown name."""
    typed = search_key(search)
    if not typed:
        return []
    rows = [{"id": name, "name": name, "institution_type": "university"} for name in (*FULL_NAMES, *SECOND_SPELLINGS)]
    found = {row["id"] for row in university_options(rows, search, mistakes=False)}
    # A shown name pasted back. The search takes 100 characters, so the longest names arrive without their end.
    found |= {main for shown, main in _names_as_shown().items() if shown.startswith(typed)}
    return sorted(name for name in (*FULL_NAMES, *SECOND_SPELLINGS) if SECOND_SPELLINGS.get(name, name) in found)


def _list(status: str, search: str, page: int) -> dict:
    # Anything the filter syntax could read as its own matches one character instead.
    words = re.sub(r"[^\w\s'&.-]", "_", search.strip())
    start = page * PAGE
    universities = _university_names(search)

    def every_school():
        return _svc().table("schools").select(f"{_LIST_COLUMNS}, verification_proof_submitted_at").order("name").order("id")

    def schools():
        if not words:
            return every_school()
        return every_school().or_(f'name.ilike."%{words}%",official_name.ilike."%{words}%"')

    def found_schools(narrow: Callable) -> list:
        """Every row the search finds: by a stored name, or as a university by the name people know."""
        found = _all(lambda: narrow(schools()))
        for names in _in_parts(universities):
            found += _rows(narrow(every_school().eq("institution_type", "university").in_("name", names)))
        return list({row["id"]: row for row in found}.values())

    if status == "waiting":
        # An organisation under review, or a document nobody has decided on yet.
        found = found_schools(lambda query: query.eq("verification_status", "pending"))
        for ids in _in_parts(_oldest_waiting()):
            found += found_schools(lambda query, ids=ids: query.in_("id", ids))
        once = {row["id"]: row for row in found}.values()
        rows = sorted(
            once, key=lambda r: (r.get("verification_proof_submitted_at") or "9999", r["name"], r["id"])
        )[start : start + PAGE + 1]
    else:
        def with_status(query):
            if status == "unverified":
                return query.or_("verification_status.is.null,verification_status.in.(unverified,claimed)")
            return query if status == "all" else query.eq("verification_status", status)

        if universities:
            rows = sorted(found_schools(with_status), key=lambda r: (r["name"], r["id"]))[start : start + PAGE + 1]
        else:
            rows = _rows(with_status(schools()).range(start, start + PAGE))
    shown = rows[:PAGE]
    since = _oldest_waiting([row["id"] for row in shown]) if shown else {}
    return {
        "organisations": [
            {
                "id": row["id"],
                "name": _shown_name(row),
                "type": row.get("institution_type"),
                "place": ", ".join(p for p in (row.get("city"), row.get("state")) if p) or None,
                "status": row.get("verification_status") or "unverified",
                "waitingSince": since.get(row["id"]),
            }
            for row in shown
        ],
        "more": len(rows) > PAGE,
    }


def _review(organisation_id: str, reviewer: str) -> Review:
    try:
        school_id = str(uuid.UUID(organisation_id))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from exc
    schools = _rows(_svc().table("schools").select(_SCHOOL_COLUMNS).eq("id", school_id).limit(1))
    if not schools:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    documents = _all(
        lambda: _svc().table(_DOCUMENTS).select(_DOCUMENT_COLUMNS).eq("school_id", school_id)
        .order("submitted_at", desc=True).order("id", desc=True)
    )
    seats = _all(
        lambda: _svc().table("institution_members").select("user_id, role, seat_status").eq("school_id", school_id)
        .order("user_id")
    )
    return Review(school=schools[0], documents=documents, seats=seats, reviewer=reviewer)


def _names(user_ids: set) -> dict:
    rows = [
        row
        for ids in _in_parts(user_ids)
        for row in _rows(_svc().table("users").select("id, first_name, last_name").in_("id", ids))
    ]
    return {r["id"]: " ".join(n.strip() for n in (r.get("first_name"), r.get("last_name")) if n and n.strip()) for r in rows}


def _detail(review: Review) -> dict:
    school = review.school
    names = _names({d[k] for d in review.documents for k in ("submitted_by", "reviewed_by") if d.get(k)})

    def document(row: dict) -> dict:
        return {
            "id": row["id"],
            "fileName": row["file_name"],
            "contentType": row["content_type"],
            "fileSize": row["file_size"],
            "method": row["verification_method"],
            "mark": row["status"],
            "sentAt": row["submitted_at"],
            "decidedAt": row.get("reviewed_at"),
            "decidedBy": names.get(row.get("reviewed_by")) or None,
            "reason": reason_in(row.get("review_note")) or None,
            "documentOnly": about_document_only(row),
        }

    def case(item: Case) -> dict:
        seat = review.seat_of(item.sender)
        return {
            "sender": names.get(item.sender) or None,
            "role": seat.get("role"),
            "seat": (seat.get("seat_status") or "active") if seat else None,
            "documents": [document(d) for d in item.documents],
            "waits": item.waits,
            "last": item.last,
            "decideOn": item.marks[0]["id"],
            "deciding": len(item.marks),
            "canApprove": item.approve,
            "canReject": item.reject,
            "afterApprove": item.after_approve,
            "afterReject": item.after_reject,
            "documentOnly": not item.speaks,
        }

    decides = not review.own_seat
    return {
        "id": school["id"],
        "name": _shown_name(school),
        "type": school.get("institution_type"),
        "address": ", ".join(
            p for p in (school.get("address"), school.get("city"), school.get("state"), school.get("country")) if p
        )
        or None,
        "status": review.status,
        "version": review.version,
        "ownSeat": review.own_seat,
        "cases": [case(c) for c in review.cases],
        # A suspended organisation: write the reason again, or finish a suspension whose reason was not saved.
        "canSuspend": decides and (review.status != SUSPENDED or review.record is not None),
        "canLift": decides and review.status == SUSPENDED,
        "afterLift": review.after_lift,
        # Where who and why of a suspension or its lifting go. Without a document there is no place for them.
        "canRecord": review.record is not None,
    }


@router.get("", response_model=ResponseModel)
def list_organisations(
    status: Status = "waiting",
    q: str = Query(default="", max_length=100),
    page: int = Query(default=0, ge=0, le=1000),
    current_user: dict = Depends(review_staff),
):
    try:
        return ResponseModel(data=_list(status, q, page))
    except Exception as exc:  # noqa: BLE001
        raise _unavailable("list", exc) from exc


@router.get("/{organisation_id}", response_model=ResponseModel)
def get_organisation(organisation_id: str, current_user: dict = Depends(review_staff)):
    try:
        return ResponseModel(data=_detail(_review(organisation_id, current_user["id"])))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _unavailable("detail", exc) from exc


@router.get("/{organisation_id}/documents/{document_id}/link", response_model=ResponseModel)
def open_document(
    organisation_id: str, document_id: str, response: Response, current_user: dict = Depends(review_staff)
):
    """A private link to one document that stops working after a minute."""
    response.headers["Cache-Control"] = "no-store"
    try:
        review = _review(organisation_id, current_user["id"])
        row = next((d for d in review.documents if d["id"] == document_id), None)
        if not row:
            raise HTTPException(status_code=404, detail="We could not find this document.")
        signed = db.get_service_client().storage.from_(_BUCKET).create_signed_url(row["storage_path"], LINK_SECONDS)
        url = signed["signedURL"]
        if not url:
            raise LookupError("no link")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("organisation reviews: document link failed", error=type(exc).__name__, document_id=document_id)
        raise HTTPException(status_code=503, detail="We could not open this document. Please try again.") from exc
    log.info("organisation reviews: document opened", reviewer=current_user["id"], document_id=document_id)
    return ResponseModel(data={"url": url, "seconds": LINK_SECONDS})


# ── Deciding ─────────────────────────────────────────────────────────────────


def _mark(rows: list, values: dict) -> int:
    """Write to these documents if they still are as the reviewer saw them. Returns how many were."""
    query = (
        _svc().table(_DOCUMENTS).update(values)
        .eq("school_id", rows[0]["school_id"])
        .in_("id", [r["id"] for r in rows])
        .eq("status", rows[0]["status"])
    )
    # A suspension keeps the time and the mark, so who and why tell whether it was recorded meanwhile.
    for column in ("reviewed_at", "reviewed_by", "review_note"):
        value = rows[0].get(column)
        if all(row.get(column) == value for row in rows) and len(str(value)) <= SHORT_NOTE:
            query = _exactly(query, column, value)
    return len(_rows(query))


def _set_status(review: Review, status: str, more: Optional[dict] = None) -> bool:
    """Write the status if neither it nor the last document under review changed meanwhile."""
    query = _svc().table("schools").update({"verification_status": status, **(more or {})}).eq("id", review.school["id"])
    for column in ("verification_status", "verification_proof_submitted_at"):
        query = _exactly(query, column, review.school.get(column))
    return bool(_rows(query))


def _second(write, *, done: str, left: str) -> None:
    """The second write. ``done`` is already saved, so say exactly that when this one is not."""
    try:
        saved = write()
    except Exception as exc:  # noqa: BLE001
        log.error("organisation reviews: second write failed", error=type(exc).__name__)
        raise HTTPException(
            status_code=503, detail=f"{done} We could not confirm {left}. Read the latest details and decide again to finish."
        ) from exc
    if not saved:
        raise HTTPException(
            status_code=409,
            detail=f"{done} Someone else or a new document changed the organisation meanwhile, so {left} could not be saved. "
            "Read the latest details before you decide again.",
        )


def _first(write):
    try:
        saved = write()
    except Exception as exc:  # noqa: BLE001
        log.error("organisation reviews: first write failed", error=type(exc).__name__)
        raise HTTPException(status_code=503, detail=FIRST_UNCLEAR) from exc
    if not saved:
        raise HTTPException(status_code=409, detail=CHANGED)
    return saved


@dataclass(frozen=True)
class Written:
    """What one decision wrote, before the organisation is read again."""

    seen: Review  # what it was based on
    done: str
    message: str  # when the organisation has the status ``after``
    after: Optional[str]  # None: this decision is not about the status
    saved: bool = True  # False: someone else was ahead of the status write


def _again(review: Review) -> Review:
    return _review(review.school["id"], review.reviewer)


def _settle(written: Written) -> Review:
    """Read the organisation again and make its status follow a decision made in the same moment.

    Everyone reads again after their own last write, so whoever does that last
    sees every decision and corrects the status. A correction that someone else
    was ahead of changes nothing, and the next look decides.
    """
    for _ in range(SETTLE_TRIES):
        now = _again(written.seen)
        status = now.to_correct(written.seen)
        if status is None:
            break
        _second(lambda: _set_status(now, status) or True, done=written.done, left=NEW_STATUS)
    return now


def _answer(written: Written, now: Optional[Review]) -> str:
    """The message, or 409 when the status does not follow the last decision because of someone else."""
    if now is None:  # could not be read again
        unsettled = not written.saved
    else:
        unsettled = now.to_correct(written.seen) or (not written.saved and not now.follows)
    if unsettled:
        _second(lambda: False, done=written.done, left=NEW_STATUS)
    if now is None or written.after in (None, now.status):
        return written.message
    return (
        f"{written.done} Someone else or a new document changed the organisation in the same moment. "
        f"It is now {_words(now.status)}."
    )


def _words(status: str) -> str:
    return "under review" if status == "pending" else status


def _decide_on_documents(review: Review, decision: Decision, trail: dict) -> Written:
    approve = decision.action == "approve"
    case = next((c for c in review.cases if c.marks[0]["id"] == decision.documentId), None)
    if not case or not (case.approve if approve else case.reject):
        raise HTTPException(status_code=409, detail=NOT_OFFERED)
    mark, after = ("approved", case.after_approve) if approve else ("rejected", case.after_reject)
    rows = case.marks
    trail = {"reviewed_at": _now(review), **trail}
    if not case.speaks:
        trail["review_note"] = f"{trail['review_note'] or ''} {DOCUMENT_ONLY}".strip()
    # The mark first. It is what two reviewers compete for, and alone it opens nothing.
    marked = _first(lambda: _mark(rows, {"status": mark, **trail}))
    if marked < len(rows):
        raise HTTPException(
            status_code=409,
            detail=f"{marked} of {len(rows)} documents {'is' if marked == 1 else 'are'} marked {mark}. Someone else changed the "
            "others meanwhile, so you did not change the organisation's status. Read the latest details before you decide again.",
        )
    done = f"The {'document is' if len(rows) == 1 else 'documents are'} marked {mark}."
    if not case.speaks:
        return Written(review, done, f"{done} This decision does not change the organisation's status.", None)
    if after == review.status:
        return Written(review, done, f"{done} The organisation stays {after}.", after)
    saved = []
    _second(lambda: saved.append(_set_status(review, after)) or True, done=done, left=NEW_STATUS)
    return Written(review, done, f"{done} The organisation is now {after}.", after, saved[0])


def _suspend(review: Review, trail: dict) -> Written:
    if review.status == SUSPENDED:
        if not review.record:
            raise HTTPException(status_code=409, detail=NOT_OFFERED)
        _first(lambda: _mark([review.record], trail))
        return Written(review, "Your reason is saved.", "The organisation is suspended. Your reason is saved.", SUSPENDED)
    # The status first: the organisation is closed even if the reason cannot be saved.
    _first(lambda: _set_status(review, SUSPENDED))
    done, records = "The suspension is saved.", []

    def record() -> bool:
        # Someone may have decided meanwhile, so the record goes with the document decided on last now.
        now = _again(review)
        records.append(now.record)
        return now.status == SUSPENDED and (not now.record or bool(_mark([now.record], trail)))

    _second(record, done=done, left="your name and reason")
    kept = (
        "Your reason is saved."
        if records[-1]
        else "There is no document to save them with, so your name and reason could not be stored."
    )
    return Written(review, done, f"The organisation is suspended. {kept}", SUSPENDED)


def _lift(review: Review, trail: dict) -> Written:
    after, record, more = review.after_lift, review.record, {}
    unsaved = " There is no document to save it with, so your name could not be stored."
    if record:
        # The record first: until the status is written the organisation stays suspended.
        _first(lambda: _mark([record], trail))
        unsaved = ""
        if after == "pending":  # as if the document had been sent to an open organisation
            more = {
                "verification_proof_submitted_at": record["submitted_at"],
                "verification_method": record["verification_method"],
            }
        _second(
            lambda: _set_status(review, after, more),
            done="Your decision is recorded on the document.",
            left="the lifting of the suspension",
        )
    else:
        _first(lambda: _set_status(review, after))
    done = "The suspension is lifted."
    seen = replace(review, school={**review.school, **more})
    return Written(seen, done, f"{done} The organisation is now {_words(after)}.{unsaved}", after)


def _now(review: Review) -> str:
    """The time of this decision, later than every earlier one: the order of decisions counts."""
    now = datetime.now(timezone.utc)
    earlier = max(map(decided_at, review.documents), default="")
    if earlier >= now.isoformat():
        now = datetime.fromisoformat(earlier) + timedelta(microseconds=1)
    return now.isoformat()


async def _decision(request: Request, _: dict = Depends(review_staff)) -> Decision:
    """The body, read only after the caller is known to be staff."""
    try:
        return Decision.model_validate_json(await request.body())
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail="This decision could not be read.") from exc


@router.post("/{organisation_id}/decision", response_model=ResponseModel)
def decide_on_organisation(
    organisation_id: str, current_user: dict = Depends(review_staff), decision: Decision = Depends(_decision)
):
    reason = reason_in(decision.reason)
    if decision.action in ("reject", "suspend") and not reason:
        raise HTTPException(status_code=422, detail=NO_REASON)
    try:
        review = _review(organisation_id, current_user["id"])
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _unavailable("detail", exc) from exc
    if review.own_seat:
        raise HTTPException(status_code=403, detail=OWN_SEAT)
    if review.version != decision.version:
        raise HTTPException(status_code=409, detail=CHANGED)
    trail = {"reviewed_by": current_user["id"], "review_note": reason or None}
    if decision.action in ("approve", "reject"):
        written = _decide_on_documents(review, decision, trail)
    elif decision.action == "suspend":
        written = _suspend(review, trail)
    elif review.status == SUSPENDED:
        written = _lift(review, trail)
    else:
        raise HTTPException(status_code=409, detail=NOT_OFFERED)
    log.info(
        "organisation reviews: decided",
        action=decision.action, school_id=review.school["id"], reviewer=current_user["id"], was=review.status,
    )
    now = after = None
    try:
        now = _settle(written)
        after = _detail(now)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.warning("organisation reviews: read after a decision failed", error=type(exc).__name__)
    message = _answer(written, now)
    seen = {d["id"] for d in review.documents}
    if now and any(d["status"] == "pending" and d["id"] not in seen for d in now.documents):
        message += " Another document arrived while you were deciding. It is still waiting."
    return ResponseModel(data={"message": message, "organisation": after}, message=message)
