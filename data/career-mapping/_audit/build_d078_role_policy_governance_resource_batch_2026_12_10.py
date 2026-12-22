from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_10_z4_policy_governance.json"
ACCESS_DATE = "2026-12-10"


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
    confidence: str = "high",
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
        "accessType": "free",
        "mediaType": media_type,
        "learningLevel": level,
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": url,
        "sourceConfidence": confidence,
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
        "d078-role-policy-openlearn-policy-advocacy-course",
        "Carrying out research for policy and advocacy work",
        "The Open University OpenLearn",
        "https://www.open.edu/openlearn/society-politics-law/carrying-out-research-policy-and-advocacy-work/content-section-0/",
        "course", "intermediate", 860,
        "Course description and learning outcomes; course sections on research design, ethics, empirical research, data analysis and written evidence.",
        "official Open University free course", "global",
        "Free OpenLearn course; account is needed for course activities and a statement of participation. Third-party materials retain their own terms.",
        "Official OpenLearn course page opened; course scope, learning outcomes, level, duration and free access checked.",
    ),
    _resource(
        "d078-role-policy-nass-legislative-process",
        "National Assembly legislative process: bills, scrutiny and committee stages",
        "National Assembly of Nigeria",
        "https://www.nass.gov.ng/themes/newnass/legislative-process.html",
        "webpage", "intermediate", 861,
        "Lawmaking section: drafting and scrutiny; first, second and third readings; committee consideration and report.",
        "official Nigerian National Assembly process page", "nigeria",
        "Public official information page; it summarizes the process and is not legal advice or a substitute for current Acts and Standing Orders.",
        "National Assembly page opened; lawmaking stages, committee scrutiny and official institutional attribution checked.",
    ),
    _resource(
        "d078-role-policy-worldbank-risk-assessment-template",
        "Project Risk Assessment Template: likelihood, impact and mitigation",
        "World Bank Documents & Reports",
        "https://documents1.worldbank.org/curated/en/099031925090533356/pdf/P176570-67932102-7ebe-4acd-b452-06d18c27aa07.pdf#page=47",
        "document", "advanced", 862,
        "Annex II, Project Risk Assessment Template: definitions of probability and impact, risk matrix, project risk table and mitigation fields (PDF pp. 46–48).",
        "World Bank project document PDF", "global",
        "Public PDF. The template is project- and sector-specific; link to the original and do not present it as a universal risk standard.",
        "World Bank PDF opened; Annex II title, likelihood/impact matrix and mitigation fields checked.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:100:maintain-relations-with-local-representatives-optional": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and presentation of evidence"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion, integrity and feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment methods and stakeholder participation"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: What is my role as Citizen in the Entire Budget Process?"),
    ],
    "role-item:101:liaise-with-local-authorities-optional": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; stakeholder inclusion and feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment and participation methods"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: What is my role as Citizen in the Entire Budget Process?"),
    ],
    "role-item:137:good-governance-optional": [
        ("d078-area-pol-openstax-political-science-textbook", "Section 1.3, Political Science: The Systematic Study of Politics"),
        ("d078-area-pol-nilds-legislative-oversight-manual", "Section 5.12, Community Scorecard and Service Oversight"),
        ("d078-role-policy-nass-legislative-process", "Lawmaking: committee consideration, public hearings and amendments"),
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course overview; six-module public-policy problem-solving course"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
    ],
    "role-item:138:government-policy-essential": [
        ("d078-area-pol-openstax-political-science-textbook", "Section 1.3, Political Science: The Systematic Study of Politics"),
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course overview; six-module public-policy problem-solving course"),
        ("d078-role-policy-nass-legislative-process", "National Assembly Processes: Lawmaking"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
        ("d078-area-pol-noun-pol111-elements-political-science", "POL111 courseware, Elements of Political Science"),
    ],
    "role-item:139:government-policy-implementation-optional": [
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course modules on policy problem-solving and evaluation"),
        ("d078-b14-evaluation-ondo-manual", "Printed pp. 9–10; results chain, indicators and monitoring and evaluation"),
        ("d078-area-pol-budget-office-imonitor-portal", "I-Monitor portal: project implementation monitoring"),
        ("d078-area-pol-stanford-policy-evaluation-video", "Module 2, policy-problem analysis and social-program evaluation"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: How can I Monitor the Budget?"),
    ],
    "role-item:145:inspect-government-expenditures-optional": [
        ("d078-area-econ-imf-gfsm-manual", "GFSM 2014 chapters on expense, fiscal statistics and fiscal analysis"),
        ("d078-area-pol-nilds-legislative-oversight-manual", "Manual section 5.12, oversight and community scorecard stages"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: How can I Monitor the Budget?"),
        ("d078-area-pol-plac-nigeria-appropriation-process-video", "Video description: Nigeria's 2026 appropriation process and legislative review"),
    ],
    "role-item:157:liaise-with-local-authorities-essential": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion and stakeholder feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment and participation methods"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: What is my role as Citizen in the Entire Budget Process?"),
    ],
    "role-item:158:liaise-with-local-authorities-optional": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion and feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment and stakeholder participation methods"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: What is my role as Citizen in the Entire Budget Process?"),
    ],
    "role-item:161:maintain-relations-with-local-representatives-optional": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion and feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment and participation methods"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: What is my role as Citizen in the Entire Budget Process?"),
    ],
    "role-item:173:monitor-national-economy-essential": [
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: GDP, prices, exchange rates and monetary series"),
        ("d078-area-econ-noun-principles-macro", "ECO 122 modules on national income, inflation, unemployment and growth"),
        ("d078-area-econ-imf-fiscal-video", "Video: Why Government Finance Statistics Manual?"),
        ("d078-area-econ-core-doing-economics", "Doing Economics project index and applied data activities"),
    ],
    "role-item:21:consider-economic-criteria-in-decision-making-essential": [
        ("d078-area-econ-core-doing-economics", "Project index; applied data-analysis projects"),
        ("d078-area-econ-noun-principles-macro", "ECO 122 modules on macroeconomic concepts and government"),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic series"),
        ("d078-area-econ-imf-fiscal-video", "Video: Why Government Finance Statistics Manual?"),
        ("d078-area-econ-core-data-video", "Video: Why Economics Needs Data"),
    ],
    "role-item:22:develop-economic-policies-essential": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; designing and presenting policy research"),
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course modules on public-policy problems and evaluation"),
        ("d078-area-econ-noun-principles-macro", "ECO 122 modules on macroeconomics and government"),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic series"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
    ],
    "role-item:28:maintain-relations-with-local-representatives-essential": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; evidence for policy proposals"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion and feedback"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community needs assessment and stakeholder participation"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: citizen participation in the budget process"),
    ],
    "role-item:29:maintain-relationships-with-government-agencies-essential": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-role-policy-nass-legislative-process", "Lawmaking: stakeholder consultation and committee consideration"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: participation in the budget process"),
        ("d078-area-pol-oecd-citizen-participation-guidelines", "Participation-process design steps; inclusion, integrity and feedback"),
    ],
    "role-item:36:policy-analysis-optional": [
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; research design, data analysis and written evidence"),
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course modules on public-policy problem-solving"),
        ("d078-area-pol-noun-pol111-elements-political-science", "POL111 courseware, Elements of Political Science"),
        ("d078-area-pol-stanford-policy-evaluation-video", "Module 2, policy-problem analysis and programme evaluation"),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "FAQ: budget preparation, participation and monitoring"),
    ],
    "role-item:56:advise-legislators-essential": [
        ("d078-role-policy-nass-legislative-process", "Lawmaking: drafting, scrutiny, readings and committee consideration"),
        ("d078-area-pol-nilds-legislative-oversight-manual", "Manual section 5.12, committee and community oversight procedures"),
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; research and presentation of policy evidence"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
    ],
    "role-item:57:advise-on-legislative-acts-essential": [
        ("d078-role-policy-nass-legislative-process", "Lawmaking: drafting and scrutiny; readings and committee consideration"),
        ("d078-area-pol-nilds-legislative-oversight-manual", "Legislative Oversight Manual contents and section 5.12"),
        ("d078-role-policy-openlearn-policy-advocacy-course", "Course learning outcomes; policy research and evidence presentation"),
        ("d078-area-pol-noun-pol111-elements-political-science", "POL111 courseware, Elements of Political Science"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
    ],
    "role-item:68:assess-risk-factors-essential": [
        ("d078-role-policy-worldbank-risk-assessment-template", "Annex II: Project Risk Assessment Template; risk matrix and mitigation fields"),
        ("d078-method5-scenario-gov-toolkit", "Futures Toolkit, Scenarios section"),
        ("d078-method5-scenario-finland-video", "Video: Alternative Futures—Participatory Scenario Thinking"),
        ("d078-b14-par-katsina-toolkit", "Printed p. 6; community assessment methods"),
    ],
    "role-item:88:good-governance-optional": [
        ("d078-area-pol-openstax-political-science-textbook", "Section 1.3, Political Science: The Systematic Study of Politics"),
        ("d078-area-pol-nilds-legislative-oversight-manual", "Section 5.12, Community Scorecard and Service Oversight"),
        ("d078-role-policy-nass-legislative-process", "Lawmaking: committee consideration, public hearings and amendments"),
        ("d078-area-pol-stanford-solving-public-policy-problems-course", "Course overview; public-policy problem-solving modules"),
        ("d078-area-pol-lse-public-policy-definition-video", "Video: Defining Public Policy"),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Policy batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Policy batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Policy batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Policy batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_10_POLICY_GOVERNANCE"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Policy batch includes a target that is not open in current role coverage")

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

    catalog_urls = {str(row.get("url") or "") for row in catalog.values()}
    new_ids = {str(row["id"]) for row in RESOURCES}
    if len(new_ids) != len(RESOURCES) or new_ids.intersection(catalog):
        raise ValueError("Policy batch has duplicate or previously used resource IDs")
    for resource in RESOURCES:
        if resource["url"] in catalog_urls:
            raise ValueError(f"Policy batch duplicates an existing source URL: {resource['url']}")
    available = set(catalog) | new_ids
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Policy batch references unknown resource IDs: {missing}")

    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        resources_by_id = {resource_id: catalog.get(resource_id) for resource_id, _ in links}
        resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
        resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource.get("mediaType") for resource in resources}) < 3:
            raise ValueError(f"Policy bundle lacks three media types: {target_id}")
        if len({resource.get("learningLevel") for resource in resources}) < 2:
            raise ValueError(f"Policy bundle lacks two learning levels: {target_id}")
        if not any(resource.get("region") == "nigeria" for resource in resources):
            raise ValueError(f"Policy bundle lacks Nigerian-context evidence: {target_id}")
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

    used_new = {resource_id for links in TARGET_LINKS.values() for resource_id, _ in links if resource_id in new_ids}
    if used_new != new_ids:
        raise ValueError(f"Policy batch has unused source records: {sorted(new_ids - used_new)}")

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
            "closed D078 politics, economics and social-research area resources",
            "closed D078 methods and policy-area resources",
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
