# ============================================================
# Sifter — Student live pipeline routes
#
# Privacy stance:
#   - No DOB collection.
#   - No grades/documents stored.
#   - School affiliation is weak until code/provisioning verified.
#   - Educator visibility remains consent/provisioning gated elsewhere.
# ============================================================
from __future__ import annotations

import asyncio
import hashlib
import json
import re
import uuid
from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from auth import Auth
from database import db
from logger import log
from models import ResponseModel
from reference_cache import REFERENCE_TTL_SECONDS, SEARCH_TTL_SECONDS, clear_prefix, get_json, set_json
from services.guidance_report import resolve_guidance_report_context
from services import class_comparison, guidance_path, professional_stack
from services.olevel_grades import MAX_GRADE_ENTRIES, grade_check as _olevel_grade_check, normalize_grade
from services.report_gen import ReportContext, _d078_saved_route, build_report_docx, build_report_html
from university_names import (
    SPELLING_NAMES, SchoolRows, full_name, is_hidden, is_known, school_named, shown_name, typed_row, unlisted_message,
)

router = APIRouter(prefix="/api/student", tags=["student-pipeline"])

_SCHEMA = "skillup_dev"
MAX_EARLY_OLEVEL_SUBJECTS = 6
MAX_UTME_SUBJECTS = 4
# Subject matching is an eligibility-shaped endpoint. Keep every remote query
# bounded and fail closed when the candidate set is incomplete. In particular,
# never load the whole option/item catalogue for one student's search.
MAX_SUBJECT_MATCH_CATALOG_ROWS = 300
MAX_SUBJECT_MATCH_CANDIDATE_ITEMS = 5000
MAX_SUBJECT_MATCH_OPTIONS = 1200
MAX_SUBJECT_MATCH_OPTION_ITEMS = 20000
_SUBJECT_MATCH_AUTHORITY_STATE = "unknown"
CAREER_REPORT_EXPORTS_ENABLED = True


def _require_career_report_exports_enabled() -> None:
    if not CAREER_REPORT_EXPORTS_ENABLED:
        raise HTTPException(
            status_code=410,
            detail="Career report export is disabled. Review and save your guidance inside Sifter LevelUp.",
        )


def _svc():
    return db.get_service_client().schema(_SCHEMA)


def _users():
    return db.get_service_client().table("users")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _starting_point(data: Any, school_record: Optional[dict] = None, kept: Optional[dict] = None) -> dict:
    """A starting-point answer that also says which optional fields this server stores.

    A client only offers "saved to your account" when it sees them listed; an
    older server does not send the list, so the client keeps its device-only note.
    ``schoolRecord`` is sent only while a claimed account has not finished setup.
    ``keptSubjects`` are saved lists the current starting point does not use.
    """
    meta: dict[str, Any] = {"accountFields": list(professional_stack.FIELDS)}
    if school_record:
        meta["schoolRecord"] = school_record
    if kept:
        meta["keptSubjects"] = kept
    return {**_real(data), "meta": meta}


def _real(data: Any, notice: Optional[str] = None) -> dict:
    return {
        "status": "real",
        "data": data,
        "meta": ({"notice": notice} if notice else None),
    }


def _apply_grade_status(fields: dict) -> dict:
    """Return grade annotation fields, labelling (never hiding) a grade failure."""
    check = fields.get("gradeCheck")
    if check and check.get("status") == "not_met":
        return {**fields, "eligibilityStatus": "olevel_grade_not_met"}
    return fields


def _grade_adjusted_status(status: str, check: dict | None) -> str:
    """Only a grade that is NOT MET downgrades; unknown/met never upgrades."""
    if check and check.get("status") == "not_met" and status in {"eligible", "olevel_grade_check_required"}:
        return "olevel_grade_not_met"
    return status


def _fallback(data: Any, notice: str) -> dict:
    return {
        "status": "fallback",
        "data": data,
        "meta": {"notice": notice, "verification": "inferred"},
    }


def _coming_soon(notice: str) -> dict:
    return {"status": "coming_soon", "data": None, "meta": {"notice": notice}}


def _clean_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _student_programme_name(value: Any) -> Optional[str]:
    """Return the exact JAMB/source name for student-facing output.

    Programme identity is source data, not presentation copy. A slash, acronym,
    qualifier, or university-specific wording must remain intact because two
    source rows can represent different JAMB names. In particular, do not turn
    ``Library Science`` into ``Library and Information Science`` (or vice versa)
    and do not shorten labels such as ``Nursing/Nursing Science``.
    """
    raw = _clean_text(value)
    if not raw:
        return None
    return raw


_JAMB_LABEL_CACHE_KEY = "student:known-jamb-programme-labels:v1"


def _normalise_registry_label(value: Any) -> str:
    text = _clean_text(value) or ""
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", text.lower())).strip()


def _known_jamb_programme_labels(svc) -> list[str]:
    """Load official programme labels used to reject malformed school names.

    Some legacy offering/view rows contain a programme fragment in
    ``school_name``. That is data quality debt, but it must not become a
    student-facing university until the source row is corrected.
    """
    cached = get_json(_JAMB_LABEL_CACHE_KEY)
    if isinstance(cached, list):
        return [label for label in cached if isinstance(label, str) and label]
    try:
        rows = (
            svc.table("jamb_programmes")
            .select("jamb_name")
            .limit(2000)
            .execute()
        ).data or []
        labels = sorted({
            normalised
            for row in rows
            if (normalised := _normalise_registry_label(row.get("jamb_name")))
        })
        set_json(_JAMB_LABEL_CACHE_KEY, labels, REFERENCE_TTL_SECONDS)
        return labels
    except Exception as exc:  # noqa: BLE001
        log.warning("student programme label lookup failed", error=str(exc))
        return []


def _looks_like_programme_label(school_name: Any, programme_name: Any, labels: list[str]) -> bool:
    school = _normalise_registry_label(school_name)
    if not school or len(school) < 4:
        return False
    candidates = list(labels)
    programme = _normalise_registry_label(programme_name)
    if programme:
        candidates.append(programme)
    school_tokens = school.split()
    for label in candidates:
        if school == label:
            return True
        # Rows such as "SOCIOLOGY AND" are truncated programme labels.
        if label.startswith(f"{school} ") and len(school_tokens) >= 2:
            return True
        # Some legacy rows contain a complete programme fragment rather than
        # the beginning of it (for example "Security Studies" inside
        # "Criminology and Security Studies", or "Arts" inside "Creative
        # Arts"). Treat a full token sequence inside an official programme
        # label as source evidence that this is not an institution name.
        if f" {school} " in f" {label} ":
            return True
        # Catch one-character OCR/transcription errors such as ANTHROPOLGY.
        if len(school) >= 8 and SequenceMatcher(None, school, label).ratio() >= 0.94:
            return True
    return False


def _filter_user_facing_school_rows(rows: list[dict], svc) -> list[dict]:
    """Fail closed when an offering row is not actually a university.

    ``institution_type`` is necessary but not sufficient because malformed
    legacy rows can still be typed as ``university``. Keep this filter at the
    response boundary so search, programme details, and subject-match previews
    agree while the underlying source data remains available for audit.
    """
    labels = _known_jamb_programme_labels(svc)
    filtered: list[dict] = []
    refused: list[Any] = []
    for row in rows:
        institution_type = str(
            row.get("institution_type") or row.get("institutionType") or ""
        ).strip().lower()
        if institution_type and institution_type != "university":
            continue
        school_name = row.get("school_name") or row.get("schoolName")
        programme_name = (
            row.get("jamb_name")
            or row.get("jambName")
            or row.get("programmeName")
        )
        if not is_known(school_name) and _looks_like_programme_label(school_name, programme_name, labels):
            refused.append(school_name)
            continue
        filtered.append(row)
    if refused:
        log.warning("suppressing malformed institution labels from student response", school_names=refused[:20])
    return filtered


def _same_university(svc) -> SchoolRows:
    """The rows that are a second spelling of a listed university (university_names.py)."""
    cache_key = "student:university-spellings:v1"
    rows = get_json(cache_key)
    if not isinstance(rows, list):
        rows = (
            svc.table("schools").select("id, name, institution_type")
            .in_("name", sorted(SPELLING_NAMES)).eq("institution_type", "university").limit(1000).execute()
        ).data or []
        if rows:
            set_json(cache_key, rows, REFERENCE_TTL_SECONDS)
    return SchoolRows(rows)


def _both_as_recorded(values: list[Any]) -> Optional[str]:
    """One recorded text, or every different one, each marked, when the rows of a university differ."""
    texts = list(dict.fromkeys(text for value in values if (text := _clean_text(value))))
    if len(texts) < 2:
        return texts[0] if texts else None
    return f"{len(texts)} different rules are recorded. " + " ".join(
        f"({number}) {text}" for number, text in enumerate(texts, 1)
    )


def _listed_offerings(rows: list[dict], svc, own_id: Optional[str] = None) -> list[dict]:
    """Offering rows as a learner sees them: each university once a course, by its full name.

    Rows that are not a school are left out. The courses of a second spelling are shown
    under its main school. ``own_id`` is a row the reader asked for by id, for example the
    one their account is linked to: it still answers when lists leave it out.
    """
    same = _same_university(svc)
    shown: list[dict] = []
    by_offering: dict[tuple[str, str], list[dict]] = {}
    for row in _filter_user_facing_school_rows(rows, svc):
        named = {"name": row.get("school_name"), "institution_type": row.get("institution_type") or "university"}
        if is_hidden(named) and str(row.get("school_id")) != own_id:
            continue
        main_id = same.main_id(row.get("school_id")) if row.get("school_id") else row.get("school_id")
        offering = {**row, "school_id": main_id, "school_name": full_name(named) or row.get("school_name")}
        if not main_id or not row.get("jamb_programme_id"):
            shown.append(offering)
            continue
        members = by_offering.setdefault((str(main_id), str(row["jamb_programme_id"])), [])
        if not members:
            shown.append(offering)
        members.append(row)
    for offering in shown:
        key = (str(offering.get("school_id")), str(offering.get("jamb_programme_id")))
        members = sorted(by_offering.get(key, []), key=lambda row: str(row.get("school_id")) != key[0])
        if len(members) > 1:
            for column in ("utme_subjects", "olevel_requirement"):
                if column in offering:
                    offering[column] = _both_as_recorded([row.get(column) for row in members])
    return shown


def _filter_user_facing_programme_search_items(items: list[dict], svc) -> list[dict]:
    """Sanitise nested university previews in cached programme-search items."""
    labels = _known_jamb_programme_labels(svc)
    out: list[dict] = []
    for item in items:
        programme_name = item.get("jambName") or item.get("studentName")
        offerings = item.get("schoolOfferings")
        if isinstance(offerings, list):
            valid_offerings = _filter_user_facing_school_rows(offerings, svc)
            item = dict(item)
            item["schoolOfferings"] = valid_offerings
            names = list(dict.fromkeys(
                str(offering.get("schoolName")).strip()
                for offering in valid_offerings
                if offering.get("schoolName")
            ))
            item["schoolNames"] = names[:3]
            item["schoolCount"] = len(names)
        elif isinstance(item.get("schoolNames"), list):
            item = dict(item)
            original_names = list(item["schoolNames"])
            names = [
                str(name).strip()
                for name in original_names
                if name and not _looks_like_programme_label(name, programme_name, labels)
            ]
            item["schoolNames"] = names[:3]
            item["schoolCount"] = max(0, int(item.get("schoolCount") or 0) - (
                len(original_names) - len(names)
            ))
        out.append(item)
    return out


def _requirement_status(parse_status: Any, *texts: Any) -> str:
    """Classify requirement evidence without turning missing text into a rule.

    ``complete`` means the national row is explicitly marked parsed and has
    usable text. ``review_only`` keeps source text browseable while preventing
    it from being treated as an executable eligibility rule. ``source_missing``
    is reserved for rows with no usable requirement text at all.
    """
    has_text = any(_clean_text(value) for value in texts)
    status = str(parse_status or "").strip().lower()
    if status == "parsed" and has_text:
        return "complete"
    if status in {"unparsed", "needs_review", "inherited_shared"} or has_text:
        return "review_only"
    return "source_missing"


# A labelled part of an admission note: "DE:", "DIRECT ENTRY (iv)", "O'level:",
# "UTME subjects:" or "UTME (vi)".
_NOTE_LABEL = re.compile(
    r"(?<![\w(/])(?:"
    r"(?P<later>(?:[A-Z][A-Z-]{2,}\s+)?(?i:DIRECT\s*ENTRY|DE)(?:\s*\([^)]*\))?\s*:|DIRECT\s*ENTRY\s*\()"
    # The university that the part is about, when the label names one.
    r"|(?:(?<=[.;|] )[A-Z][A-Z-]{2,}\s+)?(?i:O['\u2018\u2019]?[ -]?Level|UTME(?: subjects?)?)(?:\s*\([^)]*\))?\s*:"
    r"|UTME\s*\((?=[ivxl]+\)))"
)
_DIRECT_ENTRY = re.compile(r"\b(?:(?i:direct\s*entry)|DE)\b")
_BOTH_ROUTES = re.compile(r"\b(?:(?i:direct\s*entry)|DE)\s+and\s+UTME\b|\bUTME\s+and\s+(?:(?i:direct\s*entry)|DE)\b")
_NO_DIRECT_ENTRY = re.compile(r"\b(?:no|not accept)\s+direct\s*entry\b", re.I)
# Qualifications a Direct Entry applicant holds.
_LATER_QUALIFICATION = re.compile(
    r"['`\u2018\u2019]?\bA['`\u2018\u2019]?[ /-]*(?:/?L\b|levels?\b)|\badvanced? level|"
    r"\b(?:ND|OND|HND|NCE|IJMB|JUPEB|HSC|B\.? ?Sc|MBBS)\b|diploma|degree|\b[2-5]00[ -]?level", re.I)
_NOTE_SENTENCE = re.compile(r"(?<=\.)\s+(?=[A-Z(])|(?<=\(DE\);)\s+")


# What a clause names when its rule is not only for Direct Entry: both routes, all
# applicants, UTME applicants, or a rule at UTME.
_OTHER_ROUTE = (
    r"\bboth\s+(?:(?:the|these)\s+)?(?:UTME|routes?|modes?)\b"
    r"|\b(?:UTME\s*(?:and|or|&|/)\s*(?:direct\s*entry|DE)|(?:direct\s*entry|DE)\s*(?:and|or|&|/)\s*UTME)\b"
    r"|\b(?:all|every|each|any)\s+(?:candidates?|applicants?)\b"
    r"|\bUTME\s+(?:candidates?|applicants?|requires?|accepts?)\b|\b(?:for|at|post)[ -]UTME\b|\(UTME\)"
)
_NAMES_OTHER_ROUTE = re.compile(_OTHER_ROUTE, re.I)
_NOTE_CLAUSE = re.compile(
    r"(?<=;)\s*|(?<=\.)\s+(?=[A-Z(])"
    # Any other separator, when such a rule starts after it.
    rf"|(?<=[,:.|\u2013\u2014-])\s+(?=(?:(?:and|but)\s+)?(?:{_OTHER_ROUTE}))|\s+(?=(?:(?:and|but)\s+|\()(?:{_OTHER_ROUTE}))", re.I)
_SELECTION_STEP = re.compile(r"\b(?:audition|interview|screen|aptitude)", re.I)
_SCHOOL_LEVEL = r"(?:\bO['`\u2018\u2019]?[ /-]*L(?:evels?)?\b|\b(?:SSCE?|WASC|NECO|UTME)\b)"
_SCHOOL_RULE = re.compile(_SCHOOL_LEVEL, re.I)
# "They must also satisfy the UTME requirements": it names no rule of its own.
_POINTS_TO_SCHOOL_RULE = re.compile(
    rf"\b(?:in addition to|plus|satisfy|meet|possess|fulfil)\s+(?:(?:the|minimum|basic|relevant)\s+)*{_SCHOOL_LEVEL}"
    r"(?:\s+\w+)?\s+requirements?(?:\s+(?:for admission|stated above|stipulated above))?\s*[;:.]?$", re.I)
_REFUSED_SUBJECT = re.compile(r"\bnot accept\b(?P<subject>.*?)\bbut\b", re.I)


def _rules_beyond_direct_entry(text: str, *, labelled: bool) -> list[str]:
    """The clauses of a Direct Entry passage that a UTME applicant must still see.

    A clause stays when it names both routes, all applicants or UTME, or an
    audition or interview. Without a Direct Entry label the scope of a school
    subject rule is not certain either, so it stays too.
    """
    kept = []
    for clause in filter(None, map(str.strip, _NOTE_CLAUSE.split(text))):
        school_leaver = not _LATER_QUALIFICATION.search(clause)
        refused = _REFUSED_SUBJECT.search(clause)
        if (
            _NAMES_OTHER_ROUTE.search(clause)
            or (_SELECTION_STEP.search(clause) and school_leaver)
            or (
                not labelled and school_leaver and _SCHOOL_RULE.search(clause)
                and not _POINTS_TO_SCHOOL_RULE.search(clause) and not _DIRECT_ENTRY.search(clause)
            )
            or (not labelled and refused and not _LATER_QUALIFICATION.search(refused["subject"]))
        ):
            kept.append(clause)
    return kept


def _without_direct_entry(text: Any) -> Optional[str]:
    """An admission note without what it says only about Direct Entry, or None.

    Direct Entry stays stored but is left out of student responses. Source
    layers typed ``direct_entry`` are dropped whole; this is for a note that
    covers more than one route. A labelled part runs to the next label. In
    other text a sentence about Direct Entry goes with what follows it, unless it
    only says that Direct Entry is not taken, and so does a sentence about an
    A-level, a diploma or a degree: alone it would read as a rule for a school
    leaver. ``_rules_beyond_direct_entry`` names the clauses that stay.
    """
    whole = _clean_text(text)
    if not whole or not _DIRECT_ENTRY.search(whole):
        return whole
    starts = list(_NOTE_LABEL.finditer(whole))
    kept: list[str] = []
    parts = [(None, whole[:starts[0].start()] if starts else whole)]
    for label, following in zip(starts, [*starts[1:], None]):
        parts.append((label, whole[label.start():following.start() if following else None]))
    for label, part in parts:
        if label and label.group("later"):
            kept += _rules_beyond_direct_entry(part[label.end() - label.start():], labelled=True)
            continue
        if not _DIRECT_ENTRY.search(_BOTH_ROUTES.sub("", part)):
            kept.append(part.strip())
            continue
        sentences = _NOTE_SENTENCE.split(part.strip())
        for index, sentence in enumerate(sentences):
            if not _DIRECT_ENTRY.search(sentence):
                if not _LATER_QUALIFICATION.search(sentence):
                    kept.append(sentence)
                else:
                    kept += _rules_beyond_direct_entry(sentence, labelled=False)
            elif _NO_DIRECT_ENTRY.search(sentence):
                # What else it says cannot be for a route the university does not take.
                kept += [
                    clause for clause in map(str.strip, _NOTE_CLAUSE.split(sentence))
                    if clause and not _DIRECT_ENTRY.search(clause) and not _LATER_QUALIFICATION.search(clause)
                ]
            elif sentence.rstrip(" ;.").endswith("(DE)"):
                kept += _rules_beyond_direct_entry(sentence, labelled=False)
            else:
                kept += _rules_beyond_direct_entry(" ".join(sentences[index:]), labelled=False)
                break
    return " ".join(kept).strip(" |;") or None


def _university_note_out(remarks: Any, notes: list[dict]) -> Optional[str]:
    """The university's remark without its Direct Entry notes.

    A remark is the offering's own notes joined with " | ", so a note recorded
    as Direct Entry is found by its text even when it carries no label.
    """
    note = _clean_text(remarks)
    if not note:
        return None
    other = {row.get("text") for row in notes if row.get("examType") != "direct_entry"}
    typed = {row.get("text") for row in notes if row.get("examType") == "direct_entry"} - other
    parts = [
        " ".join(_rules_beyond_direct_entry(part, labelled=False))
        if part in typed and not _DIRECT_ENTRY.search(part) else _without_direct_entry(part)
        for part in note.split(" | ")
    ]
    return " | ".join(filter(None, parts)) or None


def _exception_source_out(row: dict) -> dict:
    """Where a university note was read: its web page, or the file in words.

    The rest of a stored label is this project's own file names and row numbers.
    """
    file = _clean_text(row.get("source_file"))
    if file and re.search(r"[\\/]|\.(?:json|txt|csv)\b", file, re.I):
        file = None
    links = dict.fromkeys(re.findall(r"https://[^\s|]+", str(row.get("source_label") or "")))
    label = " | ".join(links) or (
        _brochure_page({"sourceFile": file}) if file and file.lower().endswith(".pdf") else file
    )
    return {"sourceFile": file, "sourceLabel": label}


def _same_wording(text: Any) -> str:
    """A rule's words without spacing, punctuation, "and" or a repeated "(5)".

    The brochure's table text often has lost spaces ("Physicsand Chemistry").
    """
    return re.sub(r"[\W_]+|and", "", re.sub(r"\(\s*\d+\s*\)", "", str(text or "").lower()))


def _wording_place(row: dict) -> dict:
    """The volume of the brochure where a row's wording stands, and the page if it is one page.

    The programme can be listed on a later page than the wording it shares
    (``inherited_from``), and the wording can be joined from more than one page
    (``continuation_sources``).
    """
    origin = row.get("inherited_from") or {}
    inherited = str(row.get("source_status") or "").lower() == "inherited_shared"
    place = origin if inherited and origin else row
    page = None if inherited and not origin else place.get("pdf_page")
    here = (place.get("source_file"), page)
    if any((part.get("source_file"), part.get("pdf_page")) != here for part in row.get("continuation_sources") or []):
        page = None
    return {
        "sourceFile": place.get("source_file") or row.get("source_file"),
        "page": page,
        "tableRow": place.get("table_row") if page else None,
    }


def _source_evidence_out(rows: list[dict], shown: dict[str, Any]) -> list[dict]:
    """Return source locations as evidence, never as eligibility rules.

    ``shown`` is the text on display for each layer. Only a row with that wording
    gets a label, and such rows come first, so a label never names another rule.
    """
    out = []
    for row in rows:
        place = _wording_place(row)
        wording = _same_wording(row.get("requirement_text"))
        supplies = bool(wording) and wording == _same_wording(shown.get(row.get("layer")))
        out.append({
            "layer": row.get("layer"),
            **place,
            "sourceStatus": row.get("source_status"),
            "resolution": row.get("resolution"),
            "text": row.get("requirement_text") or row.get("course_cell") or _without_direct_entry(row.get("waiver_cell")),
            "sourceLabel": _brochure_page(place) if supplies else None,
        })
    return sorted(out, key=lambda item: (not item["sourceLabel"], bool(item["sourceLabel"]) and not item["page"]))


def _offering_requirement_status(
    *,
    utme: Any,
    olevel: Any,
    exceptions: list[dict],
    local_options: list[dict],
) -> tuple[str, str]:
    """Classify one university offering's local requirement evidence."""
    if any(row.get("parseStatus") == "needs_review" for row in exceptions):
        return "review_only", "Check this university's current admission notice for the latest wording."
    if local_options:
        if any(option.get("rule_scope") == "full" for option in local_options):
            return "complete", "A structured university-specific rule is recorded."
        return "review_only", "A university-specific condition is recorded, but it is not a complete rule."
    if _clean_text(utme) or _clean_text(olevel):
        return "review_only", "The university requirement text is recorded but has not been fully structured."
    return "review_only", "University-specific requirements have not been recorded yet."


def _clean_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in value:
        text = _clean_text(item)
        if not text:
            continue
        key = text.lower()
        if key not in seen:
            out.append(text)
            seen.add(key)
    return out


def _normalise_subject(value: str) -> str:
    value = value.strip().lower()
    value = value.replace("&", "and")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def _canonical_subject_name(value: str) -> str:
    lower = _normalise_subject(value)
    aliases = {
        "english": "English Language",
        "use of english": "English Language",
        "use of english language": "English Language",
        "math": "Mathematics",
        "maths": "Mathematics",
        "agric science": "Agricultural Science",
        "financial accounting": "Principles of Accounts",
        "accounting": "Principles of Accounts",
        "accounting/financial accounting": "Principles of Accounts",
        "book keeping": "Principles of Accounts",
        "bookkeeping": "Principles of Accounts",
        "general wood work": "Woodwork",
        "general metal work": "Metalwork",
        "building engineering drawing": "Technical Drawing",
        "basic catering and food services": "Catering Craft Practice",
        "fine arts": "Fine Art",
        "literature": "Literature in English",
        "lit in english": "Literature in English",
        "computer": "Computer Studies",
        "crs": "Christian Religious Studies",
        "crk": "Christian Religious Studies",
        "irs": "Islamic Religious Studies",
        "irk": "Islamic Religious Studies",
    }
    return aliases.get(lower, value.strip())


def _normalise_stream(value: Optional[str]) -> Optional[str]:
    stream = (value or "").strip().lower()
    if stream == "arts":
        return "art"
    if stream in {"technical/vocational", "technical and vocational", "vocational"}:
        return "technical"
    return stream if stream in {"science", "commercial", "art", "technical"} else None


def _resolve_subject_catalog(subjects: list[str]) -> dict[str, dict]:
    """Map normalized chosen subject names to subject_catalog rows when seeded."""
    if not subjects:
        return {}
    try:
        names = [_canonical_subject_name(s) for s in subjects]
        # Fetch a broad active catalog. Subject list is small; this avoids fragile
        # PostgREST OR syntax for alias arrays and keeps matching deterministic.
        res = (
            _svc()
            .table("subject_catalog")
            .select("id, code, name, aliases, category, stream_tags")
            .eq("active", True)
            .limit(300)
            .execute()
        )
        chosen = {_normalise_subject(n) for n in names}
        matched: dict[str, dict] = {}
        for row in res.data or []:
            keys = {_normalise_subject(row.get("name") or "")}
            for alias in row.get("aliases") or []:
                keys.add(_normalise_subject(str(alias)))
            hit = keys.intersection(chosen)
            if hit:
                for key in hit:
                    matched[key] = row
        return matched
    except Exception as exc:  # noqa: BLE001
        log.warning("student subjects: catalog match skipped", error=str(exc))
        return {}


def _split_subjects(user_type: Optional[str], rows: Optional[list[dict]]) -> tuple[dict, dict]:
    """The saved subject lists as (used by this starting point, kept from another one)."""
    used, kept = {"jambSubjects": [], "olevelSubjects": []}, {}
    exam_year = user_type in ("ss3_secondary", "jamb")
    for field, types, applies in (
        ("jambSubjects", ("strongest", "utme", "preferred"), exam_year),
        ("olevelSubjects", ("olevel",), exam_year or user_type == "senior_secondary"),
    ):
        names = [r.get("subject_name_snapshot") for r in (rows or []) if r.get("choice_type") in types]
        if applies:
            used[field] = names
        elif names:
            kept[field] = names
    return used, kept


def _profile_out(row: dict, subject_rows: Optional[list[dict]] = None) -> dict:
    """The signed-in user's OWN starting point. Never use it for another reader:
    it carries a professional's private stack and goal."""
    raw = row.get("raw_profile") or {}
    school_name = row.get("preferred_school_name")
    if row.get("preferred_institution_type") == "university":
        school_name = shown_name(school_name)
    return {
        "id": row.get("id"),
        "userId": row.get("user_id"),
        "userType": row.get("user_type"),
        "ssDoor": row.get("ss_door"),
        "ssClass": row.get("ss_class"),
        "stream": row.get("stream"),
        "exploreIntent": row.get("explore_intent") or [],
        "preferredInstitutionType": row.get("preferred_institution_type"),
        "preferredSchoolId": row.get("preferred_school_id"),
        "preferredSchool": school_name,
        "schoolName": school_name,
        "secondarySchoolId": raw.get("secondarySchoolId"),
        "secondarySchoolName": raw.get("secondarySchoolName"),
        "jambPrepMode": raw.get("jambPrepMode"),
        "tutorialCentreId": raw.get("tutorialCentreId"),
        "tutorialCentreName": raw.get("tutorialCentreName"),
        "intendedJambProgrammeId": row.get("intended_jamb_programme_id"),
        "intendedProgrammeId": row.get("intended_programme_id"),
        "intendedProgramme": row.get("intended_programme_name"),
        "programmeName": row.get("intended_programme_name"),
        "priorFieldDomainKey": row.get("prior_field_domain_key"),
        "regions": row.get("work_regions") or [],
        "workTypes": row.get("work_types") or [],
        "notifications": row.get("notification_prefs") or {},
        **_split_subjects(row.get("user_type"), subject_rows)[0],
        "completedAt": row.get("completed_at"),
        **professional_stack.stored_fields(row),
    }


class ProfessionalStackIn(BaseModel):
    role: Optional[str] = None
    items: list[str] = Field(default_factory=list)


class StartingPointIn(BaseModel):
    userType: str
    institutionType: Optional[str] = None
    schoolName: Optional[str] = None
    programmeName: Optional[str] = None
    discipline: Optional[str] = None
    yearOfStudy: Optional[str] = None
    secondarySchoolId: Optional[str] = None
    secondarySchoolName: Optional[str] = None
    jambPrepMode: Optional[str] = None
    tutorialCentreId: Optional[str] = None
    tutorialCentreName: Optional[str] = None
    ssDoor: Optional[str] = None
    ssClass: Optional[str] = None
    stream: Optional[str] = None
    exploreIntent: list[str] = Field(default_factory=list)
    jambSubjects: list[str] = Field(default_factory=list)
    olevelSubjects: list[str] = Field(default_factory=list)
    preferredInstitutionType: Optional[str] = None
    preferredSchoolId: Optional[str] = None
    preferredSchool: Optional[str] = None
    intendedJambProgrammeId: Optional[str] = None
    intendedProgrammeId: Optional[str] = None
    intendedProgramme: Optional[str] = None
    priorFieldDomainKey: Optional[str] = None
    regions: list[str] = Field(default_factory=list)
    workTypes: list[str] = Field(default_factory=list)
    notifications: dict[str, Any] = Field(default_factory=dict)
    # Professional only, in the person's own words; private to the account.
    # Omitted = keep what is stored (older clients); null = clear it.
    professionalStack: Optional[ProfessionalStackIn] = None
    professionalGoal: Optional[str] = None
    # True when the form was filled from the saved answers, so a short subject
    # list is the person's own choice. See ``_keeps_saved_subjects``. Not stored.
    subjectsReviewed: bool = False


class GuidanceReportPathIn(BaseModel):
    """The selected branches of one Student's guidance journey.

    The path stores source identifiers plus display snapshots. Detailed source
    records are resolved when a report is rendered, so the report does not
    duplicate the catalogue or silently include unselected branches.
    """

    source: str = "explore"
    path: dict[str, Any] = Field(default_factory=dict)
    # Optional, checked in services/guidance_path.py. See docs/GUIDANCE_PATH_SAVING.md.
    continuesSnapshotIds: Any = None
    expectedUpdatedAt: Any = None


class InstitutionRegisterIn(BaseModel):
    name: str
    institutionType: str
    address: Optional[str] = None


# JS1-JS3 are first-class user types (ss_class stays null). They explore without
# choosing a programme or university: the server never records an admission
# pathway choice or a preferred institution type for them, whatever the payload
# carries (see ``_record_admission_pathway_choice`` and ``save_starting_point``).
JS_USER_TYPES = frozenset({"js1", "js2", "js3"})


def _is_js(user_type: Any) -> bool:
    return str(user_type or "").strip().lower() in JS_USER_TYPES


def _admission_resolution_complete(payload: StartingPointIn) -> bool:
    if _is_js(payload.userType):
        return True  # nothing to resolve for JS; no pathway choice is ever recorded
    if payload.userType not in ("jamb", "ss3_secondary", "senior_secondary"):
        return True
    programme = (
        _clean_text(payload.intendedJambProgrammeId)
        or _clean_text(payload.intendedProgrammeId)
        or _clean_text(payload.intendedProgramme)
        or _clean_text(payload.programmeName)
    )
    school = (
        _clean_text(payload.preferredSchoolId)
        or _clean_text(payload.preferredSchool)
    )
    return bool(programme and school)


def _school_is_secondary(school_id: str) -> bool:
    """True only for a school whose recorded type is explicitly secondary_school.

    Fails closed (False) when the school does not exist, has a NULL/blank/unknown
    type, or the lookup errors."""
    try:
        from routes import provisioning_routes as prov

        org_type = prov._school_org_type(school_id)
        return prov._org_allows_js_stages(org_type, org_type is not None)
    except Exception as exc:  # noqa: BLE001
        log.warning("student school type lookup failed", error=str(exc))
        return False


def _upsert_secondary_school_affiliation(svc, user_id: str, payload: StartingPointIn) -> None:
    school_id = _clean_text(payload.secondarySchoolId)
    if not school_id or payload.userType not in (
        "ss3_secondary",
        "senior_secondary",
        *sorted(JS_USER_TYPES),
    ):
        return
    # A JS learner is a minor: only ever link them to an explicit secondary
    # school, never to a client-supplied university or tutorial-centre id.
    # Skip (do not fail the save) otherwise.
    if _is_js(payload.userType) and not _school_is_secondary(school_id):
        log.warning("js student secondary school affiliation skipped: not a secondary school")
        return
    try:
        svc.table("student_affiliations").upsert({
            "id": str(uuid.uuid4()),
            "student_id": user_id,
            "school_id": school_id,
            "source": "self_reported",
            "self_reported": True,
        }, on_conflict="student_id,school_id").execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("student secondary school affiliation skipped", error=str(exc))


def _record_admission_pathway_choice(svc, user_id: str, starting_id: str, payload: StartingPointIn) -> None:
    if _is_js(payload.userType):
        return
    school_id = _clean_text(payload.preferredSchoolId)
    jamb_programme_id = _clean_text(payload.intendedJambProgrammeId)
    if not school_id or not jamb_programme_id:
        return
    try:
        svc.table("student_pathway_choices").update({"status": "replaced"}).eq(
            "user_id", user_id
        ).eq("source", "onboarding").in_("stage", ["programme", "school"]).eq(
            "status", "active"
        ).execute()
        svc.table("student_pathway_choices").insert({
            "user_id": user_id,
            "starting_point_id": starting_id,
            "stage": "school",
            "school_id": school_id,
            "jamb_programme_id": jamb_programme_id,
            "programme_id": _clean_text(payload.intendedProgrammeId),
            "source": "onboarding",
            "status": "active",
            "evidence": {
                "selectionStatus": "programme_and_university_resolved",
                "domainResolved": False,
            },
        }).execute()
    except Exception as exc:  # noqa: BLE001
        log.warning("student admission pathway choice skipped", error=str(exc))


# The subject pickers add these for everyone, so on their own they are not an answer.
_FIXED_SUBJECTS = frozenset({"english language", "mathematics"})


def _keeps_saved_subjects(payload: StartingPointIn, field: str) -> bool:
    """True when this save did not mean to change the saved list in ``field``.

    A form that does not ask for these subjects leaves the field out. A form that
    opened empty sends nothing, or only the subjects added for everyone ("I'll add
    my subjects later"). Neither may remove what is saved. ``subjectsReviewed``
    says the saved list was on screen, so a short list is a removal on purpose.
    """
    if field not in payload.model_fields_set:
        return True
    if payload.subjectsReviewed:
        return False
    names = {_normalise_subject(_canonical_subject_name(s)) for s in _clean_list(getattr(payload, field))}
    return names <= _FIXED_SUBJECTS


def _subject_rows(user_id: str, starting_id: str, subjects: list[str], choice_type: str, catalog: dict) -> list[dict]:
    rows: list[dict] = []
    for idx, subject in enumerate(_clean_list(subjects)):
        canonical = _canonical_subject_name(subject)
        if any(row["subject_name_snapshot"] == canonical for row in rows):
            continue  # "Maths" and "Mathematics" are one subject
        match = catalog.get(_normalise_subject(canonical))
        rows.append({
            "starting_point_id": starting_id,
            "user_id": user_id,
            "subject_id": match.get("id") if match else None,
            "subject_name_snapshot": canonical,
            "choice_type": choice_type,
            "rank": idx + 1,
            "self_reported": True,
        })
    return rows


def _save_subjects(svc, user_id: str, starting_id: str, payload: StartingPointIn, *, existed: bool) -> list[dict]:
    """Replace only the subject lists this save means to change; return all rows."""
    stored = (
        svc.table("student_subject_choices")
        .select("subject_name_snapshot, choice_type, rank")
        .eq("starting_point_id", starting_id)
        .order("rank")
        .execute()
    ).data or [] if existed else []
    catalog = _resolve_subject_catalog(payload.jambSubjects + payload.olevelSubjects)
    result: list[dict] = []
    for field, choice_type, types in (
        ("jambSubjects", "utme", ("utme", "strongest", "preferred")),
        ("olevelSubjects", "olevel", ("olevel",)),
    ):
        old = [row for row in stored if row.get("choice_type") in types]
        if old and _keeps_saved_subjects(payload, field):
            result += old
            continue
        new = _subject_rows(user_id, starting_id, getattr(payload, field), choice_type, catalog)
        # Write first, then remove what was taken off: a failed write loses nothing.
        if new:
            svc.table("student_subject_choices").upsert(
                new, on_conflict="starting_point_id,subject_name_snapshot,choice_type"
            ).execute()
        written = {(choice_type, row["subject_name_snapshot"]) for row in new}
        for kind in types:
            removed = [
                row["subject_name_snapshot"] for row in old
                if row["choice_type"] == kind and (kind, row["subject_name_snapshot"]) not in written
            ]
            if removed:
                svc.table("student_subject_choices").delete().eq(
                    "starting_point_id", starting_id
                ).eq("choice_type", kind).in_("subject_name_snapshot", removed).execute()
        result += new
    return result


def _claimed_school_record(user_id: str) -> Optional[dict]:
    """What a school already recorded for a student who claimed its card.

    Read only before setup is finished, so the student can check it instead of
    typing it again. None when there is no such school, or it cannot be read.
    """
    try:
        from routes import provisioning_routes as prov

        link = (
            _svc().table("student_affiliations").select("school_id")
            .eq("student_id", user_id).eq("source", "provisioned").limit(1).execute()
        ).data
        if not link:
            return None
        user = ((_users().select("student_class, stream, claim_state").eq("id", user_id).limit(1).execute()).data or [{}])[0]
        if user.get("claim_state") == "unclaimed":
            return None
        school = ((
            _svc().table("schools").select("id, name, institution_type")
            .eq("id", link[0]["school_id"]).limit(1).execute()
        ).data or [None])[0]
        if not school:
            return None
        stage = prov._class_stage_label(user.get("student_class"))
        if stage not in {"js1", "js2", "js3", "ss1", "ss2", "ss3"} or (
            _is_js(stage) and not _school_is_secondary(school["id"])
        ):
            stage = None
        return {
            "schoolId": school["id"],
            "schoolName": full_name(school) or None,
            "institutionType": school.get("institution_type"),
            "stage": stage,
            "stream": None if _is_js(stage) else _normalise_stream(user.get("stream")),
        }
    except Exception as exc:  # noqa: BLE001
        log.warning("student school record lookup failed", error=type(exc).__name__)
        return None


@router.get("/starting-point", response_model=ResponseModel)
async def get_starting_point(current_user: dict = Depends(Auth.get_current_user)):
    try:
        res = (
            _svc()
            .table("student_starting_points")
            .select("*")
            .eq("user_id", current_user["id"])
            .limit(1)
            .execute()
        )
        if not res.data:
            return ResponseModel(data=_starting_point(None, _claimed_school_record(current_user["id"])))
        row = res.data[0]
        subjects = (
            _svc()
            .table("student_subject_choices")
            .select("subject_name_snapshot, choice_type, rank")
            .eq("starting_point_id", row["id"])
            .order("rank")
            .execute()
        )
        kept = _split_subjects(row.get("user_type"), subjects.data)[1]
        return ResponseModel(data=_starting_point(_profile_out(row, subjects.data or []), kept=kept))
    except Exception as exc:  # noqa: BLE001
        log.error("student starting-point get failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Starting point is temporarily unavailable."))


@router.post("/starting-point", response_model=ResponseModel)
async def save_starting_point(
    payload: StartingPointIn = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Persist the student's onboarding state server-side.

    This stores selected subjects but not grades, documents, or DOB.
    """
    user_id = current_user["id"]
    # Outside the try: a refusal must reach the client as a refusal. The message
    # never repeats what was typed.
    try:
        professional = professional_stack.clean_payload(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    try:
        svc = _svc()
        now = _now()
        preferred_type = _clean_text(payload.preferredInstitutionType or payload.institutionType)
        if _is_js(payload.userType):
            preferred_type = None
        elif payload.userType in {"jamb", "ss3_secondary"}:
            preferred_type = "university" if (
                _clean_text(payload.preferredSchoolId) or _clean_text(payload.preferredSchool)
            ) else None
        profile_payload = {
            "user_id": user_id,
            "user_type": payload.userType,
            "ss_door": _clean_text(payload.ssDoor),
            # JS is a user type, not an SS class: ss_class is always NULL for it.
            "ss_class": None if _is_js(payload.userType) else _clean_text(payload.ssClass),
            "stream": _clean_text(payload.stream),
            "explore_intent": _clean_list(payload.exploreIntent),
            # Score bands are not school-specific admission requirements. Keep
            # the nullable column for compatibility, but do not collect or
            # persist a guessed band from onboarding.
            "jamb_score_band": None,
            "preferred_institution_type": preferred_type,
            "preferred_school_id": _clean_text(payload.preferredSchoolId),
            "preferred_school_name": _clean_text(payload.preferredSchool or payload.schoolName),
            "intended_jamb_programme_id": _clean_text(payload.intendedJambProgrammeId),
            "intended_programme_id": _clean_text(payload.intendedProgrammeId),
            "intended_programme_name": _clean_text(payload.intendedProgramme or payload.programmeName),
            "prior_field_domain_key": _clean_text(payload.priorFieldDomainKey),
            "work_regions": _clean_list(payload.regions),
            "work_types": _clean_list(payload.workTypes),
            "notification_prefs": payload.notifications or {},
            "raw_profile": {
                **payload.model_dump(exclude={*professional_stack.FIELDS, "subjectsReviewed"}),
                **({"ssClass": None} if _is_js(payload.userType) else {}),
            },
            # Starting-point setup is onboarding. Programme/university
            # resolution continues in Discovery and must not keep the account
            # behind the auth/onboarding route guard.
            "completed_at": now,
            "updated_at": now,
        }
        existing = (
            svc.table("student_starting_points")
            .select("id, user_type, raw_profile")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if payload.userType == professional_stack.USER_TYPE:
            # Any other type simply drops them: switching type clears the stack.
            kept = professional_stack.stored_fields(existing.data[0]) if existing.data else {}
            profile_payload["raw_profile"].update({**kept, **professional})
        if existing.data and _is_js(payload.userType) and not (
            {"secondarySchoolId", "secondarySchoolName"} & payload.model_fields_set
        ):
            # The school is optional for JS: a form that never showed it keeps it.
            old_raw = existing.data[0].get("raw_profile") or {}
            for field in ("secondarySchoolId", "secondarySchoolName"):
                profile_payload["raw_profile"][field] = old_raw.get(field)
        if existing.data:
            starting_id = existing.data[0]["id"]
            res = (
                svc.table("student_starting_points")
                .update(profile_payload)
                .eq("id", starting_id)
                .execute()
            )
        else:
            starting_id = str(uuid.uuid4())
            res = (
                svc.table("student_starting_points")
                .insert({"id": starting_id, **profile_payload})
                .execute()
            )

        subject_rows = _save_subjects(svc, user_id, starting_id, payload, existed=bool(existing.data))

        _upsert_secondary_school_affiliation(svc, user_id, payload)
        admission_complete = _admission_resolution_complete(payload)
        if admission_complete:
            _record_admission_pathway_choice(svc, user_id, starting_id, payload)
        _users().update({"onboarding_completed": True}).eq("id", user_id).execute()
        row = (res.data or [{}])[0]
        return ResponseModel(data=_starting_point(_profile_out(row, subject_rows)))
    except Exception as exc:  # noqa: BLE001
        # Type and code only: a database error can quote the row, which may hold
        # a professional's own words.
        log.error(
            "student starting-point save failed",
            error=type(exc).__name__,
            code=str(getattr(exc, "code", None) or ""),
        )
        return ResponseModel(success=False, message="Could not save starting point.", data=None)


def clear_professional_stack(user_id: str) -> None:
    """Remove the stack and goal when the account becomes an educator's.

    Raises ``NotRemovedError`` only when there is something that could not be
    removed. If the row cannot be read there may be nothing to remove (most
    educators never had one), so that is logged and does not block them.
    """
    try:
        professional_stack.erase(lambda: _svc().table("student_starting_points"), user_id)
    except professional_stack.NotRemovedError:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("Professional stack could not be checked for an educator account", error=type(exc).__name__)


def purge_professional_stack(user_id: str) -> None:
    """Best-effort removal at account deletion; never fails the deletion."""
    try:
        professional_stack.erase(lambda: _svc().table("student_starting_points"), user_id)
    except Exception as exc:  # noqa: BLE001
        log.warning("Professional stack purge skipped during deletion", error=type(exc).__name__)


def _path_snapshot(path: dict[str, Any]) -> dict[str, Any]:
    """Keep report context plus the safe account-scoped resume checkpoint."""
    return guidance_path.clean_path(path)


def _path_with_selected_learning_snapshot(path: dict[str, Any], snapshot_id: str) -> dict[str, Any]:
    """One saved route of this owner's path as a path of its own, for a report of it alone.

    The current route has an entry of its own only when the student saved it as a
    version, so it is looked up too: after an older app changed the programme
    around it, its id is the only way to print it as itself.
    """
    history = path.get("learningPlanSnapshots")
    selected = next((
        item for item in [*(history if isinstance(history, list) else []), path.get("learningPlanSnapshot")]
        if isinstance(item, dict) and item.get("snapshotId") == snapshot_id
    ), None)
    if selected is None:
        raise HTTPException(status_code=404, detail="That saved report was not found.")
    return {**path, **guidance_path.own_context(selected, path), "learningPlanSnapshot": selected}


@router.get("/guidance-path", response_model=ResponseModel)
async def get_guidance_path(current_user: dict = Depends(Auth.get_current_user)):
    """Return the Student's current selected guidance branches."""
    try:
        res = (
            _svc().table("guidance_report_paths").select("*")
            .eq("student_id", current_user["id"]).limit(1).execute()
        )
        row = (res.data or [None])[0]
        if not row:
            return ResponseModel(data=_real(None))
        return ResponseModel(data=_real({
            "id": row.get("id"),
            "studentId": row.get("student_id"),
            "source": row.get("source"),
            "path": guidance_path.path_for_client(row.get("path")),
            "updatedAt": row.get("updated_at"),
        }))
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance path get failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Your saved guidance path is temporarily unavailable."))


@router.put("/guidance-path", response_model=ResponseModel)
async def save_guidance_path(
    payload: GuidanceReportPathIn = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Persist the selected branches used by the Student's eventual report."""
    source = payload.source if payload.source in {"self", "onboarding", "explore"} else "explore"
    if not _path_snapshot(payload.path):
        return ResponseModel(success=False, message="Choose a guidance path before saving.", data=None)
    continues = guidance_path.read_continues(payload.continuesSnapshotIds)
    expected = guidance_path.read_expected(payload.expectedUpdatedAt)
    try:
        row = guidance_path.write_path(
            _svc(), current_user["id"], current_user["id"],
            lambda stored: guidance_path.merge_paths(stored, payload.path, continues=continues),
            source=source, expected=expected,
        )
        return ResponseModel(data=_real(_saved_path_out(current_user["id"], row)))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance path save failed", error=str(exc))
        return ResponseModel(success=False, message="Could not save this guidance path yet.", data=None)


def _saved_path_out(student_id: str, row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row.get("id"),
        "studentId": student_id,
        "source": row["source"],
        "path": guidance_path.path_for_client(row["path"]),
        "updatedAt": row["updated_at"],
    }


@router.delete("/guidance-path/snapshots/{snapshot_id}", response_model=ResponseModel)
async def delete_guidance_snapshot(
    snapshot_id: str,
    current_user: dict = Depends(Auth.get_current_user),
):
    """Delete one saved version, or the current route, of the authenticated student."""
    try:
        row = guidance_path.write_path(
            _svc(), current_user["id"], current_user["id"],
            lambda stored: guidance_path.delete_version(stored, snapshot_id),
        )
        return ResponseModel(data=_real(_saved_path_out(current_user["id"], row)))
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance snapshot delete failed", error=str(exc))
        return ResponseModel(success=False, message="Could not delete this saved learning plan yet.", data=None)


def _current_guidance_report_context(current_user: dict, snapshot_id: Optional[str] = None) -> ReportContext:
    user_row = (_users().select(
        "id, username, student_class, stream, provisioning_school_id, settings"
    ).eq("id", current_user["id"]).limit(1).execute().data or [None])[0]
    user = user_row or current_user
    path_row = (_svc().table("guidance_report_paths").select("path, source, updated_at")
                .eq("student_id", current_user["id"]).limit(1).execute().data or [None])[0]
    if snapshot_id:
        if not path_row or not isinstance(path_row.get("path"), dict):
            raise HTTPException(status_code=404, detail="That saved report was not found.")
        owned_path = _path_with_selected_learning_snapshot(path_row["path"], snapshot_id)
        path_row = {**path_row, "path": owned_path}
    full_path = resolve_guidance_report_context(_svc(), user, path_row)
    programme = full_path.get("programme") or {}
    university = full_path.get("university") or {}
    attached_institution = full_path.get("attachedInstitution") or {}
    d078_route = _d078_saved_route(full_path) is not None
    if not programme.get("name"):
        raise HTTPException(
            status_code=409,
            detail="Choose a programme before printing your report.",
        )
    # D078 reports must carry an explicitly attached named institution. This
    # is report context only: never infer it from the programme or make it a
    # university selection in the Sociology learning route.
    institution_attached = bool(attached_institution.get("name") and attached_institution.get("institutionTypeLabel"))
    if d078_route and not institution_attached:
        raise HTTPException(
            status_code=409,
            detail="Attach a named institution to your student profile before printing your D078 report.",
        )
    # A university that is only in the set-up is named as such in the report.
    if not d078_route and not (university.get("name") or (full_path.get("setUpUniversity") or {}).get("name")):
        raise HTTPException(
            status_code=409,
            detail="Choose a programme and university before printing your report.",
        )
    # Identity comes from the authenticated user's persisted row. Saved path
    # data and query parameters are route content, never identity authority.
    student_name = str(user.get("username") or "").strip()
    if not student_name:
        raise HTTPException(
            status_code=409,
            detail="Add a student name or username before printing your report.",
        )
    academic = full_path.get("academicContext") or {}
    # Sign-up stores the person's own name here until they pick a username.
    own_name = " ".join(str(current_user.get(key) or "").strip() for key in ("first_name", "middle_name", "last_name"))
    return ReportContext(
        student_name=student_name,
        student_identity_label=None if student_name.split() == own_name.split() else "Username",
        student_class=academic.get("class"),
        stream=academic.get("stream"),
        school_name=academic.get("schoolName"),
        programme_name=programme.get("name"),
        full_path=full_path,
        generated_on=_now()[:10],
    )


@router.get("/report-status", response_model=ResponseModel)
async def get_my_guidance_report_status(
    snapshot_id: Optional[str] = Query(None, min_length=1, max_length=180),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Whether the Student's report can be printed, by the rule the report itself uses."""
    try:
        _require_career_report_exports_enabled()
        ctx = _current_guidance_report_context(current_user, snapshot_id)
    except HTTPException as exc:
        return ResponseModel(data=_real({"ready": False, "reason": exc.detail}))
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance report status failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Your report is temporarily unavailable."))
    path = ctx.full_path or {}
    institution = path.get("attachedInstitution") or {}
    university = path.get("university") or {}
    return ResponseModel(data=_real({
        "ready": True,
        "reason": None,
        "programmeName": ctx.programme_name,
        "institutionName": institution.get("name") or university.get("name"),
        "institutionTypeLabel": institution.get("institutionTypeLabel") or "University",
    }))


@router.get("/report.html")
async def get_my_guidance_report_html(
    snapshot_id: Optional[str] = Query(None, min_length=1, max_length=180),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Authenticated Student report; print-to-PDF is handled by the browser."""
    _require_career_report_exports_enabled()
    try:
        ctx = _current_guidance_report_context(current_user, snapshot_id)
        return Response(content=build_report_html(ctx), media_type="text/html")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance report html failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Your report is temporarily unavailable.")


@router.get("/report.docx")
async def get_my_guidance_report_docx(
    snapshot_id: Optional[str] = Query(None, min_length=1, max_length=180),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Authenticated Student report as an editable document."""
    _require_career_report_exports_enabled()
    try:
        ctx = _current_guidance_report_context(current_user, snapshot_id)
        safe = re.sub(r"[^A-Za-z0-9._-]+", "_", ctx.student_name or "student").strip("._")[:40] or "student"
        return Response(
            content=build_report_docx(ctx),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="guidance_report_{safe}.docx"'},
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.error("student guidance report docx failed", error=str(exc))
        raise HTTPException(status_code=503, detail="Your report is temporarily unavailable.")


@router.get("/subjects", response_model=ResponseModel)
async def list_subjects(
    q: Optional[str] = Query(None),
    stream: Optional[str] = Query(None),
    exam_type: Optional[str] = Query(None),
):
    try:
        cache_key = "student:subjects:" + ":".join([
            (q or "").strip().lower(),
            (stream or "").strip().lower(),
            (exam_type or "").strip().lower(),
        ])
        cached = get_json(cache_key)
        if isinstance(cached, list):
            return ResponseModel(data=_real(cached))
        query = (
            _svc()
            .table("subject_catalog")
            .select("id, code, name, aliases, exam_types, category, stream_tags")
            .eq("active", True)
        )
        normalized_stream = _normalise_stream(stream)
        if exam_type:
            query = query.contains("exam_types", [exam_type.strip().lower()])
        # The chosen school stream filters the picker only. It does not alter
        # national programme rules or institution/offering exceptions used by
        # the eligibility matcher.
        res = query.order("name").execute()
        items = [
            {
                "id": r["id"],
                "code": r.get("code"),
                "name": r.get("name"),
                "aliases": r.get("aliases") or [],
                "examTypes": r.get("exam_types") or [],
                "category": r.get("category"),
                "streamTags": r.get("stream_tags") or [],
                # Keep the existing `art` wire tag for older clients while
                # exposing the user-facing Arts/Science/Commercial grouping.
                "streams": [
                    "arts" if tag == "art" else tag
                    for tag in (r.get("stream_tags") or [])
                ],
            }
            for r in (res.data or [])
        ]
        if q and q.strip():
            needle = q.strip().casefold()
            items = [
                item for item in items
                if needle in str(item.get("name") or "").casefold()
                or any(needle in str(alias).casefold() for alias in item["aliases"])
            ]
        if normalized_stream:
            items = [
                item for item in items
                if normalized_stream in (item.get("streamTags") or [])
            ]
        set_json(cache_key, items, REFERENCE_TTL_SECONDS)
        return ResponseModel(data=_real(items))
    except Exception as exc:  # noqa: BLE001
        log.warning("student subjects: list failed", error=str(exc))
        # Never manufacture a subject list when the catalogue is unavailable.
        # A fabricated list makes stream-aware JAMB/O-level guidance look
        # authoritative and can silently change eligibility decisions.
        return ResponseModel(
            data=_real([], "The subject catalogue is temporarily unavailable. Please try again.")
        )


@router.get("/jamb-programmes", response_model=ResponseModel)
async def search_jamb_programmes(q: Optional[str] = Query(None), limit: int = Query(30)):
    try:
        svc = _svc()
        cache_key = (q or "").strip().lower()
        cache_key = f"student:jamb-programmes:v3:{cache_key}:{min(limit, 80)}"
        cached = get_json(cache_key)
        if isinstance(cached, list):
            # Cached rows are already frontend-shaped, so apply the same
            # response-boundary protection before returning them.
            return ResponseModel(
                data=_real(
                    _filter_user_facing_programme_search_items(cached, _svc())[: min(limit, 80)]
                )
            )
        try:
            if q and q.strip():
                like = f"%{q.strip()}%"
                res = (
                    svc.table("v_jamb_programme_details")
                    .select("*")
                    .or_(f"jamb_name.ilike.{like},canonical_programme_name.ilike.{like}")
                    .order("jamb_name")
                    .limit(min(limit, 80))
                    .execute()
                )
            else:
                res = (
                    svc.table("v_jamb_programme_details")
                    .select("*")
                    .order("jamb_name")
                    .limit(min(limit, 80))
                    .execute()
                )
        except Exception as exc:
            # Keep JAMB onboarding searchable when the optional detail view is
            # absent or stale. The direct registry still contains the official
            # JAMB programme names; school-specific requirements load later.
            log.warning("student jamb programme detail view skipped", error=str(exc))
            direct = svc.table("jamb_programmes").select(
                "id, jamb_name, jamb_faculty, degree_type, is_blend"
            )
            if q and q.strip():
                direct = direct.ilike("jamb_name", f"%{q.strip()}%")
            res = direct.order("jamb_name").limit(min(limit, 80)).execute()
        items = [_jamb_detail_out(r) for r in (res.data or [])]
        # Keep each JAMB programme identity as its own result. The attached
        # rows are university offerings for that exact identity; a genuinely
        # different JAMB name must have a different jamb_programme_id and will
        # therefore appear as a separate result rather than a nested variant.
        try:
            jamb_ids = [item["jambProgrammeId"] for item in items if item.get("jambProgrammeId")]
            # A typeahead page can contain many JAMB IDs and a single database
            # row limit would silently drop universities for the later IDs.
            # Batch the IDs so every offering for every returned programme is
            # loaded before the UI takes its three-name preview.
            offering_rows: list[dict] = []
            for start in range(0, len(jamb_ids), 5):
                offering_rows.extend(
                    (
                        svc.table("v_school_jamb_programmes")
                        .select("school_id, jamb_programme_id, school_name, institution_type, jamb_name")
                        .in_("jamb_programme_id", jamb_ids[start : start + 5])
                        .limit(2000)
                        .execute()
                    ).data
                    or []
                )
            offering_rows = _listed_offerings(offering_rows, svc)
            schools_by_jamb: dict[str, list[str]] = {}
            offerings_by_jamb: dict[str, list[dict[str, str]]] = {}
            for row in offering_rows:
                jid = row.get("jamb_programme_id")
                school = (row.get("school_name") or "").strip()
                if jid and school and school not in schools_by_jamb.setdefault(jid, []):
                    schools_by_jamb[jid].append(school)
                source_name = _clean_text(row.get("jamb_name"))
                if jid and school and source_name:
                    offering = {
                        "schoolName": school,
                        "programmeName": source_name,
                        "studentName": _student_programme_name(source_name) or source_name,
                    }
                    existing = offerings_by_jamb.setdefault(jid, [])
                    if offering not in existing:
                        existing.append(offering)
            preview_school_ids = list({row.get("school_id") for row in offering_rows if row.get("school_id")})
            preview_locations: dict[str, dict] = {}
            if preview_school_ids:
                try:
                    preview_location_rows = (
                        svc.table("schools")
                        .select("id, official_name, short_name, address, city, state, country")
                        .in_("id", preview_school_ids)
                        .execute()
                    ).data or []
                    preview_locations = {str(row.get("id")): row for row in preview_location_rows}
                except Exception as location_exc:  # noqa: BLE001
                    log.debug("programme search school address enrichment unavailable", error=str(location_exc))
            for jid, offerings in offerings_by_jamb.items():
                source_rows = [row for row in offering_rows if row.get("jamb_programme_id") == jid]
                for offering in offerings:
                    source = next(
                        (
                            row for row in source_rows
                            if row.get("school_name") == offering.get("schoolName")
                        ),
                        None,
                    ) or {}
                    location = preview_locations.get(str(source.get("school_id"))) or {}
                    offering.update({
                        "schoolId": source.get("school_id"),
                        "officialName": location.get("official_name"),
                        "shortName": location.get("short_name"),
                        "address": location.get("address"),
                        "city": location.get("city"),
                        "state": location.get("state"),
                        "country": location.get("country"),
                    })
            for item in items:
                jid = item.get("jambProgrammeId")
                names = schools_by_jamb.get(jid, [])
                item["schoolNames"] = names[:3]
                item["schoolCount"] = len(names)
                item["schoolOfferings"] = offerings_by_jamb.get(jid, [])
        except Exception as exc:  # noqa: BLE001
            log.warning("student programme school context skipped", error=str(exc))
        items = _filter_user_facing_programme_search_items(items, svc)
        set_json(cache_key, items, SEARCH_TTL_SECONDS)
        return ResponseModel(data=_real(items[: min(limit, 80)]))
    except Exception as exc:  # noqa: BLE001
        log.error("student jamb-programme search failed", error=str(exc))
        return ResponseModel(data=_coming_soon("JAMB programme search is temporarily unavailable."))


def _resolve_canonical_programme_id_for_jamb(svc: Any, jamb_programme_id: str) -> Optional[str]:
    """Resolve the curriculum owner from the explicit JAMB↔CCMAS mapping.

    Some deployments have a stale ``v_jamb_programme_details.programme_id``
    projection even though ``programme_mapping`` is populated. The mapping
    table is the authoritative identity bridge; use it only when it yields a
    single canonical programme, or one unambiguous exact mapping.
    """
    try:
        rows = (
            svc.table("programme_mapping")
            .select("programme_id, mapping_type")
            .eq("jamb_programme_id", jamb_programme_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:  # noqa: BLE001
        log.debug("canonical programme mapping lookup unavailable", error=str(exc))
        return None

    candidates = {
        str(row.get("programme_id"))
        for row in rows
        if row.get("programme_id")
    }
    if len(candidates) == 1:
        return next(iter(candidates))
    exact_candidates = {
        str(row.get("programme_id"))
        for row in rows
        if row.get("programme_id") and str(row.get("mapping_type") or "").casefold() == "a_exact"
    }
    return next(iter(exact_candidates)) if len(exact_candidates) == 1 else None


def _jamb_requirements_out(svc: Any, jamb_programme_id: str, *, strict: bool = False) -> dict:
    """The national requirement record of one JAMB programme, with its status
    and source rows. Raises when the record itself cannot be read, and with
    ``strict`` also when its sources cannot (they can lower the status)."""
    req = (
        svc.table("programme_subject_requirements")
        .select("utme_subjects, olevel_requirement, parse_status, parsed_at")
        .eq("jamb_programme_id", jamb_programme_id)
        .limit(1)
        .execute()
    )
    if req.data:
        r = req.data[0]
        source_rows = []
        try:
            source_rows = (
                svc.table("jamb_programme_requirement_sources")
                .select(
                    "layer, source_file, pdf_page, table_row, source_status, "
                    "resolution, requirement_text, course_cell, waiver_cell, "
                    "inherited_from, continuation_sources"
                )
                .eq("jamb_programme_id", jamb_programme_id)
                .order("layer")
                .order("pdf_page")
                .order("table_row")
                .execute()
            ).data or []
            source_rows = [
                row for row in source_rows
                if row.get("layer") != "direct_entry"
            ]
        except Exception as source_exc:  # noqa: BLE001
            if strict:
                raise
            log.debug("jamb requirement source evidence unavailable", error=str(source_exc))
        source_statuses = {str(row.get("source_status") or "").lower() for row in source_rows}
        requirement_status = _requirement_status(
            r.get("parse_status"),
            r.get("utme_subjects"),
            r.get("olevel_requirement"),
        )
        if {"source_blank", "source_row_not_found"} & source_statuses:
            requirement_status = "source_missing"
        elif "inherited_shared" in source_statuses and requirement_status == "complete":
            requirement_status = "review_only"
        return {
            "utmeSubjects": r.get("utme_subjects"),
            "olevelRequirement": r.get("olevel_requirement"),
            "parseStatus": r.get("parse_status"),
            "variesByInstitution": r.get("parse_status") == "needs_review",
            "requirementStatus": requirement_status,
            "parsedAt": r.get("parsed_at"),
            "sourceEvidence": _source_evidence_out(source_rows, {
                "utme": r.get("utme_subjects"), "olevel": r.get("olevel_requirement"),
            }),
        }
    return {
        "utmeSubjects": None,
        "olevelRequirement": None,
        "parseStatus": None,
        "variesByInstitution": False,
        "requirementStatus": "source_missing",
        "parsedAt": None,
        "sourceEvidence": [],
    }


@router.get("/jamb-programmes/{jamb_programme_id}", response_model=ResponseModel)
def get_jamb_programme(jamb_programme_id: str):
    try:
        svc = _svc()
        detail_row: Optional[dict] = None
        try:
            res = (
                svc
                .table("v_jamb_programme_details")
                # The detail view also contains large legacy skills JSONB
                # columns. This screen discards those fields and uses the
                # reviewed curriculum contract below, so do not transfer them
                # over PostgREST on every programme-page load.
                .select(
                    "jamb_programme_id, jamb_name, jamb_faculty, degree_type, "
                    "is_blend, programme_id, institution_type, qualification, "
                    "duration_years"
                )
                .eq("jamb_programme_id", jamb_programme_id)
                .limit(1)
                .execute()
            )
            detail_row = (res.data or [None])[0]
        except Exception as exc:  # noqa: BLE001
            # The detail view is an enrichment layer, not the programme
            # registry. A missing/stale view must not turn a valid JAMB name
            # into a locked page; requirements and university offerings can
            # still be loaded from their own tables below.
            log.warning("student jamb programme detail view skipped", error=str(exc))

        if not detail_row:
            try:
                direct = (
                    svc
                    .table("jamb_programmes")
                    .select("id, jamb_name, jamb_faculty, degree_type, is_blend")
                    .eq("id", jamb_programme_id)
                    .limit(1)
                    .execute()
                )
            except Exception:
                # Older deployments may have the base registry but not the
                # optional JAMB skills columns yet. The programme identity is
                # still enough to render its requirements and offerings.
                direct = (
                    svc
                    .table("jamb_programmes")
                    .select("id, jamb_name, jamb_faculty, degree_type, is_blend")
                    .eq("id", jamb_programme_id)
                    .limit(1)
                    .execute()
                )
            direct_row = (direct.data or [None])[0]
            if direct_row:
                detail_row = {**direct_row, "jamb_programme_id": direct_row.get("id")}

        if not detail_row:
            return ResponseModel(data=_real(None, "JAMB programme not found."))
        out = _jamb_detail_out(detail_row, full=True)
        # The legacy JAMB skills arrays flatten curriculum and career data.
        # They are retained for internal compatibility on list endpoints, but
        # must never be sent as the full student programme profile. The clean
        # course contract below is the only student learning source.
        for legacy_key in (
            "skillsTechnical",
            "skillsTransferable",
            "skillsTechnicalCount",
            "skillsTransferableCount",
            "skillsCount",
            "skillsTruncated",
        ):
            out.pop(legacy_key, None)
        if not out.get("programmeId"):
            canonical_programme_id = _resolve_canonical_programme_id_for_jamb(svc, jamb_programme_id)
            if canonical_programme_id:
                out["programmeId"] = canonical_programme_id
        out["curriculumContract"] = _programme_curriculum_contract_for_student(
            svc, out.get("programmeId")
        )
        # Keep the exact JAMB name as the student-facing identity while
        # attaching the reviewed, canonical programme explanations underneath.
        out["contextItems"] = _programme_context_items_for_student(svc, out.get("programmeId"))
        # CCMAS-owned complements and identity-specific JAMB resources are
        # separate evidence layers.  The latter also covers JAMB identities
        # without a CCMAS anchor.  Both helpers fail closed, so an unapplied
        # migration or review-only row cannot become student-facing data.
        out["resources"] = _programme_resources_for_student(svc, out.get("programmeId"))
        out["resources"] = _merge_student_resources(
            out["resources"],
            _jamb_programme_resources_for_student(svc, out.get("jambProgrammeId")),
        )
        # Requirements block: general brochure text + parse status. Programmes whose
        # requirement is institution-variant prose (parse_status = needs_review)
        # surface it as "requirements vary by institution" info, not a gap.
        try:
            out["requirements"] = _jamb_requirements_out(svc, jamb_programme_id)
        except Exception as exc:  # noqa: BLE001
            log.warning("jamb requirements lookup skipped", error=str(exc))
        return ResponseModel(data=_real(out))
    except Exception as exc:  # noqa: BLE001
        log.error("student jamb-programme detail failed", error=str(exc))
        return ResponseModel(data=_coming_soon("JAMB programme detail is temporarily unavailable."))


def _skill_list(value: Any) -> list[str]:
    """A JSONB text[] from the skills profile, defensively flattened."""
    if not isinstance(value, list):
        return []
    return [s.strip() for s in value if isinstance(s, str) and s.strip()]


# How many outcomes a LIST row carries. The card renders three and a count, so
# shipping the whole profile per row is pure waste: MBBS alone has 1560
# technical outcomes, and one university's 81-course list weighed 2.0 MB and
# took 3.5s. Detail responses still carry the full profile — that is the screen
# that displays it.
SKILLS_PREVIEW_MAX = 3


def _skills_out(r: dict, *, full: bool) -> dict:
    """The skills half of a programme payload.

    `skillsCount` is always the TRUE total, never the length of what was sent.
    The teaser reads "+N more" off it, so a count derived from a truncated
    preview would quietly understate every long profile.
    """
    technical = _skill_list(r.get("skills_technical"))
    transferable = _skill_list(r.get("skills_transferable"))
    return {
        "skillsTechnical": technical if full else technical[:SKILLS_PREVIEW_MAX],
        "skillsTransferable": transferable if full else transferable[:SKILLS_PREVIEW_MAX],
        "skillsTechnicalCount": len(technical),
        "skillsTransferableCount": len(transferable),
        "skillsCount": len(technical) + len(transferable),
        "skillsTruncated": not full,
    }


def _jamb_detail_out(r: dict, *, full: bool = False) -> dict:
    """Shape a JAMB programme for the student surface.

    The student's identifier is the JAMB NAME — what their school calls the
    course. CCMAS is the mapping substrate underneath it: it is how a JAMB name
    resolves to domains and roles, and it is not something a student needs to
    read. `canonicalProgrammeName`, `discipline`, `mappingType`, `mappingNote`
    and `confidence` are therefore no longer emitted here; the mapping still
    happens, it just stops being presented as a curriculum fact.

    What replaces it is the thing a student actually asked: what this degree
    teaches. `skillsTechnical` is derived from the CCMAS course learning
    outcomes, `skillsTransferable` from the employability and 21st-century
    skill lists.

    `full` is False for list rows — see SKILLS_PREVIEW_MAX.
    """
    return {
        "id": r.get("jamb_programme_id"),
        "jambProgrammeId": r.get("jamb_programme_id"),
        "jambName": r.get("jamb_name"),
        "studentName": _student_programme_name(r.get("jamb_name")),
        "jambFaculty": r.get("jamb_faculty"),
        "degreeType": r.get("degree_type"),
        # These fields come from the canonical programme registry joined by
        # the read view. If that optional enrichment is unavailable, leave
        # them absent rather than guessing an award or duration.
        "qualification": r.get("qualification"),
        "durationYears": r.get("duration_years"),
        "isBlend": bool(r.get("is_blend")),
        # Kept: the id is needed to fetch schools/domains/requirements, and
        # institutionType drives which registry a result belongs to. Neither is
        # CCMAS vocabulary shown to the student.
        "programmeId": r.get("programme_id"),
        "institutionType": r.get("institution_type"),
        **_skills_out(r, full=full),
    }


def _programme_context_items_for_student(svc: Any, programme_id: Any) -> list[dict]:
    """Read only reviewed programme explanations with verified learning links."""
    if not programme_id:
        return []

    try:
        rows = (
            svc.table("career_context_items")
            .select("*")
            .eq("context_level", "programme")
            .eq("context_key", str(programme_id))
            .order("priority")
            .order("item_type")
            .order("name")
            .execute()
            .data
            or []
        )
        return [
            {
                "contextLevel": row.get("context_level"),
                "contextKey": row.get("context_key"),
                "domainId": row.get("domain_key"),
                "itemType": row.get("item_type"),
                "itemKey": row.get("item_key"),
                "name": row.get("name"),
                "plainMeaning": row.get("plain_meaning"),
                "contextualUse": row.get("contextual_use"),
                "expectedOutput": row.get("expected_output"),
                "priority": row.get("priority"),
                "priorityReason": row.get("priority_reason"),
                "prerequisites": row.get("prerequisites") or [],
                "relatedItems": row.get("related_items") or [],
                "sourceIds": row.get("source_ids") or [],
                "sourceReferences": row.get("source_references") or [],
                "sourceLocators": row.get("source_locators") or [],
                "geographicScope": row.get("geographic_scope"),
                "evidenceLimitations": row.get("evidence_limitations") or [],
                "evidenceType": row.get("evidence_type") or "source_supported_synthesis",
                "sourceConfidence": row.get("source_confidence"),
                "dataState": row.get("data_state") or "source_backed",
                "claimReviewState": row.get("claim_review_state"),
                "claimEvidence": row.get("claim_evidence") or {},
                "linkState": row.get("link_state") or "review_required",
                "linkUrl": row.get("link_url"),
                "linkTitle": row.get("link_title"),
                "linkSourceReference": row.get("link_source_reference") or {},
                "linkAccessedAt": row.get("link_accessed_at"),
                "linkConfidence": row.get("link_confidence") or "low",
                "linkEvidence": row.get("link_evidence") or {},
                "linkKind": row.get("link_kind"),
                "linkLevel": row.get("link_level"),
                "linkLanguage": row.get("link_language"),
                "linkAccess": row.get("link_access"),
                "linkDuration": row.get("link_duration"),
                "noLinkReason": row.get("no_link_reason"),
                "guidanceOwner": row.get("guidance_owner"),
                "verifiedAt": row.get("verified_at"),
            }
            for row in rows
            # Ownership/source state alone do not approve a student-facing
            # explanation. Missing claim review or learning-link evidence
            # leaves the row hidden until it has passed the same contract as
            # domain, subgroup and role items.
            if row.get("name")
            and row.get("guidance_owner") == "programme"
            and row.get("data_state") == "source_backed"
            and _student_programme_context_item_visible(row)
        ]
    except Exception as exc:  # noqa: BLE001
        log.debug("programme context lookup unavailable for JAMB detail", error=str(exc))
        return []


def _student_programme_context_item_visible(row: dict) -> bool:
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
    for claim_key in required_claims:
        claim = claims.get(claim_key)
        if not isinstance(claim, dict) or not claim.get("source_references") or not claim.get("source_locators"):
            return False
    return True


def _programme_curriculum_contract_for_student(svc: Any, programme_id: Any) -> dict:
    """Return the explicit course/ability contract for a JAMB identity.

    A JAMB name may point at a canonical CCMAS programme. The legacy
    ``skills_*`` JSONB fields are not a safe substitute because they can mix
    course outcomes with downstream role records. Missing contract tables or
    rows therefore produce ``not_seeded`` rather than a fabricated profile.
    """
    result = {
        "status": "unavailable",
        "outcomes": [],
        "abilities": [],
        "sourceAuthority": None,
    }
    if not programme_id:
        result["status"] = "not_seeded"
        return result
    try:
        outcomes = (
            svc.table("programme_curriculum_outcomes")
            .select(
                "outcome_id, course_code, course_title, course_level, outcome_index, "
                "display_group, "
                "source_text, student_text, source_locator, student_display, data_state"
            )
            .eq("programme_id", str(programme_id))
            .eq("student_display", True)
            .eq("data_state", "source_backed")
            .order("course_level")
            .order("course_code")
            .order("outcome_index")
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        log.debug("clean JAMB curriculum contract unavailable", error=str(exc))
        return result
    try:
        abilities = (
            svc.table("programme_abilities")
            .select("ability_id, display_title, source_text, student_text, source_locator, student_display, data_state")
            .eq("programme_id", str(programme_id))
            .eq("student_display", True)
            .eq("data_state", "source_backed")
            .order("ability_id")
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        log.debug("clean JAMB programme abilities unavailable", error=str(exc))
        abilities = []
    result["outcomes"] = [
        {
            "outcomeId": row.get("outcome_id"),
            "courseCode": row.get("course_code"),
            "courseTitle": row.get("course_title"),
            "courseLevel": row.get("course_level"),
            "displayGroup": row.get("display_group") or "programme_core",
            "outcomeIndex": row.get("outcome_index"),
            "sourceText": row.get("source_text"),
            "studentText": row.get("student_text"),
            "sourceLocator": row.get("source_locator") or {},
            "dataState": row.get("data_state"),
        }
        for row in outcomes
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
        for row in abilities
    ]
    result["status"] = "available" if result["outcomes"] or result["abilities"] else "not_seeded"
    if result["outcomes"]:
        locator = result["outcomes"][0].get("sourceLocator") or {}
        result["sourceAuthority"] = {
            "parsedSource": locator.get("parsedSource"),
            "originalPdf": locator.get("originalPdf"),
        }
    return result


def _programme_resources_for_student(svc: Any, programme_id: Any) -> list[dict]:
    """Read only programme-owned, approved links for a JAMB detail page."""
    if not programme_id:
        return []
    try:
        rows = (
            svc.table("career_learning_resources")
            .select("*")
            .eq("programme_id", str(programme_id))
            .is_("role_id", "null")
            .order("resource_type")
            .order("target_name")
            .execute()
            .data
            or []
        )
        safe: list[dict] = []
        for row in rows:
            provenance = row.get("source_provenance") or {}
            scope = row.get("ownership_scope") or provenance.get("ownership")
            status = row.get("review_status") or provenance.get("review_status")
            if scope not in {None, "programme"} or status in {"review_only", "unverified"}:
                continue
            safe.append({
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
                "price": row.get("price"),
                "currency": row.get("currency"),
                "pricePeriod": row.get("price_period"),
                "priceAsOf": row.get("price_as_of"),
                "priceSource": row.get("price_source"),
                "sourceUrl": row.get("source_url"),
                "description": row.get("description"),
                "sourceConfidence": row.get("source_confidence"),
                "dataState": row.get("data_state"),
                "sourceProvenance": provenance,
            })
        return safe
    except Exception as exc:  # noqa: BLE001
        log.debug("programme resource lookup unavailable for JAMB detail", error=str(exc))
        return []


def _jamb_programme_resources_for_student(svc: Any, jamb_programme_id: Any) -> list[dict]:
    """Read identity-specific JAMB resources only after guidance approval.

    This table is intentionally separate from ``career_learning_resources``:
    the student population is the 420-name JAMB registry, including identities
    without a CCMAS anchor.  ``review_only`` and ``unverified`` evidence stays
    available to staff/audit but is never silently promoted into the student
    payload.
    """
    if not jamb_programme_id:
        return []
    try:
        rows = (
            svc.table("jamb_programme_learning_resources")
            .select("*")
            .eq("jamb_programme_id", str(jamb_programme_id))
            .eq("review_status", "approved_guidance_v1")
            .eq("resource_classification", "available")
            .eq("decision", "resource_available")
            .order("resource_type")
            .order("target_name")
            .execute()
            .data
            or []
        )
        return [
            {
                "id": row.get("id"),
                "jambProgrammeId": row.get("jamb_programme_id"),
                "resourceType": row.get("resource_type"),
                "targetName": row.get("target_name"),
                "provider": row.get("provider"),
                "region": row.get("region"),
                "accessType": row.get("access_type"),
                "url": row.get("url"),
                "sourceUrl": row.get("source_url"),
                "authority": row.get("authority"),
                "resourceRole": row.get("resource_role"),
                "sourceStatus": row.get("source_status"),
                "sourceLocator": row.get("source_locator"),
                "accessedOn": row.get("accessed_on"),
                "resourceClassification": row.get("resource_classification"),
                "decision": row.get("decision"),
                "mappingStatus": row.get("mapping_status"),
                "studentExposure": row.get("student_exposure"),
                "reviewStatus": row.get("review_status"),
                "sourceProvenance": row.get("source_provenance") or {},
            }
            for row in rows
        ]
    except Exception as exc:  # noqa: BLE001
        # The additive migration may not yet be live.  A missing table is an
        # empty evidence layer, not a reason to hide the JAMB programme.
        log.debug("JAMB programme resource lookup unavailable", error=str(exc))
        return []


def _merge_student_resources(*groups: list[dict]) -> list[dict]:
    """Merge evidence layers without duplicate source identities."""
    merged: list[dict] = []
    seen: set[str] = set()
    for group in groups:
        for resource in group:
            key = str(resource.get("id") or "")
            if key and key in seen:
                continue
            if key:
                seen.add(key)
            merged.append(resource)
    return merged


@router.get("/jamb-programmes/{jamb_programme_id}/domains", response_model=ResponseModel)
def get_jamb_programme_domains(jamb_programme_id: str):
    try:
        res = (
            _svc()
            .table("v_jamb_programme_domain_paths")
            .select("*")
            .eq("jamb_programme_id", jamb_programme_id)
            .execute()
        )
        domains = []
        domain_keys = list({
            str(row.get("domain_key"))
            for row in (res.data or [])
            if row.get("domain_key")
        })
        descriptions_by_key = {}
        if domain_keys:
            try:
                description_rows = (
                    _svc()
                    .table("domains")
                    .select("domain_key, description")
                    .in_("domain_key", domain_keys)
                    .execute()
                ).data or []
                descriptions_by_key = {
                    str(row.get("domain_key")): row.get("description")
                    for row in description_rows
                }
            except Exception as description_exc:  # noqa: BLE001
                log.debug("student JAMB domain summaries unavailable", error=str(description_exc))
        for r in (res.data or []):
            # An unclassified link is not evidence of an adjacent relationship.
            # Keep the matcher fail-closed instead of silently turning missing
            # data into a user-facing false positive.
            match_type = str(r.get("match_type") or "").strip().lower()
            if match_type not in {"direct", "functional", "adjacent"}:
                continue
            domains.append(
                {
                    "domainId": r.get("domain_key"),
                    "domainName": r.get("domain_name"),
                    "domainDescription": descriptions_by_key.get(str(r.get("domain_key") or "")),
                    "cluster": r.get("cluster"),
                    "matchType": match_type,
                    "eliteFlag": bool(r.get("elite_domain")),
                }
            )
        return ResponseModel(data=_real({"jambProgrammeId": jamb_programme_id, "domains": domains}))
    except Exception as exc:  # noqa: BLE001
        log.error("student jamb domains failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Domain paths are temporarily unavailable."))


@router.post("/schools/register", response_model=ResponseModel)
async def register_school(
    payload: InstitutionRegisterIn = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    """Add a user-reported institution when the registry has no match.

    The row is intentionally unverified. It gives the next student a stable
    record to select, while admin verification and school affiliation remain
    separate workflows.
    """
    name = _clean_text(payload.name)
    institution_type = _clean_text(payload.institutionType)
    # The current product scope is universities, secondary schools and the
    # two JAMB provider types. Do not let hidden higher-institution options
    # re-enter the registry through this free-text registration endpoint.
    allowed = {"secondary_school", "tutorial_centre", "university", "jamb_cafe"}
    if len(name) < 2 or institution_type not in allowed:
        return ResponseModel(
            success=False,
            message="Enter a valid institution name and type.",
            data=None,
        )
    message = unlisted_message(typed_row(name, institution_type))
    if message:
        raise HTTPException(status_code=409, detail=message)
    # A listed university typed in full is that school, not a new one.
    listed = school_named(name) if institution_type == "university" else None
    name = listed or name
    try:
        svc = _svc()
        existing = (
            svc.table("schools")
            .select("id, name, institution_type, address, city, state, country")
            .ilike("name", name)
            .eq("institution_type", institution_type)
            .limit(1)
            .execute()
        ).data or []
        row = existing[0] if existing else None
        created = False
        address = _clean_text(payload.address)
        if not row:
            row = (
                svc.table("schools")
                .insert({
                    "name": name,
                    "institution_type": institution_type,
                    "address": address or None,
                    "ibass_verified": False,
                })
                .execute()
            ).data[0]
            created = True
        elif address and not listed and not _clean_text(row.get("address")):
            svc.table("schools").update({"address": address}).eq("id", row.get("id")).execute()
            row["address"] = address
            clear_prefix("admission:")
            clear_prefix("student:")
        return ResponseModel(
            data=_real({
                "id": row.get("id"),
                "name": full_name(row) or name,
                "institutionType": row.get("institution_type") or institution_type,
                "address": row.get("address"),
                "created": created,
            }),
            message="Institution added to the registry." if created else "Existing institution found.",
        )
    except Exception as exc:  # noqa: BLE001
        log.error("student institution registration failed", user_id=current_user["id"], error=str(exc))
        return ResponseModel(
            success=False,
            message="We could not add that institution right now. Please try again.",
            data=None,
        )


@router.get("/schools/{school_id}/faculties", response_model=ResponseModel)
async def get_school_faculties(school_id: str):
    """Return faculty names present in the university's JAMB offerings."""
    try:
        cache_key = f"student:school-faculties:v2:{school_id}"
        cached = get_json(cache_key)
        if isinstance(cached, list):
            return ResponseModel(data=_real(cached))
        svc = _svc()
        school_rows = (
            svc.table("school_programmes")
            .select("jamb_programme_id")
            .in_("school_id", _same_university(svc).row_ids(school_id))
            .limit(1000)
            .execute()
        ).data or []
        jamb_ids = list({r.get("jamb_programme_id") for r in school_rows if r.get("jamb_programme_id")})
        if not jamb_ids:
            return ResponseModel(data=_real([]))
        rows = (
            svc.table("jamb_programmes")
            .select("jamb_faculty")
            .in_("id", jamb_ids)
            .limit(1000)
            .execute()
        ).data or []
        names = sorted({str(r.get("jamb_faculty")).strip() for r in rows if r.get("jamb_faculty") and str(r.get("jamb_faculty")).strip()})
        items = [{"name": name, "value": name} for name in names]
        set_json(cache_key, items, REFERENCE_TTL_SECONDS)
        return ResponseModel(data=_real(items))
    except Exception as exc:  # noqa: BLE001
        log.warning("student school faculties lookup failed", school_id=school_id, error=str(exc))
        return ResponseModel(data=_coming_soon("Faculty data is not available for this university."))


@router.get("/schools/{school_id}/programmes", response_model=ResponseModel)
async def get_school_programmes(
    school_id: str,
    q: Optional[str] = Query(None),
    faculty: Optional[str] = Query(None),
):
    """The courses a given university actually offers, by JAMB name.

    The entry point for a student who is ALREADY ENROLLED. They do not need the
    national picker — they know their university and their course, so they name
    the school and pick their course off its list. `v_school_jamb_programmes`
    covers all 778 schools (7,888 offerings).

    A second read attaches the skills profile: the offerings view carries the
    JAMB name but not `skills_technical` / `skills_transferable`, and those are
    the point of the row.
    """
    try:
        query_text = (q or "").strip().lower()
        faculty_text = (faculty or "").strip()
        cache_key = f"student:school-programmes:v3:{school_id}:{faculty_text.lower()}:{query_text}"
        cached = get_json(cache_key)
        if isinstance(cached, list):
            return ResponseModel(data=_real(cached))
        svc = _svc()
        faculty_jamb_ids: list[str] = []
        if faculty_text:
            # The older live offerings view does not expose jamb_faculty. Resolve
            # the faculty against the source programme table, then filter the
            # offerings by programme id. This works before and after the view is
            # rebuilt with the faculty column.
            faculty_rows = (
                svc.table("jamb_programmes")
                .select("id")
                .eq("jamb_faculty", faculty_text)
                .limit(2000)
                .execute()
            ).data or []
            faculty_jamb_ids = [
                str(row.get("id"))
                for row in faculty_rows
                if row.get("id")
            ]
            if not faculty_jamb_ids:
                return ResponseModel(data=_real([]))
        query = (
            svc.table("v_school_jamb_programmes")
            .select("*")
            .in_("school_id", _same_university(svc).row_ids(school_id))
        )
        if q and q.strip():
            query = query.ilike("jamb_name", f"%{q.strip()}%")
        if faculty_jamb_ids:
            query = query.in_("jamb_programme_id", faculty_jamb_ids)
        # This is the complete course list for the selected institution, not a
        # typeahead preview. Do not silently hide valid offerings behind a
        # small arbitrary cap; the q/faculty filters remain available for large
        # catalogues.
        res = query.order("jamb_name").limit(2000).execute()
        rows = _listed_offerings(res.data or [], svc, own_id=school_id)
        if not rows:
            return ResponseModel(
                data=_real([], "No course list recorded for this institution yet.")
            )

        skills_by_id: dict[str, dict] = {}
        jamb_ids = list({r["jamb_programme_id"] for r in rows if r.get("jamb_programme_id")})
        if jamb_ids:
            try:
                sk = (
                    svc.table("jamb_programmes")
                    .select("id, skills_technical, skills_transferable")
                    .in_("id", jamb_ids)
                    .execute()
                )
                skills_by_id = {r["id"]: r for r in (sk.data or [])}
            except Exception as exc:  # noqa: BLE001
                # Degrade to names only rather than failing the whole list.
                log.warning("school programme skills lookup skipped", error=str(exc))

        items = []
        for r in rows:
            sk = skills_by_id.get(r.get("jamb_programme_id")) or {}
            items.append(
                {
                    "schoolId": r.get("school_id"),
                    "schoolName": r.get("school_name"),
                    "institutionType": r.get("institution_type"),
                    "jambProgrammeId": r.get("jamb_programme_id"),
                    # The name THIS school uses. Deliberately not the CCMAS
                    # canonical name, which the view also carries.
                    "jambName": r.get("jamb_name"),
                    "studentName": _student_programme_name(r.get("jamb_name")),
                    "utmeSubjects": r.get("utme_subjects"),
                    "olevelRequirement": r.get("olevel_requirement"),
                    # Preview only — this list runs to 400 rows.
                    **_skills_out(sk, full=False),
                }
            )
        items = _attach_school_details(items)
        set_json(cache_key, items, SEARCH_TTL_SECONDS if query_text else REFERENCE_TTL_SECONDS)
        return ResponseModel(data=_real(items))
    except Exception as exc:  # noqa: BLE001
        log.error("student school programmes failed", error=str(exc))
        return ResponseModel(
            data=_coming_soon("This institution's course list is temporarily unavailable.")
        )


@router.get("/jamb-programmes/{jamb_programme_id}/schools", response_model=ResponseModel)
def get_jamb_programme_schools(jamb_programme_id: str, year: Optional[int] = Query(None)):
    """Return recorded university offerings for one JAMB programme.

    Legacy admission-cycle data is deliberately not part of this student-facing
    route. Incomplete cycle data must not decide which universities appear or
    be presented as programme guidance.
    ``year`` remains accepted for URL compatibility but is intentionally ignored.
    """
    try:
        svc = _svc()
        offerings = (
            svc.table("v_school_jamb_programmes")
            .select("*")
            .eq("jamb_programme_id", jamb_programme_id)
            .eq("institution_type", "university")
            .order("school_name")
            .limit(2000)
            .execute()
        )
        offering_rows = _listed_offerings(offerings.data or [], svc)
        offering_items = [
            {
                "schoolId": r.get("school_id"),
                "schoolName": r.get("school_name"),
                "institutionType": r.get("institution_type"),
                "jambProgrammeId": r.get("jamb_programme_id"),
                "jambName": r.get("jamb_name"),
                "studentName": _student_programme_name(r.get("jamb_name")),
                "programmeId": r.get("programme_id"),
                # The user-facing programme identity is the exact JAMB name
                # from this offering row. CCMAS/canonical fields remain
                # internal mapping substrate and must not replace it.
                "programmeName": r.get("jamb_name"),
            }
            for r in offering_rows
        ]
        offering_items.sort(key=lambda item: str(item.get("schoolName") or "").casefold())
        enriched = _attach_school_details(offering_items)
        return ResponseModel(data=_real(enriched, "Showing universities with this programme and their recorded requirements." if enriched else "No university is recorded for this programme yet."))
    except Exception as exc:  # noqa: BLE001
        log.error("student jamb university offerings failed", error=str(exc))
        return ResponseModel(data=_coming_soon("The university list for this programme is temporarily unavailable."))


def _all_rows(build_query: Any) -> list[dict]:
    """Read every page of a query.

    One request returns at most 1,000 rows. A missing page would hide a
    university's held note or part of its rule, so an error reaches the caller.
    """
    rows: list[dict] = []
    while True:
        page = build_query().order("id").range(len(rows), len(rows) + 999).execute().data or []
        rows.extend(page)
        if len(page) < 1000:
            return rows


def _rows_for_ids(svc: Any, table: str, columns: str, column: str, values: list[Any]) -> list[dict]:
    """Every row for a list of ids, a few ids at a time to keep the address short."""
    ids = sorted({str(value) for value in values if value})
    return [
        row for start in range(0, len(ids), 100)
        for row in _all_rows(lambda start=start: svc.table(table).select(columns).in_(column, ids[start : start + 100]))
    ]


def _note_is_held(note: dict) -> bool:
    """True for a UTME or O-level note that waits for a person to confirm it."""
    return note.get("exam_type") != "direct_entry" and (note.get("parse_status") or "needs_review") == "needs_review"


def _settled_school_options(svc: Any, options: list[dict], same: SchoolRows) -> list[dict]:
    """Keep the rules of offerings where every note was read.

    The notes of every row of a university count (``same``).

    The exam label of a held note is not certain, so one held note stops the
    university's own rules for both exams, as it does in the offering's status.
    """
    notes = _rows_for_ids(
        svc, "school_programme_requirement_exceptions",
        "id, school_id, jamb_programme_id, exam_type, parse_status",
        "school_id", [
            row_id for option in options if option.get("school_id") for row_id in same.row_ids(option["school_id"])
        ],
    )
    parsed = {str(note.get("id")) for note in notes if note.get("parse_status") == "parsed"}
    held = {
        (same.main_id(note.get("school_id")), str(note.get("jamb_programme_id")))
        for note in notes if _note_is_held(note)
    }
    return [
        option for option in options
        if str(option.get("exception_id")) in parsed
        and (same.main_id(option.get("school_id")), str(option.get("jamb_programme_id"))) not in held
    ]


def _evaluate_school_subject_option(
    option: dict,
    item_rows: list[dict],
    selected_norm: set[str],
    grades_by_norm: dict[str, str] | None = None,
) -> dict:
    """Evaluate one parsed university-scoped rule without changing national matching."""
    if not item_rows and option.get("condition_text"):
        # A condition-only local note (for example a waiver, exclusion, grade
        # condition, or sitting rule) is intentionally not treated as passed
        # by an empty matcher.  The exact source remains visible for manual
        # confirmation, but it cannot manufacture university eligibility.
        return {
            "passes": False,
            "matchedSubjects": [],
            "missingSubjects": [str(option.get("condition_text"))],
        }
    pass_codes = {
        str(code).strip().upper()
        for code in (option.get("pass_required_codes") or [])
        if str(code).strip()
    }
    pass_required = []
    required = []
    grouped: dict[str, list[dict]] = {}
    group_min: dict[str, int] = {}
    group_distinct: dict[str, str] = {}
    for row in item_rows:
        catalog = row.get("subject_catalog") or {}
        name = catalog.get("name") or ""
        norm = _normalise_subject(name)
        code = str(catalog.get("code") or "").strip().upper()
        if code in pass_codes and row.get("requirement_role") == "required":
            pass_required.append({"name": name, "norm": norm})
            continue
        if row.get("requirement_role") == "required":
            required.append({"name": name, "norm": norm})
        elif row.get("group_key"):
            key = str(row["group_key"])
            grouped.setdefault(key, []).append({"name": name, "norm": norm})
            group_min[key] = int(row.get("min_from_group") or 1)
            if row.get("distinct_group_key"):
                group_distinct[key] = str(row["distinct_group_key"])

    missing = [row["name"] for row in required if row["norm"] and row["norm"] not in selected_norm]
    missing.extend(row["name"] for row in pass_required if row["norm"] and row["norm"] not in selected_norm)
    distinct_scopes: dict[str, list[tuple[str, list[dict]]]] = {}
    for key, names in grouped.items():
        scope = group_distinct.get(key)
        if scope:
            distinct_scopes.setdefault(scope, []).append((key, names))
            continue
        count = sum(1 for row in names if row["norm"] in selected_norm)
        if count < group_min.get(key, 1):
            missing.append(
                f"{group_min.get(key, 1) - count} from: "
                + ", ".join(row["name"] for row in names if row["name"])
            )
    for scope_groups in distinct_scopes.values():
        specs = [
            (group_min.get(key, 1), {row["norm"] for row in names if row["norm"]})
            for key, names in scope_groups
        ]
        matched_distinct = _max_distinct_group_matches(specs, selected_norm)
        needed = sum(minimum for minimum, _codes in specs)
        if matched_distinct < needed:
            missing.append(
                f"{needed - matched_distinct} distinct subject(s) from: "
                + ", ".join(
                    row["name"] for _key, names in scope_groups for row in names if row["name"]
                )
            )

    minimum_required = int(option.get("min_required") or 0)
    exam_type = str(option.get("exam_type") or "")
    # A pass-only subject is not one of the credits, unless the rule also lists
    # it among the subjects a credit can come from.
    creditable = {row["norm"] for names in grouped.values() for row in names}
    pass_norms = {row["norm"] for row in pass_required if row["norm"]} - creditable
    pass_names = " and ".join(row["name"] for row in pass_required)
    credit_subject_count = len(selected_norm - pass_norms)
    minimum_gap = max(0, minimum_required - credit_subject_count) if exam_type == "olevel" else 0
    if minimum_gap:
        missing.append(f"{minimum_gap} more O-level subject(s)")
    result = {
        "passes": not missing,
        "matchedSubjects": list(dict.fromkeys(
            [row["name"] for row in required if row["norm"] in selected_norm]
            + [row["name"] for names in grouped.values() for row in names if row["norm"] in selected_norm]
        )),
        "missingSubjects": list(dict.fromkeys(missing)),
        "gradeVerificationRequired": bool(pass_required and all(row["norm"] in selected_norm for row in pass_required)),
        "verificationNotes": (
            [f"The university asks for at least a pass in {pass_names}. This matcher checks selected subjects, not grades, so confirm the grade with the university."]
            if pass_required and all(row["norm"] in selected_norm for row in pass_required)
            else []
        ),
    }
    # Grades only ANNOTATE an already-evaluated rule; they never change
    # ``passes`` and so never change the candidate set.
    if grades_by_norm and exam_type == "olevel":
        result["gradeCheck"] = _olevel_grade_check(
            required=required,
            pass_required=pass_required,
            groups=[
                {"names": names, "minimum": group_min.get(key, 1), "distinct": group_distinct.get(key)}
                for key, names in grouped.items()
            ],
            credit_minimum=minimum_required,
            selected_norm=selected_norm,
            grades_by_norm=grades_by_norm,
            has_source_condition=bool(option.get("condition_text")),
        )
    return result


def _local_rule_status(
    options: list[dict],
    items_by_option: dict[str, list[dict]],
    selected_by_exam: dict[str, set[str] | None],
) -> str:
    """Combine the rules of one university offering into one honest answer.

    Every exam layer has to agree before the offering reads as met, and a
    condition without subjects can only be confirmed by the university.
    """
    outcomes: dict[str, list[tuple[bool, bool]]] = {}
    needs_confirmation = False
    for option in options:
        exam_type = str(option.get("exam_type") or "")
        selected = selected_by_exam.get(exam_type)
        if not selected:
            continue
        item_rows = items_by_option.get(str(option.get("id")), [])
        if not item_rows:
            needs_confirmation = True
            continue
        result = _evaluate_school_subject_option(option, item_rows, selected)
        if result.get("gradeVerificationRequired"):
            # The subject is selected; only the university can check the pass.
            needs_confirmation = True
        outcomes.setdefault(exam_type, []).append(
            (option.get("rule_scope") == "full", bool(result["passes"]))
        )
    condition_gap = False
    full_rule_met = False
    for layer in outcomes.values():
        full = [passes for is_full, passes in layer if is_full]
        if full and not any(full):
            return "local_rule_gap"
        full_rule_met = full_rule_met or bool(full)
        if full and not all(full):
            # Two recorded rules for one exam disagree about this selection.
            needs_confirmation = True
        if any(not passes for is_full, passes in layer if not is_full):
            if full:
                needs_confirmation = True
            else:
                condition_gap = True
    if condition_gap:
        return "local_condition_gap"
    if needs_confirmation:
        return "needs_confirmation"
    if not outcomes:
        return "structured"
    return "eligible_local_rule" if full_rule_met else "local_condition_met"


def _match_verified_school_subject_options(
    selected_norm: set[str],
    exam_type: str,
    school_id: str | None = None,
    limit: int = 2000,
    grades_by_norm: dict[str, str] | None = None,
) -> list[dict]:
    """Match only parsed, full university-scoped rules.

    These rules supplement the national JAMB rule for discovery and are used
    directly when a university is already selected. Partial, conditional, or
    still-reviewed exception rows never create an eligibility match, and neither
    does any rule of an offering that also has a held note.
    """
    if exam_type not in {"utme", "olevel"}:
        return []
    svc = _svc()
    try:
        same = _same_university(svc)
        school_rows = same.row_ids(school_id) if school_id else []

        def full_rules() -> Any:
            query = (
                svc.table("school_programme_subject_options")
                .select(
                    "id, exception_id, school_id, jamb_programme_id, exam_type, rule_scope, "
                    "option_label, min_required, source_text, condition_text, pass_required_codes"
                )
                .eq("exam_type", exam_type)
                .eq("rule_scope", "full")
            )
            return query.in_("school_id", school_rows) if school_id else query

        options = _all_rows(full_rules)
        # Keep the predicate in Python as well as in the database query. This
        # protects tests and older adapters whose fluent query mock does not
        # apply every filter.
        options = [
            row for row in options
            if row.get("exam_type") == exam_type
            and row.get("rule_scope") == "full"
            and (not school_id or str(row.get("school_id")) in school_rows)
        ]
        if options and not school_id:
            # A row that is not a school makes no match of its own.
            schools = _rows_for_ids(
                svc, "schools", "id, name, institution_type", "id", [row.get("school_id") for row in options],
            )
            not_schools = {str(row.get("id")) for row in schools if is_hidden(row)}
            options = [row for row in options if str(row.get("school_id")) not in not_schools]
        if not options:
            return []

        options = _settled_school_options(svc, options, same)
        item_rows = _rows_for_ids(
            svc, "school_programme_subject_option_items",
            "option_id, requirement_role, group_key, min_from_group, distinct_group_key, "
            "subject_catalog(name, code)",
            "option_id", [row.get("id") for row in options],
        )
        items_by_option: dict[str, list[dict]] = {}
        for row in item_rows:
            items_by_option.setdefault(str(row.get("option_id")), []).append(row)

        best_by_pair: dict[tuple[str, str], dict] = {}
        for option in options:
            option_items = items_by_option.get(str(option.get("id")), [])
            if not option_items:
                continue
            result = _evaluate_school_subject_option(
                option,
                option_items,
                selected_norm,
                *([grades_by_norm] if grades_by_norm else []),
            )
            if not result.get("passes"):
                continue
            school_key = same.main_id(option["school_id"]) if option.get("school_id") else ""
            programme_key = str(option.get("jamb_programme_id") or "")
            if not school_key or not programme_key:
                continue
            row = {
                "jambProgrammeId": programme_key,
                "examType": exam_type,
                "matchedSubjectCount": len(result.get("matchedSubjects") or []),
                "matchedSubjects": result.get("matchedSubjects") or [],
                "missingSubjects": [],
                "minimumRequired": int(option.get("min_required") or 0),
                "requirementText": _without_direct_entry(option.get("source_text")),
                "matchBasis": "university_specific",
                "universityMatchSchoolId": school_key,
                "universityRequirementScope": option.get("rule_scope"),
                "universityRequirementOptionId": option.get("id"),
                "gradeVerificationRequired": result.get("gradeVerificationRequired", False),
                "verificationNotes": result.get("verificationNotes", []),
                **({"gradeCheck": result["gradeCheck"]} if result.get("gradeCheck") else {}),
            }
            key = (school_key, programme_key)
            existing = best_by_pair.get(key)
            if not existing or row["matchedSubjectCount"] > existing["matchedSubjectCount"]:
                best_by_pair[key] = row
        return list(best_by_pair.values())[:limit]
    except Exception as exc:  # noqa: BLE001
        # A database without the additive university-rule tables must not turn
        # the national matcher off. It simply has no university-specific pass.
        log.debug("verified university subject matching unavailable", error=str(exc))
        return []


def _verified_school_programme_rule_keys(school_id: str | None) -> dict[str, set[str]]:
    """Return programme IDs whose selected-school rules are fully verified.

    A national match may be used as a discovery fallback, but it must not be
    presented as eligible for a selected university when that university has a
    parsed full rule that the selected subjects do not satisfy. An offering with
    a held note keeps the national match, and its row asks to confirm.
    """
    if not school_id:
        return {}
    try:
        same = _same_university(_svc())
        school_rows = same.row_ids(school_id)
        options = (
            _svc()
            .table("school_programme_subject_options")
            .select("exception_id, school_id, jamb_programme_id, exam_type, rule_scope")
            .in_("school_id", school_rows)
            .eq("rule_scope", "full")
            .limit(5000)
            .execute()
        ).data or []
        options = [
            row for row in options
            if str(row.get("school_id")) in school_rows
            and row.get("rule_scope") == "full"
            and row.get("exam_type") in {"utme", "olevel"}
            and row.get("jamb_programme_id")
            and row.get("exception_id")
        ]
        result: dict[str, set[str]] = {"utme": set(), "olevel": set()}
        for row in _settled_school_options(_svc(), options, same):
            result[str(row["exam_type"])].add(str(row["jamb_programme_id"]))
        return result
    except Exception as exc:  # noqa: BLE001
        log.debug("verified selected-university rule coverage unavailable", error=str(exc))
        return {}


def _school_offered_programme_ids(school_id: str | None) -> set[str] | None:
    if not school_id:
        return None
    try:
        rows = (
            _svc().table("v_school_jamb_programmes")
            .select("jamb_programme_id")
            .in_("school_id", _same_university(_svc()).row_ids(school_id))
            .eq("institution_type", "university")
            .limit(5000)
            .execute()
        ).data or []
        return {str(row.get("jamb_programme_id")) for row in rows if row.get("jamb_programme_id")}
    except Exception as exc:  # noqa: BLE001
        log.debug("selected university offering filter unavailable", error=str(exc))
        # A missing/old offering view must not turn every selected-university
        # request into an empty result. The local-rule pass still protects any
        # verified exception data that is available.
        return None


def _attach_school_details(
    items: list[dict],
    utme_selected: set[str] | None = None,
    olevel_selected: set[str] | None = None,
) -> list[dict]:
    """Attach address and school-scoped requirement notes to offerings.

    National JAMB requirements identify the programme first. The
    ``school_programmes`` row is then used for the selected university's own
    note or exception; it does not rewrite the national rule or downstream
    CCMAS/domain/role mapping. A university with a second spelling gets the
    notes and rules of all its rows, each as recorded; items carry its main id.
    """
    items = _filter_user_facing_school_rows(items, _svc())
    school_ids = list(dict.fromkeys(str(i.get("schoolId")) for i in items if i.get("schoolId")))
    if not school_ids:
        return items
    svc = _svc()
    same = _same_university(svc)
    row_ids = [row_id for school_id in school_ids for row_id in same.row_ids(school_id)]

    def pair(row: dict) -> tuple[str, str]:
        return same.main_id(row.get("school_id")), str(row.get("jamb_programme_id"))

    def main_first(rows: list[dict]) -> list[dict]:
        return sorted(rows, key=lambda row: str(row.get("school_id")) != same.main_id(row.get("school_id")))

    locations: dict[str, dict] = {}
    try:
        rows = (
            svc.table("schools")
            .select("*")
            .in_("id", [same.main_id(school_id) for school_id in school_ids])
            .execute()
        ).data or []
        locations = {str(r.get("id")): r for r in rows}
    except Exception as exc:  # noqa: BLE001
        log.debug("school location enrichment unavailable", error=str(exc))

    overrides: dict[tuple[str, str], dict] = {}
    try:
        rows = _rows_for_ids(
            svc, "school_programmes",
            "id, school_id, jamb_programme_id, utme_subjects, olevel_requirement, remarks",
            "school_id", row_ids,
        )
        by_pair: dict[tuple[str, str], list[dict]] = {}
        for r in main_first(rows):
            if r.get("school_id") and r.get("jamb_programme_id"):
                by_pair.setdefault(pair(r), []).append(r)
        overrides = {
            key: members[0] if len(members) == 1 else {
                "utme_subjects": _both_as_recorded([r.get("utme_subjects") for r in members]),
                "olevel_requirement": _both_as_recorded([r.get("olevel_requirement") for r in members]),
                # A remark is already several notes with this mark between them.
                "remarks": " | ".join(dict.fromkeys(r["remarks"] for r in members if r.get("remarks"))) or None,
            }
            for key, members in by_pair.items()
        }
    except Exception as exc:  # noqa: BLE001
        log.debug("school-specific requirement enrichment unavailable", error=str(exc))

    local_options_by_pair: dict[tuple[str, str], list[dict]] = {}
    local_items_by_option: dict[str, list[dict]] = {}
    try:
        local_options = _rows_for_ids(
            svc, "school_programme_subject_options",
            "id, exception_id, school_programme_id, school_id, jamb_programme_id, "
            "exam_type, rule_scope, option_label, min_required, source_text, condition_text, "
            "pass_required_codes",
            "school_id", row_ids,
        )
        for option in main_first(local_options):
            local_options_by_pair.setdefault(pair(option), []).append(option)
        option_ids = [row.get("id") for row in local_options if row.get("id")]
        if option_ids:
            local_items = _rows_for_ids(
                svc, "school_programme_subject_option_items",
                "option_id, requirement_role, group_key, min_from_group, distinct_group_key, "
                "subject_catalog(name, code)",
                "option_id", option_ids,
            )
            for row in local_items:
                local_items_by_option.setdefault(str(row.get("option_id")), []).append(row)
    except Exception as exc:  # noqa: BLE001
        # The raw exception table remains useful on a database that has not yet
        # received the structured local-rule migration.
        log.debug("structured university subject rules unavailable", error=str(exc))

    exceptions_by_pair: dict[tuple[str, str], list[dict]] = {}
    notes_were_read = True
    try:
        exception_rows = _rows_for_ids(
            svc, "school_programme_requirement_exceptions",
            "school_id, jamb_programme_id, exam_type, requirement_text, "
            "source_file, source_label, parse_status",
            "school_id", row_ids,
        )
        for row in main_first(exception_rows):
            exceptions_by_pair.setdefault(pair(row), []).append(
                {
                    "examType": row.get("exam_type"),
                    "text": row.get("requirement_text"),
                    **_exception_source_out(row),
                    "parseStatus": row.get("parse_status") or "needs_review",
                }
            )
    except Exception as exc:  # noqa: BLE001
        # Older databases may not have the evidence table yet. Keep the
        # offering usable, but do not pretend that exception evidence was read.
        log.debug("school-specific requirement evidence unavailable", error=str(exc))
        notes_were_read = False

    for item in items:
        sid = same.main_id(item["schoolId"]) if item.get("schoolId") else ""
        if sid:
            item["schoolId"] = sid
        location = locations.get(sid) or {}
        for key in ("address", "city", "state", "country"):
            if location.get(key) is not None:
                item[key] = location.get(key)
        # Newer school registries may carry an official long name and a short
        # display abbreviation. Keep the older `name` value as the fallback;
        # never invent a full institution name from an acronym.
        item["officialName"] = (
            location.get("official_name")
            or location.get("full_name")
            or location.get("officialName")
            or item.get("officialName")
        )
        item["shortName"] = (
            location.get("short_name")
            or location.get("abbreviation")
            or location.get("shortName")
            or item.get("shortName")
        )
        jid = str(item.get("jambProgrammeId")) if item.get("jambProgrammeId") else ""
        override = overrides.get((sid, jid)) or {}
        item["universityUtmeSubjects"] = override.get("utme_subjects")
        item["universityOlevelRequirement"] = override.get("olevel_requirement")
        item["universityNote"] = _university_note_out(
            override.get("remarks"), exceptions_by_pair.get((sid, jid), []),
        )
        # Direct Entry evidence remains stored for a future polytechnic route,
        # but is not exposed through current university/student responses.
        exception_rows = [
            row for row in exceptions_by_pair.get((sid, jid), [])
            if row.get("examType") != "direct_entry"
        ]
        local_options = [
            option for option in local_options_by_pair.get((sid, jid), [])
            if option.get("exam_type") != "direct_entry"
        ]
        # The status below still counts every note; only the wording is left out.
        item["universityRequirementExceptions"] = [
            {**row, "text": text} for row in exception_rows
            if (text := _without_direct_entry(row.get("text")))
        ]
        local_status = "none"
        if any(row.get("parseStatus") == "needs_review" for row in exception_rows):
            local_status = "needs_confirmation"
        elif local_options and not notes_were_read:
            # A held note may exist, so the stored rule cannot answer alone.
            local_status = "needs_confirmation"
        elif local_options:
            local_status = _local_rule_status(
                local_options,
                local_items_by_option,
                {"utme": utme_selected, "olevel": olevel_selected},
            )
        elif exception_rows:
            local_status = "structured" if any(
                row.get("parseStatus") == "parsed" for row in exception_rows
            ) else "none"
        item["universityExceptionStatus"] = local_status
        item["universityEligibilityStatus"] = local_status
        item["universityStructuredSubjectRules"] = [
            {
                "examType": option.get("exam_type"),
                "scope": option.get("rule_scope"),
                "text": _without_direct_entry(option.get("source_text")),
                "minimumRequired": option.get("min_required"),
                "conditionText": _without_direct_entry(option.get("condition_text")),
                "subjectPool": list(dict.fromkeys(
                    str((row.get("subject_catalog") or {}).get("name"))
                    for row in local_items_by_option.get(str(option.get("id")), [])
                    if (row.get("subject_catalog") or {}).get("name")
                )),
                "subjectItems": [
                    {
                        "name": (row.get("subject_catalog") or {}).get("name"),
                        "code": (row.get("subject_catalog") or {}).get("code"),
                        "requirementRole": row.get("requirement_role"),
                        "groupKey": row.get("group_key"),
                        "minimumFromGroup": row.get("min_from_group"),
                    }
                    for row in local_items_by_option.get(str(option.get("id")), [])
                    if (row.get("subject_catalog") or {}).get("name")
                ],
            }
            for option in local_options
        ]
        requirement_status, requirement_notice = _offering_requirement_status(
            utme=item.get("universityUtmeSubjects"),
            olevel=item.get("universityOlevelRequirement"),
            exceptions=exception_rows,
            local_options=local_options if notes_were_read else [],
        )
        item["universityRequirementStatus"] = requirement_status
        item["universityRequirementNotice"] = requirement_notice
        item["hasUniversityException"] = bool(
            override.get("remarks")
            or override.get("utme_subjects")
            or override.get("olevel_requirement")
            or exception_rows
        )
    return items


def _matches_its_row_supports(
    matches: list[dict], utme_selected: set[str], olevel_selected: set[str]
) -> list[dict]:
    """Drop a university match that the same offering's own row contradicts.

    A match is found one exam at a time. The row looks at every rule and note of
    the offering, so it can still say "not met" or "confirm".
    """
    if not matches:
        return matches
    pairs = {(row["universityMatchSchoolId"], row["jambProgrammeId"]) for row in matches}
    status = {
        (row["schoolId"], row["jambProgrammeId"]): row["universityEligibilityStatus"]
        for row in _attach_school_details(
            [{"schoolId": school, "jambProgrammeId": programme} for school, programme in sorted(pairs)],
            utme_selected, olevel_selected,
        )
    }
    return [
        row for row in matches
        if (found := status.get((row["universityMatchSchoolId"], row["jambProgrammeId"])))
        not in _UNCONFIRMED_LOCAL_STATUSES
        # A pass to confirm is said on the match itself.
        or (found == "needs_confirmation" and row.get("gradeVerificationRequired"))
    ]


@router.get("/programmes/by-subjects", response_model=ResponseModel)
async def programmes_by_subjects(
    subjects: str = Query(""),
    olevel_subjects: str = Query(""),
    exam_type: str = Query("combined"),
    stream: Optional[str] = Query(None),
    school_id: Optional[str] = Query(None),
    # The selector must return every matching programme. The UI can paginate or
    # progressively render the result list, but the API must not silently hide
    # valid matches behind the old 40/80-item cap.
    limit: int = Query(2000),
):
    # GET never carries grades (they must not appear in URLs or access logs).
    return await _programmes_by_subjects_core(
        subjects, olevel_subjects, exam_type, stream, school_id, limit, None
    )


class SubjectMatchIn(BaseModel):
    """POST body for the subject matcher. Same fields as the GET query plus
    optional self-reported O-level grades (never sent in a URL)."""

    subjects: list[str] | str = ""
    olevel_subjects: list[str] | str = ""
    exam_type: str = "combined"
    stream: Optional[str] = None
    school_id: Optional[str] = None
    limit: int = Field(2000, ge=1, le=2000)
    # { "<subject code or name>": "A1".."F9" }; invalid entries are ignored and
    # reported in meta.gradeInput.ignored, never raised.
    olevel_grades: Optional[dict[str, Any]] = None


def _csv(value: list[str] | str) -> str:
    if isinstance(value, str):
        return value
    return ",".join(str(item) for item in value if str(item).strip())


def _resolve_grades(raw: dict[str, Any]) -> tuple[dict[str, str], list[str]]:
    """Map {subject code|name: grade} to ({normalised name: grade}, ignored keys)."""
    names_by_code: dict[str, str] = {}
    try:
        rows = (
            _svc().table("subject_catalog").select("name, code")
            .limit(MAX_SUBJECT_MATCH_CATALOG_ROWS).execute()
        ).data or []
        names_by_code = {
            str(row.get("code") or "").upper(): _normalise_subject(row.get("name") or "")
            for row in rows if row.get("code") and row.get("name")
        }
    except Exception as exc:  # noqa: BLE001
        log.debug("grade subject catalogue unavailable", error=str(exc))
    resolved: dict[str, str] = {}
    ignored: list[str] = []
    for index, (key, value) in enumerate(raw.items()):
        grade = normalize_grade(value)
        key_text = str(key).strip()
        norm = names_by_code.get(key_text.upper()) or _normalise_subject(_canonical_subject_name(key_text))
        if index >= MAX_GRADE_ENTRIES or grade is None or not norm:
            ignored.append(key_text[:40])
            continue
        resolved[norm] = grade
    return resolved, ignored


@router.post("/programmes/by-subjects", response_model=ResponseModel)
async def programmes_by_subjects_with_grades(body: SubjectMatchIn):
    """POST variant: identical selection matching, plus optional ``gradeCheck``.

    Grades only annotate the rows the selection logic already returned; the set
    of matched programmes is identical with and without ``olevel_grades``.
    """
    grades_by_norm: dict[str, str] | None = None
    ignored: list[str] = []
    if body.olevel_grades:
        grades_by_norm, ignored = _resolve_grades(body.olevel_grades)
    response = await _programmes_by_subjects_core(
        _csv(body.subjects), _csv(body.olevel_subjects), body.exam_type,
        body.stream, body.school_id, body.limit, grades_by_norm or None,
    )
    if body.olevel_grades:
        payload = response.data
        if isinstance(payload, dict):
            meta = dict(payload.get("meta") or {})
            meta["gradeInput"] = {"applied": len(grades_by_norm or {}), "ignored": ignored}
            payload["meta"] = meta
    return response


async def _programmes_by_subjects_core(
    subjects: str,
    olevel_subjects: str,
    exam_type: str,
    stream: Optional[str],
    school_id: Optional[str],
    limit: int,
    grades_by_norm: dict[str, str] | None,
):
    global _SUBJECT_MATCH_AUTHORITY_STATE
    _SUBJECT_MATCH_AUTHORITY_STATE = "unknown"
    # FastAPI supplies a plain int during request handling, while direct
    # callers/tests see the Query object used as the default.
    match_limit = limit if isinstance(limit, int) else 2000
    exam = (exam_type or "combined").strip().lower()
    if exam not in {"utme", "olevel", "combined"}:
        return ResponseModel(
            data=_real([], "Choose UTME subjects, O-level subjects, or both before matching programmes.")
        )
    utme_selected = [_canonical_subject_name(s) for s in subjects.split(",") if s.strip()]
    olevel_selected = [_canonical_subject_name(s) for s in olevel_subjects.split(",") if s.strip()]
    if exam == "olevel" and not olevel_selected:
        olevel_selected = utme_selected
        utme_selected = []
    utme_norm = {_normalise_subject(s) for s in utme_selected}
    olevel_norm = {_normalise_subject(s) for s in olevel_selected}
    selected_norm = utme_norm | olevel_norm
    if not selected_norm:
        return ResponseModel(data=_real([]))
    if exam == "olevel" and len(olevel_norm) < 5:
        return ResponseModel(
            data=_real(
                [],
                "Choose at least five O-level subjects before checking programme fit.",
            )
        )
    if exam == "olevel" and len(olevel_norm) > MAX_EARLY_OLEVEL_SUBJECTS:
        return ResponseModel(
            data=_real(
                [],
                f"Choose no more than {MAX_EARLY_OLEVEL_SUBJECTS} O-level subjects for this check. Remove the extras before continuing.",
            )
        )
    if exam == "combined" and len(utme_norm) < 4:
        return ResponseModel(
            data=_real(
                [],
                "Choose Use of English and three other UTME subjects before matching programmes.",
            )
        )
    if exam in {"utme", "combined"} and "english language" not in utme_norm:
        return ResponseModel(
            data=_real(
                [],
                "UTME must include Use of English plus three other subjects before matching programmes.",
            )
        )
    if exam == "combined" and len(utme_norm) > MAX_UTME_SUBJECTS:
        return ResponseModel(
            data=_real([], "UTME uses exactly 4 subjects. Remove the extra subject before continuing.")
        )
    if exam == "utme" and utme_norm and len(utme_norm) < 4:
        return ResponseModel(
            data=_real(
                [],
                "Choose Use of English and three other UTME subjects before matching programmes.",
            )
        )
    if exam == "utme" and len(utme_norm) > MAX_UTME_SUBJECTS:
        return ResponseModel(
            data=_real([], "UTME uses exactly 4 subjects. Remove the extra subject before continuing.")
        )
    if exam == "combined" and len(olevel_norm) < 5:
        return ResponseModel(
            data=_real(
                [],
                "Choose at least five O-level subjects so we can check the programme requirement, not only the UTME gate.",
            )
        )
    if exam == "combined" and len(olevel_norm) > MAX_EARLY_OLEVEL_SUBJECTS:
        return ResponseModel(
            data=_real(
                [],
                f"Choose no more than {MAX_EARLY_OLEVEL_SUBJECTS} O-level subjects for this check. Remove the extras before continuing.",
            )
        )

    # Only forwarded when grades were sent, so the no-grade call path (and any
    # caller/test double with the old signature) is exactly the pre-grades one.
    grade_kwargs = {"grades_by_norm": grades_by_norm} if grades_by_norm else {}
    try:
        selected_school_id = (school_id.strip() if isinstance(school_id, str) else "") or None
        if selected_school_id:
            selected_school_id = _same_university(_svc()).main_id(selected_school_id)
        offered_programme_ids = _school_offered_programme_ids(selected_school_id)
        verified_school_rules = _verified_school_programme_rule_keys(selected_school_id)

        def restrict_to_selected_school(rows: list[dict]) -> list[dict]:
            if offered_programme_ids is None:
                return rows
            return [
                row for row in rows
                if str(row.get("jambProgrammeId") or "") in offered_programme_ids
            ]

        def restrict_to_verified_school_rules(rows: list[dict], exam_type: str) -> list[dict]:
            verified_programmes = verified_school_rules.get(exam_type) or set()
            if not selected_school_id or not verified_programmes:
                return rows
            # A parsed full university rule is authoritative for a selected
            # university. The matching local row is merged below; this removes
            # only the national row that would bypass that rule.
            return [
                row for row in rows
                if str(row.get("jambProgrammeId") or "") not in verified_programmes
            ]

        national_utme_matches: list[dict] = []
        national_olevel_matches: list[dict] = []
        if exam == "olevel":
            national_olevel_matches = _match_structured_subject_options(
                olevel_norm,
                limit=min(match_limit, 2000),
                exam_type="olevel",
                require_full=True,
                **grade_kwargs,
            )
            structured = restrict_to_verified_school_rules(
                restrict_to_selected_school(national_olevel_matches), "olevel"
            )
        elif utme_norm and olevel_norm:
            national_utme_matches = _match_structured_subject_options(
                utme_norm,
                limit=min(match_limit, 2000),
                exam_type="utme",
                require_full=True,
            )
            national_olevel_matches = _match_structured_subject_options(
                olevel_norm,
                limit=min(match_limit, 400),
                exam_type="olevel",
                require_full=False,
                **grade_kwargs,
            )
            national_utme_matches = restrict_to_selected_school(national_utme_matches)
            national_olevel_matches = restrict_to_selected_school(national_olevel_matches)
            national_utme_matches = restrict_to_verified_school_rules(national_utme_matches, "utme")
            national_olevel_matches = restrict_to_verified_school_rules(national_olevel_matches, "olevel")
            olevel_by_id = {m.get("jambProgrammeId"): m for m in national_olevel_matches}
            structured = []
            for match in national_utme_matches:
                jid = match.get("jambProgrammeId")
                olevel = olevel_by_id.get(jid)
                if olevel:
                    status = "eligible" if not olevel.get("missingSubjects") else "utme_match_olevel_gap"
                    if status == "eligible" and olevel.get("gradeVerificationRequired"):
                        status = "olevel_grade_check_required"
                    status = _grade_adjusted_status(status, olevel.get("gradeCheck"))
                    structured.append({
                        **match,
                        "olevelMatchedSubjectCount": olevel.get("matchedSubjectCount", 0),
                        "olevelMatchedSubjects": olevel.get("matchedSubjects", []),
                        "olevelMissingSubjects": olevel.get("missingSubjects", []),
                        "olevelRequirementText": olevel.get("requirementText"),
                        "gradeVerificationRequired": olevel.get("gradeVerificationRequired", False),
                        "verificationNotes": olevel.get("verificationNotes", []),
                        "eligibilityStatus": status,
                        "matchBasis": "combined",
                        **({"gradeCheck": olevel["gradeCheck"]} if olevel.get("gradeCheck") else {}),
                    })
                else:
                    structured.append({
                        **match,
                        "olevelMatchedSubjectCount": 0,
                        "olevelMatchedSubjects": [],
                        "olevelMissingSubjects": [],
                        "eligibilityStatus": "utme_match_olevel_unparsed",
                        "matchBasis": "combined",
                    })
            structured = structured[: min(match_limit, 2000)]
        else:
            national_utme_matches = _match_structured_subject_options(
                utme_norm,
                limit=min(match_limit, 2000),
                exam_type="utme",
                require_full=True,
            )
            structured = restrict_to_verified_school_rules(
                restrict_to_selected_school(national_utme_matches), "utme"
            )

        local_utme_matches = (
            _match_verified_school_subject_options(utme_norm, "utme", selected_school_id, match_limit)
            if exam in {"utme", "combined"} and utme_norm
            else []
        )
        local_olevel_matches = (
            _match_verified_school_subject_options(
                olevel_norm, "olevel", selected_school_id, match_limit, **grade_kwargs
            )
            if exam in {"olevel", "combined"} and olevel_norm
            else []
        )

        if not selected_school_id:
            supported = _matches_its_row_supports(
                [*local_utme_matches, *local_olevel_matches], utme_norm, olevel_norm
            )
            local_utme_matches = [row for row in local_utme_matches if row in supported]
            local_olevel_matches = [row for row in local_olevel_matches if row in supported]

        # Merge verified university alternatives without collapsing the
        # national result. A local rule may supply either layer; for combined
        # matching, the two layers must still belong to the same university.
        local_by_programme: dict[str, list[dict]] = {}
        for row in [*local_utme_matches, *local_olevel_matches]:
            local_by_programme.setdefault(str(row.get("jambProgrammeId")), []).append(row)

        def decorate(row: dict, local_rows: list[dict]) -> dict:
            if not local_rows:
                row.setdefault("matchBasis", "national")
                return row
            school_ids = list(dict.fromkeys(
                str(local.get("universityMatchSchoolId"))
                for local in local_rows
                if local.get("universityMatchSchoolId")
            ))
            row["matchBasis"] = "national_and_university_specific" if row.get("matchBasis") not in {None, "university_specific"} else "university_specific"
            row["universitySpecificMatch"] = True
            row["universitySpecificMatchSchoolIds"] = school_ids
            row["universitySpecificMatchCount"] = len(school_ids)
            row["universitySpecificMatches"] = [
                {
                    "schoolId": local.get("universityMatchSchoolId"),
                    "examType": local.get("examType") or (
                        "utme" if local in local_utme_matches else "olevel"
                    ),
                    "matchedSubjects": local.get("matchedSubjects", []),
                    "requirementText": local.get("requirementText"),
                    **({"gradeCheck": local["gradeCheck"]} if local.get("gradeCheck") else {}),
                }
                for local in local_rows
            ]
            return row

        if exam == "combined":
            national_utme_by_id = {str(row.get("jambProgrammeId")): row for row in national_utme_matches}
            national_olevel_by_id = {
                str(row.get("jambProgrammeId")): row
                for row in national_olevel_matches
                if not row.get("missingSubjects")
            }
            combined_by_id = {str(row.get("jambProgrammeId")): row for row in structured}
            local_utme_by_pair = {
                (str(row.get("universityMatchSchoolId")), str(row.get("jambProgrammeId"))): row
                for row in local_utme_matches
            }
            local_olevel_by_pair = {
                (str(row.get("universityMatchSchoolId")), str(row.get("jambProgrammeId"))): row
                for row in local_olevel_matches
            }
            local_pairs = set(local_utme_by_pair) | set(local_olevel_by_pair)
            for school_key, programme_key in local_pairs:
                local_utme = local_utme_by_pair.get((school_key, programme_key))
                local_olevel = local_olevel_by_pair.get((school_key, programme_key))
                utme_ok = programme_key in national_utme_by_id or local_utme is not None
                olevel_ok = programme_key in national_olevel_by_id or local_olevel is not None
                if not (utme_ok and olevel_ok):
                    continue
                row = combined_by_id.get(programme_key) or national_utme_by_id.get(programme_key) or local_utme or local_olevel
                if row is None:
                    continue
                combined_row = decorate(row, [local for local in (local_utme, local_olevel) if local])
                olevel_source = local_olevel or national_olevel_by_id.get(programme_key)
                if olevel_source:
                    combined_row["olevelMatchedSubjectCount"] = olevel_source.get("matchedSubjectCount", 0)
                    combined_row["olevelMatchedSubjects"] = olevel_source.get("matchedSubjects", [])
                    combined_row["olevelRequirementText"] = olevel_source.get("requirementText")
                combined_row["eligibilityStatus"] = (
                    "olevel_grade_check_required"
                    if olevel_source and olevel_source.get("gradeVerificationRequired")
                    else "eligible"
                )
                if olevel_source:
                    combined_row["gradeVerificationRequired"] = olevel_source.get("gradeVerificationRequired", False)
                    combined_row["verificationNotes"] = olevel_source.get("verificationNotes", [])
                    if olevel_source.get("gradeCheck"):
                        combined_row["gradeCheck"] = olevel_source["gradeCheck"]
                        combined_row["eligibilityStatus"] = _grade_adjusted_status(
                            combined_row["eligibilityStatus"], olevel_source["gradeCheck"]
                        )
                combined_row["olevelMissingSubjects"] = []
                combined_by_id[programme_key] = combined_row
            structured = list(combined_by_id.values())[: min(match_limit, 2000)]
        else:
            by_id = {str(row.get("jambProgrammeId")): row for row in structured}
            for programme_key, local_rows in local_by_programme.items():
                row = by_id.get(programme_key)
                if row is None:
                    row = dict(local_rows[0])
                    by_id[programme_key] = row
                decorate(row, local_rows)
            structured = list(by_id.values())[: min(match_limit, 2000)]
        if _SUBJECT_MATCH_AUTHORITY_STATE == "unavailable" and not structured:
            return ResponseModel(
                data=_coming_soon(
                    "Subject matching is not available for this path yet because the structured subject rules are incomplete. You can still browse programmes by name, compare universities and read each university's requirements; try subject matching again after the subject data is updated."
                )
            )
        if structured:
            return ResponseModel(
                data=_real(_attach_school_context(
                    structured,
                    utme_norm,
                    olevel_norm,
                    selected_school_id,
                ))
            )

        # A subject-match result is an eligibility-shaped surface.  Do not turn
        # a shared word in an unparsed brochure sentence into a programme match:
        # "English Language" alone must not make every five-credit programme a
        # result.  Unparsed source text remains available on programme detail,
        # where it is labelled as source text and review status.
        notice = (
            "No exact structured subject match was found. Some brochure requirements "
            "are not structured well enough to produce a match here. You can browse programmes by name or compare universities instead."
        )
        return ResponseModel(data=_real([], notice))
    except Exception as exc:  # noqa: BLE001
        log.error("student subject programme match failed", error=str(exc))
        return ResponseModel(
            data=_coming_soon(
                "Subject matching is temporarily unavailable. You can still browse programmes by name, compare universities and read university requirements."
            )
        )


def _match_structured_subject_options(
    selected_norm: set[str],
    limit: int,
    exam_type: str = "utme",
    require_full: bool = True,
    grades_by_norm: dict[str, str] | None = None,
    programme_ids: list[str] | None = None,
) -> list[dict]:
    """``programme_ids`` only narrows which programmes are read. No rule for
    those few is an answer, not a sign that the rule tables are missing, so the
    state then stays "ready"."""
    global _SUBJECT_MATCH_AUTHORITY_STATE
    svc = _svc()
    no_rules_state = "unavailable" if programme_ids is None else "ready"

    # Resolve the selected canonical subjects first. The subject-item table is
    # indexed by subject_id, so this narrows the remote work to options that
    # could possibly satisfy at least one selected subject. A missing catalogue
    # identity is not safe to interpret as a wildcard.
    try:
        catalog_rows = (
            svc.table("subject_catalog")
            .select("id, name, code")
            .limit(MAX_SUBJECT_MATCH_CATALOG_ROWS)
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        log.warning("subject catalogue unavailable; refusing national matches", error=str(exc))
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    if not catalog_rows:
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    catalog_subjects = [
        {
            "id": row.get("id"),
            "name": row.get("name") or "",
            "code": row.get("code") or "",
            "norm": _normalise_subject(row.get("name") or ""),
        }
        for row in catalog_rows
        if row.get("id") and _normalise_subject(row.get("name") or "")
    ]
    if not any(subject["norm"] in selected_norm for subject in catalog_subjects):
        _SUBJECT_MATCH_AUTHORITY_STATE = "ready"
        return []

    # Do not use a limited item scan to discover candidate options. Common
    # subjects such as English Language and Mathematics can have more than the
    # item safety bound; truncating that scan silently drops valid programmes
    # before their complete rules are evaluated. The option table is the
    # bounded authority: load every option for the requested exam type, fail
    # closed if that bounded set grows too large, then evaluate each option
    # from its complete item set below.
    options_query = (
        svc.table("programme_subject_options")
        .select("id, jamb_programme_id, requirement_id, exam_type, option_label, min_required, source_text")
        .eq("exam_type", exam_type)
    )
    if programme_ids is not None:
        options_query = options_query.in_("jamb_programme_id", programme_ids)
    options = options_query.limit(MAX_SUBJECT_MATCH_OPTIONS + 1).execute()
    option_rows = options.data or []
    if len(option_rows) > MAX_SUBJECT_MATCH_OPTIONS:
        log.warning("subject option result set exceeded safety bound")
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    if not option_rows:
        _SUBJECT_MATCH_AUTHORITY_STATE = no_rules_state
        return []
    # The typed rule layer is the deployment authority for the national
    # matcher. An older database may still contain option rows from a previous
    # parser run; accepting them without the corresponding current rule record
    # can reintroduce a programme/subject mismatch. Fail closed until the two
    # generated seeds have been applied together.
    try:
        typed_rule_rows = (
            svc.table("programme_subject_rule_records")
            .select("jamb_programme_id, requirement_id, exam_type, rule_status, rule_json, source_text")
            .in_("jamb_programme_id", list({row.get("jamb_programme_id") for row in option_rows if row.get("jamb_programme_id")}))
            .eq("exam_type", exam_type)
            .limit(MAX_SUBJECT_MATCH_OPTIONS + 1)
            .execute()
        ).data or []
    except Exception as exc:  # noqa: BLE001
        log.warning("typed subject rule authority unavailable; refusing national matches", error=str(exc))
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    if len(typed_rule_rows) > MAX_SUBJECT_MATCH_OPTIONS:
        log.warning("typed subject rule set exceeded safety bound")
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    typed_by_programme = {
        (str(row.get("jamb_programme_id")), str(row.get("exam_type"))): row
        for row in typed_rule_rows
    }
    if not typed_by_programme:
        _SUBJECT_MATCH_AUTHORITY_STATE = no_rules_state
        return []

    def source_fingerprint(value: Any) -> str:
        text = re.sub(r"\s+", " ", str(value or "")).strip()
        # The option generator records a resolved cross-reference in the
        # executable source text; the typed record retains the original source
        # sentence. Compare the shared source portion, not that annotation.
        return re.sub(r"\s+\[resolved:\s*as in [^\]]+\]\s*$", "", text, flags=re.I)

    trusted_options = []
    for option in option_rows:
        typed = typed_by_programme.get((str(option.get("jamb_programme_id")), exam_type))
        if not typed or typed.get("rule_status") not in {"matchable", "cross_reference"}:
            continue
        if str(option.get("requirement_id") or "") != str(typed.get("requirement_id") or ""):
            continue
        if source_fingerprint(option.get("source_text")) != source_fingerprint(typed.get("source_text")):
            continue
        trusted_options.append(option)
    option_rows = trusted_options
    if not option_rows:
        _SUBJECT_MATCH_AUTHORITY_STATE = no_rules_state
        return []
    _SUBJECT_MATCH_AUTHORITY_STATE = "ready"
    option_ids = [r["id"] for r in option_rows]
    item_rows = (
        svc.table("programme_subject_option_items")
        .select("option_id, requirement_role, group_key, min_from_group, distinct_group_key, subject_catalog(name, code)")
        .in_("option_id", option_ids)
        .limit(MAX_SUBJECT_MATCH_OPTION_ITEMS + 1)
        .execute()
    ).data or []
    if len(item_rows) > MAX_SUBJECT_MATCH_OPTION_ITEMS:
        log.warning("subject option item set exceeded safety bound")
        _SUBJECT_MATCH_AUTHORITY_STATE = "unavailable"
        return []
    by_option: dict[str, list[dict]] = {}
    for item in item_rows:
        by_option.setdefault(item["option_id"], []).append(item)

    scored: dict[str, dict] = {}
    catalog_by_code = {
        str(subject.get("code") or "").upper(): subject
        for subject in catalog_subjects
        if subject.get("code")
    }
    for opt in option_rows:
        items = by_option.get(opt["id"], [])
        if not items:
            continue
        required = [
            {
                "name": (i.get("subject_catalog") or {}).get("name") or "",
                "norm": _normalise_subject((i.get("subject_catalog") or {}).get("name") or ""),
            }
            for i in items
            if i.get("requirement_role") == "required"
        ]
        required = [s for s in required if s["norm"]]
        typed_rule = typed_by_programme.get((str(opt.get("jamb_programme_id")), exam_type)) or {}
        typed_json = typed_rule.get("rule_json") if isinstance(typed_rule.get("rule_json"), dict) else {}
        pass_required = [
            catalog_by_code[code]
            for code in typed_json.get("passRequiredCodes", [])
            if code in catalog_by_code
        ]
        item_subject_norms = {
            _normalise_subject((i.get("subject_catalog") or {}).get("name") or "")
            for i in items
        }
        source_for_subjects = re.split(
            r"\s+(?:for|in)\s+(?:nbc|ntc|nabteb|tc\s*ii|technic(?:al)?\s+certificate)"
            r"(?:\s*,|\b)(?:\s*(?:holders?|candidates?))?",
            str(opt.get("source_text") or ""),
            maxsplit=1,
            flags=re.I,
        )[0]
        source_norm = _normalise_subject(source_for_subjects)
        # Brochure UTME cells commonly use ``Agricultural Science`` while the
        # current JAMB approved-subject picker names the same UTME choice
        # ``Agriculture``. Reconcile only this source spelling at the UTME
        # layer so the O-level ``Agricultural Science`` catalogue item remains
        # distinct and source-backed.
        if exam_type == "utme":
            source_norm = re.sub(
                r"\b(?:agricultural\s+science|agriculture\s+science)\b",
                "agriculture",
                source_norm,
            )
        source_subjects = [
            subject
            for subject in catalog_subjects
            if subject["norm"]
            and re.search(rf"(?<![a-z0-9]){re.escape(subject['norm'])}(?![a-z0-9])", source_norm)
        ]
        # Prefer the longest catalogue names when a catalogue contains both a
        # short label and its expanded form.  This keeps the evidence list
        # stable without changing the actual matching rules.
        source_subjects = [
            subject
            for subject in source_subjects
            if not any(
                other["norm"] != subject["norm"]
                and subject["norm"] in other["norm"]
                for other in source_subjects
            )
        ]
        # A subject cited only in a separate pass condition is typed in
        # ``passRequiredCodes`` and intentionally has no credit-slot item.
        # Keep it out of the credit-item completeness check; it is still
        # enforced below as a required selected subject.
        pass_required_norms = {subject["norm"] for subject in pass_required}
        unrepresented_source_subjects = [
            subject["name"]
            for subject in source_subjects
            if subject["norm"] not in item_subject_norms
            and subject["norm"] not in pass_required_norms
        ]
        if unrepresented_source_subjects:
            continue
        missing_required = [s["name"] for s in [*required, *pass_required] if s["norm"] not in selected_norm]
        min_required = int(opt.get("min_required") or 0)
        # UTME options describe the named JAMB combination itself (the UI also
        # gates the student's four-subject selection, including English). O-level
        # options additionally carry the total credit-pass minimum, so that
        # minimum must be enforced here rather than inferred from named items.
        minimum_gap = max(0, min_required - len(selected_norm)) if exam_type == "olevel" else 0
        if require_full and (missing_required or minimum_gap):
            continue
        grouped: dict[str, list[dict]] = {}
        group_min: dict[str, int] = {}
        group_distinct: dict[str, str] = {}
        for i in items:
            if i.get("requirement_role") != "one_of" or not i.get("group_key"):
                continue
            key = i["group_key"]
            name = (i.get("subject_catalog") or {}).get("name") or ""
            grouped.setdefault(key, []).append({
                "name": name,
                "norm": _normalise_subject(name),
            })
            group_min[key] = int(i.get("min_from_group") or 1)
            if i.get("distinct_group_key"):
                group_distinct[key] = str(i["distinct_group_key"])

        # A generic brochure sentence such as "five credits including English
        # and Mathematics" is not enough evidence to decide which three other
        # O-level subjects are relevant. Older generated seeds represented that
        # missing scope as a one-of group containing almost the whole subject
        # catalogue, which made combinations such as Agriculture + Animal
        # Husbandry + Arabic appear as exact Social Work/Library Science
        # matches. Keep the offering visible in programme search, but fail
        # closed for eligibility matching until the source supplies the actual
        # subject scope.
        broad_group = any(len(names) >= 20 for names in grouped.values())
        source_lower = str(opt.get("source_text") or "").lower()
        # A national rule can be followed by a separate NBC/NTC/TC-II
        # condition. Scope the review check to the ordinary applicant rule,
        # matching the parser.
        source_scope_text = re.split(
            r"\s+(?:for|in)\s+(?:nbc|ntc|nabteb|tc\s*ii|technic(?:al)?\s+certificate)"
            r"(?:\s*,|\b)(?:\s*(?:holders?|candidates?))?",
            source_lower,
            maxsplit=1,
            flags=re.I,
        )[0]
        # Some JAMB PDF/OCR cells join the number marker to ``other subjects``
        # (for example ``any three (3)othersubjects``). Normalize that spacing
        # loss without broadening the subject rule or its explicit count.
        source_scope_text = re.sub(
            r"\b(any\s+)?(one|two|three|four|five|six|seven|\d+)\s*"
            r"(?:\(\s*\d+\s*\))?\s*other\s*subjects\b",
            lambda match: f"{match.group(1) or ''}{match.group(2)} other subjects",
            source_scope_text,
            flags=re.I,
        )
        # A broad group may be a real explicit "any other subject" rule, but
        # it may also be a parser-expanded catalogue standing in for an
        # unresolved phrase such as "relevant subjects". Only the explicit
        # open-scope wording is executable; everything else stays browseable
        # but review-only.
        unresolved_scope = re.search(
            r"\b(?:relevant|suitable|appropriate|related|cognate|pertinent)\b|"
            r"\bshares?\s+(?:the\s+)?block\b",
            source_scope_text,
        )
        explicit_open_scope = re.search(
            r"\bany\s+(?:(?:other|remaining|additional)\s+)?"
            r"(?:(?:one|two|three|four|five|six|several)\s+(?:\(\d+\)\s*)?)?subjects?\b|"
            r"\b(?:one|two|three|four|five|six|several)\s+"
            r"(?:other|remaining|additional)\s+(?:\(\d+\)\s*)?subjects?\b|"
            r"\bany\s+subject\b",
            source_scope_text,
        )
        generic_olevel_scope = (
            exam_type == "olevel"
            and broad_group
            and (
                bool(unresolved_scope)
                or (
                    not explicit_open_scope
                    and not (
                        min_required > 0
                        and sum(
                            group_min.get(key, 1)
                            for key, names in grouped.items()
                            if len(names) < 20
                        )
                        + len(required)
                        + sum(
                            group_min.get(key, 1)
                            for key, names in grouped.items()
                            if len(names) >= 20
                        )
                        == min_required
                    )
                )
            )
        )
        if generic_olevel_scope:
            continue
        # A stale or hand-edited SQL seed can retain only the named items while
        # leaving the option's credit/combination minimum unchanged. Such a row
        # is not an exact rule and must never match in either full or partial
        # mode. Use one minimum per group, not one per item row.
        represented_capacity = len(required) + sum(group_min.values())
        if min_required and represented_capacity < min_required:
            continue
        failed_group = False
        missing_groups: list[str] = []
        distinct_scopes: dict[str, list[tuple[str, list[dict]]]] = {}
        for key, names in grouped.items():
            scope = group_distinct.get(key)
            if scope:
                distinct_scopes.setdefault(scope, []).append((key, names))
                continue
            count = len([n for n in names if n["norm"] in selected_norm])
            if count < group_min.get(key, 1):
                needed = group_min.get(key, 1) - count
                options_text = ", ".join(n["name"] for n in names if n["name"])
                missing_groups.append(f"{needed} from: {options_text}")
                if require_full:
                    failed_group = True
                    break
        if not failed_group:
            for scope_groups in distinct_scopes.values():
                specs = [
                    (
                        group_min.get(key, 1),
                        {n["norm"] for n in names if n["norm"]},
                    )
                    for key, names in scope_groups
                ]
                count = _max_distinct_group_matches(specs, selected_norm)
                needed_total = sum(minimum for minimum, _codes in specs)
                if count < needed_total:
                    needed = needed_total - count
                    options_text = ", ".join(
                        n["name"]
                        for _key, names in scope_groups
                        for n in names
                        if n["name"]
                    )
                    missing_groups.append(f"{needed} distinct subject{'s' if needed != 1 else ''} from: {options_text}")
                    if require_full:
                        failed_group = True
                        break
        if failed_group:
            continue
        # Matched = the option's required subjects the student actually selected
        # (normalized names, mirroring _match_text_requirements' `hits`),
        # plus the selected subjects that satisfied each one_of group.
        matched_subjects = [s["name"] for s in required if s["norm"] in selected_norm]
        matched_subjects.extend(
            subject["name"]
            for subject in source_subjects
            if subject["norm"] in selected_norm
        )
        for names in grouped.values():
            matched_subjects.extend(n["name"] for n in names if n["norm"] in selected_norm)
        matched_subjects = list(dict.fromkeys(matched_subjects))
        matched_count = len(matched_subjects)
        missing_subjects = list(dict.fromkeys([*missing_required, *missing_groups]))
        missing_subjects.extend(
            subject
            for subject in unrepresented_source_subjects
            if _normalise_subject(subject) not in selected_norm
        )
        if minimum_gap:
            missing_subjects.append(
                f"{minimum_gap} more {exam_type.upper()} subject{'s' if minimum_gap != 1 else ''}"
            )
        if not require_full and matched_count == 0:
            continue
        grade_verification_required = bool(pass_required)
        verification_notes = (
            ["The official rule requires a pass in Mathematics. This matcher records subject names, not grades, so confirm the Mathematics grade with JAMB and the institution."]
            if grade_verification_required and all(s["norm"] in selected_norm for s in pass_required)
            else []
        )
        entry = scored.get(opt["jamb_programme_id"])
        if not entry or matched_count > entry["matchedSubjectCount"]:
            grade_fields: dict[str, Any] = {}
            if grades_by_norm and exam_type == "olevel":
                # Annotation only: runs after this option has already been
                # accepted by the selection logic above.
                pass_norms = {row["norm"] for row in pass_required}
                grade_fields["gradeCheck"] = _olevel_grade_check(
                    required=[row for row in required if row["norm"] not in pass_norms],
                    pass_required=pass_required,
                    groups=[
                        {"names": names, "minimum": group_min.get(key, 1), "distinct": group_distinct.get(key)}
                        for key, names in grouped.items()
                    ],
                    credit_minimum=min_required,
                    selected_norm=selected_norm,
                    grades_by_norm=grades_by_norm,
                    has_source_condition=bool(typed_json.get("hasCondition")),
                )
            scored[opt["jamb_programme_id"]] = {
                "jambProgrammeId": opt["jamb_programme_id"],
                "matchedSubjectCount": matched_count,
                "matchedSubjects": matched_subjects,
                "missingSubjects": missing_subjects,
                "minimumRequired": min_required,
                "minimumGap": minimum_gap,
                "requirementText": opt.get("source_text"),
                "matchBasis": exam_type,
                "gradeVerificationRequired": grade_verification_required,
                "verificationNotes": verification_notes,
                **({"eligibilityStatus": "olevel_grade_check_required"}
                   if exam_type == "olevel" and verification_notes else {}),
                **_apply_grade_status(grade_fields),
            }

    if not scored:
        return []
    details = _jamb_details_for_ids(list(scored.keys()))
    out = []
    for jid, score in scored.items():
        detail = details.get(jid, {})
        out.append({**score, **detail})
    out.sort(key=lambda x: (-int(x.get("matchedSubjectCount") or 0), x.get("jambName") or ""))
    return out[:limit]


def _max_distinct_group_matches(
    groups: list[tuple[int, set[str]]],
    selected_norm: set[str],
) -> int:
    """Maximum distinct subject assignment across related one-of groups.

    A brochure can require, for example, two subjects from a broad category
    and one additional subject from a narrower category.  Counting each group
    independently lets one selected subject satisfy both groups.  This small
    bipartite matching calculation keeps the groups exact while remaining
    cheap for the subject picker.
    """
    slots: list[set[str]] = []
    for minimum, codes in groups:
        candidates = set(codes) & selected_norm
        slots.extend([candidates] * max(0, int(minimum)))
    matched: dict[str, int] = {}

    def augment(slot_index: int, visited: set[str]) -> bool:
        for subject in slots[slot_index]:
            if subject in visited:
                continue
            visited.add(subject)
            previous = matched.get(subject)
            if previous is None or augment(previous, visited):
                matched[subject] = slot_index
                return True
        return False

    total = 0
    for slot_index in range(len(slots)):
        if augment(slot_index, set()):
            total += 1
    return total


def _match_text_requirements(
    selected_norm: set[str],
    limit: int,
    exam_type: str = "combined",
) -> list[dict]:
    svc = _svc()
    rows = (
        svc.table("programme_subject_requirements")
        .select("jamb_programme_id, utme_subjects, olevel_requirement")
        .limit(2000)
        .execute()
    ).data or []
    scored: dict[str, dict] = {}
    for row in rows:
        if exam_type == "utme":
            text = row.get("utme_subjects") or ""
        elif exam_type == "olevel":
            text = row.get("olevel_requirement") or ""
        else:
            text = f"{row.get('utme_subjects') or ''} {row.get('olevel_requirement') or ''}"
        norm_text = _normalise_subject(text)
        hits = [s for s in selected_norm if s and s in norm_text]
        if not hits:
            continue
        jid = row.get("jamb_programme_id")
        if not jid:
            continue
        current = scored.get(jid)
        if not current or len(hits) > current["matchedSubjectCount"]:
            scored[jid] = {
                "jambProgrammeId": jid,
                "matchedSubjectCount": len(hits),
                "matchedSubjects": hits,
                "requirementText": row.get("utme_subjects") or row.get("olevel_requirement"),
                "matchBasis": "text",
            }
    details = _jamb_details_for_ids(list(scored.keys()))
    out = [{**score, **details.get(jid, {})} for jid, score in scored.items()]
    out.sort(key=lambda x: (-int(x.get("matchedSubjectCount") or 0), x.get("jambName") or ""))
    return out[:limit]


def _jamb_details_for_ids(ids: list[str]) -> dict[str, dict]:
    if not ids:
        return {}
    rows = (
        _svc()
        .table("v_jamb_programme_details")
        .select("*")
        .in_("jamb_programme_id", ids)
        .execute()
    ).data or []
    return {r["jamb_programme_id"]: _jamb_detail_out(r) for r in rows}


_UNCONFIRMED_LOCAL_STATUSES = {"needs_confirmation", "local_condition_gap", "local_rule_gap"}
_CONFIRM_WITH_UNIVERSITY = "This university records its own requirement. Confirm it with the university before you decide."


def _attach_school_context(
    items: list[dict],
    utme_selected: set[str] | None = None,
    olevel_selected: set[str] | None = None,
    selected_school_id: str | None = None,
) -> list[dict]:
    """Attach every university offering to subject-match rows.

    Subject matching produces one national JAMB-programme result per
    jamb_programme_id. That is not a university admission decision, but hiding
    the offering list until after a programme is opened makes the result
    difficult to evaluate. Return the universities attached to that exact
    identity; the frontend may preview them, while the user still picks a
    specific university before guidance is finalized.
    """
    ids = [item.get("jambProgrammeId") for item in items if item.get("jambProgrammeId")]
    if not ids:
        return items
    try:
        svc = _svc()
        # A broad subject selection can match many programmes. Query small
        # programme-ID batches so the database row limit cannot truncate the
        # university offerings for the tail of the result set.
        rows: list[dict] = []
        unique_ids = list(dict.fromkeys(ids))
        for start in range(0, len(unique_ids), 5):
            rows.extend(
                (
                    svc.table("v_school_jamb_programmes")
                    .select("school_id, school_name, institution_type, jamb_programme_id, jamb_name")
                    .in_("jamb_programme_id", unique_ids[start : start + 5])
                    .limit(2000)
                    .execute()
                ).data
                or []
            )
        rows = _listed_offerings(rows, svc, own_id=selected_school_id)
        if selected_school_id:
            rows = [
                row for row in rows
                if str(row.get("school_id")) == str(selected_school_id)
            ]
        school_detail_rows = _attach_school_details([
            {
                "schoolId": row.get("school_id"),
                "schoolName": row.get("school_name"),
                "institutionType": row.get("institution_type"),
                "jambProgrammeId": row.get("jamb_programme_id"),
                "jambName": row.get("jamb_name"),
            }
            for row in rows
        ], utme_selected, olevel_selected)
        school_details = {
            (str(row.get("schoolId")), str(row.get("jambProgrammeId"))): row
            for row in school_detail_rows
        }
        school_ids = list({row.get("school_id") for row in rows if row.get("school_id")})
        locations: dict[str, dict] = {}
        if school_ids:
            try:
                location_rows = (
                    svc.table("schools")
                    .select("id, official_name, short_name, address, city, state, country")
                    .in_("id", school_ids)
                    .execute()
                ).data or []
                locations = {str(row.get("id")): row for row in location_rows}
            except Exception as location_exc:  # noqa: BLE001
                log.debug("subject match school address enrichment unavailable", error=str(location_exc))
        by_jamb: dict[str, list[dict]] = {}
        for row in rows:
            jid = row.get("jamb_programme_id")
            school_name = (row.get("school_name") or "").strip()
            if not jid or not school_name:
                continue
            location = locations.get(str(row.get("school_id"))) or {}
            offering = {
                "schoolId": row.get("school_id"),
                "schoolName": school_name,
                "officialName": location.get("official_name"),
                "shortName": location.get("short_name"),
                "institutionType": row.get("institution_type"),
                "programmeName": row.get("jamb_name") or "",
                "studentName": _student_programme_name(row.get("jamb_name")) or row.get("jamb_name"),
                "address": location.get("address"),
                "city": location.get("city"),
                "state": location.get("state"),
                "country": location.get("country"),
            }
            school_detail = school_details.get((str(row.get("school_id")), str(jid))) or {}
            offering.update({
                "officialName": school_detail.get("officialName") or offering.get("officialName"),
                "shortName": school_detail.get("shortName") or offering.get("shortName"),
                "universityUtmeSubjects": school_detail.get("universityUtmeSubjects"),
                "universityOlevelRequirement": school_detail.get("universityOlevelRequirement"),
                "universityNote": school_detail.get("universityNote"),
                "hasUniversityException": school_detail.get("hasUniversityException", False),
                "universityExceptionStatus": school_detail.get("universityExceptionStatus", "none"),
                "universityEligibilityStatus": school_detail.get("universityEligibilityStatus", "none"),
                "universityRequirementStatus": school_detail.get("universityRequirementStatus", "source_missing"),
                "universityRequirementNotice": school_detail.get("universityRequirementNotice"),
                "universityRequirementExceptions": school_detail.get("universityRequirementExceptions", []),
                "universityStructuredSubjectRules": school_detail.get("universityStructuredSubjectRules", []),
            })
            existing = by_jamb.setdefault(jid, [])
            if offering not in existing:
                existing.append(offering)
        for item in items:
            offerings = by_jamb.get(item.get("jambProgrammeId"), [])
            # Keep all offerings in the payload. The frontend may render a
            # short preview, but the API must not make the remaining
            # universities undiscoverable.
            item["schoolOfferings"] = offerings
            item["schoolNames"] = list(dict.fromkeys(row["schoolName"] for row in offerings))[:3]
            item["schoolCount"] = len(offerings)
            if (
                selected_school_id
                and item.get("eligibilityStatus") == "eligible"
                and any(row["universityEligibilityStatus"] in _UNCONFIRMED_LOCAL_STATUSES for row in offerings)
            ):
                # The national rule fits, but this university records more.
                item["eligibilityStatus"] = "olevel_grade_check_required"
                item["verificationNotes"] = [*(item.get("verificationNotes") or []), _CONFIRM_WITH_UNIVERSITY]
        return items
    except Exception as exc:  # noqa: BLE001
        log.debug("subject match university context unavailable", error=str(exc))
        return items


class SchoolCodeIn(BaseModel):
    code: str


# ── JS students: their school's classes against programmes ───────────────────

MAX_COMPARED_PROGRAMMES = 5
CLASS_COMPARISON_TTL_SECONDS = 10 * 60
_COMPARISON_FAILED = "Could not check these programmes. Try again."


def _uuid_or_none(value: str) -> Optional[str]:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        return None


def _brochure_page(place: dict) -> Optional[str]:
    """Where a rule was read, in words: "JAMB brochure, Sciences, page 228 of the file".

    A recorded page counts the pages of the volume's file. The printed number differs.
    """
    file = re.sub(r"\.pdf$", "", str(place.get("sourceFile") or ""), flags=re.I).replace(" _ ", " and ").strip()
    if not file:
        return None
    return f"JAMB brochure, {file}" + (f", page {place['page']} of the file" if place.get("page") else "")


async def _olevel_matches(
    names: list[str], programme_ids: list[str], *, require_full: bool,
) -> dict[str, dict]:
    """The existing national O-level matcher, for a few programmes only."""
    # The matcher reads synchronously and keeps its state in a module variable,
    # so it stays on the event loop. Let other requests in between runs.
    await asyncio.sleep(0)
    rows = _match_structured_subject_options(
        {_normalise_subject(name) for name in names},
        limit=len(programme_ids),
        exam_type="olevel",
        require_full=require_full,
        programme_ids=programme_ids,
    )
    if _SUBJECT_MATCH_AUTHORITY_STATE != "ready":
        raise RuntimeError("the subject rules could not be read")
    return {str(row["jambProgrammeId"]): row for row in rows}


async def _compare_programmes(ids: list[str], classes: list[dict]) -> list[dict]:
    from routes.class_subjects_routes import _catalogue  # it imports this module

    svc = _svc()
    # An id that is not a JAMB programme id (an older save holds a curriculum
    # id) has no record here. Asking the database for it would be an error.
    known = [i for i in ids if _uuid_or_none(i)]
    names: dict[str, str] = {}
    if known:
        rows = (
            svc.table("jamb_programmes").select("id, jamb_name").in_("id", known).execute()
        ).data or []
        names = {str(row["id"]): row["jamb_name"] for row in rows}

    out: dict[str, dict] = {}
    for pid in ids:
        entry: dict[str, Any] = {
            "jambProgrammeId": pid, "name": names.get(pid), "requirementStatus": None,
            "sourceLabel": None, "recordedOn": None, "reason": None, "classes": [],
        }
        out[pid] = entry
        if pid not in names:
            entry["reason"] = "no_record"
            continue
        record = await run_in_threadpool(_jamb_requirements_out, svc, pid, strict=True)
        evidence = [e for e in record["sourceEvidence"] if e.get("layer") == "olevel"]
        entry["requirementStatus"] = record["requirementStatus"]
        entry["sourceLabel"] = next((e["sourceLabel"] for e in evidence if e["sourceLabel"]), None)
        entry["recordedOn"] = str(record["parsedAt"])[:10] if record["parsedAt"] else None
        if record["requirementStatus"] != "complete" or record["variesByInstitution"]:
            entry["reason"] = "not_verified"

    checkable = [pid for pid in ids if not out[pid]["reason"]]
    if checkable:
        catalogue = [row["name"] for row in _catalogue()]
        # A programme that every O-level subject together does not satisfy has
        # no usable rule. That is not the same as a class missing its subjects.
        usable = await _olevel_matches(catalogue, checkable, require_full=True)
        for pid in checkable:
            if pid not in usable:
                out[pid]["reason"] = "no_usable_rule"
        checkable = [pid for pid in checkable if pid in usable]
    for row in classes if checkable else []:
        subjects = [subject["name"] for subject in row["subjects"]]
        full = await _olevel_matches(subjects, checkable, require_full=True)
        partial: dict[str, dict] = {}
        if row["listComplete"] and any(pid not in full for pid in checkable):
            partial = await _olevel_matches(subjects, checkable, require_full=False)
        for pid in checkable:
            out[pid]["classes"].append({"classKey": row["classKey"], **class_comparison.class_result(
                subjects=subjects,
                list_complete=row["listComplete"],
                meets_rule=pid in full,
                partial=partial.get(pid),
                known_names=catalogue,
            )})
    return [out[pid] for pid in ids]


@router.get("/class-subjects/compare", response_model=ResponseModel)
async def compare_my_school_classes(
    programmeIds: str = Query(..., max_length=400),
    current_user: dict = Depends(Auth.get_current_user),
):
    """The caller's own school's class lists against up to five programmes.

    The lists are read here, under the same rules as GET /class-subjects. The
    caller cannot send subjects or name a school. National O-level rules only,
    and never an admission answer."""
    from routes.class_subjects_routes import get_my_school_class_subjects

    ids = list(dict.fromkeys(part.strip() for part in programmeIds.split(",")))
    if not 1 <= len(ids) <= MAX_COMPARED_PROGRAMMES or not all(re.fullmatch(r"[A-Za-z0-9_-]{1,64}", i) for i in ids):
        raise HTTPException(status_code=422, detail=f"Choose 1 to {MAX_COMPARED_PROGRAMMES} programmes.")
    mine = (await get_my_school_class_subjects(current_user)).data["data"]
    listed = [row for row in mine["classes"] if row["state"] == "listed"]
    if not listed:
        return ResponseModel(data=_real({"state": mine["state"], "programmes": []}))
    # Keyed on the lists themselves, so a school's change shows at once.
    lists = [[c["classKey"], c["listComplete"], [s["code"] for s in c["subjects"]]] for c in listed]
    digest = hashlib.sha256(json.dumps([ids, lists]).encode()).hexdigest()
    cache_key = f"class-comparison:v1:{digest}"
    programmes = get_json(cache_key)
    if programmes is None:
        try:
            programmes = await _compare_programmes(ids, listed)
        except Exception as exc:  # noqa: BLE001
            log.warning("class comparison failed", error=str(exc))
            raise HTTPException(status_code=503, detail=_COMPARISON_FAILED)
        set_json(cache_key, programmes, CLASS_COMPARISON_TTL_SECONDS)
    return ResponseModel(data=_real({"state": "ready", "programmes": programmes}))


@router.post("/affiliations/school-code", response_model=ResponseModel)
async def affiliate_with_school_code(
    payload: SchoolCodeIn = Body(...),
    current_user: dict = Depends(Auth.get_current_user),
):
    code = payload.code.strip().upper().replace(" ", "")
    if not code:
        return ResponseModel(success=False, message="School code is required.", data=None)
    try:
        svc = _svc()
        school = (
            svc.table("schools")
            .select("id, name, institution_type, provider_session_only")
            .eq("school_code", code)
            .limit(1)
            .execute()
        )
        if not school.data:
            return ResponseModel(success=False, message="Invalid or inactive school code.", data=None)
        s = school.data[0]
        existing = (
            svc.table("student_affiliations")
            .select("*")
            .eq("student_id", current_user["id"])
            .eq("school_id", s["id"])
            .limit(1)
            .execute()
        )
        if existing.data:
            row = existing.data[0]
        else:
            row = (
                svc.table("student_affiliations")
                .insert({
                    "student_id": current_user["id"],
                    "school_id": s["id"],
                    "source": "school_code",
                    "self_reported": False,
                })
                .execute()
            ).data[0]
        return ResponseModel(data=_real({
            "id": row.get("id"),
            "schoolId": s["id"],
            "schoolName": full_name(s) or None,
            "institutionType": s.get("institution_type"),
            "providerSessionOnly": bool(s.get("provider_session_only")),
            "verificationLevel": "code_verified",
        }))
    except Exception as exc:  # noqa: BLE001
        log.error("student school-code affiliate failed", error=str(exc))
        return ResponseModel(success=False, message="Could not affiliate with that school.", data=None)


@router.get("/affiliations/me", response_model=ResponseModel)
async def my_affiliations(current_user: dict = Depends(Auth.get_current_user)):
    try:
        rows = (
            _svc()
            .table("student_affiliations")
            .select("id, source, self_reported, created_at, schools(id, name, institution_type, provider_session_only)")
            .eq("student_id", current_user["id"])
            .execute()
        ).data or []
        out = []
        for row in rows:
            school = row.get("schools") or {}
            out.append({
                "id": row.get("id"),
                "schoolId": school.get("id"),
                "schoolName": full_name(school) or None,
                "institutionType": school.get("institution_type"),
                "providerSessionOnly": bool(school.get("provider_session_only")),
                "source": row.get("source"),
                "verificationLevel": "self_reported" if row.get("self_reported") else "code_verified",
                "createdAt": row.get("created_at"),
            })
        return ResponseModel(data=_real(out))
    except Exception as exc:  # noqa: BLE001
        log.error("student affiliations list failed", error=str(exc))
        return ResponseModel(data=_coming_soon("Affiliations are temporarily unavailable."))
