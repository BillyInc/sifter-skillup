"""Resolve a Student's selected guidance branches for report rendering.

The resolver is intentionally selection-driven. It fetches the detailed source
records for selected IDs only; it never treats the complete domain catalogue as
the Student's chosen path.
"""
from __future__ import annotations

from typing import Any, Optional

from logger import log
from programme_names import plain_programme_name, with_plain_programme_names
from services.guidance_path import _same_entry, of_another_programme
from university_names import shown_name


def _cert_out(row: dict) -> dict:
    return {
        "name": row.get("name"),
        "body": row.get("body"),
        "region": row.get("region"),
        "level": row.get("level"),
        "gateReason": row.get("gate_reason"),
        "source": row.get("source"),
    }


_LEARNING_TYPES = {"skill", "competency", "knowledge", "method"}


def _reviewed(items: list[dict], cert_rows: list[dict]) -> dict:
    """What the page of a field, an area or a role lists: its reviewed items, by kind.

    The skill, tool and certificate tables also hold imported rows that nobody
    has reviewed for a learner. They only add detail to a reviewed name here.
    """
    names: dict[str, list[str]] = {"needed": [], "other": [], "tool": [], "certification": []}
    for item in items:
        name = str(item.get("name") or "").strip()
        # The pages leave these out too (src/lib/roleLearningItems.ts).
        if not name or item.get("sourceConfidence") == "unsourced" or item.get("dataState") != "source_backed":
            continue
        kind = item.get("itemType")
        if kind in _LEARNING_TYPES:
            kind = "needed" if item.get("requirementLevel") == "needed" else "other"
        if kind in names and name.casefold() not in {known.casefold() for known in names[kind]}:
            names[kind].append(name)
    details = {str(row.get("name") or "").strip().casefold(): row for row in cert_rows}
    return {
        "essential": names["needed"],
        "supplementary": names["other"],
        "tools": [{"name": name} for name in names["tool"]],
        "certifications": [
            _cert_out({**details.get(name.casefold(), {}), "name": name}) for name in names["certification"]
        ],
    }


def _selected_items(path: dict, key: str) -> list[dict]:
    value = path.get(key)
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def _domain_foundation_labels(svc: Any, domain_id: Any) -> list[str]:
    """Read only explicit domain-owned foundations for a printable report.

    ``domains.foundation_skills`` is a legacy role-frequency import. It is
    useful for audit/admin compatibility, but it is not a student foundation
    and must not leak into a saved or printed guidance path.
    """
    try:
        rows = (
            svc.table("career_guidance_foundations")
            .select("item_name")
            .eq("domain_id", domain_id)
            .order("display_order")
            .execute()
            .data
            or []
        )
        return [str(row["item_name"]).strip() for row in rows if row.get("item_name")]
    except Exception:
        # The additive migration may not yet be present. An empty list is
        # safer than falling back to role-aggregated foundation data.
        return []


_REPORT_INSTITUTION_LABELS = {
    "university": "University",
    "secondary_school": "Secondary school",
    "school": "School",
    "tutorial_centre": "Tutorial centre",
    "tutorial_center": "Tutorial centre",
}


# My World reads this text to say which university it is (src/lib/guidanceReportCopy.ts).
SET_UP_UNIVERSITY_LABEL = "University in your set-up"


def _report_institution(candidate: Any, default_type: Optional[str] = None, *, picked: bool = False) -> Optional[dict]:
    """``picked`` marks a place the learner named themselves. A university named that way
    is one they chose; it does not make them attached to it."""
    if not isinstance(candidate, dict):
        return None
    name = str(candidate.get("name") or candidate.get("schoolName") or "").strip()
    institution_type = str(
        candidate.get("institutionType") or candidate.get("institution_type")
        or candidate.get("type") or default_type or ""
    ).strip().lower().replace("-", "_").replace(" ", "_")
    label = _REPORT_INSTITUTION_LABELS.get(institution_type)
    if not name or not label:
        return None
    if institution_type == "university":
        name = shown_name(name)
    set_up_only = institution_type == "university" and candidate.get("setUpOnly") is True
    return {
        "id": candidate.get("id") or candidate.get("schoolId"),
        "name": name,
        "institutionType": institution_type,
        "institutionTypeLabel": SET_UP_UNIVERSITY_LABEL if set_up_only else label,
        "chosen": picked and institution_type == "university" and not set_up_only,
    }


def _rows(query: Any) -> list[dict]:
    """Rows that only add detail: an older database without them still prints."""
    try:
        return query().execute().data or []
    except Exception:  # noqa: BLE001
        return []


_COMPLETED_STUDY = {"graduate", "professional"}


def _jamb_programme_id(svc: Any, programme: dict) -> Optional[str]:
    """The JAMB programme whose subjects the programme page shows for this choice.

    A choice keeps a JAMB id or a curriculum id. For the second, it is the one
    JAMB programme of the same name, as on the page; several are not guessed at.
    """
    ids = [str(programme[key]) for key in ("jambProgrammeId", "jamb_programme_id", "id") if programme.get(key)]
    rows = svc.table("jamb_programmes").select("id").in_("id", ids).execute().data or [] if ids else []
    known = {str(row.get("id")) for row in rows}
    if found := next((value for value in ids if value in known), None):
        return found
    name = plain_programme_name(str(programme.get("name") or "").strip())
    if not name:
        return None
    same = [
        str(row["id"]) for row in
        svc.table("jamb_programmes").select("id, jamb_name").ilike("jamb_name", name).execute().data or []
        if str(row.get("jamb_name") or "").strip().casefold() == name.casefold()
    ]
    if len(same) > 1 and ids:
        mapped = {
            str(row.get("jamb_programme_id")) for row in
            svc.table("programme_mapping").select("jamb_programme_id, programme_id")
            .in_("jamb_programme_id", same).execute().data or []
            if str(row.get("programme_id")) in ids
        }
        same = [value for value in same if value in mapped]
    return same[0] if len(same) == 1 else None


def _same_programme(svc: Any, first: dict, second: dict) -> bool:
    """One programme. JAMB lists some names twice, so a shared name is not enough."""
    if not _same_entry(first, second):
        return False
    if _same_entry({**first, "name": None}, {**second, "name": None}):
        return True
    try:
        one, other = _jamb_programme_id(svc, first), _jamb_programme_id(svc, second)
    except Exception:  # noqa: BLE001
        return True
    return one is None or other is None or one == other


def _published_requirements(svc: Any, programme: dict, university: dict) -> tuple[dict, dict]:
    """The subjects the programme page shows: the national rule, and this university's own.

    A choice made on that page keeps them with it. One made in set-up keeps only
    the names, so they are read here the way the page reads them.
    """
    # Imported here because these routes import this module.
    from routes.student_pipeline_routes import _attach_school_details, _jamb_requirements_out

    try:
        jamb_id = _jamb_programme_id(svc, programme)
        if not jamb_id:
            return {}, {}
        national = _jamb_requirements_out(svc, jamb_id)
        if not university.get("id"):
            return national, {}
        details = _attach_school_details([{
            "schoolId": university["id"], "schoolName": university.get("name"),
            "institutionType": "university", "jambProgrammeId": jamb_id, "jambName": programme.get("name"),
        }])
        own = details[0] if details else {}
        return national, {
            "utmeSubjects": own.get("universityUtmeSubjects"),
            "olevelRequirement": own.get("universityOlevelRequirement"),
            "note": own.get("universityNote"),
            "requiresReview": bool(own.get("hasUniversityException")),
        } if own else {}
    except Exception as exc:  # noqa: BLE001
        log.warning("guidance report: requirements unavailable", error_type=type(exc).__name__)
        return {}, {}


def resolve_guidance_report_context(
    svc: Any,
    user: dict,
    path_row: Optional[dict],
    school_name: Optional[str] = None,
) -> dict:
    """Build report data from the user's starting point and selected path."""
    # Older choices were saved with the page codes of their source in the name.
    path = with_plain_programme_names((path_row or {}).get("path") or {})
    # An older app could change the programme and leave the other one's route in
    # place. A report never puts the two together.
    plan = path.get("learningPlanSnapshot")
    if not isinstance(plan, dict) or of_another_programme(plan, path):
        plan = None
    academic = path.get("academicContext") if isinstance(path.get("academicContext"), dict) else {}
    subjects = path.get("subjects") if isinstance(path.get("subjects"), dict) else {}
    programme = path.get("programme") if isinstance(path.get("programme"), dict) else {}
    university = path.get("university") if isinstance(path.get("university"), dict) else {}
    route_university = dict(university)
    requirements = path.get("requirements") if isinstance(path.get("requirements"), dict) else {}
    starting_point: dict = {}
    raw_profile: dict = {}
    set_up_programme: dict = {}
    set_up_university: dict = {}
    from_set_up = False

    # A provisioned student may still have a live one-time claim code. Keep it
    # attached to the selected path only for the printable handoff output; do
    # not invent an access code for a self-created account or expose revoked /
    # already-redeemed codes.
    access_code = None
    try:
        claim_rows = svc.table("claim_codes").select("code").eq(
            "student_id", user.get("id")
        ).is_("redeemed_at", "null").is_("revoked_at", "null").order(
            "created_at", desc=True
        ).limit(1).execute().data or []
        access_code = (claim_rows[0] or {}).get("code") if claim_rows else None
    except Exception:
        access_code = None

    # Fill missing academic/subject context from the persisted onboarding record.
    try:
        start = svc.table("student_starting_points").select("*").eq(
            "user_id", user.get("id")
        ).limit(1).execute()
        start_row = (start.data or [None])[0] or {}
        starting_point = start_row
        raw_profile = start_row.get("raw_profile") if isinstance(start_row.get("raw_profile"), dict) else {}
        preferred_institution_type = str(
            start_row.get("preferred_institution_type")
            or raw_profile.get("preferredInstitutionType")
            or raw_profile.get("institutionType")
            or ""
        ).strip().lower().replace("-", "_").replace(" ", "_")
        academic = {
            "userType": start_row.get("user_type") or academic.get("userType"),
            "class": start_row.get("ss_class") or academic.get("class") or user.get("student_class"),
            "stream": start_row.get("stream") or academic.get("stream") or user.get("stream"),
            "schoolName": (
                start_row.get("preferred_school_name")
                if preferred_institution_type in {"secondary_school", "school"}
                else None
            ) or academic.get("schoolName") or school_name,
            "tutorialCentreName": raw_profile.get("tutorialCentreName") or academic.get("tutorialCentreName"),
            "institutionType": preferred_institution_type or academic.get("institutionType"),
        }
        if not subjects:
            choices = svc.table("student_subject_choices").select(
                "subject_name_snapshot, choice_type"
            ).eq("starting_point_id", start_row.get("id")).order("rank").execute().data or []
            # Subjects stay saved after a change of class or type. List only the
            # ones the current starting point uses.
            exam_year = start_row.get("user_type") in {"ss3_secondary", "jamb"}
            if not exam_year:
                senior = start_row.get("user_type") == "senior_secondary"
                choices = [r for r in choices if senior and r.get("choice_type") == "olevel"]
            subjects = {
                "olevel": [r.get("subject_name_snapshot") for r in choices if r.get("choice_type") == "olevel"],
                "utme": [r.get("subject_name_snapshot") for r in choices if r.get("choice_type") in {"utme", "strongest", "preferred"}],
            }
        set_up_programme = {
            "id": start_row.get("intended_programme_id"),
            "jambProgrammeId": start_row.get("intended_jamb_programme_id"),
            "name": plain_programme_name(start_row.get("intended_programme_name")),
        }
        if preferred_institution_type == "university" and start_row.get("preferred_school_name"):
            set_up_university = {
                "id": start_row.get("preferred_school_id"),
                "name": start_row.get("preferred_school_name"),
            }
        if not programme:
            programme = {
                "id": set_up_programme["jambProgrammeId"] or set_up_programme["id"],
                "name": set_up_programme["name"],
            }
        # The university of the set-up belongs to the programme of the set-up.
        # Beside another programme it is only named as the one in the set-up.
        from_set_up = _same_programme(svc, programme, set_up_programme)
        if not university and set_up_university and from_set_up:
            university = dict(set_up_university)
    except Exception:
        academic.setdefault("class", user.get("student_class"))
        academic.setdefault("stream", user.get("stream"))
        academic.setdefault("schoolName", school_name)

    # The stage the school recorded for an account it made. A JAMB candidate at a
    # tutorial centre has no class, so nothing else says where they stand.
    settings = user.get("settings") if isinstance(user.get("settings"), dict) else {}
    academic = {
        **academic,
        "recordedStage": user.get("provisioned_user_type") or settings.get("provisionedUserType"),
    }

    institution_candidates = [
        (path.get("attachedInstitution"), None, False),
        (path.get("institution"), None, False),
        (route_university, "university", True),
        ({
            "id": starting_point.get("preferred_school_id"),
            "name": starting_point.get("preferred_school_name"),
            "setUpOnly": bool(set_up_university) and not _same_entry(university, set_up_university),
            "institutionType": starting_point.get("preferred_institution_type")
            or raw_profile.get("preferredInstitutionType")
            or raw_profile.get("institutionType"),
        }, None, True),
        ({
            "id": raw_profile.get("tutorialCentreId"),
            "name": raw_profile.get("tutorialCentreName") or academic.get("tutorialCentreName"),
            "institutionType": "tutorial_centre",
        }, None, True),
        ({
            "id": raw_profile.get("secondarySchoolId"),
            "name": raw_profile.get("secondarySchoolName"),
            "institutionType": "secondary_school",
        }, None, True),
    ]
    attached_institution = next(
        (
            institution
            for candidate, default_type, picked in institution_candidates
            if (institution := _report_institution(candidate, default_type, picked=picked)) is not None
        ),
        None,
    )
    if attached_institution is None and user.get("provisioning_school_id"):
        try:
            school_rows = svc.table("schools").select(
                "id, name, institution_type"
            ).eq("id", user.get("provisioning_school_id")).limit(1).execute().data or []
            if school_rows:
                attached_institution = _report_institution(school_rows[0])
        except Exception:
            attached_institution = None
    if attached_institution is None and user.get("id"):
        try:
            affiliation_rows = svc.table("student_affiliations").select(
                "school_id, schools(id, name, institution_type)"
            ).eq("student_id", user.get("id")).order("created_at", desc=True).limit(5).execute().data or []
            attached_institution = next(
                (
                    institution
                    for row in affiliation_rows
                    if (institution := _report_institution(row.get("schools"))) is not None
                ),
                None,
            )
        except Exception:
            attached_institution = None

    domain_choices = _selected_items(path, "domains")
    subgroup_choices = _selected_items(path, "subgroups")
    role_choices = _selected_items(path, "roles")
    # Direct subgroup/role selections still belong to a domain. Resolve those
    # parents even when the Student did not select the domain header itself.
    inferred_domain_choices = list(domain_choices)
    known_domain_keys = {
        str(item.get("id") or item.get("domainId") or item.get("domainKey"))
        for item in domain_choices
        if item.get("id") or item.get("domainId") or item.get("domainKey")
    }
    for item in [*subgroup_choices, *role_choices]:
        parent_id = item.get("domainId") or item.get("domainKey")
        if parent_id and str(parent_id) not in known_domain_keys:
            inferred_domain_choices.append({
                "id": parent_id,
                "name": item.get("domainName") or "Domain",
                "matchType": item.get("matchType"),
            })
            known_domain_keys.add(str(parent_id))
    domain_choices = inferred_domain_choices
    domain_keys = [str(item.get("id") or item.get("domainId") or item.get("domainKey")) for item in domain_choices]
    domain_keys = [key for key in domain_keys if key and key != "None"]
    domains: list[dict] = []

    if domain_keys:
        # Imported here because these routes import this module.
        from routes.career_routes import _career_context_items, student_role_context_items

        rows = svc.table("domains").select("*").in_("domain_key", domain_keys).execute().data or []
        by_key = {str(row.get("domain_key")): row for row in rows}
        for choice in domain_choices:
            key = str(choice.get("id") or choice.get("domainId") or choice.get("domainKey") or "")
            domain = by_key.get(key)
            if not domain:
                continue
            domain_id = domain.get("id")
            field = _reviewed(
                _career_context_items(svc, context_level="domain", context_key=key),
                _rows(lambda: svc.table("domain_certifications").select(
                    "name, body, region, level, gate_reason"
                ).eq("domain_id", domain_id).eq("placement", "gateway")),
            )
            sg_rows = svc.table("domain_subgroups").select(
                "id, label, description, isco_submajor, source_confidence, data_state, skill_sources"
            ).eq("domain_id", domain_id).execute().data or []
            role_rows = svc.table("domain_roles").select(
                "id, role_key, role_name, tier, subgroup_id"
            ).eq("domain_id", domain_id).execute().data or []
            selected_sg_ids = {
                str(item.get("id") or item.get("subgroupId"))
                for item in subgroup_choices
                if item.get("id") or item.get("subgroupId")
            }
            selected_role_keys = {
                str(item.get("id") or item.get("roleKey"))
                for item in role_choices
                if item.get("id") or item.get("roleKey")
            }
            subgroups: list[dict] = []
            for subgroup in sg_rows:
                if str(subgroup.get("id")) not in selected_sg_ids:
                    continue
                area = _reviewed(
                    _career_context_items(
                        svc, context_level="subgroup", context_key=f"{key}|sg:{subgroup.get('isco_submajor')}",
                    ),
                    _rows(lambda: svc.table("domain_certifications").select(
                        "name, body, region, level, gate_reason"
                    ).eq("subgroup_id", subgroup.get("id")).eq("placement", "subgroup")),
                )
                subgroups.append({
                    "id": subgroup.get("id"),
                    "name": subgroup.get("label"),
                    "description": subgroup.get("description"),
                    "skills": [*area["essential"], *area["supplementary"]],
                    "sourceConfidence": subgroup.get("source_confidence"),
                    "dataState": subgroup.get("data_state"),
                    "skillSources": subgroup.get("skill_sources") or {},
                    "tools": area["tools"],
                    "certifications": area["certifications"],
                })
            roles: list[dict] = []
            for role in role_rows:
                if str(role.get("role_key")) not in selected_role_keys:
                    continue
                role_key = str(role.get("role_key"))
                listed = _reviewed(
                    student_role_context_items(svc, role_key, role_key),
                    _rows(lambda: svc.table("role_certifications").select(
                        "name, body, region, level, gate_reason, source"
                    ).eq("role_key", role_key)),
                )
                roles.append({
                    "key": role.get("role_key"),
                    "name": role.get("role_name"),
                    "tier": role.get("tier"),
                    "skills": {"essential": listed["essential"], "supplementary": listed["supplementary"]},
                    "tools": listed["tools"],
                    "certifications": listed["certifications"],
                })
            domains.append({
                "id": domain.get("domain_key"),
                "name": domain.get("name"),
                "matchType": choice.get("matchType") or choice.get("relationship"),
                "intent": choice.get("intent"),
                "sequence": choice.get("sequence"),
                "description": domain.get("description"),
                "skills": list(dict.fromkeys([
                    *_domain_foundation_labels(svc, domain_id), *field["essential"], *field["supplementary"],
                ])),
                "sourceConfidence": domain.get("source_confidence"),
                "dataState": domain.get("data_state"),
                "skillSources": domain.get("foundation_skill_sources") or {},
                "tools": field["tools"],
                "certifications": field["certifications"],
                "subgroups": subgroups,
                "roles": roles,
            })

    university_requirements = (
        path.get("universityRequirements") if isinstance(path.get("universityRequirements"), dict) else {}
    )
    # An undergraduate and somebody who has finished no longer meet entry
    # requirements, and their programme page shows none.
    learner = str(academic.get("userType") or "").lower()
    if (
        programme.get("name") and not (requirements or university_requirements)
        and learner not in {"student", "undergraduate", *_COMPLETED_STUDY}
    ):
        requirements, university_requirements = _published_requirements(svc, programme, university)

    return {
        "studentName": user.get("username") or None,
        "academicContext": academic,
        "subjects": subjects,
        "discoveryDoor": path.get("discoveryDoor"),
        "programme": programme,
        "programmes": path.get("programmes") if isinstance(path.get("programmes"), list) else [],
        "university": {**university, "name": shown_name(university["name"])} if university.get("name") else university,
        "attachedInstitution": attached_institution,
        "requirements": requirements,
        "subjectMatch": path.get("subjectMatch") if isinstance(path.get("subjectMatch"), dict) else {"status": "not_checked"},
        "learningFocus": path.get("learningFocus") if isinstance(path.get("learningFocus"), list) else [],
        "learningPlanSnapshot": plan,
        "accessCode": access_code,
        "domains": domains,
        "universityRequirements": university_requirements,
        "setUpUniversity": {**set_up_university, "name": shown_name(set_up_university["name"])} if set_up_university else {},
        "completedProgramme": set_up_programme.get("name") if learner in _COMPLETED_STUDY else None,
        "programmeIsCompleted": from_set_up and learner in _COMPLETED_STUDY,
        "selectedCounts": {
            "domains": len(domains),
            "subgroups": sum(len(item.get("subgroups") or []) for item in domains),
            "roles": sum(len(item.get("roles") or []) for item in domains),
        },
        "notes": path.get("notes") or [],
    }
