from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z8_planning_management.json"
ACCESS_DATE = "2026-12-12"


def _resource(
    resource_id: str,
    title: str,
    provider: str,
    url: str,
    media_type: str,
    level: str,
    order: int,
    locator: str,
    source_type: str,
    region: str,
    access_terms: str,
    verification: str,
    access_type: str = "free",
) -> dict[str, Any]:
    return {
        "id": resource_id,
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": title,
        "provider": provider,
        "region": region,
        "accessType": access_type,
        "mediaType": media_type,
        "learningLevel": level,
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": url,
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": locator,
            "access_terms": access_terms,
            "accessed_on": ACCESS_DATE,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource(
        "d078-role-plan-noun-fms105-management",
        "NOUN FMS 105: Elements of Management I courseware",
        "National Open University of Nigeria",
        "https://fms.nou.edu.ng/coursewarecontent/FMS%20105%20ELEMENTS%20OF%20MANAGEMENT%201.pdf#page=20",
        "book", "beginner", 910,
        "Courseware units on management principles, organizational goals, Nigerian business and civil service examples, and planning.",
        "official Nigerian university management courseware", "nigeria",
        "Public NOUN courseware for educational use; courseware concepts may be dated and do not replace current law or institutional rules.",
        "Official NOUN-hosted PDF opened; course code, learning units and management-principle scope checked.",
    ),
    _resource(
        "d078-role-plan-noun-bus427-policy-strategy",
        "NOUN BUS 427: Business Policy and Strategy courseware",
        "National Open University of Nigeria",
        "https://fms.nou.edu.ng/coursewarecontent/BUS%20427.pdf#page=4",
        "book", "intermediate", 911,
        "Study units cover organizational policies, policy functions, strategy formulation, corporate strategy and case analysis.",
        "official Nigerian university policy-and-strategy courseware", "nigeria",
        "Public NOUN courseware for educational use; older undergraduate material is conceptual support, not current legal or tax guidance.",
        "Official NOUN-hosted PDF opened; course guide, organizational-policy units and strategy/case-analysis modules checked.",
    ),
    _resource(
        "d078-role-plan-noun-crd407-project-pme",
        "NOUN CRD 407: Project Planning, Management, Monitoring and Evaluation",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/CRD%20407%20%20PROJECT%20PLANNING%20MANAGEMENT%2C%20MONITORING_0.pdf#page=9",
        "book", "intermediate", 912,
        "Course modules on planning, stakeholder analysis, logframes, implementation, monitoring and evaluation methods.",
        "official Nigerian university project-management courseware", "nigeria",
        "Public NOUN courseware for educational use; published in 2017, so use as a conceptual foundation and verify current procedures separately.",
        "Official NOUN PDF opened; 2017 course title, module list and project-cycle topics checked.",
    ),
    _resource(
        "d078-role-plan-pm4ngos-project-dpro-guide",
        "Project DPro: Project Management for Development Professionals Guide",
        "PM4NGOs",
        "https://pm4ngos.org/download/128/english/19367127/project-dpro-guide-pmd-pro-2nd-edition.pdf",
        "book", "intermediate", 913,
        "Free second-edition guide for project teams in development and humanitarian settings; use its tools as adaptable practice frameworks.",
        "official free development-project-management guide", "global",
        "Guide is free under Creative Commons BY-NC; certification exams and some training options are paid separately.",
        "Official PM4NGOs guide page and direct English PDF opened; edition, intended audience and license checked.",
    ),
    _resource(
        "d078-role-plan-pm4ngos-program-dpro-guide",
        "Program DPro: Program Management for Development Professionals Guide",
        "PM4NGOs",
        "https://pm4ngos.org/download/139/english/19367155/program-dpro-guide-english-v-1-6-grayscale.pdf",
        "book", "advanced", 914,
        "Free guide on coordinating program strategy, outcomes and component projects across development-sector organizations.",
        "official free development-program-management guide", "global",
        "Guide is free under Creative Commons BY-NC; certification exams and some training options are paid separately.",
        "Official PM4NGOs Program DPro page and direct English PDF opened; role scope and version 1.6 checked.",
    ),
    _resource(
        "d078-role-plan-pm4ngos-project-dpro-video",
        "Project DPro Foundation: project-management phases",
        "PM4NGOs",
        "https://www.youtube.com/watch?v=T30m6t9WCXw",
        "video", "beginner", 915,
        "Introductory video explains the Project DPro life-cycle phases for development-sector project work.",
        "official development-project-management training video", "global",
        "Public YouTube video; free to watch, subject to YouTube availability and standard platform terms.",
        "PM4NGOs channel attribution, title and indexed video description checked; playback was not independently verified.",
    ),
    _resource(
        "d078-role-plan-perl-nigeria-meal-video",
        "PERL Nigeria: setting up an M&E department in government MDAs",
        "PERL Nigeria",
        "https://www.youtube.com/watch?v=I-THWbL15y8",
        "video", "intermediate", 916,
        "Nigeria-focused how-to on people, processes, tools and institutional conditions for an M&E unit in government.",
        "Nigeria public-sector monitoring-and-evaluation training video", "nigeria",
        "Public YouTube video; free to watch, subject to YouTube availability and standard platform terms.",
        "PERL Nigeria channel attribution, 2022 publication date and indexed description checked; playback was not independently verified.",
    ),
    _resource(
        "d078-role-plan-openlearn-project-management-course",
        "OpenLearn: Project management—the start of the project journey",
        "The Open University",
        "https://www.open.edu/openlearn/money-business/leadership-management/project-management-the-start-the-project-journey/content-section-0",
        "course", "advanced", 917,
        "Free 35-hour course covers feasibility, risk, decision tools, project life cycles and project-manager activities.",
        "open university project-management course", "global",
        "Course content is free and starts without sign-in; a free account is needed for progress tracking, quizzes and a Statement of Participation.",
        "Official OpenLearn course page opened; free access, level, duration, learning outcomes and course sections checked.",
    ),
    _resource(
        "d078-role-plan-openstax-management-basics",
        "OpenStax Introduction to Business 2e: the role of management",
        "OpenStax, Rice University",
        "https://openstax.org/books/introduction-business-2e/pages/6-1-the-role-of-management",
        "book", "beginner", 918,
        "Chapter section introduces management functions, organizational goals and resource allocation with review questions.",
        "open business-management textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; examples are largely US-based and should be adapted to Nigerian organizations.",
        "Official OpenStax chapter and book preface/license opened; management outcomes and license checked.",
    ),
    _resource(
        "d078-role-plan-openstax-planning",
        "OpenStax Introduction to Business 2e: planning and organizational goals",
        "OpenStax, Rice University",
        "https://openstax.org/books/introduction-business-2e/pages/6-2-planning",
        "book", "beginner", 919,
        "Direct chapter on strategic, tactical, operational and contingency planning and how plans support organizational goals.",
        "open business-planning textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; examples are largely US-based and should be adapted to Nigerian organizations.",
        "Official OpenStax chapter opened; planning definitions, types and learning outcomes checked.",
    ),
    _resource(
        "d078-role-plan-openstax-organizing",
        "OpenStax Introduction to Business 2e: organizational structure and policies",
        "OpenStax, Rice University",
        "https://openstax.org/books/introduction-business-2e/pages/6-3-organizing",
        "book", "beginner", 920,
        "Direct chapter on organizational structures, delegation, managerial roles and top-level policy responsibilities.",
        "open organizational-management textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; examples are largely US-based and should be adapted to Nigerian organizations.",
        "Official OpenStax chapter opened; organizing concepts, policy references and learning outcomes checked.",
    ),
    _resource(
        "d078-role-plan-saylor-bus208-management",
        "Saylor BUS208: Principles of Management",
        "Saylor Academy",
        "https://learn.saylor.org/course/bus208",
        "course", "beginner", 921,
        "Free self-paced course on management fundamentals, coordinating work, organizational resources and managerial practice.",
        "free self-paced management course", "global",
        "Course is free; an account and enrollment are needed for full course access, assessments and certificate features.",
        "Official Saylor course page opened; course scope, free access and account/enrollment conditions checked.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-plan-saylor-bus501-strategy",
        "Saylor BUS501: Strategic Management",
        "Saylor Academy",
        "https://learn.saylor.org/course/bus501",
        "course", "advanced", 922,
        "Free capstone course on strategic analysis, goals, strategy formulation, execution, monitoring and adaptation.",
        "free self-paced strategic-management course", "global",
        "Course content and certificate are free; an account and enrollment are needed for full course access and assessments.",
        "Official Saylor course page and syllabus opened; capstone scope, free access and account/enrollment conditions checked.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-plan-hbr-strategy-video",
        "Roger Martin: A Plan Is Not a Strategy",
        "Harvard Business Review",
        "https://www.youtube.com/watch?v=iuYlGRnC7J8",
        "video", "intermediate", 923,
        "Short video distinguishes strategic choices from plans, goals, initiatives and budgets.",
        "free public strategy explainer video", "global",
        "Public YouTube video is free to watch; publisher rights remain with Harvard Business School Publishing and platform terms apply.",
        "Verified HBR channel attribution, speaker credentials, title and indexed chapter description; playback was not independently verified.",
    ),
    _resource(
        "d078-role-plan-ohcsf-pms-policy",
        "Nigeria Federal Public Service: Policy on Performance Management System",
        "Office of the Head of the Civil Service of the Federation",
        "https://ohcsf.gov.ng/wp-content/uploads/2025/09/PMS-Policy.pdf#page=10",
        "document", "advanced", 924,
        "Federal policy links organizational and individual targets with national plans, MTEF, sector strategies and annual appropriation.",
        "official Nigerian federal public-service policy document", "nigeria",
        "Public official PDF; version 1 has a 2022 effective date and applies to the Federal Public Service, not all employers or state services.",
        "Official OHCSF PDF opened; approval, version/effective date, scope and planning linkages checked.",
    ),
    _resource(
        "d078-role-plan-ohcsf-pms-course",
        "Federal Civil Service Online Academy: Performance Management in the Federal Civil Service",
        "Office of the Head of the Civil Service of the Federation",
        "https://academy.ohcsf.gov.ng/course/performance-management-in-the-federal-civil-service-6",
        "course", "beginner", 925,
        "Free four-part course on planning, monitoring and appraisal within the Federal Civil Service PMS framework.",
        "free Nigerian public-service online course", "nigeria",
        "Course is listed as free and includes a certificate; account creation and enrollment are required to access lessons.",
        "Official OHCSF academy course page opened; free status, beginner level, curriculum and enrollment requirement checked.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-plan-national-me-policy",
        "Nigeria National Monitoring and Evaluation Policy",
        "Federal Ministry of Budget and Economic Planning, Federal Republic of Nigeria",
        "https://nationalplanning.gov.ng/wp-content/uploads/2023/02/NPC-MNEP-LATEST.pdf#page=10",
        "document", "advanced", 926,
        "National framework for government and partner-funded policies, strategies, programmes and projects; covers results, monitoring and evaluation.",
        "official Nigerian national monitoring-and-evaluation policy", "nigeria",
        "Public policy dated August 2022; the Ministry reported in October 2026 that review work for the 2027–2032 period is being prepared.",
        "Official Ministry-hosted PDF opened; policy date, federal/subnational scope and planned review announcement checked.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:10:project-management-optional": [
        ("d078-role-plan-openstax-management-basics", "Begin with management roles and basic coordination of people and resources."),
        ("d078-role-plan-noun-crd407-project-pme", "NOUN modules introduce project planning, implementation and M&E in Nigerian organizations."),
        ("d078-role-plan-openlearn-project-management-course", "Work through feasibility, risk, project life cycles and manager activities."),
        ("d078-role-plan-pm4ngos-project-dpro-video", "Watch the introductory Project DPro phases video before reading its guide."),
        ("d078-role-plan-pm4ngos-project-dpro-guide", "Use the free development-sector guide for project tools and lifecycle practice."),
    ],
    "role-item:18:business-management-principles-essential": [
        ("d078-role-plan-noun-fms105-management", "NOUN courseware introduces management principles with Nigerian organization examples."),
        ("d078-role-plan-openstax-management-basics", "Read the beginner overview of management functions and resource allocation."),
        ("d078-role-plan-saylor-bus208-management", "Take the free structured course from management basics through applied practice."),
        ("d078-role-plan-hbr-strategy-video", "Use this short video to distinguish strategic choices from a routine management plan."),
        ("d078-role-plan-saylor-bus501-strategy", "Advance to strategy analysis, formulation, execution and monitoring."),
    ],
    "role-item:20:company-policies-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "NOUN units explicitly cover types, purposes and functions of organizational policies."),
        ("d078-role-plan-openstax-organizing", "Study how organizational structure, delegation and top-level policy responsibilities connect."),
        ("d078-role-plan-saylor-bus208-management", "Build the management foundation for creating workable organizational rules."),
        ("d078-role-plan-ohcsf-pms-policy", "Compare with a Nigerian federal employer policy; its scope is Federal Public Service only."),
        ("d078-role-plan-hbr-strategy-video", "Reflect on how strategic choices differ from writing plans and procedures."),
    ],
    "role-item:23:develop-organisational-policies-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "Use the policy units and self-assessment questions as the Nigeria-based foundation."),
        ("d078-role-plan-openstax-planning", "Connect organizational objectives to policies, procedures and resource plans."),
        ("d078-role-plan-openstax-organizing", "Relate policies to structure, delegation and managerial responsibility."),
        ("d078-role-plan-saylor-bus208-management", "Follow a free structured course on management decisions and organizational practice."),
        ("d078-role-plan-hbr-strategy-video", "Distinguish policy choices from the plans and budgets used to implement them."),
    ],
    "role-item:33:organisational-policies-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "NOUN courseware covers policy types, purposes and management functions."),
        ("d078-role-plan-openstax-organizing", "Review how structures and delegated authority shape organizational policies."),
        ("d078-role-plan-saylor-bus208-management", "Use the free course to connect policy rules with daily management functions."),
        ("d078-role-plan-ohcsf-pms-policy", "Inspect a current Nigerian federal-service example and keep its scope explicit."),
        ("d078-role-plan-hbr-strategy-video", "Use the video to separate strategic direction from implementation plans."),
    ],
    "role-item:46:strategic-planning-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "NOUN units cover corporate strategy, appraisal and strategy formulation."),
        ("d078-role-plan-openstax-planning", "Start with strategic, tactical, operational and contingency planning concepts."),
        ("d078-role-plan-saylor-bus501-strategy", "Advance through analysis, formulation, execution and performance monitoring."),
        ("d078-role-plan-hbr-strategy-video", "Use the strategy-versus-plan distinction to challenge a checklist-only approach."),
        ("d078-role-plan-ohcsf-pms-policy", "Trace how Nigerian Federal Service targets link to national and sector plans."),
        ("d078-role-plan-national-me-policy", "See how Nigerian policy evaluation is connected to public investment and results."),
    ],
    "role-item:77:carry-out-strategic-research-optional": [
        ("d078-role-plan-noun-crd407-project-pme", "Use stakeholder analysis and logframe units to structure evidence for project choices."),
        ("d078-role-plan-national-me-policy", "Review Nigeria's framework for evidence-informed planning and programme evaluation."),
        ("d078-role-plan-perl-nigeria-meal-video", "Watch a Nigeria-focused explanation of M&E people, processes and tools in MDAs."),
        ("d078-role-plan-ohcsf-pms-course", "Practice public-sector planning, monitoring and appraisal through a free course."),
        ("d078-role-plan-saylor-bus501-strategy", "Extend analysis into strategy formulation, execution and monitoring."),
    ],
    "role-item:93:company-policies-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "NOUN units explicitly cover organizational policy types and functions."),
        ("d078-role-plan-openstax-organizing", "Study policy responsibility alongside organizational structure and delegation."),
        ("d078-role-plan-saylor-bus208-management", "Build foundational management knowledge before drafting workplace policies."),
        ("d078-role-plan-ohcsf-pms-policy", "Compare against an official Nigerian Federal Service policy, not a universal company rule."),
        ("d078-role-plan-hbr-strategy-video", "Separate policy direction and strategic choices from plans and budgets."),
    ],
    "role-item:94:develop-organisational-policies-essential": [
        ("d078-role-plan-noun-bus427-policy-strategy", "Read the Nigeria-based policy units and strategy-formulation materials."),
        ("d078-role-plan-openstax-planning", "Connect objectives to policies, procedures and operational plans."),
        ("d078-role-plan-openstax-organizing", "Relate policy ownership to organizational structure and delegated authority."),
        ("d078-role-plan-saylor-bus208-management", "Use the free course to study management decisions and organizational practice."),
        ("d078-role-plan-hbr-strategy-video", "Reflect on the difference between strategic choices and implementation plans."),
    ],
    "role-item:96:government-policy-implementation-optional": [
        ("d078-role-plan-national-me-policy", "Use Nigeria's national framework for monitoring and evaluating policy implementation."),
        ("d078-role-plan-ohcsf-pms-policy", "Study Federal MDA performance alignment and implementation responsibilities."),
        ("d078-role-plan-ohcsf-pms-course", "Practice planning, monitoring and appraisal in the Federal Civil Service framework."),
        ("d078-role-plan-perl-nigeria-meal-video", "Watch the M&E-department how-to for Nigerian government MDAs."),
        ("d078-role-plan-noun-crd407-project-pme", "Use project-cycle and M&E course units to connect plans with implementation."),
    ],
    "role-item:163:manage-government-funded-programmes-optional": [
        ("d078-role-plan-pm4ngos-program-dpro-guide", "Use the program-management guide to coordinate strategy and component projects."),
        ("d078-role-plan-pm4ngos-project-dpro-guide", "Apply project-level tools within the wider programme framework."),
        ("d078-role-plan-noun-crd407-project-pme", "Study Nigerian project planning, logframes, implementation and evaluation units."),
        ("d078-role-plan-national-me-policy", "Ground monitoring and evaluation in Nigeria's public-investment framework."),
        ("d078-role-plan-perl-nigeria-meal-video", "See how M&E departments and tools operate in Nigerian government institutions."),
        ("d078-role-plan-openlearn-project-management-course", "Extend project appraisal, risk and life-cycle knowledge through the free course."),
    ],
    "role-item:164:management-consulting-optional": [
        ("d078-role-plan-noun-fms105-management", "Review Nigerian management foundations across public and private organizations."),
        ("d078-role-plan-noun-bus427-policy-strategy", "Use strategy and case-analysis units to practice structured organizational diagnosis."),
        ("d078-role-plan-openstax-planning", "Strengthen planning analysis before recommending organizational action."),
        ("d078-role-plan-saylor-bus501-strategy", "Develop strategy-analysis, formulation and implementation knowledge."),
        ("d078-role-plan-hbr-strategy-video", "Challenge plan-only recommendations by distinguishing them from strategic choices."),
        ("d078-role-plan-pm4ngos-project-dpro-guide", "Use development-project tools when a consulting engagement concerns project delivery."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Planning batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Planning batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Planning batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Planning batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_PLANNING_MANAGEMENT"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Planning batch includes a target that is not open in current role coverage")

    catalog = _role_resource_catalog(graph)
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if ledger_path.resolve() == OUTPUT_PATH.resolve():
            continue
        prior_ledger = _read_json(ledger_path)
        for resource in prior_ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Prior role resource ID has conflicting URLs: {resource_id}")
            catalog.setdefault(resource_id, resource)

    existing_urls = {str(resource.get("url") or "") for resource in catalog.values()}
    resource_ids = [resource["id"] for resource in RESOURCES]
    resource_urls = [resource["url"] for resource in RESOURCES]
    if len(resource_ids) != len(set(resource_ids)) or set(resource_ids).intersection(catalog):
        raise ValueError("Planning batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Planning batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Planning batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Planning bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Planning bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Planning bundle has no Nigerian source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Planning bundle has an empty or overlength locator: {target_id}")
        ledger_targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected["role_ids"],
            "area_ids": expected["area_ids"],
            "quality_review_status": "closed",
            "quality_reviewed_on": ACCESS_DATE,
            "nigeria_context_required": True,
            "resource_links": [
                {"resource_id": resource_id, "locator": locator}
                for resource_id, locator in links
            ],
        })

    used_new_ids = {
        resource_id
        for links in TARGET_LINKS.values()
        for resource_id, _ in links
        if resource_id in set(resource_ids)
    }
    if used_new_ids != set(resource_ids):
        raise ValueError(f"Planning batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(ledger_targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(ledger_targets)},
        "resource_standard": {
            "minimum_links_per_target": 3,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 2,
            "nigeria_specific_source_required": True,
            "all_targets_have_source_locator": True,
        },
        "sources_reused_from": [
            "official NOUN management, business-policy, and project-management courseware",
            "Nigerian federal performance-management and national M&E publications",
            "PM4NGOs project/program guides and free video resources",
            "OpenStax, Saylor Academy, OpenLearn and Harvard Business Review learning resources",
        ],
        "targets": ledger_targets,
        "resources": RESOURCES,
    }


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "resource_count": len(ledger["resources"]),
        "attachment_count": sum(len(target["resource_links"]) for target in ledger["targets"]),
        "media_types": dict(sorted(Counter(resource["mediaType"] for resource in ledger["resources"]).items())),
        "output": str(OUTPUT_PATH.relative_to(Path.cwd())).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
