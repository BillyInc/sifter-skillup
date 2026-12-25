from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_10_heritage_archive_literature.json"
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
    access_type: str,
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
        "accessType": access_type,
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
        "d078-role-family-noun-law343-family-law-courseware",
        "PPL343 Family Law I: Nigerian family-law courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/LAW%20343%20Family%20law%20I.pdf#page=17",
        "document", "intermediate", 820,
        "Courseware contents include sources and nature of family law, Nigerian court systems, statutory and customary marriage, and legal effects. The courseware was first printed in 2010; use it to understand terminology in historical records, not as current legal advice.",
        "official Nigerian university courseware PDF", "nigeria", "free",
        "Public PDF access through NOUN. The university prohibits commercial/financial use of its e-courseware; link to the original and do not rehost.",
        "NOUN-hosted PDF opened; title, institutional attribution, publication date and relevant contents checked.",
    ),
    _resource(
        "d078-role-family-npc-civil-registration",
        "Civil registration in Nigeria: National Population Commission overview",
        "National Population Commission of Nigeria",
        "https://www.nationalpopulation.gov.ng/civil-registration",
        "webpage", "beginner", 821,
        "Official overview of Nigeria's civil-registration system and birth/death registration. Use it to understand where civil-event records originate; it does not establish that every family event or customary marriage was registered or that records are publicly accessible.",
        "official Nigerian civil-registration agency information page", "nigeria", "free",
        "Public government information page. Record access, proof requirements and fees depend on the applicable authority and record; this is not legal advice.",
        "National Population Commission page checked for responsible agency and stated registration scope.",
    ),
    _resource(
        "d078-role-family-customary-court-records-ifla",
        "Digitising endangered customary court records at OAU: Nigerian archival case study",
        "International Federation of Library Associations and Institutions / Hezekiah Oluwasanmi Library, Obafemi Awolowo University",
        "https://library.ifla.org/2116/1/160-adeagbo-en.pdf#page=2",
        "document", "advanced", 822,
        "Pages 2–3 describe the Yoruba customary-court collection at OAU, its colonial-era dates and records concerning family relations, marriage, inheritance and social life. The collection is historically and regionally bounded; sensitive records may have restricted access.",
        "Nigerian university-library archival digitisation report", "nigeria", "free",
        "Public conference paper PDF. Its descriptions do not grant access to underlying sensitive court files; copyright and reuse rights remain with the publisher/authors.",
        "PDF opened; repository, collection, date range, subject coverage and sensitivity caveat checked.",
    ),
    _resource(
        "d078-role-family-customary-marriage-video",
        "Customary Marriage in Nigeria: practitioner explainer",
        "Mary Odedele, Esq.",
        "https://www.youtube.com/watch?v=-U6idZObZ30",
        "video", "intermediate", 823,
        "A Nigerian legal practitioner discusses dissolution of customary marriage. Use only to recognize terminology and questions for source-checking; procedures vary by applicable custom and jurisdiction, and the video is not legal advice or a substitute for current primary law.",
        "Nigerian practitioner educational video", "nigeria", "free",
        "Public YouTube video; playback, captions and regional access were not independently verified. Do not rehost.",
        "Direct video title, publisher attribution and description checked; playback and captions not independently verified.",
        "medium",
    ),
    _resource(
        "d078-role-manuscript-elsevier-review-course",
        "How to Review a Manuscript: structured reviewer training",
        "Elsevier Researcher Academy",
        "https://origin.researcheracademy.elsevier.com/navigating-peer-review/becoming-peer-reviewer/review-manuscript",
        "course", "intermediate", 824,
        "Interactive 40-minute module on evaluating manuscript sections and writing a clear, constructive review report. Registering for a free account is required; apply the process only when formally invited and competent in the manuscript's subject and methods.",
        "publisher peer-review training module", "global", "dynamic",
        "Free access is listed, but account registration is required. Publisher-specific instruction, not a substitute for the journal's reviewer policy or field-specific standards.",
        "Researcher Academy page checked for module scope, duration, register requirement and learning outcomes.",
    ),
    _resource(
        "d078-role-manuscript-elsevier-review-video",
        "Reviewing a Review Article: focused reviewer training video",
        "Elsevier Researcher Academy",
        "https://www.youtube.com/watch?v=MFEBmw9CN1k",
        "video", "advanced", 825,
        "Video explains what to assess when reviewing a review article, including synthesis and editorial usefulness. The content is specifically about review articles, not a general evaluation rubric for every manuscript type.",
        "publisher peer-review training video", "global", "free",
        "Public YouTube video; playback, captions and regional access were not independently verified. The linked course may require a free account; do not rehost.",
        "Direct video title, publisher attribution and course description checked; playback and captions not independently verified.",
        "medium",
    ),
    _resource(
        "d078-role-manuscript-cope-reviewer-guidelines",
        "COPE Ethical Guidelines for Peer Reviewers",
        "Committee on Publication Ethics",
        "https://publicationethics.org/resources/guidelines/cope-ethical-guidelines-peer-reviewers",
        "document", "advanced", 826,
        "Use the guidance on confidentiality, conflicts of interest, competence, respectful comments and not appropriating unpublished material. Check the current journal instructions as well; COPE provides ethical guidance rather than a field-specific content rubric.",
        "publication-ethics reviewer guideline", "global", "free",
        "Public guideline page. Follow the source's terms and the applicable journal's policy; do not disclose confidential submissions.",
        "COPE page and its stated reviewer-ethics scope checked.",
    ),
    _resource(
        "d078-role-manuscript-nigerian-communication-review-policy",
        "Nigerian Journal of Communication Review: editorial and peer-review policies",
        "Nigerian Journal of Communication Review",
        "https://www.ncommreview.com/policies",
        "webpage", "intermediate", 827,
        "Nigeria-based communication journal policies cover peer review, editorial decisions, corrections, retractions, privacy and responsible authorship. Treat these as an example of one journal's policy, not a universal Nigerian or communication-field standard.",
        "Nigerian scholarly journal editorial policy", "nigeria", "free",
        "Public journal policy page; publication policies can change, so check the journal's current version when reviewing for it.",
        "Journal policy page checked for Nigerian publication context and stated editorial/ethics coverage.",
    ),
    _resource(
        "d078-role-literature-noun-eng113-courseware",
        "ENG113 Introduction to Nigerian Literature I: courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/Eng%20113%20-%20Introduction%20to%20Nigerian%20Literature%20I.pdf?amp=1#page=9",
        "course", "beginner", 828,
        "NOUN courseware traces Nigerian literature from oral forms to written literature, including oral narrative, performance, history and colonial-era writing. Use the unit sequence as a structured introduction; it is a course resource, not a complete literary canon.",
        "official Nigerian university literature courseware", "nigeria", "free",
        "Public PDF access. NOUN prohibits commercial/financial use of its e-courseware; link to the original and do not rehost.",
        "NOUN PDF opened; course title, Nigerian scope and unit sequence checked.",
    ),
    _resource(
        "d078-role-literature-noun-eng113-video-library",
        "ENG113 Introduction to Nigerian Literature I: lesson videos",
        "National Open University of Nigeria Instructional Videos Library",
        "https://videos.nou.edu.ng/product/61",
        "video", "beginner", 829,
        "Course page lists short lessons on oral narrative, oral poetry, performance, Nigerian history and literature, colonialism and the development of Nigerian literature. Streaming availability and captions may vary; use with the courseware rather than as a standalone history.",
        "official Nigerian university instructional video course", "nigeria", "dynamic",
        "Public course page with embedded lessons; playback, captions and any account requirements may vary. Do not rehost video files.",
        "NOUN video-library page checked for course identity, lesson titles and Nigerian-context learning outcomes.",
        "medium",
    ),
    _resource(
        "d078-role-literature-noun-eng114-course-overview",
        "ENG114 Introduction to Nigerian Literature II: course overview",
        "National Open University of Nigeria Digital Asset Management System",
        "https://digital.nou.edu.ng/courses/eng114-introduction-nigerian-literature-0",
        "webpage", "intermediate", 830,
        "Course overview for the follow-on study of Nigerian literature, useful for locating its units and relating literary periods to historical contexts. Course-page media may require browser scripting; use the linked NOUN courseware for sustained study.",
        "official Nigerian university course catalogue page", "nigeria", "dynamic",
        "Public catalogue page; page and media availability can change. NOUN's e-courseware terms apply to linked course materials.",
        "NOUN Digital course page and its course identity checked; embedded-media access not independently verified.",
        "medium",
    ),
    _resource(
        "d078-role-art-history-noun-courseware",
        "Art History and the Development of Nigerian Art: NOUN courseware unit",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ECE%20311_0.pdf#page=212",
        "document", "intermediate", 831,
        "Unit 15 introduces art-history methods and discusses traditional, transitional and modern Nigerian art and selected artists. This is courseware embedded in an education course; use its Nigerian overview critically and supplement it with specialist art-history scholarship.",
        "official Nigerian university courseware PDF", "nigeria", "free",
        "Public PDF. NOUN restricts e-courseware to educational use and prohibits commercial/financial use; link to the source rather than redistributing it.",
        "NOUN PDF pages 212 onward checked for art-history definition, Nigerian-period outline and course context.",
    ),
    _resource(
        "d078-role-art-history-smarthistory-textbook",
        "Reframing Art History: open multimedia textbook",
        "Smarthistory",
        "https://smarthistory.org/reframing-art-history/",
        "book", "beginner", 832,
        "Open multimedia chapters introduce global art-historical interpretation and methods. Use it for comparative framing and visual analysis; its global coverage does not replace Nigerian or community-based interpretation.",
        "open multimedia art-history textbook", "global", "free",
        "Public open textbook; individual media and images have their own rights notices. Link to the source and verify component licenses before reuse.",
        "Smarthistory textbook page checked for open multimedia format and global art-history scope.",
    ),
    _resource(
        "d078-role-art-history-met-nok-terracottas",
        "Nok Terracottas: Nigerian material-culture case study",
        "The Metropolitan Museum of Art, Heilbrunn Timeline of Art History",
        "https://www.metmuseum.org/essays/nok-terracottas-500-b-c-200-a-d",
        "webpage", "intermediate", 833,
        "Curatorial essay on Nok terracotta objects from present-day Nigeria, with historical and material context. The essay notes that much about Nok society remains unknown; do not turn museum interpretation into settled claims about identity or meaning.",
        "museum-curated Nigerian art-history essay", "nigeria", "free",
        "Public museum essay. Image rights and reproduction permissions vary; link to the museum and do not assume images are open licensed.",
        "Met essay checked for site, object scope, cautious interpretation and publication details.",
    ),
    _resource(
        "d078-role-art-history-penn-benin-lecture",
        "Nigeria's Benin Kingdom: art-history lecture",
        "Penn Museum",
        "https://www.youtube.com/watch?v=t4MaBsqbLMw",
        "video", "advanced", 834,
        "Lecture by art historian Kathy Curnow examines Benin court art and political history. It is a scholarly case lecture, not a survey of all Nigerian art; playback, captions and regional availability depend on YouTube.",
        "university-museum art-history lecture video", "nigeria", "free",
        "Public YouTube lecture; playback and captions were not independently verified. Do not rehost.",
        "Penn Museum video title, presenter description and Nigerian Benin focus checked; playback and captions not independently verified.",
        "medium",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:112:family-law-optional": [
        ("d078-role-family-noun-law343-family-law-courseware", "Use the course contents to identify Nigerian family-law concepts and jurisdiction-specific terms; the 2010 courseware is not current legal advice."),
        ("d078-role-family-npc-civil-registration", "Read the official description of Nigeria's civil-registration system; this covers birth and death registration, not all family events."),
        ("d078-role-family-customary-court-records-ifla", "Study the OAU Yoruba customary-court archival case to see how dated records document family relations; access to underlying files is not implied."),
        ("d078-role-family-customary-marriage-video", "Use the Nigerian practitioner explanation to recognize customary-marriage terminology only; verify the historical law and locality independently."),
    ],
    "role-item:122:family-law-optional": [
        ("d078-role-family-noun-law343-family-law-courseware", "Use the course contents to identify Nigerian family-law concepts and jurisdiction-specific terms; the 2010 courseware is not current legal advice."),
        ("d078-role-family-npc-civil-registration", "Read the official description of Nigeria's civil-registration system; this covers birth and death registration, not all family events."),
        ("d078-role-family-customary-court-records-ifla", "Study the OAU Yoruba customary-court archival case to see how dated records document family relations; access to underlying files is not implied."),
        ("d078-role-family-customary-marriage-video", "Use the Nigerian practitioner explanation to recognize customary-marriage terminology only; verify the historical law and locality independently."),
    ],
    "role-item:115:suggest-revision-of-manuscripts-optional": [
        ("d078-role-manuscript-elsevier-review-course", "Work through the structured module on writing constructive, section-by-section review feedback; free registration is required."),
        ("d078-role-manuscript-elsevier-review-video", "Use the video for review-article-specific criteria and compare those criteria with the assigned manuscript type."),
        ("d078-role-manuscript-cope-reviewer-guidelines", "Check confidentiality, conflicts, competence and constructive-comment ethics before making editorial suggestions."),
        ("d078-role-manuscript-nigerian-communication-review-policy", "Compare a Nigerian communication journal's editorial and peer-review rules; these apply to that journal, not universally."),
    ],
    "role-item:119:excavation-techniques-essential": [
        ("d078-role-archaeology-digging-oer-textbook", "Read the OER chapters on site formation, survey and excavation, including the learner activities."),
        ("d078-role-archaeology-openlearn-world-archaeology", "Use this free course for introductory excavation context and interpretation of archaeological evidence."),
        ("d078-role-archaeology-ife-sungbo-project-video", "Observe a Nigerian project's excavation rationale; the video is an example, not a field-safety or authorization manual."),
        ("d078-role-archaeology-unn-edem-ani-fieldwork-report", "Compare the report's Nigerian undergraduate fieldwork methods, recording and limitations."),
        ("d078-role-archaeology-odate-interactive-textbook", "Use the advanced digital textbook for data workflows after supervised archaeological field-method training."),
    ],
    "role-item:141:history-of-literature-optional": [
        ("d078-role-literature-noun-eng113-courseware", "Follow the introductory Nigerian literature units from oral tradition through written literature and colonial-era context."),
        ("d078-role-literature-noun-eng113-video-library", "Watch the short NOUN lesson videos on oral forms, performance, history, colonialism and literary development."),
        ("d078-role-literature-noun-eng114-course-overview", "Use the follow-on course page to locate the intermediate Nigerian-literature units and related courseware."),
    ],
    "role-item:67:art-history-optional": [
        ("d078-role-art-history-noun-courseware", "Read the Nigerian art-history unit as an introductory outline, then verify claims with specialist scholarship."),
        ("d078-role-art-history-smarthistory-textbook", "Use the open textbook's global methods and comparative chapters to structure visual and contextual analysis."),
        ("d078-role-art-history-met-nok-terracottas", "Study this museum-curated Nigerian Nok case and note where the evidence remains uncertain."),
        ("d078-role-art-history-penn-benin-lecture", "Compare a scholarly Benin court-art lecture with Nigerian art-history courseware and local-context sources."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("D078 batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("D078 batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("D078 batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("D078 batch can close role-item candidates only")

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
        raise ValueError("D078 batch has duplicate or previously used resource IDs")
    for resource in RESOURCES:
        if resource["url"] in catalog_urls:
            raise ValueError(f"D078 batch duplicates an existing source URL: {resource['url']}")
    available = set(catalog) | new_ids
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"D078 batch references unknown resource IDs: {missing}")

    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        resources = [catalog.get(resource_id) or next(row for row in RESOURCES if row["id"] == resource_id) for resource_id, _ in links]
        if len({resource.get("mediaType") for resource in resources}) < 3:
            raise ValueError(f"D078 bundle lacks three media types: {target_id}")
        if len({resource.get("learningLevel") for resource in resources}) < 2:
            raise ValueError(f"D078 bundle lacks two learning levels: {target_id}")
        if not any(resource.get("region") == "nigeria" for resource in resources):
            raise ValueError(f"D078 bundle lacks Nigerian-context evidence: {target_id}")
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
        raise ValueError(f"D078 batch has unused new resources: {sorted(new_ids - used_new)}")

    return {
        "schema_version": 1,
        "batch_id": "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_10_HERITAGE_ARCHIVE_LITERATURE",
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
            "closed role archaeology resources in the 2026-12-10 archive/heritage batch",
            "official Nigerian university courseware, archival collections and institutional pages",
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
