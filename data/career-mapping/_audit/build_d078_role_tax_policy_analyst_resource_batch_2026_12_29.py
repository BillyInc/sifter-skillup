from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import (
    AUDIT_DIR,
    GRAPH_PATH,
    ROLE_INVENTORY_PATH,
    _role_resource_catalog,
)


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"
ACCESS_DATE = "2026-12-29"
TARGET_IDS = (
    "role:D078:21:tax-policy-analyst",
    "role-task:d078:tax-policy-analyst",
)

RESOURCES = [
    {
        "id": "d078-role-taxpolicy-nrs-policy-laws-revenue-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Understanding Tax Policy and Tax Laws and their Impact on Revenue Mobilization (Part 1)",
        "provider": "Nigeria Revenue Service (NRS)",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "beginner",
        "sequenceOrder": 10,
        "url": "https://www.youtube.com/watch?v=-ZGCxEvqEL8",
        "sourceUrl": "https://www.youtube.com/watch?v=-ZGCxEvqEL8",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "nrs-tax-policy-laws-revenue-mobilization-video-part-1",
            "source_type": "Nigeria Revenue Service public tax-policy video",
            "locator": "Introductory discussion of how tax policy and tax laws relate to revenue mobilisation, presented by a former FIRS Special Tax Operations Group lead.",
            "access_terms": "Public YouTube video. Recorded in 2022 before the Nigeria Tax Act 2025 took effect; use for conceptual orientation, not current statutory rules. Playback, captions and regional availability can vary; do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "NRS_YouTube_listing_checked_for_title_publisher_and_speaker_topic;_player_playback_not_independently_tested",
        },
    },
    {
        "id": "d078-role-taxpolicy-openstax-elasticity-incidence",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Principles of Economics 2e, section 5.3: elasticity, pricing and tax incidence",
        "provider": "OpenStax / Rice University",
        "region": "global",
        "accessType": "free",
        "mediaType": "book",
        "learningLevel": "intermediate",
        "sequenceOrder": 20,
        "url": "https://openstax.org/books/principles-economics-2e/pages/5-3-elasticity-and-pricing",
        "sourceUrl": "https://openstax.org/books/principles-economics-2e/pages/5-3-elasticity-and-pricing",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "openstax-principles-economics-2e-section-5-3-tax-incidence",
            "source_type": "OpenStax open economics textbook section",
            "locator": "Learning objectives explicitly cover tax incidence; the section explains how demand and supply elasticities distribute a tax burden between consumers and producers.",
            "access_terms": "Free online reading under CC BY-NC-SA; attribution and share-alike conditions apply to reuse or redistribution. Examples are not Nigerian tax law or Nigeria-specific estimates; link to the original and do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "official_OpenStax_section_opened;_tax-incidence_learning_objective_and_explanation_checked",
        },
    },
    {
        "id": "d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "TaxDev and Nigeria’s Federal Ministry of Finance: evidence-based tax policymaking",
        "provider": "Institute for Fiscal Studies and Nigeria Federal Ministry of Finance",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "intermediate",
        "sequenceOrder": 30,
        "url": "https://www.youtube.com/watch?v=10X-vj8EFBg",
        "sourceUrl": "https://ifs.org.uk/news/taxdev-collaborating-federal-ministry-finance-nigeria-use-evidence-tax-policymaking",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "ifs-taxdev-federal-ministry-finance-nigeria-evidence-tax-policy-2026",
            "source_type": "Institute for Fiscal Studies interview with Nigeria Federal Ministry of Finance Tax Policy Division",
            "locator": "The 20 October 2026 IFS page identifies Frank Oshanipin of the Federal Ministry of Finance Tax Policy Division and describes evidence-based analysis, capacity building, implementation and evaluation of Nigeria’s new tax reforms.",
            "access_terms": "Public IFS page and linked YouTube video; no fee is indicated. The video is an interview and not an independent impact evaluation or legal interpretation. Playback, captions and regional availability can vary; do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "IFS_page_and_embedded_YouTube_video_identity_checked;_publication_date_and_Federal_Ministry_tax-policy_affiliation_confirmed;_player_playback_not_independently_tested",
        },
    },
    {
        "id": "d078-role-taxpolicy-nrs-nigeria-tax-act-2025",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Nigeria Tax Act, 2025: NRS-hosted primary legislation",
        "provider": "Nigeria Revenue Service (NRS)",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "advanced",
        "sequenceOrder": 40,
        "url": "https://www.nrs.gov.ng/uploads/NIGERIA_TAX_ACT_2025_ef6bb812a5.pdf#page=1",
        "sourceUrl": "https://www.nrs.gov.ng/uploads/NIGERIA_TAX_ACT_2025_ef6bb812a5.pdf#page=1",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "nrs-nigeria-tax-act-2025-primary-legislation",
            "source_type": "Nigeria Tax Act, 2025, official NRS-hosted statute",
            "locator": "Use the Act’s contents and relevant provisions as primary text for a proposal; compare with the Nigeria Tax Administration Act, regulations and current official guidance. The Act states commencement on 1 January 2026.",
            "access_terms": "Free public PDF hosted by the Nigeria Revenue Service. This is primary legislation, not an explanatory guide or individual tax advice; verify amendments, regulations and current administrative guidance before reliance. No separate reuse licence was verified; link to the source and do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "NRS-hosted_Act_PDF_opened;_title_and_section_203_commencement_date_checked;_current_subordinate_rules_not_inferred",
        },
    },
]

NEW_RESOURCE_LINK_LOCATORS = {
    "role:D078:21:tax-policy-analyst": {
        "d078-role-taxpolicy-nrs-policy-laws-revenue-video": "Begin with the NRS explanation of policy, law and revenue; it predates the 2025 reform and is conceptual only.",
        "d078-role-taxpolicy-openstax-elasticity-incidence": "Learn how market elasticity affects tax burden, then separate that general mechanism from Nigerian law and data.",
        "d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video": "Hear a Federal Ministry of Finance tax-policy official discuss evidence-based analysis and Nigeria’s new reform implementation.",
        "d078-role-taxpolicy-nrs-nigeria-tax-act-2025": "Use this primary Nigerian statute to locate rules under review; verify current amendments and regulations.",
    },
    "role-task:d078:tax-policy-analyst": {
        "d078-role-taxpolicy-nrs-policy-laws-revenue-video": "Start with the relationship between tax policy, law and revenue; the 2022 video is not current statutory guidance.",
        "d078-role-taxpolicy-openstax-elasticity-incidence": "Use the incidence section to reason about who may bear a tax burden; do not import its examples as Nigerian estimates.",
        "d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video": "Use this current Nigerian policy interview to frame analysis, implementation and evaluation questions, not as impact proof.",
        "d078-role-taxpolicy-nrs-nigeria-tax-act-2025": "Read the statute with current guidance; it does not estimate distributional effects.",
    },
}

RESOURCE_ORDER_BY_TARGET = {
    "role:D078:21:tax-policy-analyst": {
        "d078-role-taxpolicy-nrs-policy-laws-revenue-video": 10,
        "d078-role-taxpolicy-openstax-elasticity-incidence": 20,
        "d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video": 30,
        "d078-area-pol-noun-pol111-elements-political-science": 40,
        "d078-area-pol-plac-nigeria-appropriation-process-video": 50,
        "d078-role-taxpolicy-nrs-nigeria-tax-act-2025": 60,
        "d078-area-econ-imf-gfsm-manual": 70,
        "d078-method4-data-nbs-privacy-policy": 80,
        "d078-role-noun-pad810-policy-courseware": 90,
    },
    "role-task:d078:tax-policy-analyst": {
        "d078-role-taxpolicy-nrs-policy-laws-revenue-video": 10,
        "d078-role-taxpolicy-openstax-elasticity-incidence": 20,
        "d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video": 30,
        "d078-area-pol-noun-pol111-elements-political-science": 40,
        "d078-area-pol-plac-nigeria-appropriation-process-video": 50,
        "d078-area-econ-cbn-statistics": 60,
        "d078-area-econ-imf-gfsm-manual": 70,
        "d078-method4-data-nbs-privacy-policy": 80,
        "d078-role-taxpolicy-nrs-nigeria-tax-act-2025": 90,
    },
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    ledger = _read_json(OUTPUT_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Tax-policy resource batch requires the frozen role denominator")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    expected_kinds = {
        "role:D078:21:tax-policy-analyst": "role",
        "role-task:d078:tax-policy-analyst": "role_task_family",
    }
    for target_id, expected_kind in expected_kinds.items():
        expected = inventory_by_id.get(target_id)
        if expected is None or expected.get("source_node_kind") != expected_kind:
            raise ValueError(f"Tax-policy target is outside the frozen role denominator: {target_id}")

    catalog = _role_resource_catalog(graph)
    for prior_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        prior = _read_json(prior_path)
        for resource in prior.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Prior role resource ID has conflicting URLs: {resource_id}")
            catalog.setdefault(resource_id, resource)

    own_resources = {str(row.get("id") or ""): row for row in ledger.get("resources") or []}
    known_urls = {str(row.get("url") or "") for row in catalog.values()}
    known_urls.update(str(row.get("url") or "") for row in own_resources.values())
    for resource in RESOURCES:
        resource_id = str(resource["id"])
        existing = own_resources.get(resource_id)
        if existing:
            if existing != resource:
                raise ValueError(f"Existing tax-policy source metadata changed: {resource_id}")
            continue
        if resource_id in catalog or resource["url"] in known_urls:
            raise ValueError(f"Tax-policy source ID or URL is already catalogued: {resource_id}")
        own_resources[resource_id] = resource
        known_urls.add(str(resource["url"]))

    targets = {str(row["target_id"]): row for row in ledger.get("targets") or []}
    if not set(TARGET_IDS).issubset(targets):
        raise ValueError("Tax-policy targets must remain in their original role-resource ledger")

    for target_id in TARGET_IDS:
        target = targets[target_id]
        expected = inventory_by_id[target_id]
        if target.get("target_name") != expected.get("target_name"):
            raise ValueError(f"Tax-policy target name changed: {target_id}")
        if target.get("nigeria_context_required") is not True:
            raise ValueError(f"Tax-policy target lost its Nigeria-context requirement: {target_id}")
        links = {str(link.get("resource_id") or ""): link for link in target.get("resource_links") or []}
        if len(links) != len(target.get("resource_links") or []):
            raise ValueError(f"Tax-policy target repeats a resource: {target_id}")
        for resource_id, locator in NEW_RESOURCE_LINK_LOCATORS[target_id].items():
            links[resource_id] = {"resource_id": resource_id, "locator": locator}
        sequence_orders = RESOURCE_ORDER_BY_TARGET[target_id]
        if set(links) != set(sequence_orders):
            raise ValueError(f"Tax-policy resource set changed: {target_id}")
        for resource_id, link in links.items():
            link["sequence_order"] = sequence_orders[resource_id]
        target["resource_links"] = sorted(links.values(), key=lambda link: link["sequence_order"])
        target["quality_review_status"] = "closed"
        target["quality_reviewed_on"] = ACCESS_DATE

    ledger["resources"] = [own_resources[resource_id] for resource_id in sorted(own_resources)]
    return ledger


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "target_count": ledger["target_count"],
        "updated_target_ids": list(TARGET_IDS),
        "resource_ids_added": [resource["id"] for resource in RESOURCES],
        "resource_count_in_original_ledger": len(ledger["resources"]),
        "output": str(OUTPUT_PATH.relative_to(Path.cwd())).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
