"""
Provisioning reconciliation helpers.

Creates deterministic merge candidates between school-provisioned shells and
real student accounts, then reuses the same merge transfer for claim-code and
admin-confirm flows.
"""
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from database import db
from logger import log
from services import guidance_path
from services.class_stage import JS_LABELS, class_stage_label

_SCHEMA = "skillup_dev"
_CANDIDATE_STATUSES_TO_SKIP = {"confirmed", "dismissed"}


def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _users():
    return db.get_service_client().table("users")


# A redeem stamp is the first step of a claim that finishes within moments. A
# stamp older than this on a still-'unclaimed' shell means the worker died (or
# a merge failed and the reopen could not run): the stamp is stale and no longer
# blocks a reissue or an admin merge.
_REDEEM_STAMP_TTL = timedelta(minutes=2)


def _stamp_is_fresh(stamp) -> bool:
    """True when a redeem stamp is recent enough that a claim may still be running.

    An unparseable stamp is treated as fresh (fail closed: never reissue or
    merge over a claim we cannot reason about); it ages out only once it parses.
    """
    try:
        text = str(stamp).replace("Z", "+00:00")
        parsed = datetime.fromisoformat(text)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return True
    return datetime.now(timezone.utc) - parsed < _REDEEM_STAMP_TTL


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_stream(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    clean = str(value).strip().lower()
    return clean if clean in {"science", "art", "commercial"} else None


def normalize_email(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    clean = str(value).strip().lower()
    return clean or None


def normalize_phone(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    digits = re.sub(r"\D+", "", str(value))
    return digits or None


def normalize_name(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    clean = re.sub(r"[^a-z0-9]+", " ", str(value).strip().lower())
    clean = " ".join(clean.split())
    return clean or None


def _chunked(values: list[str], size: int = 500):
    for idx in range(0, len(values), size):
        yield values[idx:idx + size]


def _student_snapshot(row: dict) -> dict:
    return {
        "id": row.get("id"),
        "username": row.get("username"),
        "email": row.get("email"),
        "phone": row.get("phone"),
        "student_class": row.get("student_class"),
        "stream": row.get("stream"),
    }


def _match(provisioned: dict, real: dict) -> Optional[dict]:
    prov_phone = normalize_phone(provisioned.get("phone"))
    real_phone = normalize_phone(real.get("phone"))
    if prov_phone and real_phone and prov_phone == real_phone:
        return {
            "match_key": f"phone:{prov_phone}",
            "match_reason": "exact_phone",
            "confidence": 1.0,
        }

    prov_email = normalize_email(provisioned.get("email"))
    real_email = normalize_email(real.get("email"))
    if prov_email and real_email and prov_email == real_email:
        return {
            "match_key": f"email:{prov_email}",
            "match_reason": "exact_email",
            "confidence": 1.0,
        }

    prov_name = normalize_name(provisioned.get("username"))
    real_name = normalize_name(real.get("username"))
    if not prov_name or prov_name != real_name:
        return None

    prov_class = normalize_name(provisioned.get("student_class"))
    real_class = normalize_name(real.get("student_class"))
    prov_stream = normalize_stream(provisioned.get("stream"))
    real_stream = normalize_stream(real.get("stream"))
    class_match = bool(prov_class and real_class and prov_class == real_class)
    stream_match = bool(prov_stream and real_stream and prov_stream == real_stream)

    reason = "exact_name"
    confidence = 0.75
    if class_match and stream_match:
        reason = "exact_name_class_stream"
        confidence = 0.92
    elif class_match:
        reason = "exact_name_class"
        confidence = 0.86
    elif stream_match:
        reason = "exact_name_stream"
        confidence = 0.82

    return {
        "match_key": f"name:{prov_name}|class:{prov_class or ''}|stream:{prov_stream or ''}",
        "match_reason": reason,
        "confidence": confidence,
    }


def create_or_reuse_merge_candidate(
    *,
    school_id: str,
    provisioned_student: dict,
    real_student: dict,
    match: dict,
    created_by: Optional[str] = None,
) -> Optional[dict]:
    """Create one pending candidate unless this pair already has a decision."""
    provisioned_id = provisioned_student["id"]
    real_id = real_student["id"]
    existing = _svc().table("student_merge_candidates").select("*").eq(
        "school_id", school_id
    ).eq("provisioned_student_id", provisioned_id).eq(
        "real_student_id", real_id
    ).limit(1).execute()
    row = (existing.data or [None])[0]
    if row:
        if row.get("status") in _CANDIDATE_STATUSES_TO_SKIP:
            return None
        return row

    payload = {
        "id": str(uuid.uuid4()),
        "school_id": school_id,
        "provisioned_student_id": provisioned_id,
        "real_student_id": real_id,
        "status": "pending",
        "match_key": match["match_key"],
        "match_reason": match["match_reason"],
        "confidence": match["confidence"],
        "created_by": created_by,
        "provisioned_snapshot": _student_snapshot(provisioned_student),
        "real_snapshot": _student_snapshot(real_student),
        "evidence": {
            "deterministic": True,
            "match_reason": match["match_reason"],
        },
    }
    try:
        inserted = _svc().table("student_merge_candidates").insert(payload).execute()
        return (inserted.data or [payload])[0]
    except Exception as exc:  # noqa: BLE001
        log.warning(
            "provisioning reconcile: candidate insert skipped",
            school_id=school_id,
            provisioned_student_id=provisioned_id,
            real_student_id=real_id,
            error=str(exc),
        )
        return None


def reconcile_school_merge_candidates(
    school_id: str,
    *,
    created_by: Optional[str] = None,
    limit: int = 2000,
) -> dict:
    """Find deterministic school-local duplicates and create pending candidates."""
    provisioned = _users().select(
        "id, username, email, phone, student_class, stream, claim_state, provenance, provisioning_school_id"
    ).eq("provisioning_school_id", school_id).eq("provenance", "provisioned").eq(
        "claim_state", "unclaimed"
    ).limit(limit).execute().data or []

    affiliations = _svc().table("student_affiliations").select(
        "student_id"
    ).eq("school_id", school_id).limit(limit).execute().data or []
    affiliated_ids = sorted({
        a["student_id"] for a in affiliations
        if a.get("student_id") and a["student_id"] not in {p["id"] for p in provisioned}
    })

    real_students: list[dict] = []
    for chunk in _chunked(affiliated_ids):
        rows = _users().select(
            "id, username, email, phone, student_class, stream, claim_state, provenance"
        ).in_("id", chunk).execute().data or []
        real_students.extend([
            r for r in rows
            if not (r.get("provenance") == "provisioned" and r.get("claim_state") == "unclaimed")
        ])

    created = reused = 0
    candidates: list[dict] = []
    for prov in provisioned:
        for real in real_students:
            match = _match(prov, real)
            if not match:
                continue
            candidate = create_or_reuse_merge_candidate(
                school_id=school_id,
                provisioned_student=prov,
                real_student=real,
                match=match,
                created_by=created_by,
            )
            if not candidate:
                continue
            candidates.append(candidate)
            if candidate.get("created_at"):
                reused += 1
            else:
                created += 1

    return {
        "school_id": school_id,
        "created_or_reused": len(candidates),
        "created": created,
        "reused": reused,
    }


def reconcile_all_schools(limit_schools: int = 200) -> dict:
    schools = _svc().table("schools").select("id").limit(limit_schools).execute().data or []
    totals = {"schools": 0, "created_or_reused": 0}
    for school in schools:
        school_id = school.get("id")
        if not school_id:
            continue
        result = reconcile_school_merge_candidates(school_id)
        totals["schools"] += 1
        totals["created_or_reused"] += result["created_or_reused"]
    return totals


class MergeRefused(Exception):
    """The provisioned account may not be merged (it is gone or already claimed).

    Callers map this to their own response: the claim route answers the same
    uniform 404 as an unknown code; the admin confirm route answers 409.
    """


class MergeInProgress(MergeRefused):
    """Refused only because another caller's redeem of the shell is in flight.

    Transient: the stamp turns stale after _REDEEM_STAMP_TTL, or the claim
    finishes or reopens its code. Callers must not treat the shell as
    permanently unmergeable (no dismissing the merge candidate).
    """


def _require_unclaimed_shell(provisioned_student_id: str) -> dict:
    res = _users().select(
        "student_class, stream, chosen_direction, guardian_consent_at, settings, claim_state"
    ).eq("id", provisioned_student_id).limit(1).execute()
    row = (res.data or [None])[0]
    if not row or row.get("claim_state") != "unclaimed":
        raise MergeRefused("provisioned account is missing or already claimed")
    return row


def _require_no_redeem_in_progress(
    provisioned_student_id: str, own_claim_code_id: Optional[str] = None
) -> None:
    """Refuse while another caller's redeem of this shell is in flight.

    A redeem stamps the code first and only later flips claim_state, so a shell
    mid in-place claim still reads 'unclaimed'. Merging (deleting) it then would
    leave the student's claim updating a row that no longer exists. A fresh,
    unrevoked stamp on any code other than the caller's own blocks the merge;
    stale stamps (dead workers) do not.
    """
    res = _svc().table("claim_codes").select("id, redeemed_at, revoked_at").eq(
        "student_id", provisioned_student_id
    ).limit(50).execute()
    for row in res.data or []:
        if own_claim_code_id and row.get("id") == own_claim_code_id:
            continue
        if row.get("redeemed_at") and not row.get("revoked_at") and _stamp_is_fresh(row["redeemed_at"]):
            raise MergeInProgress("a claim of the provisioned account is in progress")


_MERGE_FIELDS = ("student_class", "stream", "chosen_direction", "guardian_consent_at")
_ORIGIN_FIELDS = ("provenance", "claim_state", "provisioning_school_id", "settings")


# Answers and bookkeeping: a path holding only these has no route in it yet.
_NOT_A_ROUTE = frozenset({
    "academicContext", "subjects", "discoveryDoor", "resume",
    guidance_path.DELETED, guidance_path.EVICTED,
})


def _as_dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _snapshot_id(snapshot) -> str:
    value = _as_dict(snapshot).get("snapshotId")
    return value.strip() if isinstance(value, str) else ""


def _path_row(student_id: str) -> Optional[dict]:
    rows = _svc().table("guidance_report_paths").select(
        "id, path, source, created_by, updated_at"
    ).eq("student_id", student_id).limit(1).execute().data
    return rows[0] if rows else None


def _route_fields(path: dict) -> dict:
    return {k: v for k, v in path.items() if v and k not in _NOT_A_ROUTE}


def with_school_path(own: dict, school_row: dict) -> dict:
    """The student's path (``own``) with the one their school saved added to it.

    A student without a route gets the school's current route as their own, and
    keeps their own answers. A student who has made any choice keeps all of it, and
    the school's current route becomes an automatic copy. The school's versions are
    always automatic copies: a version is a route the student pressed Save for.
    Adding the same path twice changes nothing, so a claim can be tried again.
    """
    # Not full_resume: an administrator's unfinished conversation stays behind.
    school = guidance_path.clean_path(_as_dict(school_row.get("path")))
    own_route, school_route = _route_fields(own), _route_fields(school)

    def whole(snapshot: dict) -> dict:
        """As an automatic copy, with everything a report of it reads: the path around it stays behind."""
        return {
            **snapshot, "reportPathContext": guidance_path.own_context(snapshot, school),
            "keptAs": {"snapshotId": snapshot["snapshotId"], "kind": "automatic"},
        }

    theirs = guidance_path.path_for_client(school)
    copies = [whole(v) for name in (guidance_path.AUTOMATIC_VIEW, guidance_path.VERSIONS) for v in theirs.get(name, [])]
    current = _as_dict(school.get(guidance_path.CURRENT))
    current_id = _snapshot_id(current)
    # The same route twice, unless an older app changed the choices around the current one.
    twice = [v for v in copies if v["snapshotId"] == current_id] if guidance_path.fits_choices(current, school) else []
    evicted = own.get(guidance_path.EVICTED) or []
    if not own_route:
        answers = {k: own[k] for k in ("academicContext", "subjects", "discoveryDoor") if own.get(k)}
        deleted = [*(school.get(guidance_path.DELETED) or []), *(own.get(guidance_path.DELETED) or [])]
        adopted = guidance_path.clean_path({
            "resume": own.get("resume"), **school, **answers, guidance_path.DELETED: deleted,
            guidance_path.VERSIONS: [
                v for v in copies if v not in twice and v["snapshotId"] not in evicted
            ],
        })
        # Ids already pushed out stay out, also when a stale device resends them.
        return {**adopted, **({guidance_path.EVICTED: evicted} if evicted else {})}
    if not school_route:
        return own

    mine = guidance_path.path_for_client(own)
    already_theirs = all(
        own_route.get(key) == value for key, value in school_route.items() if key != guidance_path.VERSIONS
    )
    if not already_theirs:
        row_id = f"school-{school_row.get('id')}"
        taken = any(v["snapshotId"] == current_id for v in copies)
        if guidance_path.of_another_programme(current, school):
            # An older app left it beside other choices. Those are the school's current ones.
            if not taken:
                copies.append(whole({"stacks": [], **current, "snapshotId": current_id or f"{row_id}-plan"}))
            current, current_id = {}, ""
        if twice:
            copy = twice[0]
        else:
            context = _as_dict(current.get("reportPathContext"))
            chosen = {k: v for k, v in guidance_path.context_from(school).items() if v or k not in context}
            copy = whole({
                "createdAt": school_row.get("updated_at"), "stacks": [], **current,
                "snapshotId": row_id if taken or not current_id else current_id,
                "reportPathContext": {**context, **chosen},
            })
        # The school's current route goes last: the last ones are kept when room is short.
        copies = [*(v for v in copies if v["snapshotId"] != copy["snapshotId"]), copy]
    if not copies:
        return own

    my_versions = mine.get(guidance_path.VERSIONS, [])
    my_automatic = mine.get(guidance_path.AUTOMATIC_VIEW, [])
    known = {
        _snapshot_id(own.get(guidance_path.CURRENT)),
        *(v.get("snapshotId") for v in [*my_versions, *my_automatic]),
        *(own.get(guidance_path.DELETED) or []), *evicted,
    }
    room = max(0, guidance_path.MAX_AUTOMATIC_VERSIONS - len(my_automatic))
    if not room and copies[-1]["snapshotId"] not in known:
        # The claim deletes the school's own row, so one always gets in. As with
        # any replaced route, the oldest automatic copy makes way for it.
        room = 1
        evicted = [*evicted, my_automatic[0].get("snapshotId")][-guidance_path.MAX_REMEMBERED_IDS:]
        my_automatic = my_automatic[1:]
    copies = [v for v in copies if v["snapshotId"] not in known][-room:] if room else []
    if not copies:
        return own
    return {
        **own,
        guidance_path.VERSIONS: [*my_automatic, *copies, *my_versions],
        **({guidance_path.EVICTED: evicted} if evicted else {}),
    }


def _move_school_path(provisioned_student_id: str, real_student_id: str) -> Optional[dict]:
    """Add the shell's saved path to the student's. Returns how to undo it, or None."""
    school_row = _path_row(provisioned_student_id)
    if not school_row or not school_row.get("path"):
        return None
    prior = _path_row(real_student_id) or {}
    own = _as_dict(prior.get("path"))
    if with_school_path(own, school_row) == own:
        return None
    before: dict = {}

    def build(stored: dict) -> dict:
        before["path"] = stored  # the row really replaced: the student may have saved since `prior`
        return with_school_path(stored, school_row)

    written = guidance_path.write_path(
        _svc(), real_student_id, real_student_id, build,
        source=None if _route_fields(own) else school_row.get("source"),
    )
    if prior:
        before.update(source=prior.get("source"), created_by=prior.get("created_by"))
    return {"before": before, "written_at": written["updated_at"]}


def _undo_school_path(real_student_id: str, moved: dict) -> None:
    """Put the student's own path back, unless they saved again since."""
    before, table = moved["before"], _svc().table("guidance_report_paths")
    query = table.update(before) if before["path"] or "source" in before else table.delete()
    if not query.eq("student_id", real_student_id).eq("updated_at", moved["written_at"]).execute().data:
        log.error("provisioning: school path not undone, the student saved since", real_student_id=real_student_id)


def _own_stages(student_id: str) -> Optional[frozenset]:
    """The card stages that say the same as the student's own starting point.

    None when they have not given one. A graduate, a professional or someone at
    university has none that fits. Raises when it cannot be read: the claim then
    fails before anything is written, and can be tried again.
    """
    rows = _svc().table("student_starting_points").select("user_type, ss_class").eq(
        "user_id", student_id
    ).limit(1).execute().data
    user_type = str((rows or [{}])[0].get("user_type") or "").strip().lower()
    if not user_type:
        return None
    if user_type == "senior_secondary":
        ss_class = str(rows[0].get("ss_class") or "").strip().lower()
        return frozenset({ss_class} if ss_class else {"ss1", "ss2", "ss3"})
    return frozenset({"ss3" if user_type == "ss3_secondary" else user_type})


def _keeps_js_stage(prior_user: dict, own_stages: Optional[frozenset], school_id: str) -> bool:
    """True when the student is recorded as JS1-JS3 and only a secondary school may change that.

    The stage on the account, the class and the student's own starting point all
    count. A school whose type is not recorded has not been confirmed as one.
    Raises when the type cannot be read, like ``_own_stages``.
    """
    recorded = [_as_dict(prior_user.get("settings")).get("provisionedUserType"), prior_user.get("student_class")]
    if not any(class_stage_label(value) in JS_LABELS for value in [*recorded, *(own_stages or ())]):
        return False
    rows = _svc().table("schools").select("institution_type").eq("id", school_id).limit(1).execute().data
    return str((rows or [{}])[0].get("institution_type") or "").strip().lower() != "secondary_school"


def _with_recorded_stage(
    provisioned: dict, prior_user: dict, own_stages: Optional[frozenset]
) -> Optional[dict]:
    """The student's settings with the stage the school recorded, or None to leave them.

    A tutorial centre's card has no class, so the stage is all that says who the
    student is, and guidance, reports and "Share" all depend on it. It goes with
    the class: a card without one never changes what is known of the student.
    Whatever the card says, the stage a student gave at sign-up is theirs: a card
    that says something else does not replace it.
    """
    stage = _as_dict(provisioned.get("settings")).get("provisionedUserType")
    if own_stages is not None and stage not in own_stages:
        return None
    settings = _as_dict(prior_user.get("settings"))
    known = settings.get("provisionedUserType") or prior_user.get("student_class")
    if not stage or (known and not provisioned.get("student_class")):
        return None
    return {**settings, "provisionedUserType": stage}


def _rollback_merge_writes(
    *, real_student_id: str, school_id: str, prior_user: dict, updates: dict,
    affiliation_existed: bool, prior_affiliation: Optional[dict] = None,
    moved_path: Optional[dict] = None,
) -> None:
    """Best-effort undo of the real user's writes when the shell was not retired.

    Restores only the columns this merge changed to their previous values, takes
    the school's path out again and removes the affiliation row only if this
    merge created it (a pre-existing row gets its previous source/self_reported
    back). Each step runs even if another fails; failures are logged loudly and
    the caller still reports the merge as failed.
    """
    def restore_affiliation() -> None:
        if affiliation_existed:
            # The upsert overwrote source/self_reported on a pre-existing row:
            # put its own values back.
            _svc().table("student_affiliations").update(prior_affiliation).eq(
                "student_id", real_student_id
            ).eq("school_id", school_id).execute()
        else:
            _svc().table("student_affiliations").delete().eq(
                "student_id", real_student_id
            ).eq("school_id", school_id).eq("source", "provisioned").execute()

    steps = [
        lambda: _users().update({k: prior_user.get(k) for k in updates}).eq("id", real_student_id).execute(),
        restore_affiliation,
    ]
    if moved_path:
        steps.insert(0, lambda: _undo_school_path(real_student_id, moved_path))
    for step in steps:
        try:
            step()
        except Exception as exc:  # noqa: BLE001
            log.error(
                "provisioning: merge refused after writes and rollback failed",
                real_student_id=real_student_id, school_id=school_id, error=str(exc),
            )


def _shell_was_deleted(provisioned_student_id: str) -> bool:
    """After a delete that raised: the database may have applied it all the same."""
    return not _users().select("id").eq("id", provisioned_student_id).limit(1).execute().data


def merge_provisioned_into_student(
    *,
    provisioned_student_id: str,
    real_student_id: str,
    school_id: str,
    own_claim_code_id: Optional[str] = None,
) -> dict:
    """Move useful provisioned data to the real student, then retire the shell.

    The student keeps their own sign-in, email address and phone number.

    Ordering (no SQL RPC/transaction is available without a migration):

    1. Every read and check happens BEFORE any write (the shell must be
       unclaimed; the real user's prior values and affiliation are captured).
    2. The real user's writes are idempotent (update, upsert, adding the
       school's guidance path), and are rolled back if one of them fails, so a
       failed run can simply be retried by the claim route. The path goes last:
       deleting the shell deletes its path with it (ON DELETE CASCADE).
    3. The destructive step is last and conditional on claim_state='unclaimed'.
       Its returned rows are inspected: zero rows means the shell was claimed
       or removed meanwhile, so the merge is refused AND the writes from step 2
       are rolled back (best effort, logged on failure) so the caller does not
       keep half-merged class/stream/consent/affiliation/path data while being told
       the claim failed. The shell's own affiliation and live codes are only
       touched after the shell was actually deleted.
    """
    # Only an unclaimed shell may be merged away: a claimed account belongs to
    # its student and must never be deleted by a code redeemed elsewhere.
    provisioned = _require_unclaimed_shell(provisioned_student_id)
    _require_no_redeem_in_progress(provisioned_student_id, own_claim_code_id)

    prior_res = _users().select(
        ", ".join(_MERGE_FIELDS + _ORIGIN_FIELDS + ("last_login",))
    ).eq("id", real_student_id).limit(1).execute()
    prior_user = (prior_res.data or [{}])[0] or {}
    aff_res = _svc().table("student_affiliations").select(
        "id, source, self_reported"
    ).eq("student_id", real_student_id).eq("school_id", school_id).limit(1).execute()
    affiliation_existed = bool(aff_res.data)
    prior_affiliation = (
        {k: aff_res.data[0].get(k) for k in ("source", "self_reported")}
        if affiliation_existed else None
    )

    updates = {"last_login": _now()}
    for field in _MERGE_FIELDS:
        if provisioned.get(field):
            updates[field] = provisioned[field]
    # What the school's administrator is told: what the school's own card held,
    # and nothing about what the student already had.
    transferred = sorted(k for k in updates if k != "last_login")
    own_path = _as_dict((_path_row(real_student_id) or {}).get("path"))
    own_programme = _as_dict(own_path.get("programme")).get("id")
    if prior_user.get("chosen_direction"):
        updates.pop("chosen_direction", None)
    elif own_programme:
        # The path stays the student's, so the direction that opens its report is too.
        updates["chosen_direction"] = {"programme_id": own_programme}
    own_stages = _own_stages(real_student_id)
    settings = _with_recorded_stage(provisioned, prior_user, own_stages)
    if _keeps_js_stage(prior_user, own_stages, school_id):
        for field in ("student_class", "stream"):
            updates.pop(field, None)
    elif settings:
        updates["settings"] = settings
    if not prior_user.get("provisioning_school_id"):
        # The same three values an account claimed in place has. "claimed" is what
        # hides it from the school until the student consents.
        updates.update(provenance="provisioned", claim_state="claimed", provisioning_school_id=school_id)

    # Re-read immediately before the first write: the student may have claimed
    # the shell since the first read.
    _require_unclaimed_shell(provisioned_student_id)
    _require_no_redeem_in_progress(provisioned_student_id, own_claim_code_id)

    moved_path = None

    def roll_back() -> None:
        _rollback_merge_writes(
            real_student_id=real_student_id, school_id=school_id,
            prior_user=prior_user, updates=updates, affiliation_existed=affiliation_existed,
            prior_affiliation=prior_affiliation, moved_path=moved_path,
        )

    try:
        _users().update(updates).eq("id", real_student_id).execute()
        _svc().table("student_affiliations").upsert({
            "id": str(uuid.uuid4()),
            "student_id": real_student_id,
            "school_id": school_id,
            "source": "provisioned",
            "self_reported": False,
        }, on_conflict="student_id,school_id").execute()
        moved_path = _move_school_path(provisioned_student_id, real_student_id)
    except Exception:
        roll_back()
        raise

    try:
        deleted = bool(_users().delete().eq("id", provisioned_student_id).eq(
            "claim_state", "unclaimed"
        ).execute().data)
    except Exception:
        # If this read fails too, nothing is undone: the student's copy may be the only one left.
        if not _shell_was_deleted(provisioned_student_id):
            roll_back()
            raise
        deleted = True
    if not deleted:
        roll_back()
        raise MergeRefused("provisioned account was claimed or removed before it could be retired")

    # The shell is gone: now retire what belonged to it.
    _svc().table("student_affiliations").delete().eq(
        "student_id", provisioned_student_id
    ).eq("school_id", school_id).execute()
    _svc().table("claim_codes").update({"revoked_at": _now()}).eq(
        "student_id", provisioned_student_id
    ).is_("redeemed_at", "null").is_("revoked_at", "null").execute()

    return {
        "provisioned_student_id": provisioned_student_id,
        "real_student_id": real_student_id,
        "school_id": school_id,
        "transferred_fields": transferred,
    }
