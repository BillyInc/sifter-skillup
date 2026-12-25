from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_10_archive_heritage.json"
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
        "d078-role-archaeology-digging-oer-textbook",
        "Digging into Archaeology: introductory OER textbook with activities",
        "ASCCC Open Educational Resources Initiative / CUNY Manifold",
        "https://cuny.manifoldapp.org/read/digging-into-archaeology/section/f17daac0-b24a-47cc-9ffd-bdacd66ab4ac",
        "book", "beginner", 800,
        "Open textbook contents include archaeological theory and methods, site formation, finding sites, excavation, interpretation, and student activities. The book is CC BY-NC; examples are not Nigeria-specific.",
        "peer-reviewed open educational archaeology textbook", "global", "free",
        "Free online reading. CC BY-NC license; attribution and non-commercial conditions apply to reuse. Link to the original rather than copying it.",
        "CUNY Manifold book page and ASCCC OERI description checked; textbook scope and license checked.",
    ),
    _resource(
        "d078-role-archaeology-openlearn-world-archaeology",
        "World Archaeology: free OpenLearn course",
        "The Open University / OpenLearn",
        "https://www.open.edu/openlearn/history-the-arts/history/world-archaeology",
        "course", "beginner", 801,
        "Free course introducing interpretation of archaeological evidence, with reading and audio/video tracks. Use it for introductory concepts and compare its regional case studies with Nigerian archaeological evidence.",
        "official free university course", "global", "free",
        "Free public course. Audio/video tracks carry CC BY-NC-SA 4.0; other components may have separate rights. Course examples are not Nigeria-specific.",
        "OpenLearn course page and free-access statement checked; media and license notes checked.",
    ),
    _resource(
        "d078-role-archaeology-ife-sungbo-project-video",
        "Ife-Sungbo Archaeological Project: Episode 1, Why digging there",
        "IFRA-Nigeria / Obafemi Awolowo University archaeological project",
        "https://www.youtube.com/watch?v=TF3Rk53GrUM",
        "video", "intermediate", 802,
        "Project video introduces the research setting and reasons for excavation at Ife-Sungbo in Nigeria. Use as a case example, not as a complete excavation manual; playback and captions depend on YouTube.",
        "Nigerian archaeological field-project video", "nigeria", "free",
        "Public YouTube video; no fee indicated. Playback, captions, and regional availability were not independently tested. Do not rehost the video.",
        "Direct video title and project-description metadata checked; playback and captions not independently verified.",
        "medium",
    ),
    _resource(
        "d078-role-archaeology-unn-edem-ani-fieldwork-report",
        "New Excavations at Edem-Ani, Enugu State: 2021 fieldwork report",
        "Journal of Archaeology and Tourism / University of Nigeria, Nsukka",
        "https://jatr.unn.edu.ng/wp-content/uploads/sites/309/2023/02/1.pdf#page=1",
        "document", "advanced", 803,
        "Full report on an undergraduate field school in Enugu State using oral interview, survey, shovel-testing and excavation; inspect the methods, limits, results and Nigerian context rather than treating one site as a national template.",
        "university-hosted Nigerian archaeological fieldwork report", "nigeria", "free",
        "Public PDF available without a stated fee. Copyright and reuse terms remain with the publisher/authors; cite the report and do not redistribute it as an open-licensed textbook.",
        "PDF opened; title, authors, field-school context, methods and study location checked.",
    ),
    _resource(
        "d078-role-archaeology-odate-interactive-textbook",
        "Open Digital Archaeology Textbook: methods, data and interactive notebooks",
        "Open Digital Archaeology Textbook Environment / eCampusOntario",
        "https://o-date.github.io/",
        "tutorial", "advanced", 804,
        "Second/third-year digital archaeology text with browser-based Python or R notebooks and reproducible data workflows. Use after introductory archaeological methods; examples and datasets are not Nigerian-specific.",
        "open digital university textbook with interactive computing notebooks", "global", "free",
        "Free public access; the project states that its materials are Creative Commons licensed. Check individual components before reuse.",
        "Official project page, intended level, notebook format and open-license statement checked.",
    ),
    _resource(
        "d078-role-history-noun-edu760-history-methods",
        "EDU760 History Methods: African and Nigerian historiography units",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/EDU760%20%20History%20Methods.pdf#page=20",
        "document", "advanced", 805,
        "Unit 3, African/Nigerian history and its preservation, including local historians and oral traditions; Unit 4, historiography and objectivity. EDU760 is advanced courseware, not a claim that this is an undergraduate Sociology requirement.",
        "official Nigerian university courseware PDF", "nigeria", "free",
        "Public PDF access through NOUN. NOUN restricts courseware use to educational purposes and prohibits commercial/financial use; copyright remains with the university/authors.",
        "NOUN PDF opened; Unit 3 and Unit 4 contents and Nigerian historiography sections checked.",
    ),
    _resource(
        "d078-role-history-nln-family-history-collection",
        "National Library of Nigeria Repository: Family History collection",
        "National Library of Nigeria",
        "https://nigeriareposit.nln.gov.ng/communities/45ee6605-b3bf-4a03-9619-1d6309cf747c",
        "webpage", "intermediate", 806,
        "Family History category is described by the National Repository as historical information about Nigerians based on personal narration. Treat individual entries as leads; verify provenance and corroborate claims with other records.",
        "official national-library digital repository collection", "nigeria", "dynamic",
        "The public repository category list is visible; the direct collection endpoint did not render in the external verifier. Record-level access, sign-in and fees were not verified and may vary.",
        "National Library category description and direct collection link checked; collection endpoint and record access remain unverified.",
        "medium",
    ),
    _resource(
        "d078-role-family-history-nla-oral-history-video",
        "Capturing Your Family Stories: oral-history learning video",
        "National Library of Australia",
        "https://www.library.gov.au/learn/adults/lifelong-learning/capturing-your-family-stories-oral-history-interviewing",
        "video", "beginner", 807,
        "Step-by-step learning video covers preparation, consent, interviewing, recording, documentation, storage and transcript checking. The module is Australian; adapt its procedures to Nigerian languages, community protocols, participant consent and applicable law.",
        "national-library oral-history instructional video module", "global", "free",
        "Free public learning module. Video is embedded on the National Library of Australia page; reuse rights were not independently checked. Link to the original page.",
        "Official National Library module page and video topics, including consent and transcript verification, checked.",
    ),
    _resource(
        "d078-role-genealogy-nara-start-research",
        "Start Your Genealogy Research: records, guides and workshops",
        "U.S. National Archives and Records Administration",
        "https://www.archives.gov/research/genealogy/start-research",
        "webpage", "beginner", 808,
        "Beginner guide to planning archival genealogy research and identifying record series. The record examples are U.S. federal census, military, immigration, naturalisation and land records; use its search-planning ideas only, not its record claims, for Nigerian research.",
        "official national-archives genealogy research guide", "global", "free",
        "Free public guide and linked workshops. It covers U.S. records and is not a Nigerian genealogy index; external video availability depends on YouTube.",
        "Official NARA guide and linked record categories and video recommendations checked.",
    ),
    _resource(
        "d078-role-palaeography-cambridge-handwriting-course",
        "English Handwriting Online 1500–1700: Cambridge palaeography course",
        "University of Cambridge, Faculty of English",
        "https://www.english.cam.ac.uk/ceres/ehoc/",
        "course", "intermediate", 809,
        "Course lessons, manuscript images, transcription conventions, dating and describing hands, bibliographies and sample transcriptions. It concerns early-modern English manuscripts; it is practice for reading particular scripts, not a guide to Nigerian languages or all Nigerian archival hands.",
        "official university palaeography course", "global", "free",
        "Public online course for study. Cambridge requests that manuscript images and text be used only for the intended purpose and not copied or circulated.",
        "Official Cambridge course page, scope, lessons and manuscript-practice features checked.",
    ),
    _resource(
        "d078-role-palaeography-usc-workshop-video",
        "English and Latin Paleography: introductory workshop",
        "USC Libraries Special Collections",
        "https://www.youtube.com/watch?v=7w4DUdJ4RiI",
        "video", "beginner", 810,
        "Introductory workshop on reading English and Latin documents dated 800–1500 CE. Use its methods as a script-specific exercise and check the script, language, date and provenance of each Nigerian record separately.",
        "university-libraries palaeography workshop video", "global", "free",
        "Public YouTube workshop linked by USC Libraries. Playback, captions and regional availability depend on YouTube; link to the original video.",
        "USC Libraries workshop description and direct video title/URL checked; playback not independently verified.",
        "medium",
    ),
    _resource(
        "d078-role-palaeography-national-archives-tutorial",
        "Palaeography: reading old English handwriting, 1500–1800",
        "The National Archives, United Kingdom",
        "https://www.nationalarchives.gov.uk/education/resources/palaeography/",
        "webpage", "advanced", 811,
        "Practical examples and transcription material for English handwriting dated 1500–1800. The National Archives warns that interactive parts are archived and no longer work; use remaining text/PDF materials only. Its scripts and records are not Nigerian-specific.",
        "official national-archives palaeography guide", "global", "free",
        "Free public page; archived in 2005 and not updated, with some interactive features unavailable. Prefer the current linked reading-old-documents page for additional material.",
        "Official National Archives page and archived-interaction limitation checked.",
        "medium",
    ),
    _resource(
        "d078-role-transcription-uci-oral-history-toolkit",
        "UCI Libraries Oral History Toolkit: transcription and documentation",
        "University of California, Irvine Libraries",
        "https://oralhistory.lib.uci.edu/sites/oralhistory/files/2021-03/The-UCI-Libraries-Oral-History-Toolkit-2021-03-19.pdf#page=20",
        "document", "intermediate", 812,
        "Pages 19–20 cover transcription methods, correcting automated transcripts, interview metadata, time-coding and abstracts. Check proper names and local-language spelling with participants; the toolkit is not Nigeria-specific.",
        "university-library oral-history toolkit PDF", "global", "free",
        "Public PDF access; copyright and adaptation rights remain with UCI Libraries/authors. Link to the original toolkit.",
        "PDF opened; transcription section, guidance on automated transcript correction and metadata template checked.",
    ),
    _resource(
        "d078-role-transcription-library-of-congress-guide",
        "Transcribing Interviews: practical transcript standards",
        "Library of Congress, Veterans History Project",
        "https://www.loc.gov/programs/veterans-history-project/how-to-participate/transcribing-interviews/",
        "webpage", "advanced", 813,
        "Guide explains transcript accuracy, balancing readability with fidelity, preserving original recordings, and transcript/log alternatives. Its project examples are U.S. veterans; the transcription principles need adaptation to Nigerian settings and languages.",
        "official national-library interview transcription guide", "global", "free",
        "Free public guide. U.S. project-specific forms and rights do not automatically apply to Nigerian projects; obtain local consent and permissions.",
        "Official Library of Congress page search result and transcription guidance checked; direct page fetch was unavailable to the verifier.",
        "medium",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:16:archaeology-optional": [
        ("d078-role-archaeology-digging-oer-textbook", "Introductory chapters on archaeological methods, site formation, survey and excavation; use the included review activities."),
        ("d078-role-archaeology-openlearn-world-archaeology", "Free introductory course on interpreting archaeological evidence, with course reading and audio/video tracks."),
        ("d078-role-archaeology-ife-sungbo-project-video", "Nigeria-based Ife-Sungbo project episode showing the research place and rationale for excavation; video playback is external."),
        ("d078-role-archaeology-unn-edem-ani-fieldwork-report", "Read the abstract and field methods for a University of Nigeria student field school using oral interview, survey and excavation."),
        ("d078-role-archaeology-odate-interactive-textbook", "Use the open digital textbook and Python/R notebooks for an advanced follow-on in archaeological data and methods."),
    ],
    "role-item:66:archaeology-essential": [
        ("d078-role-archaeology-digging-oer-textbook", "Introductory chapters on archaeological methods, site formation, survey and excavation; use the included review activities."),
        ("d078-role-archaeology-openlearn-world-archaeology", "Free introductory course on interpreting archaeological evidence, with course reading and audio/video tracks."),
        ("d078-role-archaeology-ife-sungbo-project-video", "Nigeria-based Ife-Sungbo project episode showing the research place and rationale for excavation; video playback is external."),
        ("d078-role-archaeology-unn-edem-ani-fieldwork-report", "Read the abstract and field methods for a University of Nigeria student field school using oral interview, survey and excavation."),
        ("d078-role-archaeology-odate-interactive-textbook", "Use the open digital textbook and Python/R notebooks for an advanced follow-on in archaeological data and methods."),
    ],
    "role-item:1:history-optional": [
        ("d078-role-history-noun-edu760-history-methods", "Unit 3 addresses African/Nigerian history and oral preservation; Unit 4 introduces historiography and objectivity."),
        ("d078-role-national-archives-research-portal", "Official Nigerian archival portal for documentary records and research topics; record-level access may vary."),
        ("d078-role-history-nln-family-history-collection", "National Library category for historical information on Nigerians based on personal narration; use records as leads and corroborate."),
        ("d078-role-family-history-nla-oral-history-video", "Short practical learning module on preserving family stories through oral-history interviews; adapt methods to Nigerian protocols."),
    ],
    "role-item:140:history-essential": [
        ("d078-role-history-noun-edu760-history-methods", "Unit 3 addresses African/Nigerian history and oral preservation; Unit 4 introduces historiography and objectivity."),
        ("d078-role-national-archives-research-portal", "Official Nigerian archival portal for documentary records and research topics; record-level access may vary."),
        ("d078-role-history-nln-family-history-collection", "National Library category for historical information on Nigerians based on personal narration; use records as leads and corroborate."),
        ("d078-role-family-history-nla-oral-history-video", "Short practical learning module on preserving family stories through oral-history interviews; adapt methods to Nigerian protocols."),
    ],
    "role-item:61:analyse-recorded-sources-essential": [
        ("d078-method2-bowen-document-analysis", "Read Bowen’s peer-reviewed method article for document types, evaluation, analysis procedures, benefits and limitations."),
        ("d078-role-history-noun-edu760-history-methods", "Compare oral and written sources and review historiography/objectivity in the Nigerian history units."),
        ("d078-role-national-archives-research-portal", "Locate Nigerian documentary records; authenticate source, provenance, date and context before making claims."),
        ("d078-role-family-history-nla-oral-history-video", "Use the module’s guidance on documentation, transcript review and context when assessing recorded family testimony."),
    ],
    "role-item:105:consult-information-sources-essential": [
        ("d078-role-genealogy-nara-start-research", "Use the beginner guide to plan searches and understand how an archive describes records; its examples are U.S.-specific."),
        ("d078-role-national-archives-research-portal", "Start with the official Nigerian archival search and research-topic portal; record access may vary."),
        ("d078-role-history-nln-family-history-collection", "Browse the National Library’s Nigerian Family History category; verify individual records and corroborate claims."),
        ("d078-role-history-noun-edu760-history-methods", "Review Nigerian historiography and local/traditional history sources in Unit 3 before selecting evidence."),
        ("d078-role-family-history-nla-oral-history-video", "Learn to prepare and document an oral-history source; adapt the Australian module to local protocols."),
    ],
    "role-item:104:genealogy-essential": [
        ("d078-role-genealogy-nara-start-research", "Beginner guide to research planning and archive record types; U.S. record series are not Nigerian records."),
        ("d078-role-history-nln-family-history-collection", "National Library of Nigeria collection of historical information about Nigerians based on personal narration; corroborate entries."),
        ("d078-role-history-noun-edu760-history-methods", "Unit 3 covers family/community history preservation and Nigerian oral traditions; EDU760 is advanced courseware."),
        ("d078-role-family-history-nla-oral-history-video", "Learn consent, preparation, interviewing, documenting and storing family-history interviews; adapt locally."),
        ("d078-role-national-archives-research-portal", "Use Nigerian archival holdings as primary-source leads; check access conditions for each record."),
    ],
    "role-item:131:genealogy-essential": [
        ("d078-role-genealogy-nara-start-research", "Beginner guide to research planning and archive record types; U.S. record series are not Nigerian records."),
        ("d078-role-history-nln-family-history-collection", "National Library of Nigeria collection of historical information about Nigerians based on personal narration; corroborate entries."),
        ("d078-role-history-noun-edu760-history-methods", "Unit 3 covers family/community history preservation and Nigerian oral traditions; EDU760 is advanced courseware."),
        ("d078-role-family-history-nla-oral-history-video", "Learn consent, preparation, interviewing, documenting and storing family-history interviews; adapt locally."),
        ("d078-role-national-archives-research-portal", "Use Nigerian archival holdings as primary-source leads; check access conditions for each record."),
    ],
    "role-item:109:research-family-histories-essential": [
        ("d078-role-genealogy-nara-start-research", "Use the guide to plan a family-history search; its U.S. census, military and land examples do not describe Nigerian records."),
        ("d078-role-history-nln-family-history-collection", "National Library of Nigeria Family History records are based on personal narration; treat them as leads, not proof by themselves."),
        ("d078-role-history-noun-edu760-history-methods", "Study Nigerian oral and local history practices in Unit 3 and compare them with archival and family sources."),
        ("d078-role-family-history-nla-oral-history-video", "Practical family-story interview module on consent, planning, questions, recording and documentation; adapt locally."),
        ("d078-role-national-archives-research-portal", "Explore Nigerian archival holdings and research topics; request or account access may be needed for specific records."),
    ],
    "role-item:35:paleography-optional": [
        ("d078-role-palaeography-cambridge-handwriting-course", "Work through manuscript examples, alphabets, transcription conventions, dating and sample transcriptions for English hands, 1500–1700."),
        ("d078-role-palaeography-usc-workshop-video", "Introductory workshop on medieval English and Latin scripts, 800–1500 CE; apply only to records with matching scripts."),
        ("d078-role-palaeography-national-archives-tutorial", "Read remaining 1500–1800 English handwriting examples and PDFs; some archived interactive features no longer work."),
        ("d078-role-national-archives-research-portal", "Use Nigerian record descriptions to identify actual local source types; the linked script tutorials are not Nigerian-script instruction."),
    ],
    "role-item:113:transcription-methods-optional": [
        ("d078-role-transcription-uci-oral-history-toolkit", "Read the transcription section for manual/automated workflows, checking names and places, metadata, time codes and abstracts."),
        ("d078-role-transcription-library-of-congress-guide", "Use the guidance on transcript accuracy, readability, fidelity and keeping transcripts alongside original recordings; U.S. project forms do not transfer automatically."),
        ("d078-role-family-history-nla-oral-history-video", "Video module discusses transcript correction and documentation of family interviews; adapt to Nigerian languages and participant preferences."),
        ("d078-role-history-nln-family-history-collection", "Use Nigerian family-history narratives as practice material only when access and permissions allow; verify language, consent and provenance."),
        ("d078-role-history-noun-edu760-history-methods", "Unit 3 provides Nigerian context for oral traditions and historical preservation; it is not a detailed transcription manual."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("D078 archive/heritage batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0:
        raise ValueError("D078 archive/heritage batch cannot precede domain closure")
    if inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("D078 archive/heritage batch cannot precede area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("D078 archive/heritage batch target is outside the frozen denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("D078 archive/heritage batch can close role-item candidates only")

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
        raise ValueError("D078 archive/heritage batch has duplicate or previously used resource IDs")
    for resource in RESOURCES:
        if resource["url"] in catalog_urls:
            raise ValueError(f"D078 archive/heritage batch duplicates a source URL: {resource['url']}")
    available_ids = set(catalog) | new_ids
    if any(resource_id not in available_ids for links in TARGET_LINKS.values() for resource_id, _ in links):
        missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available_ids)
        raise ValueError(f"D078 archive/heritage batch references unknown resource IDs: {missing}")

    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        resources = [catalog.get(resource_id) or next(row for row in RESOURCES if row["id"] == resource_id) for resource_id, _ in links]
        if len({resource.get("mediaType") for resource in resources}) < 3:
            raise ValueError(f"D078 archive/heritage bundle lacks three media types: {target_id}")
        if len({resource.get("learningLevel") for resource in resources}) < 2:
            raise ValueError(f"D078 archive/heritage bundle lacks two learning levels: {target_id}")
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

    used_new_resource_ids = {
        resource_id
        for links in TARGET_LINKS.values()
        for resource_id, _ in links
        if resource_id in new_ids
    }
    if used_new_resource_ids != new_ids:
        raise ValueError(f"D078 archive/heritage batch has unused new resources: {sorted(new_ids - used_new_resource_ids)}")

    return {
        "schema_version": 1,
        "batch_id": "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_10_ARCHIVE_HERITAGE",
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
            "closed D078 domain methods, archives and Sociology resource catalogs",
            "closed D078 role resources from batch 1",
        ],
        "targets": ledger_targets,
        "resources": RESOURCES,
    }


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    attachment_count = sum(len(target["resource_links"]) for target in ledger["targets"])
    media_counts = Counter(resource["mediaType"] for resource in ledger["resources"])
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "resource_count": len(ledger["resources"]),
        "attachment_count": attachment_count,
        "media_types": dict(sorted(media_counts.items())),
        "output": str(OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
