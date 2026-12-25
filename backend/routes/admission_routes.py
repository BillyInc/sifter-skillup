# ============================================================
# Sifter LevelUp — Admission Intelligence Routes (Phase 8)
# Read-only public endpoints for SS → University admission data
# ============================================================

import re
from typing import Any, List, Optional, Literal
from fastapi import APIRouter, Query

from database import db
from logger import log
from models import ResponseModel, JambFloorOut, ProgrammeSchoolCutoffOut, SchoolAggregateFormulaOut, CourseCompetitivenessOut, AdmissionSnapshotVersionOut, AdmissionInsightOut
from reference_cache import REFERENCE_TTL_SECONDS, SEARCH_TTL_SECONDS, get_json, set_json
from university_names import SHORT_NAMES, before_town, full_name, listed_ids, search_key

_SCHEMA = "skillup_dev"
router = APIRouter(prefix="/api/admission", tags=["admission"])

_LONG_WORDS = {"uni": "university", "univ": "university", "fed": "federal"}


def _university_name(row: dict) -> str:
    return full_name({"name": row["name"], "institution_type": "university"})


def _typed_keys(query: str) -> list[str]:
    """The search as typed, and with "uni", "univ" and "fed" written out: "univ of lagos"."""
    words = re.findall(r"[a-z0-9]+", (query or "").lower().replace("'", ""))
    written_out = [_LONG_WORDS.get(word, word) for word in words] if len(words) > 1 else words
    return list(dict.fromkeys(key for key in (search_key(query), "".join(written_out)) if key))


def _word_starts(shown: str) -> list[str]:
    """What is left of a name from each of its words on, without spaces."""
    words = re.findall(r"[a-z0-9]+", shown.lower().replace("'", ""))
    return ["".join(words[start:]) for start in range(len(words))]


def _university_search_rank(query: str, stored: str) -> Optional[int]:
    """How well a search fits a university, 0 for best, or None when it does not.

    The code, the well-known short name and the full name all count: LAGOS, "unilag" and
    "University of Lagos" are one school. The name without its town is nearly as good:
    "Lagos State University" is the one in Ojo, not its University of Education.
    """
    keys = _typed_keys(query)
    if not keys:
        return None if (query or "").strip() else 0
    shown = _university_name({"name": stored})
    ranks = [rank for q in keys if (rank := _key_rank(q, stored, shown)) is not None]
    return min(ranks) if ranks else None


def _key_rank(q: str, stored: str, shown: str) -> Optional[int]:
    names = [search_key(stored), search_key(shown)]
    if q in names:
        return 0
    if q == search_key(before_town(shown)) or SHORT_NAMES.get(q) == shown:
        return 1
    starts = _word_starts(shown)
    # "uniuyo": "uni" and the start of the place.
    of_place = len(q) > 5 and q.startswith("uni") and shown.startswith("University of ")
    if any(name.startswith(q) for name in names) or (of_place and any(rest.startswith(q[3:]) for rest in starts[2:])):
        return 2
    if any(rest.startswith(q) for rest in starts):
        return 3
    if q in names[0] or q in search_key(before_town(shown)):
        return 4
    # Last, a name that only has it in its town or in the university it works with.
    return 5 if q in names[1] else None


def _typing_mistakes(typed: str, name: str, most: int) -> int:
    """Letters missing, added, wrong or swapped between two names; ``most + 1`` for more than ``most``."""
    if abs(len(typed) - len(name)) > most:
        return most + 1
    before, last = [], list(range(len(name) + 1))
    for i, letter in enumerate(typed, 1):
        row = [i] + [most + 1] * len(name)
        for j in range(max(1, i - most), min(len(name), i + most) + 1):
            row[j] = min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (letter != name[j - 1]))
            if i > 1 and j > 1 and letter == name[j - 2] and typed[i - 2] == name[j - 1]:
                row[j] = min(row[j], before[j - 2] + 1)
        if min(row) > most:
            return most + 1
        before, last = last, row
    return min(last[-1], most + 1)


def _mistyped_rank(query: str, stored: str) -> Optional[tuple[int, int]]:
    """(mistakes, how much of the name was typed) for a search with a small typing mistake, or None.

    One mistake in 5 to 7 letters, two in a longer search. Shorter searches are codes, where
    one other letter is another school.
    """
    shown = _university_name({"name": stored})
    whole = [search_key(stored), search_key(shown), search_key(before_town(shown))]
    whole += [short for short, name in SHORT_NAMES.items() if name == shown]
    found = []
    for q in _typed_keys(query):
        most = 0 if len(q) < 5 else 1 if len(q) < 8 else 2
        if not most:
            continue
        for kind, names in enumerate((whole, whole[1:2], _word_starts(shown)[1:])):
            for name in names:
                # Of a name still being typed only the first letters can be compared.
                ends = [len(name)] if kind == 0 else range(len(q) - 1, min(len(name), len(q) + 1) + 1)
                found += [(mistakes, kind) for end in ends if (mistakes := _typing_mistakes(q, name[:end], most)) <= most]
    return min(found) if found else None


def _university_options(rows: list[dict], query: str, *, mistakes: bool = True) -> list[dict]:
    """The universities a search offers, best first, each with the name to show.

    Rows that are not schools are left out, and a second spelling is found through its main
    school. Only when nothing fits is a small typing mistake looked for.
    """
    stands_for = listed_ids(rows)
    groups: dict[str, list[dict]] = {}
    for row in rows:
        main = stands_for[str(row["id"])]
        if main:
            groups.setdefault(main, []).append(row)
    for rank_of in (_university_search_rank, _mistyped_rank) if mistakes else (_university_search_rank,):
        found = []
        for main, members in groups.items():
            ranks = [rank for row in members if (rank := rank_of(query, row["name"])) is not None]
            if ranks:
                row = next(member for member in members if str(member["id"]) == main)
                found.append((min(ranks), _university_name(row).lower(), main, row))
        if found:
            return [{**row, "name": _university_name(row)} for *_order, row in sorted(found, key=lambda item: item[:3])]
    return []


def _coming_soon(notice: Optional[str] = None) -> dict:
    return {"status": "coming_soon", "data": None, "meta": ({"notice": notice} if notice else None)}


def _fallback(data: Any, notice: str, data_date: str, sources: List[str] = None) -> dict:
    return {
        "status": "fallback",
        "data": data,
        "meta": {"notice": notice, "dataDate": data_date, "sources": sources or [], "verification": "inferred"},
    }


def _real(data: Any, notice: Optional[str] = None, data_date: Optional[str] = None, sources: List[str] = None) -> dict:
    return {
        "status": "real",
        "data": data,
        "meta": {"notice": notice, "dataDate": data_date, "sources": sources or [], "verification": "verified"} if (notice or data_date or sources) else None,
    }


def _active_snapshot_year(svc) -> Optional[int]:
    """Get the active snapshot year, or latest available year."""
    res = svc.table("admission_snapshot_version").select("year, is_active").order("year", desc=True).limit(1).execute()
    if res.data:
        return res.data[0]["year"]
    # Fallback: check if any cutoffs exist
    res = svc.table("programme_school_cutoff").select("year").order("year", desc=True).limit(1).execute()
    if res.data:
        return res.data[0]["year"]
    return None


# ── 1. Active Snapshot ────────────────────────────────────────

@router.get("/snapshot", response_model=ResponseModel)
async def get_active_snapshot():
    """Current active admission snapshot version."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        res = svc.table("admission_snapshot_version").select("*").eq("is_active", True).limit(1).execute()
        if not res.data:
            # No active snapshot — check if any exists
            any_res = svc.table("admission_snapshot_version").select("*").order("year", desc=True).limit(1).execute()
            if any_res.data:
                return ResponseModel(data=_fallback(
                    AdmissionSnapshotVersionOut(**any_res.data[0]).model_dump(),
                    notice="No active snapshot set. Showing latest available.",
                    data_date=any_res.data[0]["compiled_at"],
                ))
            return ResponseModel(data=_coming_soon("Admission data not yet compiled for any year."))
        return ResponseModel(data=_real(AdmissionSnapshotVersionOut(**res.data[0]).model_dump()))
    except Exception as exc:
        log.error("admission get_snapshot failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Snapshot temporarily unavailable."))


@router.get("/snapshot/history", response_model=ResponseModel)
async def get_snapshot_history():
    """All admission snapshot versions (for admin/history view)."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        res = svc.table("admission_snapshot_version").select("*").order("year", desc=True).execute()
        return ResponseModel(data=_real([AdmissionSnapshotVersionOut(**r).model_dump() for r in (res.data or [])]))
    except Exception as exc:
        log.error("admission snapshot_history failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Snapshot history unavailable."))


# ── 2. National JAMB Floor ────────────────────────────────────

@router.get("/floor", response_model=ResponseModel)
async def get_jamb_floor(year: Optional[int] = Query(None)):
    """National JAMB minimum floor score (university)."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        target_year = year or _active_snapshot_year(svc)
        if not target_year:
            return ResponseModel(data=_coming_soon("No admission data year available."))

        res = svc.table("national_jamb_floor").select("*").eq("year", target_year).limit(1).execute()
        if not res.data:
            return ResponseModel(data=_coming_soon(f"Universal JAMB floor for {target_year} is not published in this dataset yet."))
        return ResponseModel(data=_real(JambFloorOut(**res.data[0]).model_dump()))
    except Exception as exc:
        log.error("admission get_floor failed", error=str(exc))
        return ResponseModel(data=_coming_soon("JAMB floor temporarily unavailable."))


# ── 3. Programme × School Cut-offs ────────────────────────────

@router.get("/cutoffs", response_model=ResponseModel)
async def get_cutoffs(
    school_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    year: Optional[int] = None,
    form: Optional[Literal["UTME", "DE"]] = None,
):
    """Cut-offs for university programmes. At least one filter required."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        target_year = year or _active_snapshot_year(svc)
        if not target_year:
            return ResponseModel(data=_coming_soon("No admission data year available."))

        if not school_id and not programme_id:
            return ResponseModel(data=_coming_soon("Choose a programme or university before viewing admission cycle data."))

        query = (
            svc.table("programme_school_cutoff")
            .select("*, schools(name), programmes(name)")
            .eq("year", target_year)
        )
        if school_id:
            query = query.eq("school_id", school_id)
        if programme_id:
            query = query.eq("programme_id", programme_id)
        if form:
            query = query.eq("form", form)

        res = query.order("schools(name)").limit(200).execute()
        items = []
        for r in (res.data or []):
            items.append(ProgrammeSchoolCutoffOut(
                id=r["id"],
                schoolId=r["school_id"],
                schoolName=r.get("schools", {}).get("name") or "Unknown",
                programmeId=r["programme_id"],
                programmeName=r.get("programmes", {}).get("name") or "Unknown",
                year=r["year"],
                aggregateCutoff=r.get("aggregate_cutoff"),
                jambCutoff=r.get("jamb_cutoff"),
                form=r["form"],
                sourceUrl=r["source_url"],
                verifiedAt=r.get("verified_at"),
                dataDate=r["created_at"],
            ).model_dump())

        notice = None
        if not items:
            notice = f"No admission cycle rows found for {target_year} with the selected filters."
        return ResponseModel(data=_real(items, notice=notice, sources=["school_portal", "jamb_brochure", "news"]))
    except Exception as exc:
        log.error("admission get_cutoffs failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Cut-offs temporarily unavailable."))


# ── 4. School Aggregate Formula ──────────────────────────────

@router.get("/formula", response_model=ResponseModel)
async def get_school_formula(school_id: str, year: Optional[int] = None):
    """How a university calculates aggregate (JAMB% + O'level%)."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        target_year = year or _active_snapshot_year(svc)
        if not target_year:
            return ResponseModel(data=_coming_soon("No admission data year available."))

        res = svc.table("school_aggregate_formula").select("*, schools(name)").eq("school_id", school_id).eq("year", target_year).limit(1).execute()
        if not res.data:
            return ResponseModel(data=_coming_soon(f"No aggregate formula published for this university in {target_year}."))
        r = res.data[0]
        # `created_at` is NOT a column on school_aggregate_formula — reading it
        # raised KeyError on every row, so this endpoint always answered
        # "Formula temporarily unavailable" despite 17 rows being present.
        # `schools` is also None (not {}) when the embed misses, so .get(...)
        # with a {} default still returned None and then threw on .get("name").
        school = r.get("schools") or {}
        return ResponseModel(data=_real(SchoolAggregateFormulaOut(
            id=r["id"],
            schoolId=r["school_id"],
            schoolName=school.get("name") or "Unknown",
            year=r["year"],
            jambWeight=float(r["jamb_weight"]),
            olevelWeight=float(r["olevel_weight"]),
            description=r.get("description"),
            sourceUrl=r.get("source_url"),
        ).model_dump()))
    except Exception as exc:
        log.error("admission get_formula failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Formula temporarily unavailable."))


# ── 5. Course Competitiveness (National, Faculty-Level) ──────

@router.get("/competitiveness", response_model=ResponseModel)
async def get_competitiveness(year: Optional[int] = None, broad_course: Optional[str] = None):
    """National broad-course competitiveness (e.g., Medicine ~1:5). Faculty-level only."""
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        target_year = year or _active_snapshot_year(svc)
        if not target_year:
            return ResponseModel(data=_coming_soon("No admission data year available."))

        res = (
            svc.table("course_competitiveness")
            .select("*")
            .eq("year", target_year)
            .order("broad_course")
            .execute()
        )
        rows = res.data or []

        # Match in BOTH directions. Callers pass the student's JAMB name
        # ("Medicine and Surgery (Human Medicine)") while this table holds the
        # BROAD course ("Medicine"), so the old `broad_course ilike %q%` could
        # never match — the needle was longer than the haystack. The table is
        # ~20 rows per year, so filtering here costs nothing.
        if broad_course:
            needle = broad_course.strip().lower()
            rows = [
                r
                for r in rows
                if (bc := (r.get("broad_course") or "").strip().lower())
                and (bc in needle or needle in bc)
            ]

        items = [CourseCompetitivenessOut(**r).model_dump() for r in rows]
        notice = None
        if not items:
            notice = f"No competitiveness data for {target_year}."
        return ResponseModel(data=_real(items, notice=notice, sources=["JAMB_annual_report", "NBS"]))
    except Exception as exc:
        log.error("admission get_competitiveness failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Competitiveness temporarily unavailable."))


# ── 6. Admission Insight for JAMB-name → Domain flow (Phase 6 integration) ──

@router.get("/jamb/{jamb_name:path}/insight", response_model=ResponseModel)
async def jamb_admission_insight(jamb_name: str):
    """
    Given a JAMB name, check if any of its mapped programmes have cut-off data.
    Used by career/jamb/{name}/domains to add admissionInsight badge.
    """
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        target_year = _active_snapshot_year(svc)
        if not target_year:
            return ResponseModel(data=_real(AdmissionInsightOut(hasCutoffData=False, year=0, label="No admission data compiled", programmeCount=0).model_dump()))

        # Find programmes matching this JAMB name pattern
        prog_res = svc.table("programmes").select("id").ilike("name", f"%{jamb_name}%").execute()
        prog_ids = [p["id"] for p in (prog_res.data or [])]

        if not prog_ids:
            return ResponseModel(data=_real(AdmissionInsightOut(hasCutoffData=False, year=target_year, label="No matching programmes", programmeCount=0).model_dump()))

        cutoff_res = svc.table("programme_school_cutoff").select("programme_id", count="exact").eq("year", target_year).in_("programme_id", prog_ids).execute()
        count = cutoff_res.count if hasattr(cutoff_res, "count") and cutoff_res.count is not None else len(cutoff_res.data or [])

        return ResponseModel(data=_real(AdmissionInsightOut(
            hasCutoffData=count > 0,
            year=target_year,
            label=f"{count} programme(s) with {target_year} cut-off data" if count else f"No {target_year} cut-off data yet",
            programmeCount=count,
        ).model_dump()))
    except Exception as exc:
        log.error("admission jamb_insight failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Admission insight unavailable."))


# ── 7. School / programme search (onboarding pickers) ─────────

def _university_registry(svc) -> list[dict]:
    registry_key = "admission:university-registry:v6"
    registry = get_json(registry_key)
    if not isinstance(registry, list):
        registry = svc.table("schools").select("id, name, institution_type").eq(
            "institution_type", "university"
        ).order("name").limit(1200).execute().data or []
        set_json(registry_key, registry, REFERENCE_TTL_SECONDS)
    return registry


@router.get("/schools", response_model=ResponseModel)
async def search_schools(
    q: Optional[str] = Query(None),
    limit: int = Query(20),
    institution_type: Optional[str] = Query(None),
):
    """Typeahead over known schools, filtered to universities by default.

    Used by onboarding school pickers. Returns a lightweight list
    [{id, name, institutionType}] and accepts free-text fallback client-side.
    Universities follow the approved list in university_names.py.
    """
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        selected_type = institution_type or "university"
        query_text = (q or "").strip().lower()
        result_key = f"admission:schools:v7:{selected_type}:{query_text}:{min(limit, 50)}"
        cached_items = get_json(result_key)
        if isinstance(cached_items, list) and cached_items:
            return ResponseModel(data=_real(cached_items))
        # Keep the typeahead usable during a rolling schema deployment. The
        # original schools table predates the address columns; fetch the
        # identity fields first and enrich locations below when those columns
        # are available.
        query = svc.table("schools").select("id, name, institution_type").eq("institution_type", selected_type)
        if selected_type == "university":
            # Use the indexed name search first. Loading the entire university
            # registry for every keystroke made typeahead time out on populated
            # projects. The bounded registry is needed for full names, short
            # names and second spellings.
            rows = (
                query.ilike("name", f"%{q}%").order("name").limit(min(limit, 50)).execute().data or []
            ) if q else []
            registry = _university_registry(svc)
            # Merge both, so a place query such as `lagos` can return LASU and
            # UNILAG, and a school added since the registry was read is found.
            merged = {str(row["id"]): row for row in [*rows, *registry] if row.get("id") and row.get("name")}
            rows = _university_options(list(merged.values()), q or "")
        else:
            if q:
                query = query.ilike("name", f"%{q}%")
            rows = query.order("name").limit(min(limit, 50)).execute().data or []
        rows = rows[: min(limit, 50)]
        # Address is useful disambiguation, but it is additive to the older
        # registry schema. Never make a search fail merely because the
        # address migration has not reached this instance yet.
        metadata = {}
        school_ids = [r.get("id") for r in rows if r.get("id")]
        if school_ids:
            try:
                metadata_rows = svc.table("schools").select(
                    "id, address, city, state, country"
                ).in_("id", school_ids).execute().data or []
                metadata = {str(r.get("id")): r for r in metadata_rows}
            except Exception as exc:  # noqa: BLE001
                log.info("admission school address enrichment unavailable", error=str(exc))
        items = [
            {
                "id": r["id"],
                "name": r["name"],
                "institutionType": r.get("institution_type") or "university",
                "address": (metadata.get(str(r.get("id"))) or {}).get("address") or r.get("address"),
                "city": (metadata.get(str(r.get("id"))) or {}).get("city") or r.get("city"),
                "state": (metadata.get(str(r.get("id"))) or {}).get("state") or r.get("state"),
                "country": (metadata.get(str(r.get("id"))) or {}).get("country") or r.get("country"),
            }
            for r in rows
        ]
        set_json(result_key, items, SEARCH_TTL_SECONDS)
        return ResponseModel(data=_real(items))
    except Exception as exc:
        log.error("admission search_schools failed", error=str(exc))
        return ResponseModel(data=_coming_soon("School search temporarily unavailable."))


@router.get("/programmes", response_model=ResponseModel)
async def search_admission_programmes(q: Optional[str] = Query(None), limit: int = Query(20)):
    """Typeahead over programmes that have published cut-offs in the active year.

    Used by the onboarding "intended programme" picker so students only see
    programmes we can actually show admission data for.
    """
    try:
        svc = db.get_service_client().schema(_SCHEMA)
        # Typeahead is a registry lookup. Admission snapshot/cut-off data is a
        # detail concern and must never make programme names unsearchable.
        query = svc.table("programmes").select("id, name, discipline, institution_type")
        if q:
            query = query.ilike("name", f"%{q}%")
        res = query.order("name").limit(min(limit, 50)).execute()
        items = [
            {
                "id": r["id"],
                "name": r["name"],
                "discipline": r.get("discipline"),
                "institutionType": r.get("institution_type") or "university",
            }
            for r in (res.data or [])
            if (r.get("institution_type") or "university") == "university"
        ]
        return ResponseModel(data=_real(items))
    except Exception as exc:
        log.error("admission search_programmes failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Programme search temporarily unavailable."))
