from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_13_z13_interdisciplinary_foundations.json"
ACCESS_DATE = "2026-12-13"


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
    source_url: str,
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
        "sourceUrl": source_url,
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
        "d078-role-noun-crs173-study-of-religion",
        "NOUN CRS 173: Introduction to the Study of Religion",
        "National Open University of Nigeria (NOUN); course developed by Obafemi Awolowo University and Lagos State University contributors",
        "https://nou.edu.ng/coursewarecontent/CRS%20173.pdf#page=1",
        "document", "beginner", 10,
        "Course guide and Units 1-4 introduce academic approaches, social context, pluralism and the study of religion in Nigeria.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for educational reading; the PDF is copyrighted and must not be redistributed or commercialized without permission.",
        "Official NOUN-hosted PDF opened; course title, contributors, introductory outcomes, approaches and Nigerian/African context checked.",
        "https://nou.edu.ng/coursewarecontent/CRS%20173.pdf#page=2",
    ),
    _resource(
        "d078-role-anth101-cultural-anthropology-course",
        "ANTH 101: Anthropology for Everyone",
        "Michael Wesch and ANTH 101 connected-course contributors",
        "https://anth101.com/",
        "course", "beginner", 20,
        "Use the ten open lessons and ten challenges to practise fieldwork, culture, social structure and comparative perspective.",
        "free connected introductory cultural-anthropology course", "global",
        "Open course content is publicly accessible; the linked textbook and media use CC BY-NC-SA 4.0 terms.",
        "Course home page identifies the free open course, textbook, original videos, podcasts and ten applied challenges.",
        "https://anth101.com/",
    ),
    _resource(
        "d078-role-anth101-cultural-anthropology-book",
        "The Art of Being Human: A Free Cultural Anthropology Textbook",
        "Michael Wesch; ANTH 101",
        "https://anth101.com/book/",
        "book", "beginner", 25,
        "Read the open chapters on fieldwork, culture, social structure, religion and globalization; pair examples with Nigerian cases.",
        "open cultural-anthropology textbook", "global",
        "Free online reading and PDF; CC BY-NC-SA 4.0 requires attribution, non-commercial use and share-alike for adaptations.",
        "Publisher-hosted book page confirms free online text and PDF, chapter structure and CC BY-NC-SA 4.0 license.",
        "https://anth101.com/book/",
    ),
    _resource(
        "d078-role-anth101-fieldwork-video",
        "ANTH 101 Lesson 1: Fieldwork (Video)",
        "Michael Wesch; ANTH 101",
        "https://www.youtube.com/watch?v=cUxn0cyQIJg",
        "video", "beginner", 30,
        "Watch the lesson introduction to fieldwork, participant observation, cultural relativism and questioning assumptions.",
        "direct YouTube lesson video embedded by the open ANTH 101 course", "global",
        "Free public YouTube video subject to player availability and platform terms; playback was not independently verified.",
        "ANTH 101 Lesson One page embeds this video and confirms its fieldwork and participant-observation learning scope.",
        "https://anth101.com/lesson1/",
    ),
    _resource(
        "d078-role-anth101-culture-video",
        "ANTH 101 Lesson 2: The Art of Seeing (Video)",
        "Michael Wesch; ANTH 101",
        "https://www.youtube.com/watch?v=wWLZywu6enY",
        "video", "beginner", 35,
        "Use the lesson video to practise noticing assumptions and interpreting culture at both broad and everyday scales.",
        "direct YouTube lesson video embedded by the open ANTH 101 course", "global",
        "Free public YouTube video subject to player availability and platform terms; playback was not independently verified.",
        "ANTH 101 Lesson Two page embeds this video and describes holistic and reflexive cultural observation.",
        "https://anth101.com/lesson2/",
    ),
    _resource(
        "d078-role-openlearn-religious-diversity-course",
        "OpenLearn: Religious Diversity—Rethinking Religion",
        "The Open University",
        "https://www.open.edu/openlearn/mod/oucontent/view.php?id=68590&intro=1&section=0",
        "course", "intermediate", 30,
        "Study religious studies, lived religion and diversity; its British examples are comparative and must not substitute for Nigerian cases.",
        "free open-university religious-studies course", "global",
        "Free course; a free account is needed for enrolment, progress tracking and a statement of participation. Examples focus on Britain.",
        "OpenLearn course page confirms free 12-hour intermediate level, religious-studies content and its Britain-specific cases.",
        "https://www.open.edu/openlearn/mod/oucontent/view.php?id=68590&intro=1&section=0",
    ),
    _resource(
        "d078-role-harvard-religious-literacy-course",
        "HarvardX: Religious Literacy—Traditions and Scriptures",
        "Harvard Faculty of Arts and Sciences; Harvard Divinity School",
        "https://pll.harvard.edu/course/religious-literacy-traditions-and-scriptures",
        "course", "beginner", 20,
        "Use the free audit course to compare religious diversity, change and social roles; add Nigerian examples from NOUN CRS 173.",
        "university online religious-literacy course with free audit", "global",
        "Harvard lists course auditing as free; verified certificates and edX subscription access are paid. Choose audit, not the free trial.",
        "Harvard course page states free audit, introductory level, four-week format and learning outcomes on religion in social life.",
        "https://pll.harvard.edu/course/religious-literacy-traditions-and-scriptures",
        "mixed",
    ),
    _resource(
        "d078-role-cec-sociology-of-religion-video",
        "CEC: Sociology of Religion (Undergraduate MOOC Video)",
        "Consortium for Educational Communication, University Grants Commission, India",
        "https://www.youtube.com/watch?v=aNSf3bn_IDM",
        "video", "intermediate", 40,
        "Review how beliefs, institutions, interfaith relations and religious diversity shape social life; examples are not Nigerian-specific.",
        "direct video from a verified Indian higher-education consortium channel", "global",
        "Free public YouTube video subject to player availability and platform terms; Indian examples are not Nigerian-specific, and course enrolment or certification is not included.",
        "CEC channel listing identifies an undergraduate Sociology of Religion MOOC and its university instructor; playback was not independently verified.",
        "https://www.youtube.com/watch?v=aNSf3bn_IDM",
    ),
    _resource(
        "d078-role-harvard-religious-literacy-talk-video",
        "Harvard Divinity School: Religious Literacy—What’s at Stake?",
        "Harvard Divinity School; speakers David N. Hempton and Stephen Prothero",
        "https://www.youtube.com/watch?v=lkxRrVbfRjM",
        "video", "advanced", 50,
        "Use this dated public lecture to examine religion in public institutions; pair its US policy discussion with Nigerian evidence.",
        "direct Harvard Divinity School public lecture video", "global",
        "Free public YouTube video subject to player availability and platform terms; recorded in 2013 and not a current policy briefing.",
        "Harvard Divinity School channel listing identifies the lecture, speakers, date and public-policy/religious-literacy focus; playback was not independently verified.",
        "https://www.youtube.com/watch?v=lkxRrVbfRjM",
    ),
    _resource(
        "d078-role-ipsa-political-science-introduction-video",
        "IPSA: Introduction to Political Science (Video)",
        "International Political Science Association; Professor Sukkary",
        "https://www.youtube.com/watch?v=jQK0Xbfel-M",
        "video", "beginner", 300,
        "Start with the discipline’s scope, subfields, everyday relevance and career options before comparing Nigerian institutions and cases.",
        "direct YouTube introductory video embedded by the International Political Science Association", "global",
        "Free public YouTube video subject to player availability and platform terms; published in 2014, so use for discipline basics rather than current facts.",
        "IPSA page identifies the video, Professor Sukkary and its introduction to political science, subdisciplines and career options.",
        "https://www.ipsa.org/na/news/introduction-political-science",
    ),
    _resource(
        "d078-role-northwestern-empirical-methods-political-science",
        "Empirical Methods in Political Science: An Introduction (open textbook)",
        "Northwestern University Libraries; Jean Clipperton, editor",
        "https://emps.northwestern.pub/Clipperton_EMPS.pdf",
        "book", "advanced", 310,
        "Chapters 6-11: surveys, experiments, large/small-N, game theory, networks and machine learning; adapt examples to Nigerian evidence.",
        "university-published open textbook in political-science research methods", "global",
        "Free direct PDF under CC BY-NC 4.0; link to the original and follow its noncommercial reuse terms.",
        "Official Northwestern University Libraries book page, contents and CC BY-NC 4.0 license checked; direct PDF opened.",
        "https://emps.northwestern.pub/",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:4:social-network-analysis-optional": [
        ("d078-network-hanneman-data", "Begin with network boundaries, actors, relations and social-network data."),
        ("d078-network-networkx-tutorial", "Practise building and inspecting a small network with NetworkX."),
        ("d078-b23-ncrm-sna-basics-video", "Watch a social-network-analysis introduction before interpreting measures."),
        ("d078-area-sna-glasgow-intermediate-r-tutorial", "Practise network measures and visualisation in R; basic R knowledge is assumed."),
        ("d078-network-networkx-centrality-docs", "Consult the advanced centrality definitions and algorithm references."),
        ("d078-network-oyo-sna-case", "Study an applied Nigerian health-programme network case from Oyo State."),
    ],
    "role-item:5:sociology-optional": [
        ("d078-society-noun-css111", "Use NOUN's Nigeria-focused introductory sociology course and self-assessment units."),
        ("d078-society-openlearn-social-sciences", "Build a broad beginner foundation in social-science questions and social life."),
        ("d078-society-openstax-intro-sociology", "Read the open textbook definition and scope of sociology."),
        ("d078-society-noun-video", "Watch NOUN's introductory sociology video as a Nigerian-context companion."),
        ("d078-domain-openstax-research-methods", "Connect sociological questions to research design and evidence."),
        ("d078-domain-openlearn-social-science-advanced", "Advance to theoretical questions about what makes social science distinctive."),
    ],
    "role-item:11:religious-studies-optional": [
        ("d078-role-noun-crs173-study-of-religion", "Start with Nigerian academic approaches, social context and religious pluralism."),
        ("d078-role-harvard-religious-literacy-course", "Use the free-audit course for introductory comparative religious literacy."),
        ("d078-role-openlearn-religious-diversity-course", "Study lived religion and diversity; keep the British examples comparative."),
        ("d078-role-cec-sociology-of-religion-video", "Watch an undergraduate lecture on religion, institutions and social life; examples are Indian."),
        ("d078-role-harvard-religious-literacy-talk-video", "Extend to an advanced public-institutions discussion and contrast with Nigerian evidence."),
    ],
    "role-item:14:anthropology-optional": [
        ("d078-b21-observation-ethnography-uva-intro", "Start with the free university lesson on ethnography and observation; pair it with the Nigerian NOUN course guide."),
        ("d078-area-noun-css132-ethnography-pdf", "Read the Nigerian ethnography course guide on culture, social relations and communities."),
        ("d078-role-anth101-cultural-anthropology-course", "Work through the free fieldwork, culture and social-structure lessons and challenges."),
        ("d078-role-anth101-cultural-anthropology-book", "Read the free cultural-anthropology text and relate its cases to Nigerian settings."),
        ("d078-role-anth101-fieldwork-video", "Watch the fieldwork lesson on participant observation and reflexive inquiry."),
        ("d078-role-anth101-culture-video", "Use the lesson video to practise holistic, reflexive observation of culture."),
        ("d078-method2-olcreate-ethnography", "Advance to a critical, reflexive treatment of ethnographic knowledge and positionality."),
    ],
    "role-item:37:political-science-optional": [
        ("d078-role-ipsa-political-science-introduction-video", "Begin with IPSA's overview of the discipline, subfields and careers."),
        ("d078-area-pol-openstax-political-science-textbook", "Read the open text's systematic study of politics and evidence."),
        ("d078-area-pol-noun-pol111-elements-political-science", "Ground introductory concepts in NOUN's Nigerian political-science courseware."),
        ("d078-area-pol-comparative-government-oer-textbook", "Compare political institutions and regimes across cases."),
        ("d078-area-pol-ogp-ai-public-sector-impact-webinar", "Examine an applied public-sector governance case through the OGP webinar."),
    ],
    "role-item:38:politics-optional": [
        ("d078-area-noun-css132-ethnography-pdf", "Use the Nigeria ethnography guide's material on socio-political organisation."),
        ("d078-role-ipsa-political-science-introduction-video", "Use the discipline overview to orient basic questions about power and public life."),
        ("d078-area-pol-openstax-political-science-textbook", "Read the chapter defining politics and political analysis."),
        ("d078-area-pol-noun-pol111-elements-political-science", "Study Nigerian institutions and introductory political concepts in NOUN courseware."),
        ("d078-area-pol-ogp-ai-public-sector-impact-webinar", "Extend to applied governance and public-sector decision-making."),
        ("d078-role-northwestern-empirical-methods-political-science", "Advance to political-science inference and research methods; practise with Nigerian questions and data."),
    ],
    "role-item:45:social-sciences-optional": [
        ("d078-domain-openlearn-social-world-video", "Start with an introductory video on how social sciences examine social life."),
        ("d078-domain-openlearn-social-sciences-course", "Work through social-science questions and interdisciplinary perspectives."),
        ("d078-domain-openstax-sociology-intro", "Use sociology as one concrete example of a social-science discipline."),
        ("d078-domain-nuc-social-sciences-ccmas", "Compare the Nigerian NUC curriculum structure across social-science disciplines."),
        ("d078-domain-openlearn-social-science-advanced", "Advance to theoretical debates about the social in social science."),
    ],
    "role-item:9:politics-essential": [
        ("d078-role-ipsa-political-science-introduction-video", "Begin with a concise discipline overview and questions about political life."),
        ("d078-area-pol-openstax-political-science-textbook", "Study power, institutions and systematic political analysis in an open text."),
        ("d078-area-pol-noun-pol111-elements-political-science", "Anchor political concepts in Nigerian courseware and institutions."),
        ("d078-area-pol-comparative-government-oer-textbook", "Apply comparative concepts to distinguish institutions and political systems."),
        ("d078-area-pol-ogp-ai-public-sector-impact-webinar", "Connect politics to contemporary governance and public-sector policy decisions."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Interdisciplinary foundations require the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Interdisciplinary role resources require domain and area link closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Interdisciplinary foundations batch contains an unknown role target")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Interdisciplinary foundations batch can close role-item candidates only")

    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_13_INTERDISCIPLINARY_FOUNDATIONS"
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Interdisciplinary foundations batch contains a target not open in current role coverage")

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
        raise ValueError("Interdisciplinary foundations batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Interdisciplinary foundations batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Interdisciplinary foundations batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Interdisciplinary target has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Interdisciplinary target has fewer than two learning levels: {target_id}")
        if not any(resource["region"] in {"nigeria", "africa"} for resource in linked_resources):
            raise ValueError(f"Interdisciplinary target has no Nigerian or African source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Interdisciplinary target has an empty or overlength locator: {target_id}")
        orders = [resource["sequenceOrder"] for resource in linked_resources]
        if orders != sorted(orders):
            raise ValueError(f"Interdisciplinary resources are not sequenced foundations to advanced study: {target_id}")
        ledger_targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected["role_ids"],
            "area_ids": expected["area_ids"],
            "quality_review_status": "closed",
            "quality_reviewed_on": (
                "2026-12-29"
                if target_id in {"role-item:14:anthropology-optional", "role-item:38:politics-optional", "role-item:4:social-network-analysis-optional"}
                else ACCESS_DATE
            ),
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
        raise ValueError(f"Interdisciplinary foundations batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "superseded_resource_ids_by_target": {
            "role-item:14:anthropology-optional": ["d078-area-noun-css132-ethnography-video"],
            "role-item:38:politics-optional": ["d078-area-noun-css132-ethnography-video"],
        },
        "target_count": len(ledger_targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(ledger_targets)},
        "resource_standard": {
            "minimum_links_per_target": 3,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 2,
            "nigeria_or_africa_specific_source_required": True,
            "all_targets_have_source_locator": True,
            "sequence_order_checked": True,
        },
        "sources_reused_from": [
            "Closed D078 domain and area catalog: sociology, social network analysis, political science and Nigerian ethnography",
            "NOUN CRS 173: Nigerian academic study of religion and religious pluralism",
            "ANTH 101 open cultural-anthropology book, course and direct lesson videos",
            "HarvardX and OpenLearn religious-literacy courses; British cases are explicitly comparative",
            "CEC undergraduate Sociology of Religion video and Harvard Divinity School public lecture",
            "International Political Science Association introductory video",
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
        "output": str(OUTPUT_PATH.relative_to(AUDIT_DIR.parent.parent.parent)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
