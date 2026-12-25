# ============================================================
# Sifter LevelUp — Career Intelligence Routes
# READ stubs for the career-intelligence module.
#
# No data ships in this phase — every endpoint returns a
# `coming_soon` DataState envelope: {status, data, meta}.
# Paths, query params and return keys mirror src/types/career.ts
# (the canonical contract). Real NCE/CCMAS rows are imported
# later with zero UI changes.
#
# Public (READ):
#   GET /api/career/programmes               — search (q, institution_type)
#   GET /api/career/programmes/{programme_id}
#   GET /api/career/domains/{domain_id}
#   GET /api/career/roles/{role_id}
#   GET /api/career/opportunities            — filter (programme_id, domain_id, institution_type)
#
# User-owned (auth required, READ-only for now):
#   GET/POST/DELETE /api/career/saved
#   GET/POST        /api/career/notes
#   GET/POST/DELETE /api/career/subscriptions
# ============================================================
from functools import lru_cache
from typing import Any, Optional
import re
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from postgrest.exceptions import APIError

from auth import Auth, _error_code, _is_missing_table
from career_plans import is_plan_type
from database import db
from logger import log
from models import ResponseModel
from programme_names import plain_programme_name
from skill_matching import LISTED, SkillMatcher, search_texts, share_of
from d078_guided_areas import (
    d078_guided_area_data,
    d078_guided_area_names,
    d078_role_label_matches,
    d078_role_routes_for_key,
    d078_routed_role_keys,
    is_d078_area_id,
)
from routes.admission_routes import _university_registry
from routes.student_pipeline_routes import (
    _is_js, _known_jamb_programme_labels, _looks_like_programme_label, _same_university,
)
from d078_guided_content import (
    d078_area_context_items,
    d078_area_tool_options,
    d078_domain_context_items,
    d078_sociology_programme_themes,
    d078_role_context_items,
    merge_d078_context_items,
)
from university_names import is_known
from university_search import university_options

router = APIRouter(prefix="/api/career", tags=["career"])

_SCHEMA = "skillup_dev"
_MIN_PUBLIC_QUERY_LEN = 2
_PUBLIC_SEARCH_LIMIT = 20
_PROGRAMME_SEARCH_LIMIT = 25
_SEARCH_GROUP_READ_LIMIT = 200
_SEARCH_CARD_COLUMNS = (
    "id, context_level, context_key, domain_key, item_type, name, theme_label, "
    "priority, expected_output, guidance_owner, data_state, claim_review_state, "
    "claim_evidence, link_state, link_url, link_source_reference, link_accessed_at, link_evidence"
)
_STUDENT_CONTEXT_LEVELS = {"programme", "domain", "subgroup", "role"}
_STUDENT_HIDDEN_DATA_STATES = {
    "review_only",
    "review_required",
    "excluded",
    "audit_only",
    "not_established",
    "unresolved",
    "unverified",
}
_SEARCH_INTENT_COPY = {
    "programme_guidance": (
        "Find a programme",
        "Start with the programme preview, then choose a university and review its requirements.",
    ),
    "university_requirements": (
        "Check a university",
        "Review the university's programmes, location, and admission requirements.",
    ),
    "career_exploration": (
        "Understand a domain or role",
        "Follow the field from domain to subgroup and role, including what to learn next.",
    ),
    "skills_and_tools": (
        "Find skills or tools",
        "See what each item does in its domain, subgroup, or role context.",
    ),
    "opportunities": (
        "Find opportunities",
        "Review relevant opportunities, eligibility, and the next action.",
    ),
}


def _search_intent_copy(intent_key: Optional[str], user_type: Optional[str]) -> Optional[dict[str, str]]:
    """Return plain-language search guidance for the selected persona.

    A current undergraduate is already enrolled, so programme and university
    searches must lead to learning-to-career guidance rather than an admission
    requirements decision.
    """
    if not intent_key or intent_key not in _SEARCH_INTENT_COPY:
        return None
    if user_type == "student" and intent_key == "programme_guidance":
        return {
            "label": "Find your programme",
            "guidance": "See what your programme teaches, then follow it through domains, subgroups, roles, and what to learn next.",
        }
    if user_type == "student" and intent_key == "university_requirements":
        return {
            "label": "Explore your university",
            "guidance": "See the programmes connected to your university and open one to follow its career guidance.",
        }
    label, guidance = _SEARCH_INTENT_COPY[intent_key]
    return {"label": label, "guidance": guidance}
_CERT_LIFECYCLE_OVERRIDES = {
    "tensorflow developer certificate": {
        "credential_type": "certification_or_qualification",
        "availability_status": "temporarily_unavailable",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": True,
        "availability_note": "The provider has closed the exam while evaluating the next step. Existing credentials remain valid for three years from the date passed. Check the provider for a future route.",
        "official_url": "https://www.tensorflow.org/certificate",
        "status_source_url": "https://www.tensorflow.org/certificate",
    },
    "aws certified machine learning specialty": {
        "credential_type": "certification_or_qualification",
        "availability_status": "retired",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": False,
        "availability_note": "AWS retired this exam on 31 March 2026. Existing certifications remain active for three years from the date earned. New learners should consider AWS Certified Machine Learning Engineer - Associate.",
        "official_url": "https://aws.amazon.com/certification/certified-machine-learning-specialty/",
        "status_source_url": "https://aws.amazon.com/certification/certified-machine-learning-specialty/",
        "replacement_name": "AWS Certified Machine Learning Engineer - Associate",
        "replacement_url": "https://aws.amazon.com/certification/certified-machine-learning-engineer-associate/",
    },
    "microsoft certified azure data engineer associate": {
        "credential_type": "certification_or_qualification",
        "availability_status": "retired",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": False,
        "availability_note": "Microsoft retired this certification and its renewal assessment on 31 March 2025. Existing badges may remain valid until their individual expiry, but new learners should use the current Microsoft Fabric data-engineering route.",
        "official_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-data-engineer/renew/",
        "status_source_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-data-engineer/renew/",
        "replacement_name": "Microsoft Certified: Fabric Data Engineer Associate",
        "replacement_url": "https://learn.microsoft.com/en-us/credentials/certifications/fabric-data-engineer-associate/",
    },
    "microsoft certified azure ai engineer associate": {
        "credential_type": "certification_or_qualification",
        "availability_status": "retired",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": False,
        "availability_note": "Microsoft retired this certification on 30 June 2026. Existing credentials follow Microsoft's retirement and expiry rules; new learners should use the current Azure AI applications and agents route.",
        "official_url": "https://learn.microsoft.com/en-us/credentials/support/credential-retirement",
        "status_source_url": "https://learn.microsoft.com/en-us/credentials/support/credential-retirement",
        "replacement_name": "Microsoft Certified: Azure AI Apps and Agents Developer Associate",
        "replacement_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-ai-apps-and-agents-developer-associate",
    },
    "microsoft certified azure developer associate": {
        "credential_type": "certification_or_qualification",
        "availability_status": "retired",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": False,
        "availability_note": "Microsoft retired this certification on 31 July 2026. Existing credentials follow Microsoft's retirement and expiry rules; new learners should use the current Azure AI cloud developer route where it matches their goal.",
        "official_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-developer/renew/",
        "status_source_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-developer/renew/",
        "replacement_name": "Microsoft Certified: Azure AI Cloud Developer Associate",
        "replacement_url": "https://learn.microsoft.com/en-us/credentials/certifications/azure-ai-cloud-developer-associate/",
    },
    "salesforce certified associate retail crm adjacent": {
        "credential_type": "certification_or_qualification",
        "availability_status": "superseded",
        "current_recommendation": False,
        "retain_in_catalogue": True,
        "reopen_possible": False,
        "availability_note": "Salesforce now presents this entry-level route as Salesforce Certified Platform Foundations. The older Associate name is retained as historical identity, while new learners should follow the current Platform Foundations route.",
        "official_url": "https://trailhead.salesforce.com/en/credentials/associate",
        "status_source_url": "https://trailhead.salesforce.com/en/credentials/associate",
        "replacement_name": "Salesforce Certified Platform Foundations",
        "replacement_url": "https://trailhead.salesforce.com/en/credentials/associate",
    },
}


def _coming_soon(notice: Optional[str] = None) -> dict:
    """Return a `coming_soon` DataState envelope mirroring career.ts comingSoon()."""
    return {
        "status": "coming_soon",
        "data": None,
        "meta": ({"notice": notice} if notice else None),
    }


def _real(data: Any, notice: Optional[str] = None) -> dict:
    """Return a `real` DataState envelope mirroring career.ts real()."""
    return {
        "status": "real",
        "data": data,
        "meta": ({"notice": notice} if notice else None),
    }


def _failure(exc: Exception) -> dict:
    """What the log says about a failed read. A database message can repeat what was typed."""
    return {"error_type": type(exc).__name__, "error_code": _error_code(exc)}


def _only_if_not_created(layer: str, exc: Exception) -> None:
    """Go on without an optional layer only when its migration is not applied yet.

    Then the database says that the table or column does not exist. Any other
    failure is raised again, for the page's own "temporarily unavailable" answer:
    a page without the layer would look complete.
    """
    if not _is_missing_table(exc) and _error_code(exc) != "42703":
        log.warning("optional career layer could not be read", layer=layer, **_failure(exc))
        raise exc
    log.debug("optional career layer is not in this database", layer=layer, **_failure(exc))


def _svc():
    """Service client scoped to the career schema."""
    return db.get_service_client().schema(_SCHEMA)


def _paged_rows(query_factory, *, page_size: int = 1000) -> list[dict]:
    """Read a PostgREST collection without silently truncating the graph.

    The skills matcher is an exhaustive lookup surface.  A plain ``limit``
    would make the first page of tools, certifications, or context items look
    like the complete catalogue, so the matcher uses this bounded paginator.
    Pages continue until the server returns an empty one: a short page can also
    mean that the server allows fewer rows a page than asked for. There is no
    product row cap: a valid later-page graph item must remain discoverable.

    Each page is its own request, and without a unique order the database may
    skip or repeat rows between pages. So pages follow ``id``, the primary key
    of every table read here, and each starts after the last id already read:
    asking for an offset instead makes the database sort all the rows again for
    every page. The select must name ``id``, and must not set its own order.
    """
    rows: list[dict] = []
    while True:
        query = query_factory(len(rows), len(rows) + page_size - 1).order("id").limit(page_size)
        batch = (query.gt("id", rows[-1]["id"]) if rows else query).execute().data or []
        if not batch:
            return rows
        rows.extend(batch)


def _published_elite_entity_ids(entity_level: str) -> set[str]:
    """Return only explicitly published elite records.

    The legacy ``elite_domain`` and ``elite_flag`` columns are retained as
    audit inputs, but they are not publication evidence. During a rolling
    migration this helper safely returns an empty set until the evidence-gate
    table exists and contains a published review.
    """
    try:
        rows = (
            _svc().table("elite_evidence_reviews")
            .select("entity_id, domain_id, entity_level")
            .eq("entity_level", entity_level)
            .eq("decision", "published")
            .execute().data or []
        )
        ids: set[str] = set()
        for row in rows:
            # Keep the boundary explicit for older mocked/legacy clients that
            # may ignore the PostgREST filters above.
            if row.get("entity_level") and row.get("entity_level") != entity_level:
                continue
            if "entity_level" not in row:
                continue
            for key in ("entity_id", "domain_id"):
                if row.get(key):
                    ids.add(str(row[key]))
        return ids
    except Exception as exc:  # noqa: BLE001
        log.debug("elite evidence gate unavailable", entity_level=entity_level, error=str(exc))
        return set()


def _clean_public_query(q: Optional[str]) -> str:
    """Normalize public search text and remove wildcard characters.

    Public career endpoints are intentionally sliced search endpoints, not bulk
    export endpoints. Removing `%` and `_` prevents wildcard-only scraping; the
    database API reads `*` as `%`, and a backslash would change the character
    after it.
    """
    return re.sub(r"[%_*\\]", "", q or "").strip()


def _search_terms(term: str) -> tuple[str, str]:
    """Return the subject and institution parts of a natural-language query.

    This keeps searches such as ``Computer Science at UNILAG`` coherent: the
    career catalogue receives ``Computer Science`` while the university group
    receives ``UNILAG``. Descriptors such as ``roles`` and ``universities`` are
    not treated as entity names.
    """
    parts = re.split(r"\s+(?:at|in|for|near)\s+", term, maxsplit=1, flags=re.IGNORECASE)
    subject = parts[0].strip()
    institution = parts[1].strip() if len(parts) > 1 else term
    subject = re.sub(
        r"\b(programme|programmes|university|universities|role|roles|skill|skills|tool|tools|job|jobs)\b$",
        "",
        subject,
        flags=re.IGNORECASE,
    ).strip()
    if not subject:
        subject = institution if len(parts) > 1 else term
    return subject, institution


@lru_cache(maxsize=2048)
def _is_programme_label(name: str, labels: tuple[str, ...]) -> bool:
    """The check of the programme pages, kept for each name because it is slow."""
    return _looks_like_programme_label(name, None, list(labels))


def _search_universities(svc: Any, term: str, read) -> list[dict]:
    """The universities the admission search offers for this term, best first, with full names.

    They follow the approved list in university_names.py. Another stored name that is only
    part of a programme title is left out, as in the university lists of the programme pages.
    A typing mistake is not guessed at here, because the term can be about anything.
    """
    rows = read(
        "universities",
        lambda: svc.table("schools").select("id, name, institution_type")
        .eq("institution_type", "university").ilike("name", f"%{term}%").order("name")
        .limit(_SEARCH_GROUP_READ_LIMIT),
    )
    try:
        rows += _university_registry(svc)
    except Exception as exc:  # noqa: BLE001
        log.warning("optional career search group unavailable", group="universities", error_type=type(exc).__name__)
    options = university_options(
        list({str(row["id"]): row for row in rows if row.get("id") and row.get("name")}.values()),
        term, mistakes=False,
    )
    labels = tuple(_known_jamb_programme_labels(svc)) if options else ()
    found = [row for row in options if is_known(row["name"]) or not _is_programme_label(row["name"], labels)]
    return [
        {"id": row["id"], "name": row["name"], "institutionType": row.get("institution_type") or "university"}
        for row in found[:_PUBLIC_SEARCH_LIMIT]
    ]


def _own_programme_name(value: Any) -> str:
    return plain_programme_name(str(value or "").strip()) or ""


def _plain_name(value: Any) -> str:
    """A name without its capitals, spacing and punctuation (exactMatchFirst.ts)."""
    return re.sub(r"[\W_]+", " ", str(value or "").casefold()).strip()


def _offered_jamb_ids(svc: Any, school_id: str) -> set[str]:
    """The JAMB programmes of one university; none when they cannot be read."""
    try:
        rows = (
            svc.table("school_programmes")
            .select("jamb_programme_id")
            .in_("school_id", _same_university(svc).row_ids(school_id))
            .execute()
        ).data or []
        return {str(row["jamb_programme_id"]) for row in rows if row.get("jamb_programme_id")}
    except Exception as exc:  # noqa: BLE001
        log.debug("undergraduate programme scope unavailable", error=str(exc))
        return set()


def _curriculum_ids(svc: Any, jamb_ids: set[str]) -> dict[str, set[str]]:
    """The curriculum programmes recorded for each of these JAMB programmes."""
    found: dict[str, set[str]] = {}
    if jamb_ids:
        for row in (
            svc.table("programme_mapping").select("jamb_programme_id, programme_id")
            .in_("jamb_programme_id", sorted(jamb_ids)).execute()
        ).data or []:
            if row.get("jamb_programme_id") and row.get("programme_id"):
                found.setdefault(str(row["jamb_programme_id"]), set()).add(str(row["programme_id"]))
    return found


def _same_name_distinction(row: dict) -> Optional[str]:
    """What tells JAMB programmes of one name apart, in the words of the programme page."""
    faculty, award = (str(row.get(key) or "").strip() for key in ("jamb_faculty", "degree_type"))
    parts = [part for part in (faculty and f"under {faculty}", award and f"as {award}") if part]
    return f"JAMB lists this one {', '.join(parts)}." if parts else None


def _search_programmes(svc: Any, terms: tuple[str, ...], school_id: Optional[str]) -> list[dict]:
    """Curriculum programmes and JAMB programmes whose name has the term, best first.

    They are two registers. A JAMB programme is left out only when the page of a
    listed curriculum programme with its very name shows it (or asks which of
    several is meant, see findJambProgramme in src/lib/programmeIdentity.ts);
    otherwise it is listed under its own id, which opens its own page.

    An undergraduate's search is anchored to the university recorded in their
    starting point (``school_id``): a national hit could open a course that
    their university does not offer. Nothing is listed when its offerings
    cannot be read.
    """
    # "Literature in English" is a name, not a subject at a place, so the whole
    # text is looked for as well as its first part. Spaces and hyphens may differ.
    typed = [_plain_name(term) for term in terms if _plain_name(term)]
    words = [[word for word in re.split(r"[\s\u2010-\u2014-]+", term) if word] for term in terms]
    likes = list(dict.fromkeys(f"%{'%'.join(parts)}%" for parts in words if parts))
    offered = _offered_jamb_ids(svc, school_id) if school_id else None
    if offered is not None and not offered:
        return []

    def named(table: str, columns: str, column: str, ids: Optional[set[str]]) -> list[dict]:
        rows: dict[str, dict] = {}
        for like in likes:
            query = svc.table(table).select(columns).ilike(column, like)
            if ids is not None:
                query = query.in_("id", sorted(ids))
            for row in query.order(column).limit(_SEARCH_GROUP_READ_LIMIT).execute().data or []:
                rows.setdefault(str(row.get("id")), row)
        # The words were looked for in their order; only names with nothing between them count.
        return [
            row for row in rows.values()
            if row.get("id") and row.get(column) and any(term in _plain_name(row[column]) for term in typed)
        ]

    curriculum_ids: Optional[set[str]] = None
    if offered is not None:
        try:
            curriculum_ids = set().union(*_curriculum_ids(svc, offered).values())
        except Exception as exc:  # noqa: BLE001
            log.debug("undergraduate programme scope unavailable", error=str(exc))
            curriculum_ids = set()
    catalogue = [] if curriculum_ids == set() else named(
        "programmes", "id, name, institution_type, discipline", "name", curriculum_ids,
    )
    jamb: list[dict] = []
    try:
        jamb = named("jamb_programmes", "id, jamb_name, jamb_faculty, degree_type", "jamb_name", offered)
    except Exception as exc:  # noqa: BLE001
        # The message of a database error can repeat what was typed.
        log.warning("optional career search group unavailable", group="jamb programmes", error_type=type(exc).__name__)
    recorded: Optional[dict[str, set[str]]] = None
    try:
        names = {_own_programme_name(row["name"]).casefold() for row in catalogue}
        recorded = _curriculum_ids(
            svc, {str(row["id"]) for row in jamb if str(row["jamb_name"]).strip().casefold() in names},
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("optional career search group unavailable", group="programme links", error_type=type(exc).__name__)

    by_name: dict[str, list[dict]] = {}
    for row in jamb:
        by_name.setdefault(str(row["jamb_name"]).strip().casefold(), []).append(row)
    shown: set[str] = set()
    linked: set[str] = set()
    found: list[dict] = []
    for row in catalogue:
        name = _own_programme_name(row["name"])
        same = by_name.get(name.casefold(), [])
        own = [item for item in same if str(row["id"]) in (recorded or {}).get(str(item["id"]), set())]
        # Without the links it is not known which of several this is, so all of them are listed.
        shown.update(str(item["id"]) for item in own or (same if recorded is not None or len(same) == 1 else []))
        if own:
            linked.add(str(row["id"]))
        # JAMB's spelling of the very same name, when it is not in capitals.
        spelling = next((str(item["jamb_name"]).strip() for item in same if not str(item["jamb_name"]).isupper()), name)
        found.append({
            "id": row["id"],
            "name": spelling,
            "institutionType": row.get("institution_type") or "university",
            "discipline": row.get("discipline"),
        })
    for row in jamb:
        if str(row["id"]) in shown:
            continue
        name = str(row["jamb_name"]).strip()
        found.append({
            "id": row["id"],
            "name": name,
            "institutionType": "university",
            "discipline": _same_name_distinction(row) if len(by_name[name.casefold()]) > 1 else None,
        })

    def order(row: dict) -> tuple:
        name = _plain_name(row["name"])
        # Of two curriculum programmes with one name, the one recorded for the JAMB programme is first.
        return (
            name not in typed, not name.startswith(tuple(typed)), name, str(row["id"]) not in linked,
            str(row["discipline"] or ""), str(row["id"]),
        )

    # Each register has its own places, so that names only JAMB lists push out no curriculum programme.
    found.sort(key=order)
    in_catalogue = {str(row["id"]) for row in catalogue}
    places = [
        [row for row in found if (str(row["id"]) in in_catalogue) is own][:_PUBLIC_SEARCH_LIMIT]
        for own in (True, False)
    ]
    return sorted([*places[0], *places[1]], key=order)


def _hidden_subgroup_ids(svc: Any, tool_rows: list[dict], read) -> set:
    """Areas of these tools that the domain page does not show."""
    ids = {row.get("subgroup_id") for row in tool_rows if row.get("subgroup_id")}
    if not ids:
        return set()
    shown = {
        row.get("id")
        for row in read(
            "tool areas",
            lambda: svc.table("domain_subgroups").select("id, data_state").in_("id", sorted(ids)),
        )
        if str(row.get("data_state") or "").strip().lower() not in {"review_only", "excluded", "audit_only"}
    }
    return ids - shown


def _student_programme_name(value: Any) -> Optional[str]:
    """Keep the exact source/JAMB programme name in student-facing output.

    Composite labels and slash-separated qualifiers are source identity. They
    must not be shortened or inferred into another programme name.
    """
    if value is None:
        return None
    raw = str(value).strip()
    if not raw:
        return None
    return raw


def _num(v: Any) -> Optional[float]:
    """Coerce a NUMERIC (which PostgREST may hand back as a string) to float."""
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _now_iso() -> str:
    """UTC now as an ISO-8601 string, for updated_at stamps."""
    return datetime.now(timezone.utc).isoformat()


def _date_str(v: Any) -> Optional[str]:
    """Render a DATE/datetime value as an ISO string, or None."""
    if v is None:
        return None
    return str(v)


def _student_data_state(row: dict) -> str:
    """Normalize the review/data state used by student-facing filters."""
    return str(row.get("data_state") or "").strip().casefold()


def _student_owned_source_row(row: dict, context_level: str) -> bool:
    """Return whether a row is explicitly owned by its student context.

    Career tables retain legacy, aggregate and review records beside the
    student contract.  A valid name or URL is not enough to promote one of
    those rows.  The owner must match the context level and the row must be
    explicitly source-backed; missing metadata therefore fails closed.
    """
    return (
        context_level in _STUDENT_CONTEXT_LEVELS
        and row.get("guidance_owner") == context_level
        and _student_data_state(row) == "source_backed"
        and _student_data_state(row) not in _STUDENT_HIDDEN_DATA_STATES
    )


def _student_context_item_visible(row: dict, context_level: str) -> bool:
    """Require checkpoint-level claim review and a verified learning link.

    Ownership/source-backed status only establishes where a record came from;
    it does not approve the explanation or its placement for learners. Missing
    claim/link metadata (including on older schemas) therefore fails closed.
    """
    if not _student_owned_source_row(row, context_level):
        return False
    if row.get("claim_review_state") != "approved":
        return False
    link_url = str(row.get("link_url") or "").strip()
    if (
        row.get("link_state") != "linked"
        or not re.match(r"^https://[^\s]+$", link_url, re.IGNORECASE)
        or not row.get("link_accessed_at")
        or not isinstance(row.get("link_source_reference"), dict)
        or not row.get("link_source_reference")
        or not isinstance(row.get("link_evidence"), dict)
        or not row.get("link_evidence")
    ):
        return False
    evidence = row.get("claim_evidence")
    claims = evidence.get("claims") if isinstance(evidence, dict) else None
    if not isinstance(claims, dict):
        return False
    required_claims = {"item_identity", "checkpoint_fit", "plain_meaning", "contextual_use"}
    if row.get("expected_output"):
        required_claims.add("expected_output")
    if context_level in {"subgroup", "role"} and row.get("priority"):
        required_claims.add("priority")
    for claim_key in required_claims:
        claim = claims.get(claim_key)
        if not isinstance(claim, dict):
            return False
        if not claim.get("source_references") or not claim.get("source_locators"):
            return False
    return True


def _skill_text(value: Any) -> list[str]:
    """Flatten the JSON/text shapes used by imported skills data."""
    if isinstance(value, str):
        # Older imports stored arrays as pipe-delimited text. Keep commas
        # inside a skill name intact; the pipe is the canonical legacy
        # separator used by the career tables.
        return [part.strip() for part in re.split(r"\s*\|\s*", value) if part.strip()]
    if isinstance(value, list):
        out: list[str] = []
        for item in value:
            if isinstance(item, str) and item.strip():
                out.append(item.strip())
            elif isinstance(item, dict):
                for key in ("skill", "name", "label", "term"):
                    if isinstance(item.get(key), str) and item[key].strip():
                        out.append(item[key].strip())
                        break
        return out
    return []


def _dedupe_strings(values: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for value in values:
        key = value.casefold()
        if key and key not in seen:
            seen.add(key)
            result.append(value)
    return result


def _student_role_skill_lists(role: dict) -> tuple[list[str], list[str]]:
    """Return the bounded role learning path, not the raw occupation dump.

    Seeded rows may carry the reviewed selection in source provenance. Older
    databases fall back to a conservative cap so a legacy role record cannot
    flood the student route with every occupational task or incidental duty.
    """
    provenance = role.get("source_provenance") if isinstance(role, dict) else None
    selection = role.get("student_skill_selection") if isinstance(role, dict) else None
    if not isinstance(selection, dict) and isinstance(provenance, dict):
        selection = provenance.get("student_skill_selection")
    if isinstance(selection, dict):
        selected_essential = _skill_text(
            selection.get("selectedEssential") or selection.get("essential")
        )
        selected_optional = _skill_text(
            selection.get("selectedOptional") or selection.get("optional")
        )
        if selected_essential or selected_optional:
            selected_essential = _dedupe_strings(selected_essential)[:12]
            essential_keys = {item.casefold() for item in selected_essential}
            selected_optional = [
                item for item in _dedupe_strings(selected_optional)
                if item.casefold() not in essential_keys
            ][:5]
            return selected_essential, selected_optional

    essential = _dedupe_strings(_skill_text(role.get("essential_skills")))[:12]
    essential_keys = {item.casefold() for item in essential}
    optional = [
        item for item in _dedupe_strings(_skill_text(role.get("optional_skills")))
        if item.casefold() not in essential_keys
    ][:5]
    return essential, optional


def _guidance_evidence(context: Any) -> dict:
    """Map checked context into safe student-facing evidence states.

    This deliberately does not expose demand scores, ranks, salaries or a
    licensing conclusion. The source-backed resolver already separates local
    Nigerian evidence from global enrichment; remote work needs its own signal
    and must not be inferred from either one.
    """
    value = context if isinstance(context, dict) else {}
    actual = value.get("actual_enrichment") or {}
    global_data = value.get("global_enrichment") or {}
    local_sources = value.get("source_summaries") or []
    global_sources = value.get("global_source_summaries") or []

    def evidence_sources(summaries: list[dict]) -> list[dict]:
        """Expose only labelled HTTPS source links owned by this evidence lens."""
        links: list[dict] = []
        seen: set[str] = set()
        for summary in summaries:
            if not isinstance(summary, dict):
                continue
            label = str(summary.get("name") or summary.get("id") or "Source").strip()
            urls = summary.get("urls") or []
            if isinstance(urls, str):
                urls = [urls]
            for url in urls:
                if not isinstance(url, str) or not url.startswith("https://") or url in seen:
                    continue
                seen.add(url)
                links.append({
                    "id": str(summary.get("id") or url),
                    "label": label,
                    "url": url,
                })
        return links
    local_items = sum(
        len(actual.get(key) or [])
        for key in ("skills", "tools", "competencies", "certifications", "regulatory_requirements")
    )
    global_items = sum(
        len(global_data.get(key) or [])
        for key in ("skills", "tools", "competencies", "certifications", "regulatory_requirements")
    )

    if local_items:
        nigeria_state = "source_backed"
        nigeria_explanation = "Checked Nigerian professional, sector or regulatory evidence is available for this route."
    elif local_sources:
        nigeria_state = "context_only"
        nigeria_explanation = "Nigerian professional or sector context is available, but a role-level requirement is not established."
    else:
        nigeria_state = "not_available"
        nigeria_explanation = "No checked Nigerian context is attached to this route yet."

    if global_items:
        global_state = "source_backed"
        global_explanation = "Separate international occupational or professional evidence is available."
    elif value.get("global_profile_ids"):
        global_state = "context_only"
        global_explanation = "A global role-family context is available; it is not a local demand or licensing claim."
    else:
        global_state = "not_available"
        global_explanation = "No separate global evidence is attached to this route yet."

    return {
        "nigeria": {
            "state": nigeria_state,
            "explanation": nigeria_explanation,
            "sourceCount": len(local_sources),
            "sources": evidence_sources(local_sources),
        },
        "remote": {
            "state": "not_available",
            "explanation": "A remote-work signal is not attached here; it must be verified separately rather than inferred from global evidence.",
        },
        "global": {
            "state": global_state,
            "explanation": global_explanation,
            "sourceCount": len(global_sources),
            "sources": evidence_sources(global_sources),
        },
        "limitations": [
            "These signals explain evidence scope; they do not claim current vacancy volume, salary or automatic licensing.",
        ],
    }


# ── Enrichment-aware row mappers (Phase 9) ────────────────────
# Each emits the camelCase shape declared in src/types/career.ts:
#   CertificationV2Enriched, ToolV2Enriched.

def _cert(row: dict) -> dict:
    """Map a domain_certifications row → CertificationV2Enriched (camelCase)."""
    key = re.sub(r"[^a-z0-9]+", " ", str(row.get("name") or "").lower()).strip()
    override = _CERT_LIFECYCLE_OVERRIDES.get(key) or {}
    market_scope = row.get("market_scope")
    if not market_scope:
        market_scope = "nigeria" if row.get("region") == "nigeria" else "global" if row.get("region") == "global" else "not_established"
    market_note = {
        "nigeria": "Nigerian pathway or professional context is recorded. Check the specific role and current issuer requirements.",
        "global": "Global pathway is recorded. Nigerian usefulness is not automatically established by this row; check local role or regulator context.",
        "nigeria_and_global": "Both Nigerian and global evidence are recorded. If you plan to work locally, check the Nigerian pathway first.",
        "not_established": "The current evidence does not establish a specific Nigerian or global market scope.",
    }.get(market_scope)
    return {
        "name": row.get("name"),
        "body": row.get("body"),
        "region": row.get("region"),
        "marketScope": market_scope,
        "marketNote": market_note,
        "level": row.get("level"),
        "gateReason": row.get("gate_reason"),
        "sourceConfidence": row.get("source_confidence"),
        "dataState": row.get("data_state") or "source_backed",
        "guidanceOwner": row.get("guidance_owner"),
        "reviewStatus": row.get("review_status"),
        "ownershipScope": row.get("ownership_scope"),
        # Phase 9 enrichment
        "officialUrl": override.get("official_url") or row.get("official_url"),
        "seniorityTier": row.get("seniority_tier"),
        "tierType": row.get("tier_type"),
        "price": _num(row.get("price")),
        "currency": row.get("currency"),
        "priceAsOf": _date_str(row.get("price_as_of")),
        "priceSource": row.get("price_source"),
        # Evergreen lifecycle fields. A retained record is not necessarily a
        # currently actionable recommendation (for example, a closed exam).
        "credentialType": override.get("credential_type") or row.get("credential_type"),
        "availabilityStatus": override.get("availability_status") or row.get("availability_status") or "active",
        "currentRecommendation": override.get("current_recommendation") if "current_recommendation" in override else row.get("current_recommendation", True),
        "retainInCatalogue": override.get("retain_in_catalogue") if "retain_in_catalogue" in override else row.get("retain_in_catalogue", True),
        "reopenPossible": override.get("reopen_possible") if "reopen_possible" in override else row.get("reopen_possible"),
        "availabilityNote": override.get("availability_note") or row.get("availability_note"),
        "statusSourceUrl": override.get("status_source_url") or row.get("status_source_url"),
        "statusCheckedAt": _date_str(row.get("status_checked_at")) or override.get("status_checked_at") or ("2026-09-04" if override else None),
        "replacementName": override.get("replacement_name") or row.get("replacement_name"),
        "replacementUrl": override.get("replacement_url") or row.get("replacement_url"),
    }


def _tool(row: dict) -> dict:
    """Map a domain_tools row → ToolV2Enriched (camelCase).

    Labour-market demand fields are intentionally not exposed until a
    source-backed ingestion pipeline is available. The taxonomy seed's
    ``hot``/``in_demand`` values are not current market evidence.
    """
    return {
        "tool": row.get("tool_name"),
        "group": row.get("tool_group"),
        "roleFreq": row.get("role_freq"),
        "source": row.get("source"),
        "elementName": row.get("element_name"),
        "elementId": row.get("element_id"),
        "purposeKey": row.get("purpose_key"),
        "purposeLabel": row.get("purpose_label"),
        "purposeDescription": row.get("purpose_description"),
        "purposeSource": row.get("purpose_source") or {},
        "sourceConfidence": row.get("source_confidence"),
        "dataState": row.get("data_state"),
        "sourceProvenance": row.get("source_provenance") or {},
        "guidanceOwner": row.get("guidance_owner"),
        "toolUrl": row.get("tool_url"),
    }


def _tool_groups(rows: list[dict], resource_urls: Optional[dict[str, str]] = None) -> dict:
    """Split tool rows into distinctive/common ToolGroups(Enriched)."""
    distinctive: list[dict] = []
    common: list[dict] = []
    for r in rows or []:
        tool_name = str(r.get("tool_name") or "").strip().casefold()
        mapped = _tool({
            **r,
            "tool_url": r.get("tool_url") or (resource_urls or {}).get(tool_name),
        })
        if r.get("tool_group") == "distinctive":
            distinctive.append(mapped)
        else:
            common.append(mapped)
    return {"distinctive": distinctive, "common": common}


_NON_ACTIONABLE_TOOL_NAMES = {
    "facebook",
    "instagram",
    "whatsapp",
    "mozilla firefox",
    "google chrome",
    "safari",
    # Source taxonomy/category labels are useful for audit, but they are not
    # named tools a student can choose to learn.
    "microsoft office software",
    "office suite software",
    "spreadsheet software",
    "analytical or scientific software",
    "development environment software",
    "data base management system software",
    "data base user interface and query software",
    "enterprise application integration software",
    "project management software",
    "web platform development software",
    "business intelligence and data analysis software",
    "object or component oriented development software",
    "content workflow software",
}

# These are useful occupational evidence for staff review, but they are not
# meaningful D078 student choices when they appear only because an occupation
# happened to list them. Named analysis/database tools such as Excel and Access
# remain eligible when an explicit reviewed D078 overlay owns them.
_D078_REVIEW_ONLY_TOOL_NAMES = {
    "microsoft office",
    "microsoft office software",
    "microsoft word",
    "microsoft powerpoint",
    "microsoft outlook",
    "microsoft teams",
}
_D078_REVIEW_ONLY_TOOL_CATEGORIES = {
    "office suite software",
    "word processing software",
    "presentation software",
    "electronic mail software",
}


def _dedupe_tool_rows(rows: list[dict]) -> list[dict]:
    """Keep one deterministic student row per named tool in a scope."""
    seen: set[str] = set()
    result: list[dict] = []
    for row in rows or []:
        key = str(row.get("tool_name") or "").strip().casefold()
        if not key or key in seen:
            continue
        seen.add(key)
        result.append(row)
    return result


def _is_legacy_occupation_url(value: Any) -> bool:
    """Recognise legacy O*NET destinations that are staff evidence only."""
    if not isinstance(value, str):
        return False
    lowered = value.strip().casefold()
    return "onetonline.org" in lowered or "onetcenter.org" in lowered


def _student_source_links(value: Any) -> list[dict]:
    """Keep non-legacy work-profile links without deleting audit provenance."""
    links: list[dict] = []
    for item in value or []:
        if not isinstance(item, dict):
            continue
        urls = [item.get(key) for key in ("url", "source_url", "href")]
        if not any(isinstance(url, str) and url.strip() for url in urls):
            continue
        if any(_is_legacy_occupation_url(url) for url in urls):
            continue
        links.append(item)
    return links


def _student_source_provenance(value: Any) -> dict:
    """Remove legacy occupation-source fields from student payloads.

    O*NET/occupation identifiers remain staff evidence.  The student route may
    retain non-sensitive review metadata, but it must not expose fields that
    reconstruct a legacy O*NET destination or source-link inventory.
    """
    if not isinstance(value, dict):
        return {}
    blocked = {"onet", "onetonline", "onetcenter", "onet_occupation_codes", "onetoccupationcodes", "source_links"}

    def clean(item: Any) -> Any:
        if isinstance(item, dict):
            return {
                key: clean(child)
                for key, child in item.items()
                if str(key).casefold().replace("-", "_") not in blocked
                and "onetonline.org" not in str(child).casefold()
                and "onetcenter.org" not in str(child).casefold()
            }
        if isinstance(item, list):
            return [clean(child) for child in item]
        if isinstance(item, str) and _is_legacy_occupation_url(item):
            return None
        return item

    output = clean(value)
    return output if isinstance(output, dict) else {}


def _student_domain_description(domain: dict) -> tuple[Optional[str], list[dict]]:
    """Expose a domain description only when its exact wording is source-backed."""
    description = str(domain.get("description") or "").strip()
    provenance = domain.get("source_provenance") or {}
    orientation = provenance.get("student_orientation") if isinstance(provenance, dict) else {}
    claim = orientation.get("domainDescriptionEvidence") if isinstance(orientation, dict) else {}
    if (
        not description
        or not isinstance(claim, dict)
        or str(claim.get("reviewState") or "").casefold() != "approved"
        or str(claim.get("claim") or "").strip() != description
    ):
        return None, []
    sources = []
    for source in claim.get("sources") or []:
        if not isinstance(source, dict):
            continue
        url = str(source.get("url") or "").strip()
        if not url.startswith("https://") or not source.get("title") or not source.get("locator"):
            continue
        sources.append({
            "title": source.get("title"),
            "shortLabel": source.get("shortLabel") or source.get("title"),
            "url": url,
            "locator": source.get("locator"),
            "supports": source.get("supports"),
            "jurisdiction": source.get("jurisdiction"),
        })
    if not sources:
        return None, []
    return description, sources


_DOMAIN_ORIENTATION_PUBLIC_FIELDS = (
    "shortIntro",
    "whatItStudies",
    "whatPeopleDo",
    "questions",
    "outputs",
    "howWorkHappens",
    "whereProgrammeFits",
    "globalContext",
    "nigerianContext",
    "entryExpectations",
    "opportunitiesAndConstraints",
)


def _student_domain_orientation(orientation: Any) -> dict:
    """Fail closed per overview claim; raw orientation prose is not approval."""
    if not isinstance(orientation, dict):
        return {}
    field_claims = orientation.get("orientationFieldEvidence")
    if not isinstance(field_claims, dict):
        return {}

    visible: dict[str, Any] = {}
    evidence_by_field: dict[str, list[dict]] = {}
    for field in _DOMAIN_ORIENTATION_PUBLIC_FIELDS:
        value = orientation.get(field)
        record = field_claims.get(field)
        if not isinstance(record, dict) or str(record.get("reviewState") or "").casefold() != "approved":
            continue
        if record.get("claim") != value or not isinstance(value, (str, list)) or not value:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        sources = []
        for source in record.get("sources") or []:
            if not isinstance(source, dict):
                continue
            url = str(source.get("url") or "").strip()
            if not url.startswith("https://") or not source.get("title") or not source.get("locator"):
                continue
            sources.append({
                "title": source.get("title"),
                "shortLabel": source.get("shortLabel") or source.get("title"),
                "url": url,
                "locator": source.get("locator"),
                "jurisdiction": source.get("jurisdiction"),
                "supports": source.get("supports"),
            })
        if not sources:
            continue
        visible[field] = value
        evidence_by_field[field] = sources

    if evidence_by_field:
        visible["evidenceByField"] = evidence_by_field
    return visible


def _student_layer_skills(
    values: Any,
    sources: Any,
    *,
    domain_key: Optional[str],
    scope: str,
) -> list[str]:
    """Return skills explicitly owned by a D078 layer.

    Legacy imports store a union of role skills in domain/subgroup columns.
    D078 requires the companion provenance map to approve ownership before a
    skill can cross that boundary. Other domains retain their existing
    compatibility behaviour until their own reviewed ownership contract is
    available.
    """
    names = _skill_text(values)
    if domain_key != "D078":
        return names
    if not isinstance(sources, dict):
        return []
    allowed = set()
    for key, metadata in sources.items():
        if not isinstance(metadata, dict):
            continue
        if metadata.get("ownership") != scope or metadata.get("student_visibility") != "approved":
            continue
        label = metadata.get("label") or key
        if isinstance(label, str) and label.strip():
            allowed.add(re.sub(r"[^a-z0-9]+", " ", label.casefold()).strip())
    return [
        name for name in names
        if re.sub(r"[^a-z0-9]+", " ", name.casefold()).strip() in allowed
    ]


def _student_layer_skill_sources(sources: Any, *, domain_key: Optional[str], scope: str) -> dict:
    """Keep role-aggregate skill provenance out of D078 student payloads."""
    if domain_key != "D078" or not isinstance(sources, dict):
        return sources if isinstance(sources, dict) else {}
    return {
        key: value
        for key, value in sources.items()
        if isinstance(value, dict)
        and value.get("ownership") == scope
        and value.get("student_visibility") == "approved"
    }


def _student_visible_tool_row(
    row: dict,
    *,
    domain_key: Optional[str] = None,
    scope: Optional[str] = None,
) -> bool:
    """Keep student tool payloads owned, named, and useful.

    Source-backed occupational software categories are retained for staff audit,
    but a browser or social network is not automatically a domain tool merely
    because O*NET recorded it beside a role. D078 is stricter: only rows from
    its reviewed, purpose-first domain overlay are student-visible.
    """
    name = str(row.get("tool_name") or "").strip().casefold()
    category = str(row.get("element_name") or "").strip().casefold()
    if not name or name in _NON_ACTIONABLE_TOOL_NAMES or category in _NON_ACTIONABLE_TOOL_NAMES:
        return False
    provenance = row.get("source_provenance") or {}
    if provenance.get("student_visibility") in {"review_only", "audit_only"}:
        return False
    if scope in {"domain", "subgroup"} and provenance.get("ownership") in {
        "role_aggregated", "review_only", "audit_only",
    }:
        return False
    if domain_key == "D078" and scope == "role":
        if name in _D078_REVIEW_ONLY_TOOL_NAMES or category in _D078_REVIEW_ONLY_TOOL_CATEGORIES:
            return False
    if row.get("guidance_owner") in {"role_aggregated", "review_only", "audit_only"}:
        return False
    if scope and row.get("guidance_owner") != scope:
        return False
    if _student_data_state(row) != "source_backed" or _student_data_state(row) in _STUDENT_HIDDEN_DATA_STATES:
        return False
    if domain_key == "D078":
        provenance = row.get("source_provenance") or {}
        if scope == "domain":
            return (
                row.get("guidance_owner") == "domain"
                and provenance.get("guidance_layer") == "social_sciences_domain_tool_path_v1"
                and provenance.get("ownership") != "role_aggregated"
            )
        if scope == "subgroup":
            return (
                row.get("guidance_owner") == "subgroup"
                and provenance.get("guidance_layer") == "social_sciences_subgroup_tool_path_v1"
                and provenance.get("ownership") == "subgroup_owned_optional"
            )
    return True


def _student_visible_cert_row(row: dict, *, scope: Optional[str] = None) -> bool:
    """Keep certification rows source-backed and actionable for students."""
    if not str(row.get("name") or "").strip():
        return False
    if row.get("guidance_owner") in {"role_aggregated", "review_only", "audit_only"}:
        return False
    if _student_data_state(row) != "source_backed" or _student_data_state(row) in _STUDENT_HIDDEN_DATA_STATES:
        return False
    if str(row.get("review_status") or "").strip().lower() in {"review_only", "unverified", "rejected"}:
        return False
    if scope and row.get("guidance_owner") != scope:
        return False
    if row.get("retain_in_catalogue") is False or row.get("current_recommendation") is False:
        return False
    return True


def _student_visible_method_row(row: dict) -> bool:
    """Methods are student guidance only when their evidence is source-backed."""
    if not str(row.get("method_name") or "").strip():
        return False
    return _student_data_state(row) == "source_backed"


def _role_work_profile_summary(row: Optional[dict]) -> Optional[dict]:
    """Map the source-backed work profile used by role cards.

    Domain responses use this smaller summary so a student can understand what
    a role produces before opening the full role page. It deliberately keeps
    source-backed activities only; it does not turn preparation or education
    signals into requirements or rename activity classifications as invented
    role outputs.
    """
    if not row or _student_data_state(row) != "source_backed":
        return None
    work_activities = row.get("work_activities") or []
    activities = row.get("activities") or []
    work_activity_names = [
        item.get("name")
        for item in work_activities
        if isinstance(item, dict) and item.get("name")
    ]
    activity_preview = [item for item in activities if isinstance(item, str) and item]
    return {
        "sourceRecordStatus": row.get("source_record_status"),
        "activities": activities,
        "workActivities": work_activities,
        "activityPreview": activity_preview[:4],
        "workActivityPreview": work_activity_names[:4],
        "workContext": row.get("work_context") or [],
        "sourceLinks": _student_source_links(row.get("source_links")),
        "limitations": row.get("limitations") or [],
        "dataState": row.get("data_state"),
    }


def _programme_domain_explanation(
    programme_name: str,
    domain_name: str,
    relationship: str,
    course_anchors: list[dict] | None = None,
    transferable_evidence: list[str] | None = None,
) -> str:
    """Explain one programme-to-domain edge in the programme's context.

    The relationship label belongs to the edge, not to the domain. The copy
    therefore always names the programme and uses only approved evidence
    returned for that edge; it never falls back to role aggregates.
    """
    anchors = [
        str(item.get("title") or "").strip()
        for item in (course_anchors or [])
        if item.get("title")
    ]
    evidence = [str(item).strip() for item in (transferable_evidence or []) if str(item).strip()]
    if relationship == "direct":
        opening = f"Your {programme_name} studies cover ideas and ways of working that are also used in {domain_name}."
    elif relationship == "functional":
        opening = f"Your {programme_name} course examples show specific things you learned that are used in some parts of {domain_name}, though they do not cover everything you would need to learn about the field."
    else:
        opening = f"{domain_name} is a step further from {programme_name}: the link comes from a related idea and abilities useful in other settings, not a close match to the field's main work, so there would be more new things to learn."
    details: list[str] = []
    if anchors:
        details.append(
            f"The connection is supported by {', '.join(anchors[:3])}"
            f"{' and other recorded courses' if len(anchors) > 3 else ''}."
        )
    elif evidence:
        details.append(f"The connection is also supported by {', '.join(evidence[:2])}.")
    return " ".join([opening, *details])


def _programme_domain_handoff_copy(programme_name: str, domain_name: str) -> dict[str, str]:
    """Name inherited programme learning and clarify what the domain adds."""
    return {
        "curriculumContextHeading": f"What your {programme_name} programme covers",
        "domainAddsHeading": f"What {domain_name} adds",
        "domainAddsExplanation": (
            "Beyond your programme, the learning path presents source-backed capabilities used in this "
            "field and its selected routes. It separates shared domain foundations (the common starting "
            "path) from optional useful edges and area- or role-specific additions. It does not claim that "
            "every employer requires every item, or that your programme already taught these additions."
        ),
    }


def _programme_domain_outcomes(
    curriculum_outcomes: list[dict],
    transferable_evidence: list[dict],
) -> list[dict]:
    """Return only learner-friendly programme outcomes anchored by this edge.

    The mapping ledger's evidence must occur in the source-backed outcome text
    and identify the same course. This prevents an entire programme's outcomes
    from being presented as if they all transfer to the selected domain.
    """
    def normalized(value: Any) -> str:
        return re.sub(r"\s+", " ", str(value or "").casefold()).strip()

    matched: list[dict] = []
    seen: set[str] = set()
    for evidence in transferable_evidence:
        if not isinstance(evidence, dict):
            continue
        evidence_text = normalized(evidence.get("evidence"))
        identity = str(evidence.get("course_identity") or "")
        identity_parts = identity.split("::", 1)
        identity_code = normalized(identity_parts[0]) if identity_parts else ""
        identity_title = normalized(identity_parts[1]) if len(identity_parts) > 1 else ""
        evidence_title = normalized(evidence.get("course_title"))
        for outcome in curriculum_outcomes:
            source_text = normalized(outcome.get("sourceText"))
            outcome_code = normalized(outcome.get("courseCode"))
            outcome_title = normalized(outcome.get("courseTitle"))
            same_course = (
                bool(identity_code and outcome_code == identity_code)
                or bool((identity_title or evidence_title) and outcome_title in {identity_title, evidence_title})
            )
            if not same_course or not evidence_text or evidence_text not in source_text:
                continue
            outcome_id = str(outcome.get("outcomeId") or "")
            key = outcome_id or f"{outcome_code}|{outcome_title}|{outcome.get('outcomeIndex')}"
            if key in seen or not outcome.get("studentText"):
                continue
            seen.add(key)
            matched.append({
                "outcomeId": outcome.get("outcomeId"),
                "courseCode": outcome.get("courseCode"),
                "courseTitle": outcome.get("courseTitle"),
                "studentText": outcome.get("studentText"),
                "evidenceText": evidence.get("evidence"),
            })
            break
    return matched[:12]


def _programme_curriculum_theme_context(
    programme_themes: list[dict],
    matched_outcomes: list[dict],
    all_outcomes: list[dict] | None = None,
) -> list[dict]:
    """Carry the full programme curriculum context into its downstream route.

    Curriculum visibility must not depend on whether a separate programme-to-
    domain evidence ledger contains a direct match. Exact transfer matches are
    attached as evidence; lack of one is not a claim that a theme is irrelevant.
    """
    matched_by_code: dict[str, list[dict]] = {}
    for outcome in matched_outcomes:
        code = str(outcome.get("courseCode") or "").strip().casefold()
        if code:
            matched_by_code.setdefault(code, []).append(outcome)

    outcomes_by_code: dict[str, list[dict]] = {}
    for outcome in all_outcomes or []:
        code = str(outcome.get("courseCode") or "").strip().casefold()
        if code:
            outcomes_by_code.setdefault(code, []).append(outcome)

    connections: list[dict] = []
    for theme in programme_themes:
        codes = [str(code).strip() for code in (theme.get("courseCodes") or []) if str(code).strip()]
        supporting = [
            (code, outcome)
            for code in codes
            for outcome in matched_by_code.get(code.casefold(), [])
        ]
        supporting_codes = list(dict.fromkeys(code for code, _ in supporting))
        all_anchors = [
            anchor for anchor in (theme.get("courseAnchors") or [])
            if isinstance(anchor, dict)
        ]
        matched_anchors = [
            anchor for anchor in (theme.get("courseAnchors") or [])
            if str(anchor.get("courseCode") or "").strip().casefold() in {code.casefold() for code in supporting_codes}
        ]
        theme_outcomes = [
            outcome
            for code in codes
            for outcome in outcomes_by_code.get(code.casefold(), [])
        ]
        connections.append({
            "themeKey": theme.get("themeKey"),
            "title": theme.get("title"),
            "summary": theme.get("summary"),
            "narration": theme.get("narration"),
            "connectionExplanation": (
                "This is part of the reviewed programme curriculum. A direct transfer match is shown where the "
                "programme-to-field evidence supports one; no direct match recorded here does not mean the theme "
                "is irrelevant to the learner or the field."
            ),
            "directTransferEvidenceStatus": "matched" if supporting else "no_exact_match_in_current_transfer_record",
            "matchedCourseCodes": supporting_codes,
            "matchedOutcomeIds": list(dict.fromkeys(
                outcome.get("outcomeId") for _, outcome in supporting if outcome.get("outcomeId")
            )),
            "courseAnchors": all_anchors,
            "matchedCourseAnchors": matched_anchors,
            "programmeOutcomes": [
                {
                    "outcomeId": outcome.get("outcomeId"),
                    "courseCode": outcome.get("courseCode"),
                    "courseTitle": outcome.get("courseTitle"),
                    "studentText": outcome.get("studentText"),
                    "courseSummary": outcome.get("courseSummary"),
                    "sourceLocator": outcome.get("sourceLocator") or {},
                }
                for outcome in theme_outcomes
                if outcome.get("studentText")
            ],
            "transferableEvidence": list(dict.fromkeys(
                str(outcome.get("evidenceText") or "").strip()
                for _, outcome in supporting
                if str(outcome.get("evidenceText") or "").strip()
            )),
            "source": theme.get("source"),
            "studentCopyStatus": theme.get("studentCopyStatus"),
            "studentCopyApproval": theme.get("studentCopyApproval"),
        })
    return connections


def _programme_domain_transfer_narrative(
    programme_name: str,
    domain_name: str,
    transferable_evidence: list[str] | None = None,
) -> str:
    """Weave verified programme learning into the handoff without a raw list."""
    evidence = [str(value).casefold() for value in (transferable_evidence or [])]
    if programme_name.casefold() == "sociology" and "social sciences" in domain_name.casefold():
        has_social_structure = any("social structure" in item and "dynamics" in item for item in evidence)
        has_culture = any("culture" in item and "socialisation" in item for item in evidence)
        has_behavior = any("human behaviour" in item or "human behavior" in item for item in evidence)
        parts = []
        if has_social_structure:
            parts.append("analysing social structures and the dynamics of society")
        if has_culture:
            parts.append("using core ideas about culture and socialisation")
        if has_behavior:
            parts.append("examining human behaviour and how it is studied")
        if parts:
            return (
                f"Your {programme_name} studies already introduce you to "
                f"{', '.join(parts)}. These are relevant starting points for {domain_name}, "
                "not the whole set of capabilities used across the field. The domain learning path "
                "shows what to build beyond that programme learning."
            )
    if transferable_evidence:
        return (
            f"Your {programme_name} includes learning supported by the course evidence recorded for "
            f"{domain_name}. That is a starting point, not the full capability set used across the field; "
            "the domain learning path shows what to build beyond the programme."
        )
    return (
        f"Your {programme_name} curriculum is the starting point. The reviewed {domain_name} learning path "
        "shows additional field-wide foundations and route-specific capabilities; it does not claim that "
        "these additions were taught by your programme."
    )


def _career_resource(row: dict) -> dict:
    """Map a normalized learning/professional resource to the API contract."""
    return {
        "id": row.get("id"),
        "programmeId": row.get("programme_id"),
        "domainId": row.get("domain_id"),
        "subgroupId": row.get("subgroup_id"),
        "roleId": row.get("role_id"),
        "ownershipScope": row.get("ownership_scope"),
        "reviewStatus": row.get("review_status"),
        "resourceType": row.get("resource_type"),
        "targetName": row.get("target_name"),
        "provider": row.get("provider"),
        "region": row.get("region"),
        "accessType": row.get("access_type"),
        "delivery": row.get("delivery"),
        "url": row.get("url"),
        "price": _num(row.get("price")),
        "currency": row.get("currency"),
        "pricePeriod": row.get("price_period"),
        "priceAsOf": _date_str(row.get("price_as_of")),
        "priceSource": row.get("price_source"),
        "sourceUrl": row.get("source_url"),
        "description": row.get("description"),
        "sourceConfidence": row.get("source_confidence"),
        "dataState": row.get("data_state"),
        "sourceProvenance": row.get("source_provenance") or {},
    }


def _career_resources(
    svc: Any,
    *,
    domain_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    role_id: Optional[str] = None,
    include_role: bool = True,
) -> list[dict]:
    """Read the additive resource layer without breaking older databases."""
    try:
        query = svc.table("career_learning_resources").select("*")
        if domain_id:
            query = query.eq("domain_id", domain_id)
        if programme_id:
            query = query.eq("programme_id", programme_id)
        if role_id:
            query = query.eq("role_id", role_id)
        elif not include_role:
            query = query.is_("role_id", "null")
        rows = query.order("resource_type").order("target_name").execute().data or []
        return [_career_resource(row) for row in rows]
    except Exception as exc:  # noqa: BLE001
        log.debug("career resource layer unavailable", error=str(exc))
        return []


def _reviewed_guidance_resources(resources: list[dict]) -> list[dict]:
    """Keep only resources explicitly approved for the reviewed guidance UI.

    The career-resource table also contains broad imported references and
    role-aggregated tool links. They remain available for audit/admin use, but
    must not silently become student-facing recommendations on the Sociology
    review slice.
    """
    return [
        resource
        for resource in resources
        if resource.get("reviewStatus") == "approved_guidance_v1"
        or (resource.get("sourceProvenance") or {}).get("review_status")
        == "approved_guidance_v1"
    ]


def _student_guidance_resources(
    resources: list[dict],
    *,
    expected_scope: Optional[str] = None,
) -> list[dict]:
    """Keep explicitly safe rows in any student-facing career layer.

    Ownership and review status are the source of truth. Explicit audit-only,
    review-only and role-aggregated rows are never promoted to a student
    layer. Legacy rows with no ownership metadata are also withheld: a generic
    provider homepage must not appear as a specific course, learning path or
    recommendation simply because the old row has a valid URL. The row can be
    made visible later by classifying it and approving its scope.
    """
    safe: list[dict] = []
    for resource in resources or []:
        provenance = resource.get("sourceProvenance") or {}
        scope = resource.get("ownershipScope") or provenance.get("ownership_scope")
        status = resource.get("reviewStatus") or provenance.get("review_status")
        if scope not in {"programme", "domain", "subgroup", "role"}:
            continue
        if status != "approved_guidance_v1":
            continue
        if resource.get("dataState") != "source_backed":
            continue
        if provenance.get("ownership") in {"role_aggregated", "audit_only"}:
            continue
        provenance_scope = (
            provenance.get("guidance_owner")
            or provenance.get("ownership_scope")
            or provenance.get("ownership")
        )
        if provenance_scope and provenance_scope not in {scope, f"{scope}_owned"}:
            continue
        if expected_scope and scope and scope != expected_scope:
            continue
        safe.append(resource)
    return safe


def _domain_guidance_foundations(svc: Any, domain_id: str) -> list[dict]:
    """Read domain-owned staged foundations when the additive table exists."""
    try:
        rows = (
            svc.table("career_guidance_foundations")
            .select("*")
            .eq("domain_id", domain_id)
            .order("display_order")
            .execute()
            .data
            or []
        )
        return [
            {
                "skill": row.get("item_name"),
                "prevalence": None,
                "n": None,
                "stage": row.get("stage"),
                "priorityReason": row.get("priority_reason"),
                "evidenceNote": row.get("evidence_note"),
                "uri": row.get("resource_url"),
            }
            for row in rows
            if row.get("item_name")
        ]
    except Exception as exc:  # noqa: BLE001
        log.debug("career guidance foundation layer unavailable", error=str(exc))
        return []


def _tool_resource_urls(resources: list[dict]) -> dict[str, str]:
    """Resolve tool-learning links onto the tool chips that reference them.

    Older ``domain_tools`` rows often have no URL of their own, while the
    additive learning-resource layer does. Keeping the fallback here lets
    existing taxonomy rows become clickable without inventing a link.
    """
    urls: dict[str, str] = {}
    for resource in resources or []:
        if resource.get("resourceType") != "tool_learning":
            continue
        name = str(resource.get("targetName") or "").strip().casefold()
        url = resource.get("url")
        if not name or not isinstance(url, str) or not url.strip():
            continue
        urls.setdefault(name, url.strip())
    # Resource target names are deliberately descriptive (for example,
    # ``Python documentation and tutorial``) while taxonomy rows use the
    # named tool (``Python``).  Resolve only a leading-name relationship;
    # never match arbitrary words in a description to a tool.
    for target, url in list(urls.items()):
        words = target.split()
        for size in range(1, min(3, len(words)) + 1):
            urls.setdefault(" ".join(words[:size]), url)
    return urls


def _context_item(
    row: dict,
    relationships: list[dict] | None = None,
    path_targets: list[dict] | None = None,
) -> dict:
    """Map a source-backed contextual item row to the frontend contract."""
    claim_evidence = row.get("claim_evidence") or {}
    # The D078 SQL projection stores the richer route/display fields inside
    # claim_evidence so the additive contextual schema does not need a second
    # set of columns. Read them back here so database-backed role cards expose
    # the same contract as the reviewed runtime cards.
    display_contract = claim_evidence.get("studentDisplayContract") or {}
    if not isinstance(display_contract, dict):
        display_contract = {}
    return {
        "contextLevel": row.get("context_level"),
        "contextKey": row.get("context_key"),
        "domainId": row.get("domain_key"),
        "itemType": row.get("item_type"),
        "itemKey": row.get("item_key"),
        "name": row.get("name"),
        "plainMeaning": row.get("plain_meaning"),
        "contextualUse": row.get("contextual_use"),
        "expectedOutput": row.get("expected_output"),
        "themeKey": row.get("theme_key"),
        "themeLabel": row.get("theme_label"),
        "useCaseKey": row.get("use_case_key"),
        "requirementLevel": row.get("requirement_level"),
        "requirementReason": row.get("requirement_reason"),
        "requirementScope": row.get("requirement_scope") or {},
        "programmeContext": display_contract.get("programmeContext"),
        "domainContext": display_contract.get("domainContext"),
        "areaContext": display_contract.get("areaContext"),
        "roleContext": display_contract.get("roleContext"),
        "learningStage": display_contract.get("learningStage"),
        "sequenceBand": display_contract.get("sequenceBand"),
        "sequenceKind": display_contract.get("sequenceKind"),
        "sequenceOrder": display_contract.get("sequenceOrder"),
        "selectionGroup": display_contract.get("selectionGroup"),
        "coLearningGroup": display_contract.get("coLearningGroup"),
        "displayWhyNext": display_contract.get("displayWhyNext"),
        "blocksProgression": display_contract.get("blocksProgression", False),
        # A domain foundation is shared, not a universal per-item sequence.
        # Learning order belongs to the selected specialization/role route.
        "priority": row.get("priority") if row.get("context_level") in {"subgroup", "role"} else None,
        "priorityReason": row.get("priority_reason") if row.get("context_level") in {"subgroup", "role"} else None,
        "learningOrder": row.get("priority") if row.get("context_level") in {"subgroup", "role"} else None,
        "prerequisites": row.get("prerequisites") or [],
        "complements": display_contract.get("complements") or [],
        "validAlternatives": display_contract.get("validAlternatives") or [],
        "relatedItems": row.get("related_items") or [],
        "relationships": relationships or [],
        "pathTargets": path_targets or [],
        "sourceIds": row.get("source_ids") or [],
        "sourceReferences": row.get("source_references") or [],
        "sourceLocators": row.get("source_locators") or [],
        "geographicScope": row.get("geographic_scope"),
        "evidenceLimitations": row.get("evidence_limitations") or [],
        "evidenceType": row.get("evidence_type") or "source_supported_synthesis",
        "sourceConfidence": row.get("source_confidence"),
        "dataState": row.get("data_state") or "source_backed",
        "guidanceOwner": row.get("guidance_owner"),
        "claimReviewState": row.get("claim_review_state"),
        "claimEvidence": claim_evidence,
        "linkState": row.get("link_state"),
        "linkUrl": row.get("link_url"),
        "linkTitle": row.get("link_title"),
        "linkSourceReference": row.get("link_source_reference") or {},
        "linkAccessedAt": _date_str(row.get("link_accessed_at")),
        "linkConfidence": row.get("link_confidence"),
        "linkEvidence": row.get("link_evidence") or {},
        "linkKind": row.get("link_kind"),
        "linkLevel": row.get("link_level"),
        "linkLanguage": row.get("link_language"),
        "linkAccess": row.get("link_access"),
        "linkDuration": row.get("link_duration"),
        "additionalLearningLinks": display_contract.get("additionalLearningLinks") or [],
        "verifiedAt": _date_str(row.get("verified_at")),
    }


def _career_context_items(
    svc: Any,
    *,
    context_level: str,
    context_key: str,
) -> list[dict]:
    """Read the additive context catalogue without breaking older databases."""
    try:
        rows = (
            svc.table("career_context_items")
            .select("*")
            .eq("context_level", context_level)
            .eq("context_key", context_key)
            .order("priority")
            .order("item_type")
            .order("name")
            .execute()
            .data
            or []
        )
        visible_rows = [
            row for row in rows
            if _student_context_item_visible(row, context_level)
            and str((row.get("requirement_scope") or {}).get("lane") or "") != "unapproved"
            and (row.get("requirement_scope") or {}).get("student_eligible") is not False
        ]
        visible_domain_keys = {
            str(row.get("domain_key") or "")
            for row in visible_rows
            if row.get("domain_key")
        }
        visible_item_keys = {
            (str(row.get("item_type") or ""), str(row.get("item_key") or ""))
            for row in visible_rows
            if row.get("item_type") and row.get("item_key")
        }
        visible_domain_item_keys: set[tuple[str, str]] = set()
        if context_level == "subgroup" and visible_domain_keys:
            try:
                domain_rows = (
                    svc.table("career_context_items")
                    .select("domain_key,item_type,item_key,context_level,context_key,guidance_owner,claim_review_state,link_state,link_url,data_state")
                    .eq("context_level", "domain")
                    .eq("context_key", next(iter(visible_domain_keys)))
                    .execute()
                    .data
                    or []
                )
                visible_domain_item_keys = {
                    (str(row.get("item_type") or ""), str(row.get("item_key") or ""))
                    for row in domain_rows
                    if row.get("item_type")
                    and row.get("item_key")
                    and row.get("domain_key") in visible_domain_keys
                    and _student_context_item_visible(row, "domain")
                }
            except Exception as domain_exc:  # noqa: BLE001
                log.debug("D078 inherited domain relationship targets unavailable", error=str(domain_exc))
        relationships_by_item: dict[tuple[str, str], list[dict]] = {}
        path_targets_by_item: dict[tuple[str, str], list[dict]] = {}
        try:
            edge_rows = (
                svc.table("career_item_relationships")
                .select("*")
                .eq("context_level", context_level)
                .eq("context_key", context_key)
                .eq("relationship_status", "source_backed")
                .eq("data_state", "source_backed")
                .execute()
                .data
                or []
            )
            for edge in edge_rows:
                from_key = (
                    str(edge.get("from_item_type") or ""),
                    str(edge.get("from_item_key") or ""),
                )
                to_key = (
                    str(edge.get("to_item_type") or ""),
                    str(edge.get("to_item_key") or ""),
                )
                relationship_sources = edge.get("source_references") or []
                target_context_level = edge.get("to_context_level") or context_level
                target_context_key = edge.get("to_context_key") or context_key
                edge_scope = edge.get("sequence_scope") or {}
                same_context_target = (
                    target_context_level == context_level
                    and target_context_key == context_key
                    and to_key in visible_item_keys
                )
                inherited_domain_target = (
                    context_level == "subgroup"
                    and target_context_level == "domain"
                    and target_context_key in visible_domain_keys
                    and to_key in visible_domain_item_keys
                    and edge.get("sequence_approved") is True
                    and edge.get("sequence_policy") == "conditional_prerequisite"
                    and context_key in (edge_scope.get("areaIds") or [])
                    and target_context_key in (edge_scope.get("domainIds") or [])
                )
                if (
                    not _student_owned_source_row(edge, context_level)
                    or from_key not in visible_item_keys
                    or not (same_context_target or inherited_domain_target)
                    or not isinstance(relationship_sources, list)
                    or not any(
                        isinstance(reference, dict)
                        and str(reference.get("url") or "").startswith("https://")
                        for reference in relationship_sources
                    )
                    or not str(edge.get("learner_explanation") or "").strip()
                    or edge.get("relationship_type") not in {
                        "builds_on",
                        "works_with",
                        "supports",
                        "alternative",
                        "complements",
                        "qualifies_for",
                    }
                    or edge.get("relationship_status") != "source_backed"
                ):
                    continue
                relationships_by_item.setdefault(
                    from_key,
                    [],
                ).append({
                    "relationshipType": edge.get("relationship_type"),
                    "relationshipStatus": edge.get("relationship_status"),
                    "learnerExplanation": edge.get("learner_explanation"),
                    "sequenceApproved": edge.get("sequence_approved") is True,
                    "sequencePolicy": edge.get("sequence_policy") or "advisory",
                    "sequenceCondition": edge.get("sequence_condition"),
                    "sequenceScope": edge.get("sequence_scope") or None,
                    "fromItemType": edge.get("from_item_type"),
                    "fromItemKey": edge.get("from_item_key"),
                    "toItemType": edge.get("to_item_type"),
                    "toItemKey": edge.get("to_item_key"),
                    "toContextLevel": target_context_level,
                    "toContextKey": target_context_key,
                    "toName": edge.get("to_name"),
                    "sourceIds": edge.get("source_ids") or [],
                    "sourceReferences": edge.get("source_references") or [],
                    "evidenceLimitations": edge.get("evidence_limitations") or [],
                })
        except Exception as edge_exc:  # noqa: BLE001
            # The relationship migration is additive. Existing installations
            # still use the explicit JSON arrays on each contextual item until
            # the normalized edge table is applied.
            log.debug("career contextual relationship layer unavailable", error=str(edge_exc))

        # These are cross-layer applicability claims, not item-to-item edges.
        # Expose only explicitly source-backed links from a visible owned item;
        # a missing additive migration therefore leaves existing responses safe.
        try:
            target_rows = (
                svc.table("career_item_path_targets")
                .select("*")
                .eq("context_level", context_level)
                .eq("context_key", context_key)
                .eq("relationship_status", "source_backed")
                .eq("data_state", "source_backed")
                .execute()
                .data
                or []
            )
            valid_requirement_levels = {"needed", "useful", "optional"}
            for target in target_rows:
                from_key = (
                    str(target.get("from_item_type") or ""),
                    str(target.get("from_item_key") or ""),
                )
                source_ids = target.get("source_ids") or []
                source_references = target.get("source_references") or []
                target_level = target.get("target_level")
                requirement_level = target.get("requirement_level")
                if (
                    not _student_owned_source_row(target, context_level)
                    or from_key not in visible_item_keys
                    or target_level not in {"subgroup", "role"}
                    or requirement_level not in valid_requirement_levels
                    or not target.get("target_key")
                    or not target.get("target_label")
                    or not target.get("path_reason")
                    or not isinstance(source_ids, list)
                    or not isinstance(source_references, list)
                    or not source_ids
                    or not source_references
                    or str(target.get("domain_key") or "") not in visible_domain_keys
                ):
                    continue
                path_targets_by_item.setdefault(from_key, []).append({
                    "targetLevel": target_level,
                    "targetKey": target.get("target_key"),
                    "targetLabel": target.get("target_label"),
                    "useCaseKey": target.get("use_case_key"),
                    "requirementLevel": requirement_level,
                    "requirementScope": target.get("requirement_scope") or {},
                    "pathReason": target.get("path_reason"),
                    "relationshipStatus": "source_backed",
                    "sourceIds": source_ids,
                    "sourceReferences": source_references,
                    "evidenceLimitations": target.get("evidence_limitations") or [],
                })
        except Exception as target_exc:  # noqa: BLE001
            log.debug("career contextual path-target layer unavailable", error=str(target_exc))

        # Context level and ownership must agree. A role aggregate, an
        # unclassified legacy row, or a row owned by a different layer is
        # retained in the database for audit but is never student-facing.
        visible = []
        for row in visible_rows:
            item_key = (str(row.get("item_type") or ""), str(row.get("item_key") or ""))
            relationships = relationships_by_item.get(item_key, [])
            path_targets = path_targets_by_item.get(item_key, [])
            student_row = dict(row)
            # The JSON arrays are source candidates, and may contain names
            # that became explicit ``not_established`` edges. Student cards
            # receive only normalized edges whose visible target is present in
            # the same owned context.
            student_row["prerequisites"] = [
                edge["toName"]
                for edge in relationships
                if edge.get("relationshipType") == "builds_on" and edge.get("toName")
            ]
            student_row["related_items"] = [
                edge["toName"]
                for edge in relationships
                if edge.get("relationshipType") == "works_with" and edge.get("toName")
            ]
            visible.append(_context_item(student_row, relationships, path_targets))
        return visible
    except Exception as exc:  # noqa: BLE001
        # The migration is additive. A pre-migration installation keeps the
        # existing domain/role view rather than failing the whole endpoint.
        log.debug("career contextual item layer unavailable", error=str(exc))
        return []


def student_role_context_items(svc: Any, role_key: str, role_id: str) -> list[dict]:
    """The reviewed items of a role: all that a learner is shown for it.

    The role page and the printed report both list from here.
    """
    items = _career_context_items(svc, context_level="role", context_key=role_key or role_id)
    if not role_key.startswith("D078|"):
        return items
    # Older D078 seeds used the role UUID as context_key. Read those rows
    # during migration, while new role-owned rows use the stable D078|name
    # key consumed by the domain route and guidance tray.
    if not items:
        items = _career_context_items(svc, context_level="role", context_key=role_id)
    # The reviewed master reconciliation is the current source for
    # D078 role-owned tasks. The separate contract SQL ledger is not a
    # student read surface; materialize its approved, linked records
    # through the same item-level API contract used by domain/area
    # cards. Per-item approval, ownership and learning-link checks
    # happen in d078_role_context_items; role-route availability stays
    # independently sourced from the current route graph.
    return merge_d078_context_items(items, d078_role_context_items(role_key))


def _student_role_guidance_keys(svc: Any, domain_key: str) -> set[str]:
    """Return exact role contexts approved for the requested domain."""
    try:
        rows = (
            svc.table("career_context_items")
            .select("*")
            .eq("context_level", "role")
            .eq("domain_key", domain_key)
            .execute()
            .data
            or []
        )
        keys: set[str] = set()
        for row in rows:
            if row.get("domain_key") and row.get("domain_key") != domain_key:
                continue
            context_key = str(row.get("context_key") or "").strip()
            if context_key and _student_context_item_visible(row, "role"):
                keys.add(context_key.casefold())
        return keys
    except Exception as exc:  # noqa: BLE001
        log.debug("career role guidance ownership layer unavailable", error=str(exc))
        return set()


def _foundation_skills(domain: dict) -> list[dict]:
    """Domain foundation_skills JSONB + parallel foundation_skill_uris map →
    FoundationSkillEnriched[] (skill/prevalence/n + ESCO uri by name)."""
    uris = domain.get("foundation_skill_uris") or {}
    out: list[dict] = []
    for s in (domain.get("foundation_skills") or []):
        name = s.get("skill")
        out.append(
            {
                "skill": name,
                "prevalence": _num(s.get("prevalence")),
                "n": s.get("n"),
                "uri": uris.get(name) if isinstance(uris, dict) else None,
            }
        )
    return out


def _uri_at(uris: Any, idx: int) -> Optional[str]:
    """Defensive index into a parallel URI array (JSONB list)."""
    if isinstance(uris, list) and 0 <= idx < len(uris):
        return uris[idx]
    return None


# ── Public READ endpoints ─────────────────────────────────────

@router.get("/programmes", response_model=ResponseModel)
async def list_programmes(
    q: Optional[str] = None,
    institution_type: Optional[str] = None,
    limit: int = _PROGRAMME_SEARCH_LIMIT,
):
    """Search the canonical programme registry. Returns ProgrammeSearchResult[]."""
    term = _clean_public_query(q)
    safe_limit = max(1, min(limit, _PROGRAMME_SEARCH_LIMIT))
    if len(term) < _MIN_PUBLIC_QUERY_LEN:
        return ResponseModel(
            data=_real(
                [],
                "Type at least two characters to search programmes. Bulk listing is not exposed.",
            )
        )
    try:
        query = (
            db.get_service_client()
            .schema(_SCHEMA)
            .table("programmes")
            .select("id, name, display_name, institution_type, discipline")
        )
        like = f"%{term}%"
        query = query.or_(f"name.ilike.{like},display_name.ilike.{like}")
        if institution_type:
            query = query.eq("institution_type", institution_type)
        res = query.order("name").limit(safe_limit).execute()
        if not res.data and institution_type == "university":
            # Some earlier programme imports did not set institution_type.
            # Keep the student surface useful for those rows while still
            # excluding records explicitly marked as non-university.
            fallback = db.get_service_client().schema(_SCHEMA).table(
                "programmes"
            ).select("id, name, display_name, institution_type, discipline").or_(
                f"name.ilike.{like},display_name.ilike.{like}"
            ).is_("institution_type", "null").order("name").limit(safe_limit).execute()
            res = fallback
        items = [
            {
                "id": r["id"],
                "name": r["name"],
                "institutionType": r.get("institution_type") or "university",
                "discipline": r.get("discipline"),
            }
            for r in (res.data or [])
        ]
        return ResponseModel(data=_real(items))
    except Exception as exc:  # noqa: BLE001 — degrade gracefully to the UI's pending state
        log.error("career list_programmes failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Programme search is temporarily unavailable."))


def _dedup(values: Any) -> list[str]:
    """Order-preserving dedup of a JSONB string list."""
    if not isinstance(values, list):
        return []
    seen: set[str] = set()
    out: list[str] = []
    for v in values:
        if not isinstance(v, str):
            continue
        s = v.strip()
        key = s.lower()
        if s and key not in seen:
            seen.add(key)
            out.append(s)
    return out


def _programme_skills(svc: Any, programme_id: str) -> dict:
    """"What this degree teaches", for a CANONICAL programme.

    The skills profile lives on `jamb_programmes` (built from CCMAS course
    learning outcomes), and a programme reaches it through `programme_mapping`.
    This endpoint never made that hop, so ProgrammeOverviewScreen — the main
    place a student reads "what this degree teaches" — rendered the component's
    "not been mapped yet" empty state for EVERY programme, including the 133 of
    239 that do have a profile. The honest empty state was hiding a wiring gap
    rather than a data gap, which is the one thing it must not do.

    80 programmes have more than one JAMB name mapped to them. Their outcomes
    are unioned: the canonical programme is what those names collapse into, so
    the union is what studying it covers. Deduped case-insensitively, because
    shared CCMAS courses repeat verbatim across names.

    Degrades to an empty profile rather than failing the page.
    """
    try:
        pm = (
            svc.table("programme_mapping")
            .select("jamb_programme_id")
            .eq("programme_id", programme_id)
            .execute()
        )
        jamb_ids = [x["jamb_programme_id"] for x in (pm.data or []) if x.get("jamb_programme_id")]
        if not jamb_ids:
            return {"skillsTechnical": [], "skillsTransferable": [], "skillsCount": 0}
        jp = (
            svc.table("jamb_programmes")
            .select("skills_technical, skills_transferable")
            .in_("id", jamb_ids)
            .execute()
        )
        technical: list[str] = []
        transferable: list[str] = []
        for row in jp.data or []:
            technical.extend(_dedup(row.get("skills_technical")))
            transferable.extend(_dedup(row.get("skills_transferable")))
        technical = _dedup(technical)
        transferable = _dedup(transferable)
        return {
            "skillsTechnical": technical,
            "skillsTransferable": transferable,
            "skillsCount": len(technical) + len(transferable),
        }
    except Exception as exc:  # noqa: BLE001
        log.warning("programme skills lookup skipped", error=str(exc))
        return {"skillsTechnical": [], "skillsTransferable": [], "skillsCount": 0}


def _is_sociology_programme(programme: Optional[dict]) -> bool:
    """The one programme that owns the reviewed themes, named as its seeds name it."""
    row = programme or {}
    return (
        str(row.get("name") or "").strip().casefold() == "sociology"
        and str(row.get("discipline") or "").strip().casefold() == "social sciences"
    )


def _programme_curriculum_contract(
    svc: Any, programme_id: str, programme: Optional[dict] = None, *, outcomes_only: bool = False,
) -> dict:
    """Read the clean programme-owned curriculum contract.

    ``programme`` is the programme's own row (name and discipline). It decides
    whether the reviewed Sociology themes belong to this programme.

    ``outcomes_only`` is for a page that shows no abilities, theme guidance or
    theme relationships. They are then read only when there are no outcomes,
    because only then do they decide the status.

    The legacy skills JSONB fields are intentionally not used as a fallback:
    they flatten course outcomes, programme abilities and shared records and
    may contain appended source annotations.  Until the additive contract
    migration and seed exist, the endpoint returns an honest unavailable state
    instead of sending that data to the student UI.
    """
    result = {
        "status": "unavailable",
        "outcomes": [],
        "abilities": [],
        "programmeThemes": [],
        "themeGuidance": [],
        "themeRelationships": [],
        "sourceAuthority": None,
    }
    try:
        outcome_rows = (
            svc.table("programme_curriculum_outcomes")
            .select(
                "programme_id, outcome_id, course_code, course_title, course_level, outcome_index, "
                "display_group, "
                "source_text, student_text, source_locator, student_display, data_state"
            )
            .eq("programme_id", programme_id)
            .eq("student_display", True)
            .eq("data_state", "source_backed")
            .order("course_level")
            .order("course_code")
            .order("outcome_index")
            .execute()
        ).data or []
        outcome_rows = [
            row for row in outcome_rows
            if str(row.get("programme_id") or programme_id) == str(programme_id)
            and row.get("student_display") is True
            and _student_data_state(row) == "source_backed"
        ]
    except Exception as exc:  # noqa: BLE001
        _only_if_not_created("programme curriculum", exc)
        return result
    skip_the_rest = outcomes_only and bool(outcome_rows)

    try:
        ability_rows = [] if skip_the_rest else (
            svc.table("programme_abilities")
            .select(
                "programme_id, ability_id, display_title, source_text, student_text, source_locator, "
                "student_display, data_state"
            )
            .eq("programme_id", programme_id)
            .eq("student_display", True)
            .eq("data_state", "source_backed")
            .order("ability_id")
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        _only_if_not_created("programme abilities", exc)
        ability_rows = []
    ability_rows = [
        row for row in ability_rows
        if str(row.get("programme_id") or programme_id) == str(programme_id)
        and row.get("student_display") is True
        and _student_data_state(row) == "source_backed"
    ]

    try:
        theme_guidance_rows = [] if skip_the_rest else (
            svc.table("programme_theme_guidance")
            .select(
                "programme_id, theme_key, item_key, display_order, item_type, title, "
                "plain_meaning, everyday_example, contextual_use, expected_output, "
                "curriculum_anchors, claim_review_state, claim_evidence, claim_sources, "
                "learning_label, learning_url, learning_resource_type, "
                "learning_source_reference, learning_level, learning_duration, learning_access, "
                "learning_verified_on, selection_state, limitations, student_display, data_state"
            )
            .eq("programme_id", programme_id)
            .eq("student_display", True)
            .eq("claim_review_state", "approved")
            .eq("data_state", "source_backed")
            .order("display_order")
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        # Additive migration/seed may not be present yet; curriculum itself
        # remains available, but unsupported theme guidance stays absent.
        _only_if_not_created("programme theme guidance", exc)
        theme_guidance_rows = []
    theme_guidance_rows = [
        row for row in theme_guidance_rows
        if str(row.get("programme_id") or programme_id) == str(programme_id)
        and row.get("student_display") is True
        and row.get("claim_review_state") == "approved"
        and _student_data_state(row) == "source_backed"
        and _student_programme_theme_guidance_visible(row)
    ]

    try:
        theme_relationship_rows = [] if skip_the_rest else (
            svc.table("programme_theme_relationships")
            .select(
                "programme_id, theme_key, relationship_key, from_item_type, from_item_key, from_title, "
                "to_item_type, to_item_key, to_title, relationship_type, learner_explanation, "
                "claim_review_state, relationship_evidence, claim_sources, learning_label, learning_url, "
                "learning_resource_type, learning_source_reference, learning_verified_on, selection_state, "
                "limitations, student_display, data_state"
            )
            .eq("programme_id", programme_id)
            .eq("student_display", True)
            .eq("claim_review_state", "approved")
            .eq("data_state", "source_backed")
            .order("relationship_key")
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        _only_if_not_created("programme theme relationships", exc)
        theme_relationship_rows = []
    theme_relationship_rows = [
        row for row in theme_relationship_rows
        if str(row.get("programme_id") or programme_id) == str(programme_id)
        and row.get("student_display") is True
        and row.get("claim_review_state") == "approved"
        and _student_data_state(row) == "source_backed"
        and _student_programme_theme_relationship_visible(row)
    ]

    result["outcomes"] = [
        {
            "outcomeId": row.get("outcome_id"),
            "courseCode": row.get("course_code"),
            "courseTitle": row.get("course_title"),
            "courseLevel": row.get("course_level"),
            # Do not leak the reviewed Sociology label into programmes whose
            # contract has not supplied a presentation group.  The API keeps
            # the row honest; the client renders the generic programme layer
            # until a source-backed group is available.
            "displayGroup": row.get("display_group") or "programme_core",
            "outcomeIndex": row.get("outcome_index"),
            "sourceText": row.get("source_text"),
            "studentText": row.get("student_text"),
            "courseSummary": (row.get("source_locator") or {}).get("courseSummary"),
            "sourceLocator": row.get("source_locator") or {},
            "dataState": row.get("data_state"),
        }
        for row in outcome_rows
    ]
    result["abilities"] = [
        {
            "abilityId": row.get("ability_id"),
            "displayTitle": row.get("display_title") or "Use what you learn",
            "sourceText": row.get("source_text"),
            "studentText": row.get("student_text"),
            "sourceLocator": row.get("source_locator") or {},
            "dataState": row.get("data_state"),
        }
        for row in ability_rows
    ]
    themes = d078_sociology_programme_themes()
    sociology_course_codes = {
        str(code).strip().casefold()
        for theme in themes
        for code in (theme.get("courseCodes") or [])
    }
    sociology_code_matches = {
        str(row.get("courseCode") or "").strip().casefold()
        for row in result["outcomes"]
        if str(row.get("courseCode") or "").strip().casefold() in sociology_course_codes
    }
    # The themes are Sociology's own. Other Social Sciences programmes share
    # its general and faculty courses (GST 111, SSC 301), so course codes alone
    # cannot say whose themes these are; they only show that Sociology's
    # courses are loaded.
    if _is_sociology_programme(programme) and len(sociology_code_matches) >= 10:
        result["programmeThemes"] = themes
    result["themeGuidance"] = [
        {
            "themeKey": row.get("theme_key"),
            "itemKey": row.get("item_key"),
            "displayOrder": row.get("display_order"),
            "itemType": row.get("item_type"),
            "title": row.get("title"),
            "plainMeaning": row.get("plain_meaning"),
            "everydayExample": row.get("everyday_example"),
            "contextualUse": row.get("contextual_use"),
            "expectedOutput": row.get("expected_output"),
            "curriculumAnchors": row.get("curriculum_anchors") or [],
            "claimEvidence": row.get("claim_evidence") or {},
            "sources": row.get("claim_sources") or [],
            "learningLabel": row.get("learning_label"),
            "learningUrl": row.get("learning_url"),
            "learningResourceType": row.get("learning_resource_type"),
            "learningSourceReference": row.get("learning_source_reference") or {},
            "learningLevel": row.get("learning_level"),
            "learningDuration": row.get("learning_duration"),
            "learningAccess": row.get("learning_access"),
            "learningVerifiedOn": _date_str(row.get("learning_verified_on")),
            "selectionState": row.get("selection_state"),
            "limitations": row.get("limitations") or [],
        }
        for row in theme_guidance_rows
    ]
    result["themeRelationships"] = [
        {
            "themeKey": row.get("theme_key"),
            "relationshipKey": row.get("relationship_key"),
            "fromItemType": row.get("from_item_type"),
            "fromItemKey": row.get("from_item_key"),
            "fromTitle": row.get("from_title"),
            "toItemType": row.get("to_item_type"),
            "toItemKey": row.get("to_item_key"),
            "toTitle": row.get("to_title"),
            "relationshipType": row.get("relationship_type"),
            "learnerExplanation": row.get("learner_explanation"),
            "evidence": row.get("relationship_evidence") or [],
            "sources": row.get("claim_sources") or [],
            "learningLabel": row.get("learning_label"),
            "learningUrl": row.get("learning_url"),
            "learningResourceType": row.get("learning_resource_type"),
            "learningSourceReference": row.get("learning_source_reference") or {},
            "learningVerifiedOn": _date_str(row.get("learning_verified_on")),
            "selectionState": row.get("selection_state"),
            "limitations": row.get("limitations") or [],
        }
        for row in theme_relationship_rows
    ]
    result["status"] = "available" if result["outcomes"] or result["abilities"] or result["themeGuidance"] or result["themeRelationships"] else "not_seeded"
    if result["outcomes"]:
        first_locator = result["outcomes"][0].get("sourceLocator") or {}
        result["sourceAuthority"] = {
            "parsedSource": first_locator.get("parsedSource"),
            "originalPdf": first_locator.get("originalPdf"),
        }
    return result


def _student_programme_theme_guidance_visible(row: dict) -> bool:
    """Fail closed on programme-theme guidance without claim/source/link proof."""
    if row.get("selection_state") != "fixed_programme_guidance_not_selectable":
        return False
    url = str(row.get("learning_url") or "").strip()
    if not re.match(r"^https://[^\s]+$", url, re.IGNORECASE):
        return False
    if not row.get("learning_verified_on") or not row.get("learning_label"):
        return False
    resource_source = row.get("learning_source_reference")
    if not isinstance(resource_source, dict) or resource_source.get("url") != url or not resource_source.get("title"):
        return False
    evidence = row.get("claim_evidence")
    claims = evidence.get("claims") if isinstance(evidence, dict) else None
    required = {"item_identity", "checkpoint_fit", "plain_meaning", "contextual_use", "expected_output"}
    if not isinstance(claims, dict) or not required.issubset(claims):
        return False
    source_by_id = {
        str(source.get("id")): source
        for source in (row.get("claim_sources") or [])
        if isinstance(source, dict) and source.get("id")
    }
    for key in required:
        refs = claims.get(key)
        if not isinstance(refs, list) or not refs:
            return False
        for reference in refs:
            source_id, separator, locator_key = str(reference).partition(":")
            source = source_by_id.get(source_id)
            if not separator or not source or locator_key not in (source.get("locators") or {}):
                return False
    return bool(row.get("claim_sources") and row.get("limitations"))


def _student_programme_theme_relationship_visible(row: dict) -> bool:
    """Fail closed on theme relationships without exact evidence and a learning link."""
    if row.get("selection_state") != "fixed_programme_guidance_not_selectable":
        return False
    if not all(row.get(key) for key in (
        "theme_key", "relationship_key", "from_item_key", "from_title",
        "to_item_key", "to_title", "relationship_type", "learner_explanation",
    )):
        return False
    url = str(row.get("learning_url") or "").strip()
    if not re.match(r"^https://[^\s]+$", url, re.IGNORECASE):
        return False
    if not row.get("learning_verified_on") or not row.get("learning_label"):
        return False
    resource = row.get("learning_source_reference")
    if not isinstance(resource, dict) or resource.get("url") != url or not resource.get("title"):
        return False
    evidence = row.get("relationship_evidence")
    sources = row.get("claim_sources")
    if not isinstance(evidence, list) or not evidence or not isinstance(sources, list) or not sources:
        return False
    source_by_id = {str(source.get("id")): source for source in sources if isinstance(source, dict) and source.get("id")}
    for reference in evidence:
        source_id, separator, locator_key = str(reference).partition(":")
        source = source_by_id.get(source_id)
        if not separator or not source or locator_key not in (source.get("locators") or {}):
            return False
    return bool(row.get("limitations"))


# Only columns that migration_programme_domain_evidence_2026-09-17.sql creates.
# The table has no data_state column: a row that waits for review is marked by
# its two review flags (or by a data_state inside source_provenance).
_PROGRAMME_DOMAIN_EVIDENCE_COLUMNS = (
    "programme_id, domain_id, match_type, course_anchor_quality, course_anchor_count, course_anchors, "
    "transferable_evidence, mapping_source, source_review_required, review_required, source_provenance"
)


def _student_programme_domain_evidence(
    row: dict,
    *,
    programme_id: str,
    domain_id: str,
    relationship: Optional[str] = None,
) -> bool:
    """Require an exact, reviewed evidence row for a student edge."""
    if not row:
        return False
    if row.get("programme_id") and str(row.get("programme_id")) != str(programme_id):
        return False
    if row.get("domain_id") and str(row.get("domain_id")) != str(domain_id):
        return False
    if relationship and row.get("match_type") and row.get("match_type") != relationship:
        return False
    if row.get("source_review_required") or row.get("review_required"):
        return False
    provenance = row.get("source_provenance") or {}
    state = row.get("data_state") or provenance.get("data_state")
    if state and str(state).strip().casefold() in _STUDENT_HIDDEN_DATA_STATES:
        return False
    anchors = [
        item for item in (row.get("course_anchors") or [])
        if isinstance(item, dict) and item.get("title")
    ]
    transferable = [
        item for item in (row.get("transferable_evidence") or [])
        if isinstance(item, dict) and item.get("evidence")
    ]
    return bool(anchors or transferable)


@router.get("/programmes/{programme_id}", response_model=ResponseModel)
async def get_programme(programme_id: str):
    """Programme detail incl. its domain links (grouped/sorted client-side).

    Reads `programme_domain` (match_type, elite_flag) joined to
    `domains` for names, so ProgrammeOverviewScreen can render the Direct →
    Functional → Adjacent domain tiers. Degrades to `coming_soon` on miss/error.
    """
    try:
        svc = _svc()
        published_domain_ids = _published_elite_entity_ids("domain")
        res = (
            svc.table("programmes")
            .select("*")
            .eq("id", programme_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            return ResponseModel(data=_coming_soon("Programme not found."))
        r = res.data[0]
        duration = r.get("duration_years")
        published_domain_ids = _published_elite_entity_ids("domain")

        clean_curriculum = _programme_curriculum_contract(svc, programme_id, r)

        # Domain links for this programme (Phase 2 mapping).  A clean
        # programme contract is only allowed to expose domain links that also
        # have an explicit programme-domain evidence row.  This prevents an
        # older/stale programme_domain row (including a review-only or
        # unverified edge) from appearing in student guidance.
        pd_res = (
            svc.table("programme_domain")
            .select("domain_id, match_type, elite_flag")
            .eq("programme_id", programme_id)
            .execute()
        )
        links = pd_res.data or []
        evidence_by_domain: dict[str, dict] = {}
        if clean_curriculum.get("status") == "available":
            # A failed read reaches the handler below, like every other read of
            # this page's links. An empty list would say "no career areas".
            try:
                evidence_rows = (
                    svc.table("programme_domain_evidence")
                    .select(_PROGRAMME_DOMAIN_EVIDENCE_COLUMNS)
                    .eq("programme_id", programme_id)
                    .execute()
                ).data or []
            except Exception as evidence_exc:  # noqa: BLE001
                _only_if_not_created("programme-domain evidence", evidence_exc)
                evidence_rows = []
            evidence_by_domain = {
                str(row.get("domain_id")): row
                for row in evidence_rows
                if row.get("domain_id")
                and _student_programme_domain_evidence(
                    row,
                    programme_id=str(programme_id),
                    domain_id=str(row.get("domain_id")),
                )
            }
            links = [
                link for link in links
                if str(link.get("domain_id")) in evidence_by_domain
            ]
        else:
            # A stored legacy edge is not enough to expose downstream guidance
            # when the programme-owned curriculum contract is unavailable.
            links = []
        domains: list = []
        if links:
            domain_ids = [link["domain_id"] for link in links]
            dres = (
                svc.table("domains")
                .select("id, domain_key, name, description, source_provenance")
                .in_("id", domain_ids)
                .execute()
            )
            by_id = {d["id"]: d for d in (dres.data or [])}
            for link in links:
                d = by_id.get(link["domain_id"])
                if not d:
                    continue
                evidence = evidence_by_domain.get(str(link.get("domain_id"))) or {}
                domain_description, domain_description_sources = _student_domain_description(d)
                course_anchors = [
                    {
                        "title": anchor.get("title"),
                        "code": anchor.get("code"),
                        "matchedAnchors": anchor.get("matched_anchors") or [],
                    }
                    for anchor in (evidence.get("course_anchors") or [])
                    if isinstance(anchor, dict) and anchor.get("title")
                ]
                relationship = str(link.get("match_type") or "").strip().lower()
                # A missing/unknown relationship is incomplete mapping data,
                # not an adjacent connection. Keep the programme response
                # fail-closed rather than inventing a weaker tier.
                if relationship not in {"direct", "functional", "adjacent"}:
                    log.debug(
                        "programme-domain link withheld: invalid match type",
                        programme_id=programme_id,
                        domain_id=link.get("domain_id"),
                        match_type=link.get("match_type"),
                    )
                    continue
                if not _student_programme_domain_evidence(
                    evidence,
                    programme_id=str(programme_id),
                    domain_id=str(link.get("domain_id")),
                    relationship=relationship,
                ):
                    continue
                domains.append(
                    {
                        # domainId is the stable domain_key the domain route expects.
                        "domainId": d.get("domain_key") or d["id"],
                        "domainName": d.get("name"),
                        "domainDescription": domain_description,
                        "domainDescriptionSources": domain_description_sources,
                        "matchType": relationship,
                        "courseAnchorQuality": evidence.get("course_anchor_quality"),
                        "courseAnchorCount": evidence.get("course_anchor_count"),
                        "courseAnchors": course_anchors,
                        "transferableEvidence": [
                            item.get("evidence")
                            for item in (evidence.get("transferable_evidence") or [])
                            if isinstance(item, dict) and item.get("evidence")
                        ],
                        "explanation": _programme_domain_explanation(
                            str(r.get("name") or "the selected programme"),
                            str(d.get("name") or "this field"),
                            relationship,
                            course_anchors,
                            [
                                item.get("evidence")
                                for item in (evidence.get("transferable_evidence") or [])
                                if isinstance(item, dict) and item.get("evidence")
                            ],
                        ),
                        "mappingSource": evidence.get("mapping_source"),
                        "eliteFlag": bool(link.get("elite_flag")) and (
                            str(link.get("domain_id")) in published_domain_ids
                            or str(d.get("domain_key")) in published_domain_ids
                        ),
                    }
                )

        programme = {
            "id": r["id"],
            "name": r["name"],
            "displayName": r.get("display_name"),
            "studentName": None,
            "institutionType": r.get("institution_type") or "university",
            "discipline": r.get("discipline"),
            "qualification": r.get("qualification"),
            "durationYears": float(duration) if duration is not None else None,
            "overview": r.get("description"),
            "domains": domains,
            "resources": [],
            # Keep the old keys for response compatibility, but never fill
            # them from the polluted legacy arrays. Student curriculum comes
            # from the explicit contract below.
            "skillsTechnical": [],
            "skillsTransferable": [],
            "skillsCount": 0,
            "curriculumContract": clean_curriculum,
        }
        # Programme resources are additive and optional so older databases
        # continue to serve the curriculum and domain mapping normally.
        programme_resources = _career_resources(
            svc,
            programme_id=programme_id,
            include_role=False,
        )
        programme["resources"] = _student_guidance_resources(
            programme_resources,
            expected_scope="programme",
        )
        # Programme-level context is additive. It explains what the recorded
        # curriculum capabilities mean before the student follows a mapped
        # domain, subgroup or role. Older databases simply return no rows.
        programme["contextItems"] = _career_context_items(
            svc,
            context_level="programme",
            context_key=str(programme_id),
        )
        # The canonical programme row is mapping infrastructure. Resolve a
        # student-facing JAMB name separately so the UI never uses the CCMAS
        # name as a course heading when a source-backed JAMB name exists.
        try:
            mapping = (
                svc.table("programme_mapping")
                .select("jamb_programme_id")
                .eq("programme_id", programme_id)
                .execute()
            ).data or []
            jamb_ids = [row.get("jamb_programme_id") for row in mapping if row.get("jamb_programme_id")]
            if jamb_ids:
                names = (
                    svc.table("jamb_programmes")
                    .select("id, jamb_name")
                    .in_("id", jamb_ids)
                    .execute()
                ).data or []
                student_names = [
                    _student_programme_name(row.get("jamb_name"))
                    for row in names
                    if _student_programme_name(row.get("jamb_name"))
                ]
                if student_names:
                    programme["studentName"] = student_names[0]
                    programme["studentNames"] = list(dict.fromkeys(student_names))
        except Exception as exc:  # noqa: BLE001
            log.warning("programme student naming lookup skipped", error=str(exc))
        notice = None if domains else "Domain links are not available for this programme yet."
        return ResponseModel(data=_real(programme, notice=notice))
    except Exception as exc:  # noqa: BLE001
        log.error("career get_programme failed", **_failure(exc))
        return ResponseModel(data=_coming_soon("Programme detail is temporarily unavailable."))


# Declared BEFORE /domains/{domain_id} — FastAPI matches in definition order,
# and a literal path registered after a parameterised sibling is unreachable.
@router.get("/domains", response_model=ResponseModel)
async def list_domain_clusters():
    """Every domain, grouped by cluster — the context-free Domain Explorer.

    This endpoint did not exist. `careerData.getDomainClusters()` was a stub
    returning a hardcoded `coming_soon`, so the Domain Explorer — linked from
    the main Explore page as "Browse all clusters" — was permanently empty,
    under a header that asserted "168 domains across 37 clusters". The data was
    there the whole time (160 domains, 35 clusters); nothing read it.

    Demand scores/bands are deliberately omitted until a source-backed labour
    market ingestion is available. Taxonomy-derived baseline rows are not
    presented as current demand.
    """
    try:
        svc = _svc()
        published_domain_ids = _published_elite_entity_ids("domain")
        res = (
            svc.table("domains")
            .select("id, domain_key, name, description, source_provenance, cluster, elite_domain, excluded")
            .order("cluster")
            .execute()
        )
        rows = [r for r in (res.data or []) if not r.get("excluded")]
        if not rows:
            return ResponseModel(data=_coming_soon("No domains are available yet."))

        # Labour-market demand is NOT exposed here, matching the same policy
        # `_tool` documents: the seeded values are taxonomy-derived
        # (`taxonomy_derived_baseline_v1`), not measured market evidence, so
        # presenting them would assert a fact the data does not support.
        #
        # This previously read `domain_demand_metrics` and attached
        # `inDemandScore` / `demandBand`. The lookup is removed rather than
        # merely unused: keeping a query whose result is discarded is a
        # per-request round trip that buys nothing, and it reads as though the
        # field were still live.
        #
        # Restore both together when a source-backed ingestion lands. Note the
        # scale trap recorded at the time: volume_score is on the source's own
        # scale (13..56 in production), not a percentage -- a meter that
        # assumed 0..10 drew all 160 domains as full demand, including the 108
        # the data calls low. Ship the source's own band, not a derived bar.
        grouped: dict[str, list] = {}
        for r in rows:
            description, description_sources = _student_domain_description(r)
            entry = {
                # The domain route keys on domain_key, not the uuid.
                "id": r.get("domain_key") or r["id"],
                "name": r.get("name"),
                "description": description,
                "descriptionSources": description_sources,
                # Expose only the reviewed, student-facing orientation fields;
                # raw provenance can contain staff-only audit metadata.
                "studentOrientation": _student_domain_orientation(
                    r.get("source_provenance", {}).get("student_orientation")
                    if isinstance(r.get("source_provenance"), dict)
                    else {}
                ),
                # Keep the legacy taxonomy flag during the rolling migration
                # when no publication evidence has been seeded; once the
                # evidence gate contains IDs, only explicitly published rows
                # remain eligible.
                "eliteFlag": bool(r.get("elite_domain")) and (
                    not published_domain_ids
                    or str(r.get("id")) in published_domain_ids
                    or str(r.get("domain_key")) in published_domain_ids
                ),
            }
            grouped.setdefault(r.get("cluster") or "Other", []).append(entry)

        out = [
            {"cluster": cluster, "domains": sorted(domains, key=lambda d: d["name"] or "")}
            for cluster, domains in sorted(grouped.items())
        ]
        return ResponseModel(data=_real(out))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_domain_clusters failed", error=str(exc))
        return ResponseModel(data=_coming_soon("The domain explorer is temporarily unavailable."))


@router.get("/domains/{domain_id}", response_model=ResponseModel)
async def get_domain(domain_id: str, programme_id: Optional[str] = Query(None)):
    """Domain detail (foundation skills, subgroups, tools, certs) with Phase 9
    enrichment. `{domain_id}` is the stable domain_key (e.g. "D001"). Returns a
    `real` DomainV2Enriched envelope, degrading to `coming_soon` on miss/error."""
    try:
        svc = _svc()
        dres = (
            svc.table("domains")
            .select("*")
            .eq("domain_key", domain_id)
            .limit(1)
            .execute()
        )
        if not dres.data:
            return ResponseModel(data=_coming_soon("Domain not found."))
        domain = dres.data[0]

        # A domain is stable, but the reason it appears in a student's route
        # belongs to the specific programme-to-domain edge. Resolve both a
        # canonical programme id and a JAMB identity so the same domain can
        # explain its relationship correctly in either entry path.
        programme_connection = None
        if programme_id:
            canonical_id = str(programme_id)
            programme_row = (
                svc.table("programmes")
                .select("id, name, discipline")
                .eq("id", canonical_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not programme_row:
                jamb_row = (
                    svc.table("programme_mapping")
                    .select("programme_id")
                    .eq("jamb_programme_id", canonical_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                canonical_id = str((jamb_row[0] or {}).get("programme_id") or canonical_id)
                programme_row = (
                    svc.table("programmes")
                    .select("id, name, discipline")
                    .eq("id", canonical_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
            edge_rows = (
                svc.table("programme_domain")
                .select("programme_id, domain_id, match_type")
                .eq("programme_id", canonical_id)
                .eq("domain_id", domain.get("id"))
                .execute()
                .data
                or []
            )
            valid_relationships = {"direct", "functional", "adjacent"}
            relationship_priority = {"direct": 0, "functional": 1, "adjacent": 2}
            valid_edges = [
                str(edge.get("match_type") or "").strip().lower()
                for edge in edge_rows
                if (not edge.get("programme_id") or str(edge.get("programme_id")) == canonical_id)
                and (not edge.get("domain_id") or str(edge.get("domain_id")) == str(domain.get("id")))
                if str(edge.get("match_type") or "").strip().lower() in valid_relationships
            ]
            if programme_row and valid_edges:
                # A duplicate edge must not make the result depend on database
                # row order. Invalid values are ignored, and a valid edge is
                # selected deterministically by the strongest relationship.
                relationship = min(valid_edges, key=lambda value: relationship_priority[value])
                if relationship in {"direct", "functional", "adjacent"}:
                    programme_name = str(programme_row[0].get("name") or "the selected programme")
                    curriculum = _programme_curriculum_contract(
                        svc, canonical_id, programme_row[0], outcomes_only=True,
                    )
                    evidence: dict = {}
                    evidence_rows: list[dict] = []
                    try:
                        evidence_rows = (
                            svc.table("programme_domain_evidence")
                            .select(_PROGRAMME_DOMAIN_EVIDENCE_COLUMNS)
                            .eq("programme_id", canonical_id)
                            .eq("domain_id", domain.get("id"))
                            .limit(1)
                            .execute()
                            .data
                            or []
                        )
                        evidence_rows = [
                            row for row in evidence_rows
                            if _student_programme_domain_evidence(
                                row,
                                programme_id=canonical_id,
                                domain_id=str(domain.get("id")),
                                relationship=relationship,
                            )
                        ]
                        evidence = evidence_rows[0] if evidence_rows else {}
                    except Exception as evidence_exc:  # noqa: BLE001
                        # The evidence table is additive. Older databases may
                        # still expose the relationship label without anchors;
                        # never invent anchors as a fallback.
                        _only_if_not_created("programme-domain evidence", evidence_exc)
                    evidence_is_approved = bool(evidence_rows)
                    if curriculum.get("status") != "available" or not evidence_is_approved:
                        # A stored relationship label is not enough to explain
                        # a student-facing programme connection. Wait for the
                        # clean curriculum and explicit evidence row instead
                        # of falling back to stale mapping or role data.
                        log.debug(
                            "programme-domain connection withheld",
                            programme_id=canonical_id,
                            domain_id=domain.get("id"),
                            curriculum_status=curriculum.get("status"),
                            evidence_present=bool(evidence_rows),
                        )
                    else:
                        course_anchors = [
                            {
                                "title": anchor.get("title"),
                                "code": anchor.get("code"),
                                "matchedAnchors": anchor.get("matched_anchors") or [],
                            }
                            for anchor in (evidence.get("course_anchors") or [])
                            if isinstance(anchor, dict) and anchor.get("title")
                        ]
                        transferable_evidence_rows = [
                            item for item in (evidence.get("transferable_evidence") or [])
                            if isinstance(item, dict) and item.get("evidence")
                        ]
                        transferable_evidence = [item.get("evidence") for item in transferable_evidence_rows]
                        curriculum_outcomes = _programme_domain_outcomes(
                            curriculum.get("outcomes") or [],
                            transferable_evidence_rows,
                        )
                        relation_copy = _programme_domain_explanation(
                            programme_name,
                            str(domain.get("name") or "this field"),
                            relationship,
                            course_anchors,
                            transferable_evidence,
                        )
                        handoff_copy = _programme_domain_handoff_copy(
                            programme_name,
                            str(domain.get("name") or "this field"),
                        )
                        programme_connection = {
                            "programmeId": canonical_id,
                            "programmeName": programme_name,
                            "relationship": relationship,
                            "explanation": relation_copy,
                            **handoff_copy,
                            "transferableLearningNarrative": _programme_domain_transfer_narrative(
                                programme_name,
                                str(domain.get("name") or "this field"),
                                transferable_evidence,
                            ),
                            "curriculumAvailable": True,
                            "curriculumCourseCount": len({
                                str(row.get("courseCode"))
                                for row in curriculum.get("outcomes") or []
                                if row.get("courseCode")
                            }) or None,
                            "courseAnchorQuality": evidence.get("course_anchor_quality"),
                            "courseAnchors": course_anchors,
                            "transferableEvidence": transferable_evidence,
                            "curriculumOutcomes": curriculum_outcomes,
                            "programmeCurriculumThemes": _programme_curriculum_theme_context(
                                curriculum.get("programmeThemes") or [],
                                curriculum_outcomes,
                                curriculum.get("outcomes") or [],
                            ),
                            "mappingSource": evidence.get("mapping_source"),
                            "sourceReviewRequired": False,
                            "reviewRequired": False,
                        }
        domain_uuid = domain["id"]
        published_domain_ids = _published_elite_entity_ids("domain")
        published_role_ids = _published_elite_entity_ids("role")

        # Subgroups, roles, tools, certs (each scoped to the domain).
        sg_res = (
            svc.table("domain_subgroups")
            .select("*")
            .eq("domain_id", domain_uuid)
            .execute()
        )
        role_res = (
            svc.table("domain_roles")
            # Keep the provenance/state fields here. They are required to
            # decide whether a role card is student-visible; selecting only
            # the display columns silently turned every role orientation into
            # an empty payload.
            .select("*")
            .eq("domain_id", domain_uuid)
            .execute()
        )
        d078_routes = d078_guided_area_data() if domain_id == "D078" else None
        d078_routed_role_keys_set = (
            d078_routed_role_keys(role_res.data or []) if d078_routes else set()
        )
        reviewed_role_guidance_keys: set[str] = set()
        if domain_id == "D078":
            # The reviewed Sociology slice must not promote a taxonomy role
            # into a student card merely because it has a legacy description or
            # flattened skill array. Require an exact role-owned context record.
            try:
                # Read the reviewed D078 role keys once and compare case-
                # insensitively. Exact ownership is the gate; descriptions,
                # flattened skills and legacy source rows are not fallbacks.
                reviewed_role_guidance_keys = {
                    str(row.get("context_key") or "").strip().casefold()
                    for row in (
                        svc.table("career_context_items")
                        .select("*")
                        .eq("context_level", "role")
                        .like("context_key", "D078|%")
                        .execute()
                        .data
                        or []
                    )
                    if str(row.get("context_key") or "").strip()
                    and _student_context_item_visible(row, "role")
                }
            except Exception as role_guidance_exc:  # noqa: BLE001
                log.debug("reviewed role guidance layer unavailable", error=str(role_guidance_exc))
        visible_role_rows = [
            row for row in (role_res.data or [])
            if str(row.get("data_state") or "").strip().lower()
            not in {"review_only", "excluded", "audit_only"}
            and (
                domain_id != "D078"
                or str(row.get("role_key") or "").strip().casefold() in d078_routed_role_keys_set
            )
        ]
        if d078_routes:
            # A graph-linked card must resolve to a student-eligible API row.
            # Do not let the area options below bypass the role-level data
            # state gate by joining against the unfiltered taxonomy result.
            d078_routed_role_keys(visible_role_rows)
        role_guidance_keys = set(reviewed_role_guidance_keys)
        if domain_id == "D078":
            # A reviewed route is enough to make the role selectable and its
            # detail route reachable. It is not proof that every role learning
            # item is ready; item-level visibility remains separately gated.
            role_guidance_keys.update(
                d078_routed_role_keys_set
            )
        if domain_id != "D078":
            role_guidance_keys.update(_student_role_guidance_keys(svc, domain_id))
        visible_role_count_by_subgroup: dict[str, int] = {}
        for row in visible_role_rows:
            subgroup_id = row.get("subgroup_id")
            if subgroup_id:
                visible_role_count_by_subgroup[str(subgroup_id)] = (
                    visible_role_count_by_subgroup.get(str(subgroup_id), 0) + 1
                )

        # Role cards need a small, source-backed work preview. Keep this
        # additive and optional so older databases still render the taxonomy,
        # while avoiding a per-role query on the domain endpoint.
        role_work_profiles: dict[str, dict] = {}
        try:
            role_ids = [row.get("id") for row in visible_role_rows if row.get("id")]
            if role_ids:
                work_profile_rows = (
                    svc.table("domain_role_work_profiles")
                    .select(
                        "role_id, source_record_status, activities, work_activities, "
                        "work_context, source_links, limitations, data_state"
                    )
                    .in_("role_id", role_ids)
                    .execute()
                    .data
                    or []
                )
                role_work_profiles = {
                    str(row.get("role_id")): row
                    for row in work_profile_rows
                    if row.get("role_id")
                }
        except Exception as work_profile_exc:  # noqa: BLE001
            log.debug("career domain role work previews unavailable", error=str(work_profile_exc))

        role_context_by_key: dict[str, dict] = {}
        try:
            role_context_rows = (
                svc.table("domain_roles")
                .select("role_key, nigerian_context")
                .eq("domain_id", domain_uuid)
                .execute().data or []
            )
            role_context_by_key = {
                row.get("role_key"): row.get("nigerian_context") or {}
                for row in role_context_rows
                if row.get("role_key")
            }
        except Exception as context_exc:  # noqa: BLE001
            log.debug("career role Nigerian context unavailable", error=str(context_exc))
        tool_res = (
            svc.table("domain_tools")
            .select("*")
            .eq("domain_id", domain_uuid)
            .execute()
        )
        cert_res = (
            svc.table("domain_certifications")
            .select("*")
            .eq("domain_id", domain_uuid)
            .execute()
        )

        method_rows: list[dict] = []
        try:
            method_rows = (
                svc.table("computational_method_evidence")
                .select(
                    "subgroup_id, method_name, classification, competence_status, esco_id, description, evidence_roles, source_provenance, data_state"
                )
                .eq("domain_id", domain_uuid)
                .order("method_name")
                .execute().data or []
            )
        except Exception as method_exc:  # noqa: BLE001
            log.debug("career computational method evidence unavailable", error=str(method_exc))

        methods_by_subgroup: dict[str, list[dict]] = {}
        for method in method_rows:
            if not _student_visible_method_row(method):
                continue
            methods_by_subgroup.setdefault(method.get("subgroup_id"), []).append({
                "name": method.get("method_name"),
                "classification": method.get("classification") or "unknown",
                "competenceStatus": method.get("competence_status") or "unknown",
                "escoId": method.get("esco_id"),
                "description": method.get("description"),
                "evidenceRoles": method.get("evidence_roles") or [],
                "sourceProvenance": method.get("source_provenance") or {},
                "dataState": method.get("data_state"),
            })

        computational_links_by_role: dict[str, list[dict]] = {}
        try:
            computational_links = (
                svc.table("computational_role_subgroup_links")
                .select("role_key, subgroup_id, relationship, evidence_skills")
                .eq("domain_id", domain_uuid)
                .execute().data or []
            )
            subgroup_names = {
                row.get("id"): row.get("label")
                for row in (sg_res.data or [])
                if row.get("id")
            }
            for link in computational_links:
                computational_links_by_role.setdefault(link.get("role_key"), []).append({
                    "id": link.get("subgroup_id"),
                    "name": subgroup_names.get(link.get("subgroup_id")),
                    "relationship": link.get("relationship"),
                    "evidenceSkills": link.get("evidence_skills") or [],
                })
        except Exception as computational_exc:  # noqa: BLE001
            log.debug("career computational subgroup enrichment unavailable", error=str(computational_exc))

        tool_rows = tool_res.data or []
        cert_rows = cert_res.data or []
        # Read all ownership levels for this domain; each row is sorted into
        # its exact domain/subgroup/role bucket below and independently gated
        # before serialization. Excluding role_id rows here made the role
        # resource buckets permanently empty on the domain payload.
        resource_rows = _career_resources(svc, domain_id=domain_uuid)
        reviewed_slice = domain_id == "D078"
        if reviewed_slice:
            resource_rows = _reviewed_guidance_resources(resource_rows)
        resource_rows = _student_guidance_resources(resource_rows)
        curated_domain_foundations = _domain_guidance_foundations(svc, domain_uuid)
        # Student-facing foundations must come from the explicit, domain-owned
        # guidance table. The legacy ``domains.foundation_skills`` JSONB is a
        # role-frequency import retained for audit/admin compatibility; it
        # must never become a fallback recommendation when the additive
        # guidance migration is absent or incomplete.
        domain_foundations = curated_domain_foundations
        tool_resource_urls = _tool_resource_urls(resource_rows)
        domain_context_items = _career_context_items(
            svc, context_level="domain", context_key=domain_id
        )
        if domain_id == "D078":
            domain_context_items = merge_d078_context_items(
                domain_context_items,
                d078_domain_context_items(),
            )
        resources_by_subgroup: dict[str, list[dict]] = {}
        resources_by_role: dict[str, list[dict]] = {}
        domain_resources: list[dict] = []
        for resource in resource_rows:
            if resource.get("roleId"):
                resources_by_role.setdefault(resource["roleId"], []).append(resource)
            elif resource.get("subgroupId"):
                resources_by_subgroup.setdefault(resource["subgroupId"], []).append(resource)
            else:
                domain_resources.append(resource)

        # Optional cross-domain role-family enrichment. The migration is
        # additive, so older databases still render the domain without it.
        family_by_role: dict[str, dict] = {}
        try:
            family_members = (
                svc.table("career_role_family_members")
                .select("role_key, family_id")
                .eq("domain_id", domain_uuid)
                .execute().data or []
            )
            family_ids = list({row.get("family_id") for row in family_members if row.get("family_id")})
            if family_ids:
                families = svc.table("career_role_families").select(
                    "id, family_key, canonical_name, primary_domain_key, aliases, source_confidence, data_state"
                ).in_("id", family_ids).execute().data or []
                family_map = {row.get("id"): row for row in families}
                for member in family_members:
                    family = family_map.get(member.get("family_id"))
                    if family and member.get("role_key"):
                        family_by_role[member["role_key"]] = family
        except Exception as family_exc:  # noqa: BLE001
            log.debug("career domain role-family enrichment unavailable", error=str(family_exc))

        # Domain-scoped tools (subgroup tools attach to their subgroup below).
        domain_tools = [t for t in tool_rows if t.get("scope") == "domain"]
        # D078's existing domain tool rows are O*NET categories aggregated
        # from roles. They are useful audit evidence, not domain-owned student
        # recommendations. The reviewed slice therefore keeps tools at the
        # subgroup/role level until explicit domain ownership is recorded.
        domain_tools = _dedupe_tool_rows(
            [
                tool
                for tool in domain_tools
                if _student_visible_tool_row(tool, domain_key=domain_id, scope="domain")
            ]
        )
        domain_tool_names = {
            str(tool.get("tool_name") or "").strip().casefold()
            for tool in domain_tools
        }

        # Certs split by placement; subgroup certs attach to their subgroup.
        gateway = [_cert(c) for c in cert_rows if c.get("placement") == "gateway" and _student_visible_cert_row(c, scope="domain")]
        role_hint = [_cert(c) for c in cert_rows if c.get("placement") == "role_hint" and _student_visible_cert_row(c, scope="domain")]

        # Subgroups — each carries its cluster skills, tools and specialisation certs.
        subgroups = []
        for sg in sorted(
            (sg_res.data or []),
            key=lambda row: (
                row.get("display_order") is None,
                row.get("display_order") if row.get("display_order") is not None else 0,
                (row.get("label") or "").casefold(),
            ),
        ):
            sg_id = sg["id"]
            if str(sg.get("data_state") or "").strip().lower() in {"review_only", "excluded", "audit_only"}:
                continue
            sg_tools = [
                t for t in tool_rows
                if t.get("subgroup_id") == sg_id and t.get("scope") == "subgroup"
            ]
            sg_tools = _dedupe_tool_rows(
                [
                    tool
                    for tool in sg_tools
                    if _student_visible_tool_row(tool, domain_key=domain_id, scope="subgroup")
                    and str(tool.get("tool_name") or "").strip().casefold() not in domain_tool_names
                ]
            )
            sg_certs = [
                _cert(c)
                for c in cert_rows
                if c.get("subgroup_id") == sg_id and c.get("placement") == "subgroup" and _student_visible_cert_row(c, scope="subgroup")
            ]
            subgroup_skills = _student_layer_skills(
                sg.get("cluster_skills"),
                sg.get("skill_sources"),
                domain_key=domain_id,
                scope="subgroup",
            )
            subgroups.append(
                {
                    "id": sg_id,
                    "iscoSubmajor": sg.get("isco_submajor"),
                     "name": sg.get("label"),
                     "description": sg.get("description"),
                     "whatPeopleDo": sg.get("what_people_do"),
                     "studentOrientation": (sg.get("source_provenance") or {}).get("student_orientation") or {},
                     "workContext": sg.get("work_context") or [],
                     "roleCount": visible_role_count_by_subgroup.get(str(sg_id), 0),
                     "clusterSkills": subgroup_skills,
                     "clusterSkillUris": sg.get("cluster_skill_uris") or {},
                     "sourceConfidence": sg.get("source_confidence"),
                     "dataState": sg.get("data_state"),
                     "displayOrder": sg.get("display_order"),
                     "nigerianContext": sg.get("nigerian_context") or {},
                     "guidanceEvidence": _guidance_evidence(sg.get("nigerian_context") or {}),
                     "skillSources": _student_layer_skill_sources(
                         sg.get("skill_sources"),
                         domain_key=domain_id,
                         scope="subgroup",
                     ),
                     "methodEvidence": methods_by_subgroup.get(sg_id, []),
                      "tools": _tool_groups(sg_tools, tool_resource_urls),
                     "certifications": sg_certs,
                     "resources": _student_guidance_resources(
                          _reviewed_guidance_resources(resources_by_subgroup.get(sg_id, []))
                          if reviewed_slice
                          else resources_by_subgroup.get(sg_id, []),
                          expected_scope="subgroup",
                      ),
                      "contextItems": _career_context_items(
                          svc, context_level="subgroup", context_key=f"{domain_id}|sg:{sg.get('isco_submajor')}"
                      ),
                  }
            )

        # D078's current seven Areas of Specialization/practice supersede its
        # two legacy ISCO subgroup buckets in the guided student route. The
        # catalog and reviewed area→role routes are consumed as recorded; no
        # role-fit decisions are recomputed here.
        if d078_routes:
            current_areas = []
            role_rows_by_key = {
                str(row.get("role_key") or "").strip().casefold(): row
                for row in visible_role_rows
                if row.get("role_key")
            }
            for area in d078_routes["areas"]:
                area_key = area["id"]
                area_items = _career_context_items(
                    svc, context_level="subgroup", context_key=area_key
                )
                area_items = merge_d078_context_items(
                    area_items,
                    d078_area_context_items(area_key),
                )
                area_role_options = []
                for route in area["roleRoutes"]:
                    role_name = str(route.get("roleName") or "").strip()
                    canonical_role_key = f"D078|{re.sub(r'[^a-z0-9]+', ' ', role_name.casefold()).strip()}".casefold()
                    role_row = role_rows_by_key.get(canonical_role_key)
                    if not role_row:
                        raise ValueError(f"D078 graph role has no exact API role row: {route.get('roleGraphId')}")
                    area_role_options.append({
                        "key": role_row.get("role_key") or f"D078|{role_name.casefold()}",
                        "name": role_row.get("role_name"),
                        "description": role_row.get("description"),
                        "studentOrientation": (role_row.get("source_provenance") or {}).get("student_orientation") or {},
                        "roleGraphId": route.get("roleGraphId"),
                        "areaId": route.get("areaId"),
                        "methodRouteCount": route.get("methodRouteCount", 0),
                        "roleItemIds": route.get("roleItemIds") or [],
                        "guidanceAvailable": str(role_row.get("role_key") or "").strip().casefold() in role_guidance_keys,
                    })
                current_areas.append({
                    "id": area_key,
                    "name": area["name"],
                    "description": area["description"],
                    "roleCount": len(area_role_options),
                    "clusterSkills": [],
                    "tools": _tool_groups([], tool_resource_urls),
                    "certifications": [],
                    "resources": [],
                    "contextItems": area_items,
                    "areaSources": area["sources"],
                    "areaRoutes": area["roleRoutes"],
                    "areaRoleOptions": area_role_options,
                    "sourceConfidence": area["sourceConfidence"],
                    "dataState": area["dataState"],
                    "displayOrder": area["displayOrder"],
                    "isCurrentAreaOfSpecialization": True,
                })
            subgroups = current_areas

        roles = [
            {
                "key": r.get("role_key"),
                "name": r.get("role_name"),
                "description": r.get("description"),
                 "studentOrientation": (r.get("source_provenance") or {}).get("student_orientation") or {},
                 "workProfile": _role_work_profile_summary(role_work_profiles.get(str(r.get("id")))),
                 "tier": r.get("tier"),
                "alsoKnownAs": r.get("also_known_as") or [],
                "subgroupId": r.get("subgroup_id"),
                **({
                    "areaRoutes": d078_routes["roleAreas"].get(
                        str(r.get("role_key") or "").strip().casefold(), []
                    ),
                    "areaIds": [
                        route["areaId"]
                        for route in d078_routes["roleAreas"].get(
                            str(r.get("role_key") or "").strip().casefold(), []
                        )
                    ],
                } if d078_routes else {}),
                "nigerianContext": role_context_by_key.get(r.get("role_key"), {}),
                "guidanceEvidence": _guidance_evidence(role_context_by_key.get(r.get("role_key"), {})),
                "computationalSubgroups": computational_links_by_role.get(r.get("role_key"), []),
                "eliteStatus": (
                    r.get("elite_status")
                    if str(r.get("role_key")) in published_role_ids
                    else "deferred"
                ),
                 "crossDomainFamily": (
                    {
                        "key": family_by_role[r["role_key"]].get("family_key"),
                        "name": family_by_role[r["role_key"]].get("canonical_name"),
                        "primaryDomainKey": family_by_role[r["role_key"]].get("primary_domain_key"),
                        "aliases": family_by_role[r["role_key"]].get("aliases") or [],
                        "sourceConfidence": family_by_role[r["role_key"]].get("source_confidence"),
                        "dataState": family_by_role[r["role_key"]].get("data_state"),
                    }
                     if r.get("role_key") in family_by_role else None
                 ),
                "resources": _student_guidance_resources(
                     _reviewed_guidance_resources(resources_by_role.get(r.get("id"), []))
                     if reviewed_slice
                     else resources_by_role.get(r.get("id"), []),
                     expected_scope="role",
                 ),
                 # A role may be retained in the taxonomy/audit record before
                 # its own preparation contract has been reviewed.  Do not let
                 # the student UI promote that raw role row into guidance.
                     "guidanceAvailable": (
                     str(r.get("role_key") or "").strip().casefold() in role_guidance_keys
                     or bool((r.get("source_provenance") or {}).get("student_orientation"))
                     if domain_id == "D078"
                     else bool(
                         str(r.get("role_key") or "").strip().casefold() in role_guidance_keys
                         or r.get("description")
                         or _skill_text(r.get("essential_skills"))
                         or _skill_text(r.get("optional_skills"))
                     )
                 ),
             }
            for r in visible_role_rows
        ]

        domain_description, domain_description_sources = _student_domain_description(domain)
        data = {
            "id": domain.get("domain_key"),
            # D078's approved learner-facing name is the full domain title;
            # older taxonomy rows and role imports store only its shorthand.
            "name": "Social Sciences & Behavioural Research" if domain_id == "D078" else domain.get("name"),
            "cluster": domain.get("cluster"),
            "clusters": domain.get("clusters") or [],
            "description": domain_description,
            "descriptionSources": domain_description_sources,
            "programmeConnection": programme_connection,
            "studentOrientation": _student_domain_orientation(
                (domain.get("source_provenance") or {}).get("student_orientation")
            ),
            "institutionType": domain.get("institution_type") or [],
            "eliteDomain": bool(domain.get("elite_domain")) and (
                str(domain.get("id")) in published_domain_ids
                or str(domain.get("domain_key")) in published_domain_ids
            ),
            "foundationSkills": domain_foundations,
            "foundationSkillUris": domain.get("foundation_skill_uris") or {},
             "sourceConfidence": domain.get("source_confidence"),
             "dataState": domain.get("data_state"),
             "sourceProvenance": domain.get("source_provenance") or {},
             "nigerianContext": domain.get("nigerian_context") or {},
            "guidanceEvidence": _guidance_evidence(domain.get("nigerian_context") or {}),
             "foundationSkillSources": _student_layer_skill_sources(
                 domain.get("foundation_skill_sources"),
                 domain_key=domain_id,
                 scope="domain",
             ),
            "roleCount": domain.get("role_count"),
            "tools": _tool_groups(domain_tools, tool_resource_urls),
            "gatewayCertifications": gateway,
            "roleHintCertifications": role_hint,
            "subgroups": subgroups,
             "roles": roles,
             "resources": _student_guidance_resources(
                 domain_resources,
                 expected_scope="domain",
             ),
             "contextItems": domain_context_items,
          }
        return ResponseModel(data=_real(data))
    except Exception as exc:  # noqa: BLE001 — degrade gracefully to the UI's pending state
        log.error("career get_domain failed", **_failure(exc))
        answer = _coming_soon("We couldn't load this domain right now. Try again.")
        if isinstance(exc, (APIError, httpx.HTTPError)):
            # The app offers "Try again" on this page only for an error. It cannot
            # help when the records themselves do not fit together.
            answer["status"] = "error"
        return ResponseModel(data=answer)


@router.get("/subgroups/{subgroup_id}", response_model=ResponseModel)
async def get_subgroup(subgroup_id: str, programme_id: Optional[str] = Query(None)):
    """Return the parent domain envelope for a saved subgroup.

    Nested subgroup routes already carry the parent domain key. Saved items
    only store the subgroup identity, so this lookup restores the same
    source-grounded subgroup detail without sending the user to the generic
    domain index first.
    """
    try:
        # Current D078 areas are catalog identities, not legacy DB subgroup
        # UUIDs. Return the same parent-domain envelope so the detail screen
        # can resolve the selected area without reviving the two old buckets.
        if is_d078_area_id(subgroup_id):
            return await get_domain("D078", programme_id=programme_id)
        svc = _svc()
        subgroup = (
            svc.table("domain_subgroups")
            .select("domain_id")
            .eq("id", subgroup_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not subgroup:
            return ResponseModel(data=_coming_soon("Area not found."))
        domain = (
            svc.table("domains")
            .select("domain_key")
            .eq("id", subgroup[0].get("domain_id"))
            .limit(1)
            .execute()
            .data
            or []
        )
        if not domain or not domain[0].get("domain_key"):
            return ResponseModel(data=_coming_soon("The parent domain is not available."))
        return await get_domain(str(domain[0]["domain_key"]), programme_id=programme_id)
    except Exception as exc:  # noqa: BLE001
        log.error("career get_subgroup failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Area detail is temporarily unavailable."))


@router.get("/roles/{role_id}", response_model=ResponseModel)
async def get_role(
    role_id: str,
    programme_id: Optional[str] = Query(None),
    area_id: Optional[str] = Query(None),
):
    """Role detail (essential/optional skills + ESCO URIs, tier, appearsIn,
    currency status) with Phase 9 enrichment. `{role_id}` is the stable role_key
    (e.g. "D001|securities trader"). Returns a `real` DomainRoleV2Enriched
    envelope, degrading to `coming_soon` on miss/error."""
    try:
        svc = _svc()
        published_role_ids = _published_elite_entity_ids("role")
        rres = (
            svc.table("domain_roles")
            .select("*")
            .eq("role_key", role_id)
            .limit(2)
            .execute()
        )
        if not rres.data:
            return ResponseModel(data=_coming_soon("Role not found."))
        if str(role_id or "").strip().casefold().startswith("d078|") and len(rres.data) != 1:
            return ResponseModel(data=_coming_soon("This D078 role identity is ambiguous in the API records."))
        role = rres.data[0]
        d078_area_routes: list[dict] = []
        selected_d078_area: dict | None = None
        if str(role.get("role_key") or "").startswith("D078|"):
            d078_data = d078_guided_area_data()
            d078_area_routes = d078_role_routes_for_key(str(role.get("role_key") or ""))
            if d078_area_routes and not d078_role_label_matches(role_id, role.get("role_name")):
                return ResponseModel(data=_coming_soon("This D078 role key does not match its canonical graph identity."))
            if not d078_area_routes:
                return ResponseModel(data=_coming_soon("This role has no currently supported area route."))
            # The current method-aware D078 graph has no direct domain-to-role
            # routes: every role is downstream of at least one selected area.
            # Do not infer an area for direct role URLs, even when the graph
            # currently lists only one area for that role.
            if not area_id:
                return ResponseModel(data=_coming_soon("Choose a connected area before opening this role."))
            if area_id:
                selected_d078_area = next(
                    (
                        area for area in d078_data["areas"]
                        if area["id"] == area_id
                        and any(route["areaId"] == area_id for route in d078_area_routes)
                    ),
                    None,
                )
                if selected_d078_area is None:
                    return ResponseModel(data=_coming_soon("This role is not connected to the selected area."))
        if str(role.get("data_state") or "").strip().lower() in {"review_only", "excluded", "audit_only"}:
            # Taxonomy/audit rows are not student guidance. Do not expose a
            # role merely because someone guessed its URL.
            return ResponseModel(data=_coming_soon("This role is not available in student guidance yet."))
        resource_rows = _career_resources(svc, role_id=role.get("id"))
        if str(role.get("role_key") or "").startswith("D078|"):
            resource_rows = _reviewed_guidance_resources(resource_rows)
        resource_rows = _student_guidance_resources(resource_rows, expected_scope="role")
        role_key = str(role.get("role_key") or "").strip()
        role_context_items = student_role_context_items(svc, role_key, role_id)
        role_context_item_keys = {
            (str(item.get("itemType") or "").casefold(), str(item.get("name") or "").casefold())
            for item in role_context_items
            if item.get("itemType") and item.get("name")
        }
        role_tools: list[dict] = []
        role_certs: list[dict] = []
        role_work_profile: dict | None = None
        try:
            role_tools = (
                svc.table("domain_tools")
                .select("*")
                .eq("role_id", role.get("id"))
                .eq("scope", "role")
                .order("tool_group")
                .order("tool_name")
                .execute().data or []
            )
            role_tools = _dedupe_tool_rows(
                [
                    tool
                    for tool in role_tools
                    if _student_visible_tool_row(
                        tool,
                        domain_key="D078" if str(role.get("role_key") or "").startswith("D078|") else None,
                        # The role-owned contextual item is the ownership gate
                        # for role tools; the taxonomy row itself is often a
                        # legacy role-scope import without guidance_owner.
                        scope=None,
                    )
                    and ("tool", str(tool.get("tool_name") or "").casefold()) in role_context_item_keys
                ]
            )
            if str(role.get("role_key") or "").startswith("D078|"):
                # D078 tool cards now come from the complete, source-backed
                # role-context contract. Avoid showing a second legacy tool
                # row for the same visible item name.
                reviewed_tool_names = {
                    str(item.get("name") or "").strip().casefold()
                    for item in role_context_items if item.get("itemType") == "tool"
                }
                role_tools = [tool for tool in role_tools if str(tool.get("tool_name") or "").strip().casefold() not in reviewed_tool_names]
            role_certs = (
                svc.table("role_certifications").select("*")
                .eq("role_key", role_id).order("name").execute().data or []
            )
            role_certs = [
                cert
                for cert in role_certs
                if _student_visible_cert_row(cert)
                and ("certification", str(cert.get("name") or "").casefold()) in role_context_item_keys
            ]
        except Exception as enrichment_exc:  # noqa: BLE001
            # The role enrichment migration is additive. Existing installations
            # can still render role skills while the patch is being applied.
            log.warning("career role enrichment unavailable", error=str(enrichment_exc))
        role_tool_resource_urls = _tool_resource_urls(resource_rows)

        try:
            work_profile_rows = (
                svc.table("domain_role_work_profiles")
                .select(
                    "source_record_status, onet_occupation_codes, activities, work_activities, "
                    "job_zones, education_signals, work_context, related_occupations, "
                    "wef_signals, source_links, source_provenance, limitations, data_state"
                )
                .eq("role_id", role.get("id"))
                .limit(1)
                .execute()
                .data
                or []
            )
            if work_profile_rows:
                role_work_profile = work_profile_rows[0]
        except Exception as work_profile_exc:  # noqa: BLE001
            # The work-profile table is additive; role meaning and skills remain
            # usable while an older installation is being migrated.
            log.debug("career role work profile unavailable", error=str(work_profile_exc))

        # Imported Supabase rows can be JSON arrays or legacy pipe-delimited
        # text. Normalize once at the API boundary so every client receives the
        # contract promised by DomainRoleV2 and never crashes on `.map()`.
        essential, optional = _student_role_skill_lists(role)
        if role_key.startswith("D078|"):
            # D078 role learning is served by the reviewed context-item
            # contract above. The taxonomy essential/optional arrays are
            # legacy occupational data and have no item-level D078 ownership
            # or requirement rationale, so do not silently serialize them.
            essential, optional = [], []
        essential_uris = role.get("essential_skill_uris") or []
        optional_uris = role.get("optional_skill_uris") or []

        # Parallel URI arrays are index-aligned; be defensive about length mismatch.
        essential_uri_list = [_uri_at(essential_uris, i) for i in range(len(essential))]
        optional_uri_list = [_uri_at(optional_uris, i) for i in range(len(optional))]

        # appearsIn — the same role_name may be reachable from several domains.
        appears_in: list[dict] = []
        role_name = role.get("role_name")
        if role_name:
            same = (
                svc.table("domain_roles")
                .select("role_key, domain_id")
                .eq("role_name", role_name)
                .execute()
            )
            rows = same.data or []
            domain_ids = list({r["domain_id"] for r in rows if r.get("domain_id")})
            dmap: dict[str, dict] = {}
            if domain_ids:
                dref = (
                    svc.table("domains")
                    .select("id, domain_key, name")
                    .in_("id", domain_ids)
                    .execute()
                )
                dmap = {d["id"]: d for d in (dref.data or [])}
            for r in rows:
                d = dmap.get(r.get("domain_id"))
                if d:
                    appears_in.append(
                        {
                            "domainId": d.get("domain_key"),
                            "domainName": d.get("name"),
                            "roleKey": r.get("role_key"),
                        }
                    )

        # Preserve the programme-specific relationship on the role response.
        # A role can be reachable from several domains, so use the first
        # recorded parent for the route context rather than inventing a role-
        # wide mapping explanation. The domain endpoint remains the authority
        # for the evidence and applies the same curriculum/evidence gate.
        programme_connection = None
        if programme_id and appears_in:
            try:
                # Prefer the role's actual parent domain. A role name may be
                # reused across domains, so the first appearance is not a
                # safe source for a programme-specific connection.
                role_domain_key = next(
                    (
                        item.get("domainId")
                        for item in appears_in
                        if item.get("domainId")
                        and any(
                            row.get("role_key") == role_id
                            and row.get("domain_id") == role.get("domain_id")
                            for row in rows
                        )
                    ),
                    appears_in[0].get("domainId"),
                )
                domain_response = await get_domain(
                    str(role_domain_key or ""),
                    programme_id=programme_id,
                )
                domain_envelope = getattr(domain_response, "data", None)
                domain_data = (
                    domain_envelope.get("data")
                    if isinstance(domain_envelope, dict)
                    and domain_envelope.get("status") == "real"
                    else None
                )
                if isinstance(domain_data, dict):
                    programme_connection = domain_data.get("programmeConnection")
            except Exception as connection_exc:  # noqa: BLE001
                log.debug("career role programme connection unavailable", error=str(connection_exc))

        # The role page is downstream of a domain and (when reviewed) a
        # subgroup. Return the parent context explicitly so the client can
        # render the inheritance chain instead of guessing it from a role
        # name or from the first domain in appears_in.
        parent_context: dict = {}
        try:
            domain_parent = None
            if role.get("domain_id"):
                domain_parent_rows = (
                    svc.table("domains")
                    .select("id, domain_key, name")
                    .eq("id", role.get("domain_id"))
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                domain_parent = domain_parent_rows[0] if domain_parent_rows else None
            subgroup_parent = None
            if role.get("subgroup_id"):
                subgroup_parent_rows = (
                    svc.table("domain_subgroups")
                    .select("id, label, domain_id, isco_submajor")
                    .eq("id", role.get("subgroup_id"))
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                subgroup_parent = subgroup_parent_rows[0] if subgroup_parent_rows else None

            domain_key = (domain_parent or {}).get("domain_key")
            subgroup_key = (subgroup_parent or {}).get("id")
            subgroup_context_key = (
                f"{domain_key}|sg:{subgroup_parent.get('isco_submajor')}"
                if domain_key and subgroup_parent and subgroup_parent.get("isco_submajor")
                else None
            )
            parent_domain_items = _career_context_items(
                svc, context_level="domain", context_key=str(domain_key)
            ) if domain_key else []
            parent_subgroup_items = _career_context_items(
                svc, context_level="subgroup", context_key=str(subgroup_context_key)
            ) if subgroup_context_key else []
            if str(role.get("role_key") or "").startswith("D078|"):
                # The method-aware D078 contract is also materialized from
                # reviewed local guidance artifacts. Keep inherited role
                # context complete when database seed rows are absent, while
                # preserving database-backed rows for review updates.
                parent_domain_items = merge_d078_context_items(
                    parent_domain_items, d078_domain_context_items()
                )
                if selected_d078_area:
                    parent_subgroup_items = merge_d078_context_items(
                        _career_context_items(
                            svc,
                            context_level="subgroup",
                            context_key=selected_d078_area["id"],
                        ),
                        d078_area_context_items(selected_d078_area["id"]),
                    )
            parent_context = {
                "domainId": domain_key,
                "domainName": (domain_parent or {}).get("name"),
                "subgroupId": subgroup_key,
                "subgroupName": (subgroup_parent or {}).get("label"),
                "domainFoundation": _domain_guidance_foundations(
                    svc, str(domain_parent.get("id"))
                ) if domain_parent else [],
                "domainItems": parent_domain_items,
                "subgroupItems": parent_subgroup_items,
            }
            if selected_d078_area:
                parent_context.update({
                    "subgroupId": selected_d078_area["id"],
                    "subgroupName": selected_d078_area["name"],
                    "subgroupItems": parent_subgroup_items,
                })
            elif str(role.get("role_key") or "").startswith("D078|"):
                # Never expose either legacy ISCO bucket as the D078 area
                # context when no specific area route was selected.
                parent_context.update({"subgroupId": None, "subgroupName": None, "subgroupItems": []})
        except Exception as parent_exc:  # noqa: BLE001
            log.debug("career role parent context unavailable", error=str(parent_exc))

        role_families: list[dict] = []
        try:
            member_rows = svc.table("career_role_family_members").select(
                "family_id"
            ).eq("role_key", role_id).execute().data or []
            family_ids = list({row.get("family_id") for row in member_rows if row.get("family_id")})
            if family_ids:
                family_rows = svc.table("career_role_families").select(
                    "id, family_key, canonical_name, primary_domain_key, aliases, source_confidence, data_state, source_provenance, nigerian_context"
                ).in_("id", family_ids).execute().data or []
                link_rows = svc.table("career_role_family_domains").select(
                    "family_id, domain_key, relationship"
                ).in_("family_id", family_ids).execute().data or []
                links_by_family: dict[str, list] = {}
                for link in link_rows:
                    links_by_family.setdefault(link.get("family_id"), []).append({
                        "domainKey": link.get("domain_key"),
                        "relationship": link.get("relationship"),
                    })
                for family in family_rows:
                    role_families.append({
                        "key": family.get("family_key"),
                        "name": family.get("canonical_name"),
                        "primaryDomainKey": family.get("primary_domain_key"),
                        "aliases": family.get("aliases") or [],
                        "domains": links_by_family.get(family.get("id"), []),
                        "sourceConfidence": family.get("source_confidence"),
                        "dataState": family.get("data_state"),
                        "sourceProvenance": family.get("source_provenance") or {},
                        "nigerianContext": family.get("nigerian_context") or {},
                    })
        except Exception as family_exc:  # noqa: BLE001
            log.debug("career role-family detail unavailable", error=str(family_exc))

        computational_subgroups: list[dict] = []
        try:
            link_rows = svc.table("computational_role_subgroup_links").select(
                "subgroup_id, relationship, evidence_skills"
            ).eq("role_id", role.get("id")).execute().data or []
            subgroup_ids = list({row.get("subgroup_id") for row in link_rows if row.get("subgroup_id")})
            subgroup_map = {}
            if subgroup_ids:
                subgroup_map = {
                    row.get("id"): row
                    for row in svc.table("domain_subgroups").select("id, label, domain_id").in_("id", subgroup_ids).execute().data or []
                }
            computational_subgroups = [
                {
                    "id": row.get("subgroup_id"),
                    "name": (subgroup_map.get(row.get("subgroup_id")) or {}).get("label"),
                    "relationship": row.get("relationship"),
                    "evidenceSkills": row.get("evidence_skills") or [],
                }
                for row in link_rows
            ]
        except Exception as computational_exc:  # noqa: BLE001
            log.debug("career role computational subgroup enrichment unavailable", error=str(computational_exc))

        computational_methods: list[dict] = []
        try:
            method_subgroup_ids = {
                role.get("subgroup_id"),
                *(item.get("id") for item in computational_subgroups),
            }
            method_subgroup_ids.discard(None)
            if method_subgroup_ids:
                method_rows = svc.table("computational_method_evidence").select(
                    "subgroup_id, method_name, classification, competence_status, esco_id, description, evidence_roles, source_provenance, data_state"
                ).eq("domain_id", role.get("domain_id")).in_("subgroup_id", list(method_subgroup_ids)).order("method_name").execute().data or []
                # A subgroup-level method is not automatically a method for
                # every role placed under that subgroup.  Show it only where
                # the method evidence names this exact role/key; otherwise it
                # stays available for data audit but is withheld from students.
                role_method_keys = {
                    str(role_id).strip().casefold(),
                    str(role.get("role_key") or "").strip().casefold(),
                    str(role.get("role_name") or "").strip().casefold(),
                }
                computational_methods = [
                    {
                        "subgroupId": row.get("subgroup_id"),
                        "name": row.get("method_name"),
                        "classification": row.get("classification") or "unknown",
                        "competenceStatus": row.get("competence_status") or "unknown",
                        "escoId": row.get("esco_id"),
                        "description": row.get("description"),
                        "evidenceRoles": row.get("evidence_roles") or [],
                        "sourceProvenance": row.get("source_provenance") or {},
                        "dataState": row.get("data_state"),
                    }
                    for row in method_rows
                    if _student_visible_method_row(row)
                    if role_method_keys.intersection({
                        str(value).strip().casefold()
                        for value in (row.get("evidence_roles") or [])
                        if value
                    })
                ]
        except Exception as method_exc:  # noqa: BLE001
            log.debug("career role computational method evidence unavailable", error=str(method_exc))

        role_area_routes = []
        role_area_tool_options: list[dict] = []
        if role_key.startswith("D078|"):
            role_area_routes = d078_role_routes_for_key(role_key)
            if selected_d078_area:
                selected_role_tool_ids = {
                    str(item.get("canonicalToolId") or "").casefold()
                    for item in role_context_items if item.get("itemType") == "tool"
                }
                role_area_tool_options = d078_area_tool_options(
                    str(selected_d078_area["id"]), exclude_canonical_tool_ids=selected_role_tool_ids
                )
        data = {
            "key": role.get("role_key"),
            "name": role.get("role_name"),
            "description": role.get("description"),
            "studentOrientation": (role.get("source_provenance") or {}).get("student_orientation") or {},
            "programmeConnection": programme_connection,
            "subgroupId": (
                selected_d078_area["id"] if selected_d078_area
                else None if str(role.get("role_key") or "").startswith("D078|")
                else role.get("subgroup_id")
            ),
            **({
                "areaIds": list(dict.fromkeys(route["areaId"] for route in d078_area_routes)),
            } if str(role.get("role_key") or "").startswith("D078|") else {}),
            "parentContext": parent_context,
            "computationalSubgroups": computational_subgroups,
            "computationalMethods": computational_methods,
            "tier": role.get("tier"),
            "alsoKnownAs": role.get("also_known_as") or [],
            "iscoGroup": role.get("isco_group"),
            "escoCode": role.get("esco_code"),
            "eliteStatus": (
                role.get("elite_status")
                if str(role.get("role_key")) in published_role_ids
                else "deferred"
            ),
            "escoOccupationUris": role.get("esco_occupation_uris") or [],
            # O*NET occupation identifiers are staff evidence.  They can be
            # used to audit the role but must not become a student link or a
            # hidden URL-construction path on the reviewed Sociology route.
            "onetOccupationCodes": [] if str(role.get("role_key") or "").startswith("D078|") else (role.get("onet_occupation_codes") or []),
            "onetEssentialSkills": [
                {
                    "elementId": item.get("element_id"),
                    "elementName": item.get("element_name"),
                    "importance": item.get("importance"),
                    "source": item.get("source"),
                    "sourceConfidence": item.get("source_confidence"),
                    "dataState": item.get("data_state"),
                }
                for item in (role.get("onet_essential_skills") or [])
                if item.get("element_id") and item.get("element_name")
            ] if not str(role.get("role_key") or "").startswith("D078|") else [],
            "sourceConfidence": role.get("source_confidence"),
            "dataState": role.get("data_state"),
            "nigerianContext": role.get("nigerian_context") or {},
            "guidanceEvidence": _guidance_evidence(role.get("nigerian_context") or {}),
            "sourceProvenance": _student_source_provenance(role.get("source_provenance")),
            "workProfile": {
                "sourceRecordStatus": role_work_profile.get("source_record_status"),
                "onetOccupationCodes": [] if str(role.get("role_key") or "").startswith("D078|") else (role_work_profile.get("onet_occupation_codes") or []),
                "activities": role_work_profile.get("activities") or [],
                "workActivities": role_work_profile.get("work_activities") or [],
                "jobZones": role_work_profile.get("job_zones") or [],
                "educationSignals": role_work_profile.get("education_signals") or [],
                "workContext": role_work_profile.get("work_context") or [],
                "relatedOccupations": role_work_profile.get("related_occupations") or [],
                "wefSignals": role_work_profile.get("wef_signals") or [],
                "sourceLinks": _student_source_links(role_work_profile.get("source_links")),
                "sourceProvenance": _student_source_provenance(role_work_profile.get("source_provenance")),
                "limitations": role_work_profile.get("limitations") or [],
                "dataState": role_work_profile.get("data_state"),
            } if role_work_profile else None,
            "essentialSkills": essential,
            "optionalSkills": optional,
            "tools": [
                {
                    "name": t.get("tool_name"),
                    "group": t.get("tool_group"),
                    "description": None,
                    "roleFreq": t.get("role_freq"),
                    "score": t.get("score"),
                    "source": t.get("source"),
                    "elementName": t.get("element_name"),
                    "elementId": t.get("element_id"),
                    "sourceConfidence": t.get("source_confidence"),
                    "dataState": t.get("data_state"),
                    "sourceProvenance": t.get("source_provenance") or {},
                    "toolUrl": t.get("tool_url") or role_tool_resource_urls.get(str(t.get("tool_name") or "").strip().casefold()),
                }
                for t in role_tools if t.get("tool_name")
            ],
            "certifications": [
                {**_cert(c), "source": c.get("source")}
                for c in role_certs if c.get("name")
            ],
            "essentialSkillUris": essential_uri_list,
            "optionalSkillUris": optional_uri_list,
            "appearsIn": appears_in,
            "roleFamilies": role_families,
            # Phase 9 currency status
            "currencyStatus": role.get("currency_status"),
            "currencyVerifiedAt": _date_str(role.get("currency_verified_at")),
            "currencySource": role.get("currency_source"),
            "resources": resource_rows,
            "contextItems": role_context_items,
            "areaRoutes": role_area_routes,
            "areaToolOptions": role_area_tool_options,
            "guidanceAvailable": bool(role_area_routes) if role_key.startswith("D078|") else bool(role_context_items),
            "learningItemsAvailable": bool(role_context_items),
        }
        return ResponseModel(data=_real(data))
    except Exception as exc:  # noqa: BLE001
        log.error("career get_role failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Role detail is temporarily unavailable."))


# ── Phase 7 content: opportunities · elite pathways · scholarships ─
# Tables ship empty (live data only); every list endpoint degrades to a
# coming_soon envelope until content rows exist.

def _opportunity_out(r: dict, org: Optional[dict]) -> dict:
    return {
        "id": r.get("id"),
        "title": r.get("title"),
        "organisation": {
            "id": (org or {}).get("id") or r.get("organisation_id") or "",
            "name": (org or {}).get("name") or "",
            "sector": (org or {}).get("sector"),
            "country": (org or {}).get("country"),
            "nigeriaOffice": (org or {}).get("nigeria_office"),
            "likelihood": (org or {}).get("likelihood"),
        },
        "type": r.get("opp_type"),
        "scope": r.get("scope"),
        "workMode": r.get("work_mode"),
        "eligibleInstitutionTypes": r.get("eligible_institution_types") or [],
        "domainIds": r.get("domain_keys") or [],
        "roleIds": r.get("role_keys") or [],
        "country": r.get("country"),
        "salaryNgnMin": _num(r.get("salary_ngn_min")),
        "salaryNgnMax": _num(r.get("salary_ngn_max")),
        "applicationWindow": r.get("application_window"),
        "applicationDeadline": _date_str(r.get("application_deadline")),
        "careersUrl": r.get("careers_url"),
        "visaRoute": r.get("visa_route"),
        "likelihood": r.get("likelihood"),
        "description": r.get("description"),
        "skills": r.get("skills") or [],
        "certifications": r.get("certifications") or [],
    }


def _orgs_by_id(rows: list) -> dict:
    ids = list({r.get("organisation_id") for r in rows if r.get("organisation_id")})
    if not ids:
        return {}
    res = _svc().table("organisations").select("*").in_("id", ids).execute()
    return {o["id"]: o for o in (res.data or [])}


@router.get("/opportunities", response_model=ResponseModel)
async def list_opportunities(
    domain_id: Optional[str] = None,
    institution_type: Optional[str] = None,
    scope: Optional[str] = None,
    opp_type: Optional[str] = None,
    work_mode: Optional[str] = None,
    likelihood: Optional[str] = None,
    region: Optional[str] = None,
    limit: int = 60,
):
    """Opportunities hub list. Filters mirror OpportunityFilter in career.ts."""
    try:
        query = _svc().table("opportunities").select("*").eq("active", True)
        if domain_id:
            query = query.contains("domain_keys", [domain_id])
        if institution_type:
            query = query.contains("eligible_institution_types", [institution_type])
        if scope:
            query = query.eq("scope", scope)
        if opp_type:
            query = query.eq("opp_type", opp_type)
        if work_mode:
            query = query.eq("work_mode", work_mode)
        if likelihood:
            query = query.eq("likelihood", likelihood)
        if region:
            query = query.eq("region", region)
        rows = query.order("created_at", desc=True).limit(min(limit, 100)).execute().data or []
        if not rows:
            return ResponseModel(data=_coming_soon("Opportunities are coming soon."))
        orgs = _orgs_by_id(rows)
        return ResponseModel(data=_real([_opportunity_out(r, orgs.get(r.get("organisation_id"))) for r in rows]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_opportunities failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Opportunities are temporarily unavailable."))


@router.get("/opportunities/{opportunity_id}", response_model=ResponseModel)
async def get_opportunity(opportunity_id: str):
    try:
        res = _svc().table("opportunities").select("*").eq("id", opportunity_id).limit(1).execute()
        row = (res.data or [None])[0]
        if not row:
            return ResponseModel(data=_coming_soon("This opportunity is no longer available."))
        orgs = _orgs_by_id([row])
        return ResponseModel(data=_real(_opportunity_out(row, orgs.get(row.get("organisation_id")))))
    except Exception as exc:  # noqa: BLE001
        log.error("career get_opportunity failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Opportunity detail is temporarily unavailable."))


@router.get("/elite-pathways", response_model=ResponseModel)
async def list_elite_pathways():
    """ElitePathwaySummary[] for the elite hub."""
    try:
        rows = (
            _svc().table("elite_pathways")
            .select("id, name, cluster, firms, compensation_label, selectivity_label, nigerian_advantage")
            .eq("active", True).order("name").execute().data or []
        )
        if not rows:
            return ResponseModel(data=_coming_soon("Elite pathways are coming soon."))
        return ResponseModel(data=_real([
            {
                "id": r["id"], "name": r["name"], "cluster": r.get("cluster"),
                "firms": r.get("firms") or [],
                "compensationLabel": r.get("compensation_label"),
                "selectivityLabel": r.get("selectivity_label"),
                "nigerianAdvantage": bool(r.get("nigerian_advantage")),
                "eliteFlag": True,
            }
            for r in rows
        ]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_elite_pathways failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Elite pathways are temporarily unavailable."))


@router.get("/elite-pathways/{pathway_id}", response_model=ResponseModel)
async def get_elite_pathway(pathway_id: str):
    try:
        res = _svc().table("elite_pathways").select("*").eq("id", pathway_id).limit(1).execute()
        r = (res.data or [None])[0]
        if not r:
            return ResponseModel(data=_coming_soon("This elite pathway is not published yet."))
        return ResponseModel(data=_real({
            "id": r["id"], "name": r["name"], "cluster": r.get("cluster"),
            "firms": r.get("firms") or [],
            "compensationLabel": r.get("compensation_label"),
            "selectivityLabel": r.get("selectivity_label"),
            "nigerianAdvantage": bool(r.get("nigerian_advantage")),
            "eliteFlag": True,
            "description": r.get("description"),
            "formation": r.get("formation") or [],
            "pinnacle": r.get("pinnacle") or [],
            "bridgePlanId": r.get("bridge_plan_id"),
        }))
    except Exception as exc:  # noqa: BLE001
        log.error("career get_elite_pathway failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Elite pathway detail is temporarily unavailable."))


@router.get("/bridge-plans/{plan_id}", response_model=ResponseModel)
async def get_bridge_plan(plan_id: str):
    try:
        res = _svc().table("bridge_plans").select("*").eq("id", plan_id).limit(1).execute()
        r = (res.data or [None])[0]
        if not r:
            return ResponseModel(data=_coming_soon("This bridge plan is not published yet."))
        return ResponseModel(data=_real({
            "id": r["id"], "from": r.get("from_label"), "to": r.get("to_label"),
            "layers": r.get("layers") or [],
            "coveredUserTypes": r.get("covered_user_types") or [],
        }))
    except Exception as exc:  # noqa: BLE001
        log.error("career get_bridge_plan failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Bridge plan is temporarily unavailable."))


@router.get("/scholarships", response_model=ResponseModel)
async def list_scholarships(limit: int = 60):
    try:
        rows = (
            _svc().table("scholarships").select("*").eq("active", True)
            .order("name").limit(min(limit, 100)).execute().data or []
        )
        if not rows:
            return ResponseModel(data=_coming_soon("Scholarships are coming soon."))
        return ResponseModel(data=_real([
            {
                "id": r["id"], "name": r["name"], "funded": r.get("funded"),
                "level": r.get("level_label"), "destination": r.get("destination"),
                "disciplines": r.get("disciplines") or [],
                "opensLabel": r.get("opens_label"), "url": r.get("url"),
            }
            for r in rows
        ]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_scholarships failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Scholarships are temporarily unavailable."))


@router.get("/application-windows", response_model=ResponseModel)
async def list_application_windows(limit: int = 60):
    """Windows with status DERIVED from opens_at/closes_at so rows never go stale."""
    try:
        rows = (
            _svc().table("application_windows").select("*")
            .order("closes_at", desc=False).limit(min(limit, 100)).execute().data or []
        )
        if not rows:
            return ResponseModel(data=_coming_soon("Application windows are coming soon."))
        today = datetime.now(timezone.utc).date()
        out = []
        for r in rows:
            opens = r.get("opens_at")
            closes = r.get("closes_at")
            opens_d = datetime.fromisoformat(str(opens)).date() if opens else None
            closes_d = datetime.fromisoformat(str(closes)).date() if closes else None
            if closes_d and closes_d < today:
                status = "closed"
            elif opens_d and opens_d > today:
                status = "opening_soon"
            elif closes_d and (closes_d - today).days <= 14:
                status = "closing_soon"
            else:
                status = "open"
            out.append({
                "id": r["id"], "title": r["title"],
                "organisationName": r.get("organisation_name"),
                "status": status,
                "whenLabel": r.get("when_label")
                or (f"Closes {closes_d.isoformat()}" if closes_d else (f"Opens {opens_d.isoformat()}" if opens_d else "Dates TBC")),
                "opportunityId": r.get("opportunity_id"),
            })
        return ResponseModel(data=_real(out))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_application_windows failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Application windows are temporarily unavailable."))


@router.get("/skills/discover", response_model=ResponseModel)
async def discover_by_skills(
    skills: Optional[Any] = Query(None),
    match: str = Query("both"),
    intent: str = Query("learned"),
    category: Optional[str] = Query(None),
    item_type: Optional[str] = Query(None),
    user_type: Optional[Any] = Query(None),
    admin_type: Optional[str] = Query(None),
):
    """Map one or more known/intended skills back through the career graph.

    This is deliberately computed from the imported domain/role/tool/cert
    tables. It does not invent domain counts, demand figures, or curated
    combinations. ``both`` is an intersection (Python + C++ means the same
    domain must match both); ``either`` is a union for exploration.
    """
    learner_rules = {
        "secondary_school": ("ss1", "ss2", "ss3"),
        "tutorial_centre": ("jamb",),
        "jamb_cafe": ("jamb",),
        "university": ("undergraduate",),
    }
    normalized_admin_type = (admin_type or "").strip().lower() or None
    raw_user_types = user_type if isinstance(user_type, list) else [user_type]
    normalized_user_types = list(dict.fromkeys(
        str(value or "").strip().lower()
        for value in raw_user_types
        if str(value or "").strip()
    ))
    normalized_user_type = normalized_user_types[0] if len(normalized_user_types) == 1 else None
    if normalized_admin_type == "university":
        raise HTTPException(
            status_code=400,
            detail="The skills matcher does not provide undergraduate guidance for university admins.",
        )
    allowed_user_types = learner_rules.get(normalized_admin_type, ())
    if len(normalized_user_types) > 1 and normalized_admin_type != "secondary_school":
        raise HTTPException(status_code=400, detail="Only secondary schools may select more than one learner stage.")
    invalid_user_types = [value for value in normalized_user_types if allowed_user_types and value not in allowed_user_types]
    if invalid_user_types:
        raise HTTPException(
            status_code=400,
            detail=f"{normalized_admin_type} guidance supports: {', '.join(allowed_user_types)}.",
        )

    raw_terms = skills if isinstance(skills, list) else (skills or "").split(",")
    terms: list[str] = []
    seen_terms: set[str] = set()
    for item in raw_terms:
        clean = str(item or "").strip()
        key = clean.casefold()
        if clean and key not in seen_terms:
            seen_terms.add(key)
            terms.append(clean)
    match_mode = (match or "both").strip().lower()
    if match_mode not in {"both", "either"}:
        return ResponseModel(success=False, message="Match must be both or either.", data=None)
    intent_mode = (intent or "learned").strip().lower()
    if intent_mode not in {"learned", "intended"}:
        return ResponseModel(success=False, message="Skill intent must be learned or intended.", data=None)
    category = (category or "").strip().casefold() or None
    requested_item_type = (item_type or "").strip().casefold() or None
    category_item_types = {
        "skill": "skill", "skills": "skill",
        "competency": "competency", "competencies": "competency",
        "tool": "tool", "tools": "tool",
        "cert": "certification", "certification": "certification",
        "certifications": "certification",
    }
    if requested_item_type:
        requested_item_type = category_item_types.get(requested_item_type)
        if not requested_item_type:
            return ResponseModel(success=False, message="Item type must be skill, competency, tool, or certification.", data=None)
    elif category in category_item_types:
        requested_item_type = category_item_types[category]
        category = None
    try:
        svc = _svc()
        domains = _paged_rows(lambda start, end: svc.table("domains").select(
            "id, domain_key, name, cluster, description, institution_type, foundation_skills, foundation_skill_sources"
        ))
        roles = _paged_rows(lambda start, end: svc.table("domain_roles").select(
            "id, role_key, role_name, domain_id, subgroup_id, essential_skills, optional_skills, tier, data_state, "
            # The rest of source_provenance is about 50 kB a role, for every role.
            "student_skill_selection:source_provenance->student_skill_selection"
        ))
        subgroups = _paged_rows(lambda start, end: svc.table("domain_subgroups").select(
            "id, domain_id, label, cluster_skills, skill_sources"
        ))
        tool_select = (
            "id, domain_id, subgroup_id, scope, tool_name, tool_group, element_name, "
            "guidance_owner, source_provenance, data_state"
        )
        # Whole rows, as the domain page and the search read them: the review
        # columns the visibility rule looks for are not in this table, and
        # naming them made every skill search fail.
        cert_select = "*"
        matcher = SkillMatcher(terms)
        catalogue_texts = list(dict.fromkeys(text for term in terms for text in search_texts(term)))
        # Search the full tool/certification catalogue by the entered terms.
        # Loading an arbitrary first 10,000 rows made valid later-page items
        # unsearchable.  Category browsing still receives a paged full read.
        if terms:
            tools = []
            certs = []
            # A wider "contains" search only narrows the catalogue; the
            # whole-word rule below decides what is shown.
            for safe_term in catalogue_texts:
                tools.extend(_paged_rows(
                    lambda start, end, safe_term=safe_term: svc.table("domain_tools")
                    .select(tool_select)
                    .ilike("tool_name", f"%{safe_term}%"),
                ))
                certs.extend(_paged_rows(
                    lambda start, end, safe_term=safe_term: svc.table("domain_certifications")
                    .select(cert_select)
                    .ilike("name", f"%{safe_term}%"),
                ))
        elif category:
            tools = _paged_rows(
                lambda start, end: svc.table("domain_tools").select(tool_select),
            )
            certs = _paged_rows(
                lambda start, end: svc.table("domain_certifications").select(cert_select),
            )
        else:
            tools = []
            certs = []

        def dedupe_rows(rows: list[dict], keys: tuple[str, ...]) -> list[dict]:
            seen: set[tuple[str, ...]] = set()
            result: list[dict] = []
            for row in rows:
                identity = tuple(str(row.get(key) or "").strip().casefold() for key in keys)
                if not any(identity) or identity in seen:
                    continue
                seen.add(identity)
                result.append(row)
            return result

        tools = dedupe_rows(tools, ("domain_id", "scope", "tool_name", "tool_group"))
        certs = dedupe_rows(certs, ("domain_id", "name", "body", "level"))
        domain_by_id = {row.get("id"): row for row in domains if row.get("id")}
        reviewed_d078_role_keys: set[str] = set()
        # Only when that field can be in the answer: a failed read must not take
        # away the list of clusters, which does not depend on these rows.
        if any(
            row.get("domain_key") == "D078"
            and (str(row.get("cluster") or "").casefold() == category if category else terms)
            for row in domains
        ):
            try:
                reviewed_d078_role_keys = {
                    str(row.get("context_key") or "").strip().casefold()
                    for row in _paged_rows(lambda start, end: svc.table("career_context_items")
                        .select("*")
                        .eq("context_level", "role")
                        .like("context_key", "D078|%"))
                    if _student_context_item_visible(row, "role")
                }
            except Exception as role_guidance_exc:  # noqa: BLE001
                _only_if_not_created("learning items", role_guidance_exc)
        roles_by_domain: dict[str, list[dict]] = {}
        for row in roles:
            domain_key = (domain_by_id.get(row.get("domain_id")) or {}).get("domain_key")
            if (
                row.get("domain_id")
                and str(row.get("data_state") or "source_backed").strip().lower()
                not in {"review_only", "excluded", "audit_only", "not_established"}
                and (
                    domain_key != "D078"
                    or str(row.get("role_key") or "").strip().casefold() in reviewed_d078_role_keys
                )
            ):
                roles_by_domain.setdefault(row["domain_id"], []).append(row)
        groups_by_domain: dict[str, list[dict]] = {}
        for row in subgroups:
            if row.get("domain_id"):
                groups_by_domain.setdefault(row["domain_id"], []).append(row)
        tools_by_domain: dict[str, list[dict]] = {}
        for row in tools:
            domain_key = (domain_by_id.get(row.get("domain_id")) or {}).get("domain_key")
            scope = str(row.get("scope") or "").strip().lower()
            if (
                row.get("domain_id")
                and scope in {"domain", "subgroup"}
                and _student_visible_tool_row(row, domain_key=domain_key, scope=scope)
            ):
                tools_by_domain.setdefault(row["domain_id"], []).append(row)
        certs_by_domain: dict[str, list[dict]] = {}
        for row in certs:
            if row.get("domain_id") and _student_visible_cert_row(row):
                certs_by_domain.setdefault(row["domain_id"], []).append(row)

        categories = sorted({
            str(row.get("cluster")).strip() for row in domains
            if row.get("cluster") and str(row.get("cluster")).strip()
        })
        if category:
            domains = [row for row in domains if str(row.get("cluster") or "").casefold() == category]
        elif not terms:
            # The empty state is a category browser, not a bulk graph export.
            # A category click supplies the scope for the next read.
            domains = []

        context_select = (
            "id, context_level, context_key, domain_key, item_type, item_key, name, "
            "plain_meaning, contextual_use, expected_output, priority, priority_reason, "
            "source_references, source_locators, geographic_scope, guidance_owner, data_state, "
            "claim_review_state, claim_evidence, link_state, link_url, link_title, "
            "link_source_reference, link_accessed_at, link_confidence, link_evidence, "
            "link_kind, link_level, link_language, link_access, link_duration"
        )
        context_candidates: list[dict] = []
        if terms:
            # Context items are the authoritative source for competencies and
            # programme/domain-owned learning additions.  Search by item name
            # so a typed competency, tool, or certification can open its graph
            # even when it is not copied into a legacy skill array.
            try:
                for safe_term in catalogue_texts:
                    context_candidates.extend(_paged_rows(
                        lambda start, end, safe_term=safe_term: svc.table("career_context_items")
                        .select(context_select)
                        .ilike("name", f"%{safe_term}%"),
                    ))
            except Exception as context_search_exc:  # noqa: BLE001
                # Older partially migrated installations may not have the
                # additive context table.  The base graph remains usable.
                _only_if_not_created("learning items", context_search_exc)
                context_candidates = []
        context_candidates = [
            row
            for row in dedupe_rows(context_candidates, ("context_level", "context_key", "item_type", "item_key", "name"))
            if _student_context_item_visible(row, str(row.get("context_level") or ""))
        ]
        context_by_domain: dict[str, list[dict]] = {}
        for row in context_candidates:
            if row.get("domain_key"):
                context_by_domain.setdefault(str(row["domain_key"]), []).append(row)

        def domain_terms(domain: dict) -> list[str]:
            domain_key = domain.get("domain_key")
            values = _student_layer_skills(
                domain.get("foundation_skills"),
                domain.get("foundation_skill_sources"),
                domain_key=domain_key,
                scope="domain",
            )
            for group in groups_by_domain.get(domain.get("id"), []):
                values.extend(_student_layer_skills(
                    group.get("cluster_skills"),
                    group.get("skill_sources"),
                    domain_key=domain_key,
                    scope="subgroup",
                ))
            for role in roles_by_domain.get(domain.get("id"), []):
                role_essential, role_optional = _student_role_skill_lists(role)
                values.extend(role_essential)
                values.extend(role_optional)
            values.extend(str(row.get("tool_name")) for row in tools_by_domain.get(domain.get("id"), []) if row.get("tool_name"))
            values.extend(str(row.get("name")) for row in certs_by_domain.get(domain.get("id"), []) if row.get("name"))
            values.extend(
                str(row.get("name"))
                for row in context_by_domain.get(str(domain_key), [])
                if row.get("name")
            )
            return values

        def unique(values: list[str]) -> list[str]:
            seen: set[str] = set()
            result: list[str] = []
            for value in values:
                clean = value.strip()
                key = clean.casefold()
                if clean and key not in seen:
                    seen.add(key)
                    result.append(clean)
            return result

        def match_label(score: float) -> str:
            # 1.0 is only reached when every typed skill is listed by name.
            if score >= LISTED:
                return "Direct match"
            if score >= 0.75:
                return "Strong match"
            if score > 0:
                return "Partial match"
            return "Related addition"

        def explain(found: dict[str, float], values: list[str], here: str = "") -> str:
            return explain_strength(found, here) + matcher.product_notes(found, values)

        def explain_strength(found: dict[str, float], here: str) -> str:
            if not terms:
                return "Shown while browsing the graph."
            listed = sum(strength >= LISTED for strength in found.values())
            if listed == len(terms):
                return f"Matches every selected skill{here}."
            if listed == len(found):
                return f"Matches {listed} of {len(terms)} selected skills; review the gaps below."
            if not listed:
                return "Lists related skills, not your exact ones; review the gaps below."
            return f"Lists {listed} of {len(terms)} selected skills, and others related to them; review the gaps below."

        def best_first(row: dict) -> tuple:
            return (
                -(row.get("matchScore") or 0),
                -(row.get("domainMatchScore") or 0),
                str(row.get("roleName") or row.get("name") or "").casefold(),
                str(row.get("domainName") or "").casefold(),
                str(row.get("roleKey") or row.get("key") or row.get("id") or row.get("contextKey") or ""),
            )

        matched_domains = []
        for domain in domains:
            matched = matcher.best(domain_terms(domain))
            if terms and ((match_mode == "both" and len(matched) != len(terms)) or (match_mode == "either" and not matched)):
                continue
            own_layers = _student_layer_skills(
                domain.get("foundation_skills"),
                domain.get("foundation_skill_sources"),
                domain_key=domain.get("domain_key"),
                scope="domain",
            )
            for group in groups_by_domain.get(domain.get("id"), []):
                own_layers.extend(_student_layer_skills(
                    group.get("cluster_skills"),
                    group.get("skill_sources"),
                    domain_key=domain.get("domain_key"),
                    scope="subgroup",
                ))
            score = share_of(0.7 * matcher.score(matched) + 0.3 * matcher.score(matcher.best(own_layers)))
            matched_domains.append((domain, matched, score))
        # Best field first, so every list built from the fields starts there too.
        matched_domains.sort(key=lambda item: (
            -item[2], str(item[0].get("name") or "").casefold(), str(item[0].get("domain_key") or ""),
        ))

        contextual_rows: list[dict] = []
        if matched_domains and (terms or category):
            try:
                domain_keys = [
                    str(domain.get("domain_key"))
                    for domain, _matched, _score in matched_domains
                    if domain.get("domain_key")
                ]
                contextual_rows = _paged_rows(
                    lambda start, end: svc.table("career_context_items")
                    .select(context_select)
                    .in_("domain_key", domain_keys),
                )
                contextual_rows = [
                    row
                    for row in dedupe_rows(
                        contextual_rows,
                        ("context_level", "context_key", "item_type", "item_key", "name"),
                    )
                    if _student_context_item_visible(row, str(row.get("context_level") or ""))
                ]
            except Exception as exc:  # noqa: BLE001
                # This additive layer may not exist on older installations.
                _only_if_not_created("learning items", exc)

        resource_rows: list[dict] = []
        if matched_domains:
            try:
                matched_domain_ids = [
                    str(domain.get("id"))
                    for domain, _matched, _score in matched_domains
                    if domain.get("id")
                ]
                resource_rows = _paged_rows(
                    lambda start, end: svc.table("career_learning_resources")
                    .select("*")
                    .in_("domain_id", matched_domain_ids),
                )
                resource_rows = _student_guidance_resources(
                    [_career_resource(row) for row in resource_rows]
                )
                domain_key_by_id = {
                    str(domain.get("id")): str(domain.get("domain_key") or "")
                    for domain, _matched, _score in matched_domains
                }
                resource_rows = [
                    resource
                    for resource in resource_rows
                    if domain_key_by_id.get(str(resource.get("domainId") or "")) != "D078"
                    or resource.get("reviewStatus") == "approved_guidance_v1"
                ]
            except Exception as resource_exc:  # noqa: BLE001
                _only_if_not_created("learning resources", resource_exc)
                resource_rows = []

        role_out = []
        tool_out = []
        cert_out = []
        competency_out = []
        resource_out = []
        subgroup_out = []
        domain_out = []
        for domain, matched, domain_score in matched_domains:
            domain_id = domain.get("id")
            domain_key = domain.get("domain_key")
            foundation = _student_layer_skills(
                domain.get("foundation_skills"),
                domain.get("foundation_skill_sources"),
                domain_key=domain_key,
                scope="domain",
            )
            subgroup_skills = [
                skill
                for group in groups_by_domain.get(domain_id, [])
                for skill in _student_layer_skills(
                    group.get("cluster_skills"),
                    group.get("skill_sources"),
                    domain_key=domain_key,
                    scope="subgroup",
                )
            ]
            required_domain_skills = unique(foundation + subgroup_skills + [
                skill
                for role in roles_by_domain.get(domain_id, [])
                for skill in _student_role_skill_lists(role)[0]
            ])
            domain_gaps = [skill for skill in required_domain_skills if not matcher.already_has(skill)]
            domain_out.append({
                "id": domain.get("domain_key"),
                "name": domain.get("name"),
                "cluster": domain.get("cluster"),
                "description": domain.get("description"),
                "matchedSkills": list(matched),
                "unmatchedSkills": [term for term in terms if term not in matched],
                "gaps": domain_gaps,
                "matchScore": domain_score,
                "matchLabel": match_label(domain_score),
                "matchExplanation": (
                    "Listed for roles, tools or topics in this field, not for the field as a whole."
                    if terms and domain_score < LISTED and all(strength >= LISTED for strength in matched.values())
                    and len(matched) == len(terms)
                    else explain(matched, domain_terms(domain))
                ),
            })
            for group in groups_by_domain.get(domain_id, []):
                group_values = _student_layer_skills(
                    group.get("cluster_skills"),
                    group.get("skill_sources"),
                    domain_key=domain_key,
                    scope="subgroup",
                )
                group_matches = matcher.best(group_values)
                if not terms or group_matches:
                    subgroup_out.append({
                        "id": group.get("id"),
                        "name": group.get("label"),
                        "domainId": domain_key,
                        "domainName": domain.get("name"),
                        "matchedSkills": list(group_matches),
                        "unmatchedSkills": [term for term in terms if term not in group_matches],
                        "gaps": [skill for skill in group_values if not matcher.already_has(skill)],
                        "matchScore": matcher.score(group_matches),
                        "matchLabel": match_label(matcher.score(group_matches)),
                        "matchExplanation": explain(group_matches, group_values),
                    })
            for role in roles_by_domain.get(domain_id, []):
                role_essential, role_optional = _student_role_skill_lists(role)
                role_values = role_essential + role_optional
                role_matches = matcher.best(role_values)
                if not terms or (match_mode == "both" and len(role_matches) == len(terms)) or (match_mode == "either" and bool(role_matches)):
                    role_required = _student_role_skill_lists(role)[0]
                    role_gaps = [skill for skill in role_required if not matcher.already_has(skill)]
                    role_out.append({
                        "key": role.get("role_key"),
                        "name": role.get("role_name"),
                        "domainId": domain_key,
                        "domainName": domain.get("name"),
                        "tier": role.get("tier"),
                        "matchedSkills": list(role_matches),
                        "unmatchedSkills": [term for term in terms if term not in role_matches],
                        "gaps": role_gaps,
                        "matchScore": matcher.score(role_matches),
                        "matchLabel": match_label(matcher.score(role_matches)),
                        "matchExplanation": explain(role_matches, role_values, " in this role"),
                    })
            for tool in tools_by_domain.get(domain_id, []):
                tool_matches = matcher.best([str(tool.get("tool_name") or "")])
                if not terms or tool_matches:
                    tool_out.append({"name": tool.get("tool_name"), "group": tool.get("tool_group"), "domainId": domain_key, "domainName": domain.get("name"), "matchedSkills": list(tool_matches), "matchScore": matcher.score(tool_matches), "matchLabel": match_label(matcher.score(tool_matches))})
            for cert in certs_by_domain.get(domain_id, []):
                cert_matches = matcher.best([str(cert.get("name") or "")])
                if not terms or cert_matches:
                    cert_out.append({"name": cert.get("name"), "body": cert.get("body"), "level": cert.get("level"), "domainId": domain_key, "domainName": domain.get("name"), "matchedSkills": list(cert_matches), "matchScore": matcher.score(cert_matches), "matchLabel": match_label(matcher.score(cert_matches))})

        # Competencies are a first-class result, not an ambiguous skill or
        # role aggregate.  They come from the owned, source-backed context
        # rows and retain the plain-language explanation needed by students.
        domain_name_by_key = {
            str(domain.get("domain_key")): domain.get("name")
            for domain, _matched, _score in matched_domains
            if domain.get("domain_key")
        }
        subgroup_name_by_id = {
            str(group.get("id")): group.get("label")
            for group in subgroups
            if group.get("id")
        }
        role_name_by_id = {
            str(role.get("id")): role.get("role_name")
            for role in roles
            if role.get("id")
        }
        for resource in resource_rows:
            domain_id = str(resource.get("domainId") or "")
            domain_key = next(
                (str(domain.get("domain_key")) for domain, _matched, _score in matched_domains if str(domain.get("id")) == domain_id),
                None,
            )
            resource_out.append({
                **resource,
                "domainId": domain_key or resource.get("domainId"),
                "domainName": domain_name_by_key.get(domain_key or ""),
                "subgroupName": subgroup_name_by_id.get(str(resource.get("subgroupId") or "")),
                "roleName": role_name_by_id.get(str(resource.get("roleId") or "")),
            })
        for row in contextual_rows:
            if str(row.get("item_type") or "").strip().lower() != "competency":
                continue
            name = str(row.get("name") or "").strip()
            if not name:
                continue
            item_matches = matcher.best([name])
            if terms and not item_matches:
                continue
            competency_out.append({
                "name": name,
                "domainId": row.get("domain_key"),
                "domainName": domain_name_by_key.get(str(row.get("domain_key") or "")),
                "contextLevel": row.get("context_level"),
                "contextKey": row.get("context_key"),
                "plainMeaning": row.get("plain_meaning"),
                "contextualUse": row.get("contextual_use"),
                "expectedOutput": row.get("expected_output"),
                "matchedSkills": list(item_matches),
                "matchScore": matcher.score(item_matches),
                "matchLabel": match_label(matcher.score(item_matches)),
                "sourceReferences": row.get("source_references") or [],
                "geographicScope": row.get("geographic_scope"),
            })

        for rows in (domain_out, subgroup_out, role_out, competency_out, tool_out, cert_out):
            rows.sort(key=best_first)

        # A skill match is more useful when it explains the route it opens.
        # These routes are composed only from the stored domain, subgroup, and
        # role relationships; no role is invented from the free-form query.
        subgroup_by_id = {
            row.get("id"): row
            for row in subgroups
            if row.get("id")
        }
        paths: list[dict] = []
        for domain, _matched, domain_score in matched_domains:
            domain_id = domain.get("id")
            domain_key = domain.get("domain_key")
            for role in roles_by_domain.get(domain_id, []):
                role_essential, role_optional = _student_role_skill_lists(role)
                role_values = role_essential + role_optional
                role_matches = matcher.best(role_values)
                role_required = _student_role_skill_lists(role)[0]
                role_gaps = [
                    skill for skill in role_required
                    if not matcher.already_has(skill)
                ]
                group = subgroup_by_id.get(role.get("subgroup_id"))
                role_name = role.get("role_name")
                group_name = group.get("label") if group else None
                listed = sum(strength >= LISTED for strength in role_matches.values())
                if listed and listed == len(role_matches):
                    explanation = "Your selected skills are used in this route; build the listed gaps next."
                elif listed:
                    explanation = "This route lists some of your selected skills, and others related to them; build the listed gaps next."
                elif role_matches:
                    explanation = "This route lists skills related to yours, but not the exact ones; build the listed gaps next."
                else:
                    explanation = "Your skills connect to this domain; this is a possible specialization, but its foundation still needs to be built."
                paths.append({
                    "domainId": domain_key,
                    "domainName": domain.get("name"),
                    "domainMatchScore": domain_score,
                    "subgroupId": role.get("subgroup_id"),
                    "subgroupName": group_name,
                    "roleKey": role.get("role_key"),
                    "roleName": role_name,
                    "tier": role.get("tier"),
                    "matchedSkills": list(role_matches),
                    "gaps": role_gaps,
                    "matchScore": matcher.score(role_matches),
                    "matchLabel": match_label(matcher.score(role_matches)),
                    "explanation": explanation + matcher.product_notes(role_matches, role_values),
                })

        # Do not cap the actual mapping.  The UI may collapse the first few
        # cards, so the closest ones lead; the API retains every connected role.
        paths.sort(key=best_first)

        # Turn a match into a small, actionable next-step route. Suggestions
        # come only from skills already attached to a matched domain/role; they
        # are not generated from free-form model text. Essential role skills
        # are shown before optional skills, and duplicates are removed.
        suggestions: list[dict] = []
        seen_suggestions: set[tuple[str, ...]] = set()
        priority_order = {"start_here": 0, "build_next": 1, "useful_later": 2, "optional": 3}
        for row in sorted(
            contextual_rows,
            key=lambda item: (
                priority_order.get(str(item.get("priority") or "optional"), 4),
                {"domain": 0, "subgroup": 1, "role": 2}.get(str(item.get("context_level") or "role"), 3),
                str(item.get("name") or ""),
            ),
        ):
            name = str(row.get("name") or "").strip()
            if not name or matcher.already_has(name):
                continue
            identity = (str(row.get("context_key") or ""), str(row.get("item_type") or ""), name.casefold())
            if identity in seen_suggestions:
                continue
            seen_suggestions.add(identity)
            references = row.get("source_references") or []
            suggestions.append({
                "name": name,
                "itemType": row.get("item_type") or "skill",
                "contextLevel": row.get("context_level") or "domain",
                "contextKey": row.get("context_key") or row.get("domain_key"),
                "domainId": row.get("domain_key"),
                "domainName": next(
                    (domain.get("name") for domain, _matched, _score in matched_domains if domain.get("domain_key") == row.get("domain_key")),
                    None,
                ),
                "priority": row.get("priority") or "useful_later",
                "why": row.get("priority_reason") or row.get("contextual_use") or "It is connected to this route in the source-backed catalogue.",
                "sourceBacked": row.get("data_state") == "source_backed" and bool(references),
                "plainMeaning": row.get("plain_meaning"),
                "contextualUse": row.get("contextual_use"),
                "expectedOutput": row.get("expected_output"),
                "sourceReferences": references,
                "geographicScope": row.get("geographic_scope"),
            })
        for domain, _matched, _score in matched_domains:
            domain_id = domain.get("id")
            domain_key = domain.get("domain_key")
            foundation = unique(_student_layer_skills(
                domain.get("foundation_skills"),
                domain.get("foundation_skill_sources"),
                domain_key=domain_key,
                scope="domain",
            ))
            for skill in foundation:
                if matcher.already_has(skill):
                    continue
                identity = ("domain", skill.casefold())
                if identity in seen_suggestions:
                    continue
                seen_suggestions.add(identity)
                suggestions.append({
                    "name": skill,
                    "itemType": "skill",
                    "contextLevel": "domain",
                    "contextKey": domain_key,
                    "domainId": domain_key,
                    "domainName": domain.get("name"),
                    "priority": "start_here",
                    "why": f"It is part of the foundation for {domain.get('name')}; build it before narrowing into a role.",
                    "sourceBacked": True,
                })
        for domain, _matched, _score in matched_domains:
            domain_id = domain.get("id")
            domain_key = domain.get("domain_key")
            ranked_roles = sorted(
                roles_by_domain.get(domain_id, []),
                key=lambda row: (
                    -matcher.score(matcher.best([part for parts in _student_role_skill_lists(row) for part in parts])),
                    row.get("role_name") or "",
                ),
            )
            for role in ranked_roles:
                for skill in _student_role_skill_lists(role)[0]:
                    if matcher.already_has(skill):
                        continue
                    identity = ("role", skill.casefold())
                    if identity in seen_suggestions:
                        continue
                    seen_suggestions.add(identity)
                    suggestions.append({
                        "name": skill,
                        "itemType": "skill",
                        "contextLevel": "role",
                        "contextKey": role.get("role_key"),
                        "domainId": domain_key,
                        "domainName": domain.get("name"),
                        "roleName": role.get("role_name"),
                        "priority": "build_next",
                        "why": f"It is essential preparation for the role {role.get('role_name')}.",
                        "sourceBacked": True,
                    })

        audience = "student"
        if normalized_admin_type in {"tutorial_centre", "jamb_cafe"}:
            audience = "provider_guidance"
        elif normalized_admin_type == "secondary_school":
            audience = "school_guidance"
        return ResponseModel(data=_real({
            "terms": terms,
            "matchMode": match_mode,
            "intent": intent_mode,
            "userType": normalized_user_type,
            "userTypes": normalized_user_types,
            "adminType": normalized_admin_type,
            "allowedUserTypes": list(allowed_user_types),
            "streamOptions": ["science", "commercial", "art", "technical"] if normalized_admin_type == "secondary_school" else [],
            "streamRequired": normalized_admin_type == "secondary_school",
            "audience": audience,
            "categories": categories,
            "domains": domain_out,
            "subgroups": subgroup_out,
            "roles": role_out,
            "competencies": competency_out,
            "tools": tool_out,
            "certifications": cert_out,
            "resources": resource_out,
            "paths": paths,
            "suggestedNext": suggestions,
        }, "No matching graph evidence is available for those skills yet." if terms and not matched_domains else None))
    except Exception as exc:  # noqa: BLE001
        log.error("career skill discovery failed", **_failure(exc))
        return ResponseModel(data=_coming_soon("Skill discovery is temporarily unavailable."))


@router.post("/skills/discover", response_model=ResponseModel)
async def discover_by_skills_post(payload: dict = Body(...)):
    """JSON transport for large skill sets; the graph logic is shared with GET."""
    raw_skills = payload.get("skills") if isinstance(payload, dict) else []
    skills = raw_skills if isinstance(raw_skills, list) else str(raw_skills or "").split(",")
    return await discover_by_skills(
        skills=skills,
        match=str(payload.get("match") or "both"),
        intent=str(payload.get("intent") or "learned"),
        category=payload.get("category"),
        item_type=payload.get("itemType") or payload.get("item_type"),
        user_type=payload.get("userType") or payload.get("user_type"),
        admin_type=payload.get("adminType") or payload.get("admin_type"),
    )


@router.get("/search", response_model=ResponseModel)
async def search_career(
    q: Optional[str] = None,
    intent: Optional[str] = Query(None),
    user_type: Optional[str] = Query(None),
    school_id: Optional[str] = Query(None),
):
    """Public, grouped search across the connected career catalogue.

    The result deliberately keeps entity types separate. A query such as
    ``computer science`` can therefore show the programme as the primary
    interpretation while still exposing related domains, skills and roles
    without mixing them into one ambiguous list. Optional enrichment tables
    are read defensively because this endpoint must remain usable during a
    rolling migration.
    """
    term = _clean_public_query(q)
    intent_key = intent if intent in _SEARCH_INTENT_COPY else None
    intent_copy = _search_intent_copy(intent_key, user_type)
    if len(term) < _MIN_PUBLIC_QUERY_LEN:
        return ResponseModel(
            data=_real(
                {
                    "searchIntent": intent_key,
                    "userType": user_type,
                    "schoolId": school_id,
                    "searchContext": intent_copy,
                    "domains": [], "roles": [], "programmes": [],
                },
                "Type at least two characters to search. Bulk graph listing is not exposed.",
            )
        )
    try:
        svc = _svc()
        subject_term, institution_term = _search_terms(term)
        like = f"%{subject_term}%"

        dres = (
            svc.table("domains")
            .select("domain_key, name, cluster")
            .ilike("name", like)
            .order("name")
            .limit(_PUBLIC_SEARCH_LIMIT)
            .execute()
        )
        domains = [
            {"id": d.get("domain_key"), "name": d.get("name"), "cluster": d.get("cluster")}
            for d in (dres.data or [])
        ]

        # Roles: group by role_name, collect the domains each resolves to.
        rres = (
            svc.table("domain_roles")
            .select("role_key, role_name, tier, domain_id, data_state")
            .ilike("role_name", like)
            .limit(_PUBLIC_SEARCH_LIMIT * 2)
            .execute()
        )
        role_rows = rres.data or []
        domain_ids = list({r["domain_id"] for r in role_rows if r.get("domain_id")})
        dmap: dict[str, dict] = {}
        if domain_ids:
            dref = (
                svc.table("domains")
                .select("id, domain_key, name")
                .in_("id", domain_ids)
                .execute()
            )
            dmap = {d["id"]: d for d in (dref.data or [])}
        reviewed_d078_role_keys: set[str] = set()
        if any(row.get("domain_key") == "D078" for row in dmap.values()):
            try:
                reviewed_d078_role_keys = {
                    str(row.get("context_key") or "").strip().casefold()
                    for row in (
                        svc.table("career_context_items")
                        .select("*")
                        .eq("context_level", "role")
                        .like("context_key", "D078|%")
                        .execute()
                        .data
                        or []
                    )
                    if _student_context_item_visible(row, "role")
                }
            except Exception as role_guidance_exc:  # noqa: BLE001
                log.debug("career search D078 role guidance unavailable", error=str(role_guidance_exc))
        grouped: dict[str, dict] = {}
        for r in role_rows:
            name = r.get("role_name")
            if name is None:
                continue
            d = dmap.get(r.get("domain_id"))
            domain_key = (d or {}).get("domain_key")
            if str(r.get("data_state") or "source_backed").strip().lower() in {
                "review_only", "excluded", "audit_only", "not_established",
            } or (
                domain_key == "D078"
                and str(r.get("role_key") or "").strip().casefold() not in reviewed_d078_role_keys
            ):
                continue
            entry = grouped.setdefault(name, {"name": name, "tier": r.get("tier"), "domains": []})
            if d:
                entry["domains"].append(
                    {
                        "domainId": d.get("domain_key"),
                        "domainName": d.get("name"),
                        "roleKey": r.get("role_key"),
                    }
                )
        roles = list(grouped.values())

        # Search canonical cross-domain families and their source-backed
        # aliases (for example, third-party/vendor/supplier cyber risk).
        role_families: list[dict] = []
        try:
            family_rows = svc.table("career_role_families").select(
                "id, family_key, canonical_name, primary_domain_key, aliases, source_confidence, data_state, source_provenance, nigerian_context"
            ).ilike("canonical_name", like).limit(_PUBLIC_SEARCH_LIMIT).execute().data or []
            alias_rows = svc.table("career_role_family_aliases").select(
                "family_id"
            ).ilike("alias", like).limit(_PUBLIC_SEARCH_LIMIT * 2).execute().data or []
            alias_family_ids = {row.get("family_id") for row in alias_rows if row.get("family_id")}
            if alias_family_ids:
                alias_families = svc.table("career_role_families").select(
                    "id, family_key, canonical_name, primary_domain_key, aliases, source_confidence, data_state, source_provenance, nigerian_context"
                ).in_("id", list(alias_family_ids)).execute().data or []
                family_rows.extend(alias_families)
            deduped_families = {row.get("id"): row for row in family_rows if row.get("id")}
            family_ids = list(deduped_families)
            links_by_family: dict[str, list] = {}
            if family_ids:
                link_rows = svc.table("career_role_family_domains").select(
                    "family_id, domain_key, relationship"
                ).in_("family_id", family_ids).execute().data or []
                for link in link_rows:
                    links_by_family.setdefault(link.get("family_id"), []).append({
                        "domainKey": link.get("domain_key"),
                        "relationship": link.get("relationship"),
                    })
            role_families = [
                {
                    "key": family.get("family_key"),
                    "name": family.get("canonical_name"),
                    "primaryDomainKey": family.get("primary_domain_key"),
                    "aliases": family.get("aliases") or [],
                    "domains": links_by_family.get(family.get("id"), []),
                    "sourceConfidence": family.get("source_confidence"),
                    "dataState": family.get("data_state"),
                    "sourceProvenance": family.get("source_provenance") or {},
                    "nigerianContext": family.get("nigerian_context") or {},
                }
                for family in deduped_families.values()
            ]
        except Exception as family_exc:  # noqa: BLE001
            log.debug("career role-family search unavailable", error=str(family_exc))

        programmes = _search_programmes(
            svc, (term, subject_term), school_id if user_type == "student" and school_id else None,
        )

        def safe_query(label: str, builder) -> list[dict]:
            """Run one optional group; its failure leaves only that group empty."""
            try:
                return builder().execute().data or []
            except Exception as query_exc:  # noqa: BLE001
                # The message of a database error can repeat what was typed.
                log.warning(
                    "optional career search group unavailable",
                    group=label,
                    error_type=type(query_exc).__name__,
                    error_code=str(getattr(query_exc, "code", None) or ""),
                )
                return []

        # Each group reads a bounded page wider than it returns, because the
        # rules of its own page are applied to the rows afterwards.
        subgroup_rows = safe_query(
            "subgroups",
            lambda: svc.table("domain_subgroups")
            .select("id, domain_id, label, data_state")
            .ilike("label", like)
            .order("label")
            .limit(_SEARCH_GROUP_READ_LIMIT),
        )
        tool_rows = safe_query(
            "tools",
            lambda: svc.table("domain_tools")
            .select("id, domain_id, subgroup_id, scope, tool_name, tool_group, element_name, guidance_owner, source_provenance, data_state")
            .eq("data_state", "source_backed")
            .in_("guidance_owner", ["domain", "subgroup"])
            .ilike("tool_name", like)
            .order("tool_name")
            .limit(_SEARCH_GROUP_READ_LIMIT),
        )
        # Every column, because the review columns are not in every database;
        # a row without them is not shown.
        certification_rows = [
            row
            for row in safe_query(
                "certifications",
                lambda: svc.table("domain_certifications")
                .select("*")
                .ilike("name", like)
                .order("name")
                .limit(_SEARCH_GROUP_READ_LIMIT),
            )
            if _student_visible_cert_row(row)
        ]
        # The reviewed learning cards that the domain, area and role pages show.
        # They are the only source of skills: the older bridge-skill tables carry
        # no review state. Reviewed tools are cards too.
        card_rows = [
            row
            for row in safe_query(
                "learning cards",
                lambda: svc.table("career_context_items")
                .select(_SEARCH_CARD_COLUMNS)
                .in_("item_type", ["skill", "tool"])
                .eq("claim_review_state", "approved")
                .in_("context_level", ["domain", "subgroup", "role"])
                .ilike("name", like)
                .order("name")
                .limit(_SEARCH_GROUP_READ_LIMIT),
            )
            if _student_context_item_visible(row, str(row.get("context_level") or ""))
        ]
        # Universities are not part of a JS learner's search.
        universities = [] if _is_js(user_type) else _search_universities(svc, institution_term, safe_query)
        opportunity_rows = safe_query(
            "opportunities",
            lambda: svc.table("opportunities")
            .select("id, title, opp_type, scope, region")
            .eq("active", True)
            .ilike("title", like)
            .order("title")
            .limit(_PUBLIC_SEARCH_LIMIT),
        )

        # The seven reviewed D078 areas stand in for that domain's older stored
        # areas, as they do on its own page.
        try:
            guided_areas = [
                {"id": area_id, "name": name} for area_id, name in d078_guided_area_names()
                if subject_term.casefold() in name.casefold()
            ]
        except Exception as area_exc:  # noqa: BLE001
            log.warning("optional career search group unavailable", group="guided areas", error_type=type(area_exc).__name__)
            guided_areas = []

        # Resolve the domain context for secondary search groups. The context
        # is what makes a result such as ``risk analysis`` actionable rather
        # than just another unlabelled keyword hit, and some rules depend on the
        # domain, so a row whose domain cannot be read is left out.
        context_ids = {
            row.get("domain_id")
            for row in [*subgroup_rows, *tool_rows, *certification_rows]
            if row.get("domain_id")
        }
        context_keys = {row.get("domain_key") for row in card_rows if row.get("domain_key")}
        if guided_areas:
            context_keys.add("D078")
        context_rows: list[dict] = []
        if context_ids:
            context_rows += safe_query(
                "domain context",
                lambda: svc.table("domains").select("id, domain_key, name, excluded").in_("id", sorted(context_ids)),
            )
        if context_keys:
            context_rows += safe_query(
                "domain context",
                lambda: svc.table("domains").select("id, domain_key, name, excluded").in_("domain_key", sorted(context_keys)),
            )
        context_rows = [row for row in context_rows if row.get("domain_key") and not row.get("excluded")]
        domain_by_id = {row.get("id"): row for row in context_rows}
        domain_by_key = {row.get("domain_key"): row for row in context_rows}

        visible_subgroup_rows = [
            row for row in subgroup_rows
            if row.get("id") and row.get("label")
            and str(row.get("data_state") or "").strip().lower() not in {"review_only", "excluded", "audit_only"}
            and (domain_by_id.get(row.get("domain_id")) or {}).get("domain_key") not in {None, "D078"}
        ]
        subgroups = sorted([
            *(
                {
                    "id": row.get("id"),
                    "name": row.get("label"),
                    "domainId": domain_by_id[row["domain_id"]].get("domain_key"),
                    "domainName": domain_by_id[row["domain_id"]].get("name"),
                }
                for row in visible_subgroup_rows
            ),
            *(
                {
                    **area,
                    "domainId": "D078",
                    "domainName": domain_by_key["D078"].get("name"),
                }
                for area in guided_areas if "D078" in domain_by_key
            ),
        ], key=lambda item: str(item["name"]).casefold())[:_PUBLIC_SEARCH_LIMIT]

        def in_domain(rows: list[dict], name_field: str) -> list[tuple[dict, dict]]:
            """Rows with their domain, one per name and domain, up to the limit."""
            found: dict[tuple[str, str], tuple[dict, dict]] = {}
            for row in rows:
                domain = domain_by_id.get(row.get("domain_id")) or domain_by_key.get(row.get("domain_key"))
                name = str(row.get(name_field) or "").strip()
                if domain and name and row.get("id"):
                    found.setdefault((name.casefold(), domain["domain_key"]), (row, domain))
            return list(found.values())[:_PUBLIC_SEARCH_LIMIT]

        def tool_scope(row: dict) -> str:
            return str(row.get("scope") or "").strip().lower()

        hidden_subgroup_ids = _hidden_subgroup_ids(svc, tool_rows, safe_query)
        tools = [
            {
                "id": row.get("id"),
                "name": row.get("tool_name"),
                "domainId": domain.get("domain_key"),
                "domainName": domain.get("name"),
                "group": row.get("tool_group"),
            }
            for row, domain in in_domain(sorted([
                *(
                    row for row in tool_rows
                    if tool_scope(row) in {"domain", "subgroup"}
                    and row.get("subgroup_id") not in hidden_subgroup_ids
                    and _student_visible_tool_row(
                        row,
                        domain_key=(domain_by_id.get(row.get("domain_id")) or {}).get("domain_key"),
                        scope=tool_scope(row),
                    )
                ),
                *(
                    {**row, "tool_name": row.get("name"), "tool_group": row.get("theme_label")}
                    for row in card_rows if row.get("item_type") == "tool"
                ),
            ], key=lambda row: str(row.get("tool_name") or "").casefold()), "tool_name")
        ]
        certifications = [
            {
                "id": row.get("id"),
                "name": row.get("name"),
                "domainId": domain.get("domain_key"),
                "domainName": domain.get("name"),
                "level": row.get("level"),
                "region": row.get("region"),
            }
            for row, domain in in_domain(certification_rows, "name")
        ]
        skills = [
            {
                "id": row.get("id"),
                "name": row.get("name"),
                "domainId": domain.get("domain_key"),
                "domainName": domain.get("name"),
                "context": row.get("theme_label"),
            }
            for row, domain in in_domain([row for row in card_rows if row.get("item_type") == "skill"], "name")
        ]
        opportunities = [
            {
                "id": row.get("id"),
                "title": row.get("title"),
                "type": row.get("opp_type"),
                "scope": row.get("scope"),
                "region": row.get("region"),
            }
            for row in opportunity_rows
            if row.get("id") and row.get("title")
        ]

        return ResponseModel(data=_real({
            "searchIntent": intent_key,
            "userType": user_type,
            "schoolId": school_id,
            "searchContext": intent_copy,
            "domains": domains,
            "subgroups": subgroups,
            "roles": roles,
            "roleFamilies": role_families,
            "programmes": programmes,
            "universities": universities,
            "skills": skills,
            "tools": tools,
            "certifications": certifications,
            "opportunities": opportunities,
        }))
    except Exception as exc:  # noqa: BLE001
        log.error("career search failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Search is temporarily unavailable."))


@router.get("/pivot", response_model=ResponseModel)
async def get_pivot(from_domain_key: str):
    """Career-changer pivot → PivotResult: domains ranked by transferable-skill
    overlap with `from_domain_key` (from the domain_overlap matrix)."""
    try:
        svc = _svc()
        dres = (
            svc.table("domains")
            .select("id, domain_key, name")
            .eq("domain_key", from_domain_key)
            .limit(1)
            .execute()
        )
        if not dres.data:
            return ResponseModel(data=_coming_soon("Source field not found."))
        src = dres.data[0]

        ores = (
            svc.table("domain_overlap")
            .select("domain_id_b, overlap_score, shared_skills")
            .eq("domain_id_a", src["id"])
            .order("overlap_score", desc=True)
            .limit(20)
            .execute()
        )
        overlap_rows = ores.data or []
        target_ids = list({o["domain_id_b"] for o in overlap_rows if o.get("domain_id_b")})
        dmap: dict[str, dict] = {}
        if target_ids:
            dref = (
                svc.table("domains")
                .select("id, domain_key, name, cluster, elite_domain")
                .in_("id", target_ids)
                .execute()
            )
            dmap = {d["id"]: d for d in (dref.data or [])}
        moves = []
        for o in overlap_rows:
            d = dmap.get(o.get("domain_id_b"))
            if not d:
                continue
            moves.append(
                {
                    "domainId": d.get("domain_key"),
                    "domainName": d.get("name"),
                    "cluster": d.get("cluster"),
                    "eliteFlag": bool(d.get("elite_domain")),
                    "overlapScore": _num(o.get("overlap_score")),
                    "sharedSkills": o.get("shared_skills") or [],
                }
            )

        data = {
            "fromDomain": {"id": src.get("domain_key"), "name": src.get("name")},
            "moves": moves,
        }
        return ResponseModel(data=_real(data))
    except Exception as exc:  # noqa: BLE001
        log.error("career pivot failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Pivot suggestions are temporarily unavailable."))


def _domain_skill_set(svc, domain_uuid: str) -> set:
    """Union of a domain's role essential skills (lowercased) — the skill
    footprint used for have-vs-bridge gap analysis."""
    rres = (
        svc.table("domain_roles")
        .select("essential_skills")
        .eq("domain_id", domain_uuid)
        .execute()
    )
    skills: set = set()
    for r in (rres.data or []):
        for s in (r.get("essential_skills") or []):
            if isinstance(s, str) and s.strip():
                skills.add(s.strip().lower())
    return skills


@router.get("/pivot/gap", response_model=ResponseModel)
async def get_pivot_gap(
    from_domain_key: str,
    to_domain_key: Optional[str] = None,
    to_role_key: Optional[str] = None,
):
    """Career-changer gap analysis (Scenario B1/B2).

    B1: target a domain (`to_domain_key`) → have-vs-bridge on the domain's role
    skills. B2: target a role (`to_role_key`) → gap on that role's essential
    skills. "Have" = skills already in the source domain's footprint; "bridge" =
    the rest (what LevelUp targets). Uses domain_overlap for the headline score.
    """
    try:
        svc = _svc()
        src = (
            svc.table("domains")
            .select("id, domain_key, name")
            .eq("domain_key", from_domain_key)
            .limit(1)
            .execute()
        )
        if not src.data:
            return ResponseModel(data=_coming_soon("Source field not found."))
        src_row = src.data[0]
        have = _domain_skill_set(svc, src_row["id"])

        target_label = None
        target_skills: list = []
        overlap_score = None

        if to_role_key:
            rres = (
                svc.table("domain_roles")
                .select("role_name, essential_skills, domain_id")
                .eq("role_key", to_role_key)
                .limit(1)
                .execute()
            )
            if not rres.data:
                return ResponseModel(data=_coming_soon("Target role not found."))
            role = rres.data[0]
            target_label = role.get("role_name")
            target_skills = [s for s in (role.get("essential_skills") or []) if isinstance(s, str)]
        elif to_domain_key:
            dres = (
                svc.table("domains")
                .select("id, name")
                .eq("domain_key", to_domain_key)
                .limit(1)
                .execute()
            )
            if not dres.data:
                return ResponseModel(data=_coming_soon("Target field not found."))
            tgt = dres.data[0]
            target_label = tgt.get("name")
            target_skills = sorted(_domain_skill_set(svc, tgt["id"]))
            ov = (
                svc.table("domain_overlap")
                .select("overlap_score")
                .eq("domain_id_a", src_row["id"])
                .eq("domain_id_b", tgt["id"])
                .limit(1)
                .execute()
            )
            if ov.data:
                overlap_score = _num(ov.data[0].get("overlap_score"))
        else:
            return ResponseModel(success=False, message="Provide to_domain_key or to_role_key.", data=None)

        have_skills = [s for s in target_skills if s.strip().lower() in have]
        bridge_skills = [s for s in target_skills if s.strip().lower() not in have]
        coverage = (len(have_skills) / len(target_skills)) if target_skills else None

        data = {
            "fromDomain": {"id": src_row.get("domain_key"), "name": src_row.get("name")},
            "target": {"label": target_label, "kind": "role" if to_role_key else "domain"},
            "overlapScore": overlap_score,
            "coverage": coverage,
            "haveSkills": have_skills,
            "bridgeSkills": bridge_skills,
        }
        return ResponseModel(data=_real(data))
    except Exception as exc:  # noqa: BLE001
        log.error("career pivot_gap failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Gap analysis is temporarily unavailable."))


@router.post("/saved/prior-field", response_model=ResponseModel)
async def save_prior_field(
    body: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Persist the user's prior-field domain (onboarding for career-changers).

    Stores `prior_field_domain_key` on the user row so the CareerChanger flow can
    seed its `from` domain. Body: {domainKey}.
    """
    domain_key = body.get("domainKey") or body.get("domain_key")
    if not domain_key:
        return ResponseModel(success=False, message="domainKey is required.", data=None)
    try:
        db.get_service_client().table("users").update(
            {"prior_field_domain_key": domain_key}
        ).eq("id", current_user["id"]).execute()
        return ResponseModel(data=_real({"priorFieldDomainKey": domain_key}))
    except Exception as exc:  # noqa: BLE001
        log.error("career save_prior_field failed", error=str(exc))
        return ResponseModel(success=False, message="Could not save your prior field.", data=None)


@router.get("/jamb/{jamb_name:path}/domains", response_model=ResponseModel)
async def get_jamb_domains(jamb_name: str):
    """JAMB name → domains (the student's entry point).

    Reads `jamb_programme_domain` (seeded from the union-of-components mapping)
    and joins `domains` for names/cluster/elite. Returns a JambDomainResult
    shape. Case-insensitive exact match on jamb_name, then a broad ilike
    fallback so partial student input still resolves.
    """
    try:
        svc = _svc()
        # Exact (case-insensitive) first; fall back to ilike contains.
        jres = (
            svc.table("jamb_programme_domain")
            .select("domain_id, match_type")
            .ilike("jamb_name", jamb_name)
            .execute()
        )
        rows = jres.data or []
        if not rows:
            jres = (
                svc.table("jamb_programme_domain")
                .select("domain_id, match_type")
                .ilike("jamb_name", f"%{jamb_name}%")
                .execute()
            )
            rows = jres.data or []
        if not rows:
            return ResponseModel(
                data=_real({"jambName": jamb_name, "domains": []},
                           notice="No domains mapped to this JAMB name yet.")
            )

        # Dedup by domain, keeping the strongest match_type.
        _rank = {"direct": 3, "functional": 2, "adjacent": 1}
        best: dict[str, str] = {}
        for r in rows:
            did = r["domain_id"]
            # A missing or unknown mapping type is not evidence of an
            # adjacent relationship. Keep the public route fail-closed rather
            # than turning an incomplete seed row into a user-facing match.
            mt = str(r.get("match_type") or "").strip().lower()
            if mt not in _rank:
                continue
            if did not in best or _rank.get(mt, 0) > _rank.get(best[did], 0):
                best[did] = mt

        dref = (
            svc.table("domains")
            .select("id, domain_key, name, cluster, elite_domain")
            .in_("id", list(best.keys()))
            .execute()
        )
        dmap = {d["id"]: d for d in (dref.data or [])}
        domains = []
        for did, mt in best.items():
            d = dmap.get(did)
            if not d:
                continue
            domains.append(
                {
                    "domainId": d.get("domain_key") or did,
                    "domainName": d.get("name"),
                    "cluster": d.get("cluster"),
                    "matchType": mt,
                    "eliteFlag": bool(d.get("elite_domain")),
                }
            )
        # Strongest tiers first for display.
        domains.sort(key=lambda x: _rank.get(x["matchType"], 0), reverse=True)
        return ResponseModel(data=_real({"jambName": jamb_name, "domains": domains}))
    except Exception as exc:  # noqa: BLE001
        log.error("career jamb_domains failed", error=str(exc))
        return ResponseModel(data=_coming_soon("JAMB domain lookup is temporarily unavailable."))


# ── User-owned endpoints (auth required) ──────────────────────


def _saved_out(r: dict) -> dict:
    """Serialise a saved_items row to the SavedItem contract (camelCase)."""
    return {
        "id": r["id"],
        "entityType": r.get("entity_type"),
        "entityId": r.get("entity_id"),
        "label": r.get("label"),
        "createdAt": r.get("created_at"),
    }


@router.get("/saved", response_model=ResponseModel)
async def list_saved(
    current_user: dict = Depends(Auth.get_current_user),
):
    """List the current user's saved items, newest first."""
    try:
        res = (
            _svc()
            .table("saved_items")
            .select("*")
            .eq("user_id", current_user["id"])
            .order("created_at", desc=True)
            .execute()
        )
        return ResponseModel(data=_real([_saved_out(r) for r in (res.data or [])]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_saved failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Saved items are temporarily unavailable."))


@router.post("/saved", response_model=ResponseModel)
async def create_saved(
    body: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Save an item (idempotent per user+entity). Body: {entityType, entityId, label?}."""
    entity_type = body.get("entityType") or body.get("entity_type")
    entity_id = body.get("entityId") or body.get("entity_id")
    if not entity_type or not entity_id:
        return ResponseModel(success=False, message="entityType and entityId are required.", data=None)
    try:
        svc = _svc()
        # Idempotent: if it already exists, return it rather than duplicating.
        existing = (
            svc.table("saved_items")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("entity_type", entity_type)
            .eq("entity_id", str(entity_id))
            .limit(1)
            .execute()
        )
        if existing.data:
            return ResponseModel(data=_real(_saved_out(existing.data[0])))
        res = (
            svc.table("saved_items")
            .insert(
                {
                    "user_id": current_user["id"],
                    "entity_type": entity_type,
                    "entity_id": str(entity_id),
                    "label": body.get("label"),
                }
            )
            .execute()
        )
        return ResponseModel(data=_real(_saved_out((res.data or [{}])[0])))
    except Exception as exc:  # noqa: BLE001
        log.error("career create_saved failed", error=str(exc))
        return ResponseModel(success=False, message="Could not save that item.", data=None)


@router.delete("/saved/{saved_item_id}", response_model=ResponseModel)
async def delete_saved(
    saved_item_id: str,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Remove one of the current user's saved items."""
    try:
        (
            _svc()
            .table("saved_items")
            .delete()
            .eq("id", saved_item_id)
            .eq("user_id", current_user["id"])
            .execute()
        )
        return ResponseModel(data=_real(None))
    except Exception as exc:  # noqa: BLE001
        log.error("career delete_saved failed", error=str(exc))
        return ResponseModel(success=False, message="Could not remove that item.", data=None)


def _refuse_plan_row(user_id: str, note_id: Any) -> None:
    """404 when the id is one of the caller's saved plans.

    Plans share ``user_notes`` but belong to /api/career/plans only: a note
    write would replace the plan's JSON, and a note delete would remove it.
    """
    rows = (
        _svc().table("user_notes").select("entity_type")
        .eq("id", note_id).eq("user_id", user_id).limit(1).execute().data
        or []
    )
    if rows and is_plan_type(rows[0].get("entity_type")):
        raise HTTPException(status_code=404, detail="Note not found.")


def _note_out(r: dict) -> dict:
    """Serialise a user_notes row to the Note contract (camelCase)."""
    return {
        "id": r["id"],
        "entityType": r.get("entity_type"),
        "entityId": r.get("entity_id"),
        "body": r.get("body"),
        "category": r.get("category"),
        "entityLabel": r.get("entity_label"),
        "createdAt": r.get("created_at"),
        "updatedAt": r.get("updated_at"),
    }


@router.get("/notes", response_model=ResponseModel)
async def list_notes(
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    current_user: dict = Depends(Auth.get_current_user),
):
    """List the user's notes. Scoped to one entity when entity_type+entity_id
    given (detail screen); otherwise ALL notes (My World hub, category-sorted)."""
    try:
        query = (
            _svc()
            .table("user_notes")
            .select("*")
            .eq("user_id", current_user["id"])
        )
        if entity_type and entity_id:
            query = query.eq("entity_type", entity_type).eq("entity_id", entity_id)
        res = query.order("updated_at", desc=True).execute()
        # Saved plans share this table and are never notes. Filtered here, not in
        # the query: a database "not equal" would also drop notes with no type.
        notes = [r for r in (res.data or []) if not is_plan_type(r.get("entity_type"))]
        return ResponseModel(data=_real([_note_out(r) for r in notes]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_notes failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Notes are temporarily unavailable."))


@router.post("/notes", response_model=ResponseModel)
async def upsert_note(
    body: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Create or update a note. Body: {id?, entityType, entityId, body, category?,
    entityLabel?}. With `id` → update that note; without → insert a new one."""
    note_body = body.get("body")
    if not note_body:
        return ResponseModel(success=False, message="Note body is required.", data=None)
    if is_plan_type(body.get("entityType")) or is_plan_type(body.get("entity_type")):
        raise HTTPException(status_code=422, detail="That entity type cannot be used for a note.")
    try:
        svc = _svc()
        note_id = body.get("id")
        payload = {
            "entity_type": body.get("entityType") or body.get("entity_type"),
            "entity_id": body.get("entityId") or body.get("entity_id"),
            "body": note_body,
            "category": body.get("category") or None,
            "entity_label": body.get("entityLabel") or body.get("entity_label"),
            "updated_at": _now_iso(),
        }
        if note_id:
            # An edit sends only what changed. What it leaves out stays, so the
            # note does not lose the page it was written on.
            for column, names in (
                ("entity_type", ("entityType", "entity_type")),
                ("entity_id", ("entityId", "entity_id")),
                ("entity_label", ("entityLabel", "entity_label")),
                ("category", ("category",)),
            ):
                if not any(name in body for name in names):
                    del payload[column]
            _refuse_plan_row(current_user["id"], note_id)
            res = (
                svc.table("user_notes")
                .update(payload)
                .eq("id", note_id)
                .eq("user_id", current_user["id"])
                .execute()
            )
        else:
            payload["user_id"] = current_user["id"]
            res = svc.table("user_notes").insert(payload).execute()
        return ResponseModel(data=_real(_note_out((res.data or [{}])[0])))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("career upsert_note failed", error=str(exc))
        return ResponseModel(success=False, message="Could not save that note.", data=None)


@router.delete("/notes/{note_id}", response_model=ResponseModel)
async def delete_note(
    note_id: str,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Delete one of the current user's notes."""
    try:
        _refuse_plan_row(current_user["id"], note_id)
        (
            _svc()
            .table("user_notes")
            .delete()
            .eq("id", note_id)
            .eq("user_id", current_user["id"])
            .execute()
        )
        return ResponseModel(data=_real(None))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("career delete_note failed", error=str(exc))
        return ResponseModel(success=False, message="Could not delete that note.", data=None)


def _sub_out(r: dict) -> dict:
    """Serialise an opportunity_subscriptions row to the Subscription contract."""
    return {
        "id": r["id"],
        "target": r.get("target"),
        "targetId": r.get("target_id"),
        "createdAt": r.get("created_at"),
    }


@router.get("/subscriptions", response_model=ResponseModel)
async def list_subscriptions(
    current_user: dict = Depends(Auth.get_current_user),
):
    """List the current user's opportunity subscriptions."""
    try:
        res = (
            _svc()
            .table("opportunity_subscriptions")
            .select("*")
            .eq("user_id", current_user["id"])
            .order("created_at", desc=True)
            .execute()
        )
        return ResponseModel(data=_real([_sub_out(r) for r in (res.data or [])]))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_subscriptions failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Subscriptions are temporarily unavailable."))


@router.post("/subscriptions", response_model=ResponseModel)
async def create_subscription(
    body: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Subscribe to a target (idempotent). Body: {target, targetId}."""
    target = body.get("target")
    target_id = body.get("targetId") or body.get("target_id")
    if not target or not target_id:
        return ResponseModel(success=False, message="target and targetId are required.", data=None)
    try:
        svc = _svc()
        existing = (
            svc.table("opportunity_subscriptions")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("target", target)
            .eq("target_id", str(target_id))
            .limit(1)
            .execute()
        )
        if existing.data:
            return ResponseModel(data=_real(_sub_out(existing.data[0])))
        res = (
            svc.table("opportunity_subscriptions")
            .insert(
                {
                    "user_id": current_user["id"],
                    "target": target,
                    "target_id": str(target_id),
                }
            )
            .execute()
        )
        return ResponseModel(data=_real(_sub_out((res.data or [{}])[0])))
    except Exception as exc:  # noqa: BLE001
        log.error("career create_subscription failed", error=str(exc))
        return ResponseModel(success=False, message="Could not subscribe.", data=None)


@router.delete("/subscriptions/{subscription_id}", response_model=ResponseModel)
async def delete_subscription(
    subscription_id: str,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Remove one of the current user's subscriptions."""
    try:
        (
            _svc()
            .table("opportunity_subscriptions")
            .delete()
            .eq("id", subscription_id)
            .eq("user_id", current_user["id"])
            .execute()
        )
        return ResponseModel(data=_real(None))
    except Exception as exc:  # noqa: BLE001
        log.error("career delete_subscription failed", error=str(exc))
        return ResponseModel(success=False, message="Could not unsubscribe.", data=None)


# ── Mapping feedback (expert review + per-edge flag) ──────────

@router.get("/feedback", response_model=ResponseModel)
async def list_feedback(
    current_user: dict = Depends(Auth.get_current_user),
):
    """Recent mapping feedback (per-edge confirm/flag/suggest), newest first."""
    try:
        res = (
            _svc()
            .table("mapping_feedback")
            .select("*")
            .order("created_at", desc=True)
            .limit(200)
            .execute()
        )
        items = [
            {
                "id": r["id"],
                "edgeType": r.get("edge_type"),
                "sourceId": r.get("source_id"),
                "targetId": r.get("target_id"),
                "feedbackType": r.get("feedback_type"),
                "notes": r.get("notes"),
                "trustWeight": _num(r.get("trust_weight")),
                "expertVerified": bool(r.get("expert_verified")),
                "createdAt": r.get("created_at"),
                "resolvedAt": r.get("resolved_at"),
            }
            for r in (res.data or [])
        ]
        return ResponseModel(data=_real(items))
    except Exception as exc:  # noqa: BLE001
        log.error("career list_feedback failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Feedback is temporarily unavailable."))


@router.post("/feedback", response_model=ResponseModel)
async def create_mapping_feedback(
    body: dict = Body(default_factory=dict),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Submit per-edge mapping feedback. Body: {edgeType, sourceId, targetId,
    feedbackType (confirm|flag|suggest), notes?}. Educators/admins get a higher
    trust weight + expert_verified flag so confirmations raise displayed confidence."""
    edge_type = body.get("edgeType") or body.get("edge_type")
    source_id = body.get("sourceId") or body.get("source_id")
    target_id = body.get("targetId") or body.get("target_id")
    feedback_type = body.get("feedbackType") or body.get("feedback_type")
    if not all([edge_type, source_id, target_id, feedback_type]):
        return ResponseModel(success=False, message="edgeType, sourceId, targetId, feedbackType are required.", data=None)
    if feedback_type not in ("confirm", "flag", "suggest"):
        return ResponseModel(success=False, message="feedbackType must be confirm|flag|suggest.", data=None)
    try:
        is_expert = current_user.get("account_type") in ("institution_admin", "educator")
        res = (
            _svc()
            .table("mapping_feedback")
            .insert(
                {
                    "user_id": current_user["id"],
                    "edge_type": edge_type,
                    "source_id": str(source_id),
                    "target_id": str(target_id),
                    "feedback_type": feedback_type,
                    "notes": body.get("notes"),
                    "trust_weight": 3.0 if is_expert else 1.0,
                    "expert_verified": is_expert,
                }
            )
            .execute()
        )
        return ResponseModel(data=_real((res.data or [{}])[0]), notice="Thanks — your feedback was recorded.")
    except Exception as exc:  # noqa: BLE001
        log.error("career create_mapping_feedback failed", error=str(exc))
        return ResponseModel(success=False, message="Could not record feedback.", data=None)
