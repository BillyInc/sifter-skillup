from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z12_social_work_practice.json"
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
    source_url: str,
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
        "sourceUrl": source_url,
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
        "d078-role-socialwork-noun-des311-action-research",
        "NOUN DES 311: Research Methodology — Action Research",
        "National Open University of Nigeria",
        "https://www.nou.edu.ng/coursewarecontent/DES%20311.pdf#page=21",
        "document", "beginner", 8,
        "Unit 3.1.1, PDF p.21: action research addresses a problem in a programme, organisation or community and involves people in the setting.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; educational use does not grant redistribution rights.",
        "Official NOUN course guide opened; the action-research definition and its programme, organisation and community scope were checked.",
        "https://www.nou.edu.ng/coursewarecontent/DES%20311.pdf",
    ),
    _resource(
        "d078-role-socialwork-scientific-inquiry-book",
        "Scientific Inquiry in Social Work",
        "Matthew DeCarlo; Open Social Work Education",
        "https://viva.pressbooks.pub/scientificinquiryinsocialwork/",
        "book", "intermediate", 22,
        "Read Chapter 15.3 on action research, then use the research-design chapters to plan, analyse and report a practice-linked study.",
        "open social-work research textbook", "global",
        "Free open textbook under CC BY-NC-SA 4.0; attribution, non-commercial and share-alike terms apply to reuse.",
        "Publisher-hosted book page opened; scope, Chapter 15.3, author and Creative Commons license checked.",
        "https://viva.pressbooks.pub/scientificinquiryinsocialwork/",
    ),
    _resource(
        "d078-role-socialwork-noun-pad402",
        "NOUN PAD 402: Social Welfare Administration in Nigeria",
        "National Open University of Nigeria; course author Fatai Adesina Badru",
        "https://nou.edu.ng/coursewarecontent/PAD402%20Course%20%20%20%20Material-06-11-17.pdf#page=2",
        "document", "beginner", 14,
        "Use the Nigeria-focused modules on social policy, health, education, housing and non-state welfare services; this 2017 guide is foundational, not current law.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; older policy examples should be checked against current Nigerian sources.",
        "Official NOUN PDF opened; title, Nigeria-specific social-welfare scope and course learning outcomes checked.",
        "https://nou.edu.ng/coursewarecontent/PAD402%20Course%20%20%20%20Material-06-11-17.pdf",
    ),
    _resource(
        "d078-role-socialwork-openlearn-introduction",
        "OpenLearn: An Introduction to Social Work",
        "The Open University",
        "https://www.open.edu/openlearn/health-sports-psychology/social-care-social-work/an-introduction-social-work/content-section-0",
        "course", "beginner", 10,
        "Start with social-work values, the practice process, core skills and reflective practice; the examples are UK-contextual and require Nigerian adaptation.",
        "free open university course", "global",
        "Free course content; a free account is needed for tracked progress, quizzes and a statement of participation.",
        "Open University course page checked for free access, introductory level, social-work process and UK context.",
        "https://www.open.edu/openlearn/socialworkhub",
    ),
    _resource(
        "d078-role-socialwork-openlearn-law",
        "OpenLearn: An Introduction to Social Work Law (UK context)",
        "The Open University",
        "https://www.open.edu/openlearn/society-politics-law/an-introduction-social-work-law",
        "course", "intermediate", 12,
        "Use the values-law link and accountability section as a comparative exercise only: the legislation discussed is from the UK, not Nigeria.",
        "free open university course", "global",
        "Free course content can be opened without signing up; it teaches UK law, not Nigerian law. Account features and statement of participation are optional.",
        "Open University page confirms free level-2 course and explicitly states its legislation is UK-contextual.",
        "https://www.open.edu/openlearn/society-politics-law/an-introduction-social-work-law",
    ),
    _resource(
        "d078-role-socialwork-nigeria-council-act",
        "Nigerian Council for Social Work (Establishment) Act, 2022",
        "National Assembly of Nigeria; scanned copy hosted by a third party",
        "https://static1.squarespace.com/static/63438980e505485cb3299aad/t/63f39a35341b0b524962c540/1676909110848/Nigerian%2BCouncil%2Bfor%2BSocial%2BWork%2BAct%2B2022%2BPublication.pdf#page=5",
        "document", "advanced", 35,
        "Study the Act's establishment, standards, registration and professional-conduct provisions; verify current regulations and implementation with the Council or official Gazette.",
        "scanned Nigerian Act copy with National Assembly certification text, hosted outside a government domain", "nigeria",
        "Free PDF scan on third-party hosting, not an official government URL; use for study and verify the current authoritative text and regulations before legal reliance.",
        "The scanned document identifies Act No. 40 of 2022 and contains National Assembly certification text; hosting is third-party and legal currency was not independently certified.",
        "https://lawcarenigeria.com/nigerian-council-for-social-work-establishment-act-2022/",
        "medium",
    ),
    _resource(
        "d078-role-socialwork-nigeria-alternative-care-guidelines",
        "National Guidelines for the Alternative Care of Children in Nigeria",
        "Federal Ministry of Women Affairs; UNICEF Nigeria and SOS Children’s Villages Nigeria",
        "https://www.unicef.org/nigeria/media/9741/file/Nigeria%20Guidelines%20for%20Alternative%20Care%20for%20Children.pdf.pdf#page=70",
        "document", "advanced", 40,
        "Sections 6.2–6.3 cover individual care planning, case reviews, placement monitoring and case closure; Chapter 8 covers monitoring, evaluation and quality improvement.",
        "Nigeria federal ministry guideline, direct PDF hosted by UNICEF Nigeria", "nigeria",
        "Free PDF for reading; the guideline is specific to alternative care for children, not a universal standard for every social-service setting.",
        "Direct PDF opened; FMWA authorship, April 2024 date, case-management workflow and quality-improvement sections checked.",
        "https://www.unicef.org/nigeria/reports/national-guidelines-alternative-care-children-nigeria",
    ),
    _resource(
        "d078-role-socialwork-nigeria-alternative-care-implementation",
        "Implementation Strategy for Nigeria’s National Alternative Care Guidelines",
        "Federal Ministry of Women Affairs; UNICEF Nigeria and SOS Children’s Villages Nigeria",
        "https://www.unicef.org/nigeria/media/9746/file/Implementation%20strategy%20for%20the%20National%20Guidelines.pdf.pdf#page=16",
        "document", "advanced", 50,
        "Use the implementation checklist for committee responsibilities, staff training, facility audit, monitoring, record-keeping and quality assurance; apply only to alternative care.",
        "Nigeria federal ministry implementation strategy, direct PDF hosted by UNICEF Nigeria", "nigeria",
        "Free PDF for reading; its scope is implementation of Nigeria’s alternative-care guidelines, not a universal social-service operating procedure.",
        "Direct PDF opened; FMWA authorship, April 2024 date, implementation sequence, audit and monitoring contents checked.",
        "https://www.unicef.org/nigeria/reports/national-guidelines-alternative-care-children-nigeria",
    ),
    _resource(
        "d078-role-socialwork-ifsw-education-standards",
        "Global Standards for Social Work Education and Training",
        "International Federation of Social Workers and International Association of Schools of Social Work",
        "https://www.ifsw.org/global-standards-for-social-work-education-and-training/",
        "webpage", "advanced", 55,
        "Use the global standards for ethics, field education, research, programme quality and service-user participation; they are an international benchmark, not Nigerian regulation.",
        "international social-work education standards", "global",
        "Free public standards page; use alongside applicable Nigerian law, regulator rules and local professional guidance.",
        "IFSW page opened; joint IFSW/IASSW authorship, 2020 update, education-quality and research standards checked.",
        "https://www.ifsw.org/global-standards-for-social-work-education-and-training/",
    ),
    _resource(
        "d078-role-socialwork-ifsw-ethics",
        "Global Social Work Statement of Ethical Principles",
        "International Federation of Social Workers and International Association of Schools of Social Work",
        "https://www.ifsw.org/global-social-work-statement-of-ethical-principles/",
        "webpage", "intermediate", 56,
        "Review accountability, professional integrity, privacy, confidentiality and ethical use of technology; IFSW says national codes and local situations remain applicable.",
        "international social-work ethical principles", "global",
        "Free public statement; it is an international framework, not a substitute for a current Nigerian code or legislation.",
        "IFSW page opened; approval history and provisions on technology, professional integrity and national codes checked.",
        "https://www.ifsw.org/global-social-work-statement-of-ethical-principles/",
    ),
    _resource(
        "d078-role-socialwork-ifsw-africa-regulation-webinar",
        "IFSW Africa and COSW: Regulation of Social Work in Africa",
        "International Federation of Social Workers Africa and Commonwealth Organisation for Social Work",
        "https://www.youtube.com/watch?v=2XPtomksAjs",
        "video", "intermediate", 30,
        "Watch the 2025 webinar segment featuring Nigeria Association of Social Workers’ president on the 2022 Act; this is a dated discussion, not a current legal-status notice.",
        "professional social-work regulation webinar", "africa",
        "Free public YouTube video, subject to player availability and platform terms; playback was not independently verified.",
        "The IFSW event page identifies the March 2025 webinar, its Nigeria speaker and regulation topic; playback was not independently verified.",
        "https://www.ifsw.org/webinar-highlights-recognition-of-social-work-across-africa/",
    ),
    _resource(
        "d078-role-socialwork-casework-skills-video",
        "Skills and Techniques of Social Case Work",
        "School of Social Work, Roshni Nilaya, Mangaluru",
        "https://www.youtube.com/watch?v=aFq-mOCHbj0",
        "video", "beginner", 20,
        "Practise the introductory casework relationship and skills such as rapport, active listening, observation, questioning and summarising; examples are Indian, not Nigerian.",
        "university social-work lecture video", "global",
        "Free public YouTube lecture, subject to player availability and platform terms; examples are from India and playback was not independently verified.",
        "University School of Social Work attribution, lecturer and indexed lecture description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=aFq-mOCHbj0",
    ),
    _resource(
        "d078-role-socialwork-alliance-case-management-video",
        "The Alliance: Overview of Child Protection Case Management",
        "Alliance for Child Protection in Humanitarian Action, Case Management Task Force",
        "https://www.youtube.com/watch?v=BHPA1XS40Lw",
        "video", "intermediate", 45,
        "Follow the opening module on the case-management process and link it to the Nigeria alternative-care guideline; the video is humanitarian and child-protection specific.",
        "international child-protection case-management training video", "global",
        "Free public YouTube training video, subject to player availability and platform terms; humanitarian examples require local adaptation.",
        "Alliance channel, module title, 2019 publication and linked inter-agency case-management guidance checked; playback was not independently verified.",
        "https://alliancecpha.org/en/alliance-special-sections/child-protection-case-management-resource-hub",
    ),
    _resource(
        "d078-role-socialwork-alliance-case-management-guidelines",
        "Inter-agency Child Protection Case Management Guidelines, Second Edition",
        "Alliance for Child Protection in Humanitarian Action",
        "https://alliancecpha.org/sites/default/files/technical/attachments/Inter-agency%20Child%20Protection%20Case%20Management%20Guidelines_2nd%20Edition_2024.pdf#page=68",
        "document", "expert", 60,
        "Use the 2024 second edition for advanced case-management decision-making, quality response design, supervision and monitoring; its scope is humanitarian child protection.",
        "international inter-agency case-management guidelines PDF", "global",
        "Free direct PDF for reading; do not treat humanitarian guidance as Nigerian law or a substitute for local safeguarding procedures.",
        "Direct 2024 second-edition PDF opened; the case-management and quality-assessment sections were checked.",
        "https://alliancecpha.org/en/alliance-special-sections/child-protection-case-management-resource-hub",
    ),
    _resource(
        "d078-role-socialwork-alliance-case-forms-guide",
        "Child Protection Case Management Forms: Summary Guidance",
        "Alliance for Child Protection in Humanitarian Action, Global Case Management Task Force",
        "https://alliancecpha.org/sites/default/files/technical/attachments/Introduction%20to%20Child%20Protection%20Case%20Management%20Forms.pdf#page=1",
        "document", "advanced", 48,
        "Practise using standard forms to document assessment, decisions, referrals, monitoring and supervision; the forms are for humanitarian child-protection cases.",
        "international case-management forms guidance PDF", "global",
        "Free direct PDF for reading; adapt records and information-sharing to Nigerian law and agency safeguards.",
        "Alliance-hosted November 2024 guidance opened; its purpose, standard-form scope and documentation/monitoring role checked.",
        "https://alliancecpha.org/en/alliance-special-sections/child-protection-case-management-resource-hub",
    ),
    _resource(
        "d078-role-socialwork-unicef-workforce-guidelines",
        "Guidelines to Strengthen the Social Service Workforce for Child Protection",
        "UNICEF and Global Social Service Workforce Alliance",
        "https://www.unicef.org/sites/default/files/2019-05/Guidelines-to-strengthen-social-service-for-child-protection-2019.pdf#page=1",
        "document", "advanced", 58,
        "Study workforce planning, development and support as system-level inputs to safe and effective child-protection services; contextualise recommendations nationally.",
        "international social-service workforce guidance PDF", "global",
        "Free direct UNICEF PDF for reading; recommendations are global and should be adapted to Nigerian institutions and resources.",
        "UNICEF publication page and direct PDF checked; January 2019 publication, workforce scope and planning/developing/supporting framework verified.",
        "https://www.unicef.org/reports/guidelines-to-strengthen-social-service-workforce-for-child-protection-2019",
    ),
    _resource(
        "d078-role-socialwork-gsswa-community-workforce-webinar",
        "Strengthening the Community-Level Social Welfare Workforce",
        "Global Social Service Workforce Alliance and Save the Children",
        "https://www.youtube.com/watch?v=HP2_gjuVzJI",
        "video", "advanced", 57,
        "Review the 2026 webinar’s step-by-step workforce guidance and country analyses; use it for service-system planning rather than individual case decisions.",
        "international social-service workforce webinar", "global",
        "Free public YouTube webinar, subject to player availability and platform terms; playback was not independently verified.",
        "Alliance channel title, date and description checked; webinar covers community-level workforce strengthening and practical guidance.",
        "https://socialserviceworkforce.org/",
    ),
    _resource(
        "d078-role-socialwork-alliance-quality-assessment-framework",
        "Case Management Quality Assessment Framework: English Package",
        "Alliance for Child Protection in Humanitarian Action, Global Case Management Task Force",
        "https://alliancecpha.org/sites/default/files/technical/attachments/qaf_english.zip",
        "practice", "expert", 70,
        "Download and extract the English field-test package, then use its case-file, observation, self-evaluation and feedback tools to assess and improve a case-management system.",
        "direct English ZIP package of case-management quality-assessment tools", "global",
        "Free direct ZIP download; extract the tools before use. The framework is field-test humanitarian guidance, not a Nigerian statutory standard.",
        "The Alliance resource page lists the 662.73 KB English package, version 1 dated 23 August 2019, and describes its system-quality purpose and tools.",
        "https://alliancecpha.org/en/child-protection-online-library/case-management-quality-assessment-framework",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:54:action-research-essential": [
        ("d078-role-socialwork-noun-des311-action-research", "Start with NOUN's Nigeria-focused action-research definition and participant involvement."),
        ("d078-method3-par-reading-toolkit", "Use the community-based participatory action-research toolkit to plan practical inquiry."),
        ("d078-role-socialwork-scientific-inquiry-book", "Advance through social-work research design and Chapter 15.3 on action research."),
        ("d078-b14-par-ncrm-video", "Watch the intermediate participatory data-gathering demonstration and adapt its group exercise locally."),
    ],
    "role-item:154:legal-requirements-in-the-social-sector-essential": [
        ("d078-role-socialwork-openlearn-law", "Compare how law, values and accountability interact; the course uses UK law, not Nigerian statutes."),
        ("d078-role-socialwork-ifsw-africa-regulation-webinar", "Hear the Nigeria-focused professional-regulation discussion, dated March 2025."),
        ("d078-role-socialwork-nigeria-council-act", "Read the Nigerian Council Act itself and verify current rules from the Council or official Gazette."),
        ("d078-role-socialwork-nigeria-alternative-care-guidelines", "Apply the Nigerian child-alternative-care guideline only to its stated legal and service scope."),
        ("d078-role-socialwork-ifsw-ethics", "Use the international ethical framework while identifying the current Nigerian code separately."),
    ],
    "role-item:172:meet-standards-of-practice-in-social-services-essential": [
        ("d078-role-socialwork-openlearn-introduction", "Begin with social-work values, process and reflective practice; adapt UK examples to Nigeria."),
        ("d078-role-socialwork-nigeria-alternative-care-guidelines", "Study the Nigerian practice and care standards for child alternative-care services."),
        ("d078-role-socialwork-nigeria-alternative-care-implementation", "Translate the Nigerian guideline into assigned tasks, training, audit and monitoring."),
        ("d078-role-socialwork-ifsw-education-standards", "Compare local provision with international education, fieldwork and quality benchmarks."),
        ("d078-role-socialwork-ifsw-ethics", "Use the ethical principles alongside current national rules and professional codes."),
        ("d078-role-socialwork-gsswa-community-workforce-webinar", "Extend from individual practice to workforce support and community-level service quality."),
        ("d078-role-socialwork-unicef-workforce-guidelines", "Study advanced workforce-system strategies for planning, development and support."),
    ],
    "role-item:63:apply-problem-solving-in-social-service-optional": [
        ("d078-role-socialwork-openlearn-introduction", "Build foundational social-work process and reflective problem-solving; UK examples need Nigerian adaptation."),
        ("d078-role-socialwork-noun-pad402", "Ground service problems in Nigerian social policy and welfare-administration examples."),
        ("d078-role-socialwork-casework-skills-video", "Practise introductory rapport, listening, observation and questioning skills; examples are Indian."),
        ("d078-role-socialwork-nigeria-alternative-care-guidelines", "Follow Nigerian assessment, care planning, review, referral and case-closure guidance for children."),
        ("d078-role-socialwork-alliance-case-management-video", "Watch a structured humanitarian case-management overview and distinguish it from local requirements."),
        ("d078-role-socialwork-alliance-case-forms-guide", "Practise documenting decisions and follow-up with standard case-management forms."),
        ("d078-role-socialwork-alliance-case-management-guidelines", "Progress to advanced response design and case-management decision-making."),
    ],
    "role-item:64:apply-quality-standards-in-social-services-essential": [
        ("d078-role-socialwork-openlearn-introduction", "Start with introductory practice values and reflection; its practice examples are UK-contextual."),
        ("d078-role-socialwork-nigeria-alternative-care-guidelines", "Use Nigeria's alternative-care standards and its monitoring, evaluation and quality-improvement sections."),
        ("d078-role-socialwork-alliance-case-forms-guide", "Check whether case records capture assessments, decisions, referrals and follow-up."),
        ("d078-role-socialwork-nigeria-alternative-care-implementation", "Apply the Nigerian implementation checklist for audits, inspection, records and monitoring."),
        ("d078-role-socialwork-ifsw-education-standards", "Compare local quality arrangements with the global social-work education standards."),
        ("d078-role-socialwork-ifsw-ethics", "Include accountability, privacy and professional integrity in quality review."),
        ("d078-role-socialwork-gsswa-community-workforce-webinar", "Study system-level workforce support as one contributor to service quality."),
        ("d078-role-socialwork-unicef-workforce-guidelines", "Use the workforce framework to assess organisational capacity and support needs."),
        ("d078-role-socialwork-alliance-case-management-guidelines", "Use advanced quality-response guidance within its humanitarian child-protection scope."),
        ("d078-role-socialwork-alliance-quality-assessment-framework", "Apply the field-test assessment tools to identify strengths, gaps and improvement actions."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Social-work practice batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Social-work practice batch cannot precede domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Social-work practice batch target is outside the frozen denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Social-work practice batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_SOCIAL_WORK_PRACTICE"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Social-work practice batch contains a target not open in current role coverage")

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
        raise ValueError("Social-work practice batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Social-work practice batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Social-work practice batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Social-work practice target has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Social-work practice target has fewer than two learning levels: {target_id}")
        if not any(resource["region"] in {"nigeria", "africa"} for resource in linked_resources):
            raise ValueError(f"Social-work practice target has no Nigerian or African source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Social-work practice target has an empty or overlength locator: {target_id}")
        orders = [resource["sequenceOrder"] for resource in linked_resources]
        if orders != sorted(orders):
            raise ValueError(f"Social-work practice resources are not sequenced from foundations to advanced study: {target_id}")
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
        raise ValueError(f"Social-work practice batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "nigeria_or_africa_specific_source_required": True,
            "all_targets_have_source_locator": True,
            "sequence_order_checked": True,
        },
        "sources_reused_from": [
            "Closed D078 domain-level action-research toolkit and participatory-data-gathering video",
            "NOUN DES311 and PAD402 Nigerian courseware, plus a free social-work research textbook",
            "Federal Ministry of Women Affairs/UNICEF Nigeria alternative-care guidelines and implementation strategy",
            "IFSW/IASSW standards, ethics and Africa regulation webinar",
            "UNICEF, the Alliance and Global Social Service Workforce Alliance training and quality materials",
            "OpenLearn comparative social-work and law courses; UK and Indian examples are labelled",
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
