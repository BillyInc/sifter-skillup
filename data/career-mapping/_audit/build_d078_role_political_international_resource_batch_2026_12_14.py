from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_14_political_international.json"
ACCESS_DATE = "2026-12-14"
BATCH_ID = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_14_POLITICAL_INTERNATIONAL"

EUROPEAN_POLITICAL_STUDIES_IDS = (
    "role-item:118:european-political-studies-optional",
    "role-item:89:european-political-studies-optional",
)
EUROPEAN_INTEGRATION_ID = "role-item:25:european-integration-optional"
FOREIGN_AFFAIRS_ID = "role-item:126:foreign-affairs-optional"
INTERNATIONAL_SECURITY_ID = "role-item:148:international-security-studies-optional"
POLITICAL_CAMPAIGNING_ID = "role-item:87:political-campaigning-optional"


def _resource(
    resource_id: str,
    title: str,
    provider: str,
    url: str,
    media_type: str,
    level: str,
    order: int,
    region: str,
    access_type: str,
    access_terms: str,
    source_type: str,
    verification: str,
    source_url: str | None = None,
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
        "sourceUrl": source_url or url,
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": title,
            "access_terms": access_terms,
            "accessed_on": ACCESS_DATE,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource(
        "d078-role-politics-eu-parliament-short-videos",
        "Short Videos Explaining How the European Parliament Works",
        "European Parliament / European Commission Learning Corner",
        "https://learning-corner.learning.europa.eu/learning-materials/short-videos-explaining-how-european-parliament-works_en",
        "video", "beginner", 10, "europe", "free",
        "Free official learning-corner videos; watch for updated titles and dates because the page may refresh its video collection.",
        "official European Parliament educational video page",
        "The official EU Learning Corner page identifies the resource as video and describes short explainers on Parliament and EU democracy.",
    ),
    _resource(
        "d078-role-politics-eu-democracy-video",
        "Explained: How to Protect European Democracy",
        "European Parliament",
        "https://www.youtube.com/watch?v=q-dwDdrCyqs",
        "video", "intermediate", 20, "europe", "free",
        "Free public European Parliament YouTube video; platform advertising and account prompts may vary.",
        "official European Parliament YouTube video",
        "The verified European Parliament channel identifies this video as an explainer on disinformation, foreign interference and defending elections.",
    ),
    _resource(
        "d078-role-politics-european-parliament-explainer",
        "The European Parliament: An Explainer",
        "European Parliamentary Research Service",
        "https://www.europarl.europa.eu/EPRS/EPRS-Briefing-637936-European-Parliament_US%20explainer-FINAL.pdf",
        "document", "beginner", 30, "europe", "free",
        "Free official PDF briefing; use it for institutional structure and verify later institutional changes against current Parliament materials.",
        "official European Parliamentary Research Service PDF",
        "The EPRS PDF explains Parliament's organization, political groups and decision-making; direct PDF endpoint opened.",
    ),
    _resource(
        "d078-role-politics-europe-in-the-world-textbook",
        "Europe in the World: Open Textbook on EU External Action",
        "EU-RENEW Research and Education Network",
        "https://eu-renew.eu/wp-content/uploads/2026/03/EU-RENEW-Textbook-Europe-in-the-World.pdf",
        "book", "advanced", 40, "global", "free",
        "Free open-access 259-page digital textbook with no registration or paywall; print copies may have separate costs.",
        "EU-funded Jean Monnet policy-network open textbook PDF",
        "The project page confirms undergraduate and early-postgraduate audiences, free download, open access and chapters on EU external action.",
        "https://eu-renew.eu/textbook/",
    ),
    _resource(
        "d078-role-politics-eu-international-affairs-mooc",
        "The European Union and International Affairs MOOC",
        "EU-RENEW Research and Education Network",
        "https://eu-renew.eu/mooc/",
        "course", "intermediate", 50, "global", "mixed",
        "Self-paced four-week MOOC is free to audit; a certificate is paid. The accompanying textbook is separately free and open access.",
        "official open course page for EU external action",
        "The project page specifies self-paced duration, free auditing, paid certificate option and the companion open textbook.",
    ),
    _resource(
        "d078-role-politics-european-parliament-roleplay",
        "Virtual Role-Play Game of the European Parliament",
        "European Parliament Learning Corner",
        "https://learning-corner.learning.europa.eu/learning-materials/virtual-role-play-game-european-parliament_en",
        "practice", "intermediate", 60, "europe", "free",
        "The online role-play and facilitator materials are free; group play requires internet access and works best with a facilitator.",
        "official European Parliament interactive learning game",
        "The official page describes a free, roughly 60-minute Parliament simulation with debate, negotiation and voting.",
    ),
    _resource(
        "d078-role-politics-european-citizens-initiative-toolkit",
        "European Citizens' Initiative Educational Toolkit",
        "European Commission",
        "https://citizens-initiative.europa.eu/eci-school/eci-educational-toolkit_en",
        "practice", "advanced", 70, "europe", "free",
        "Free multilingual learning toolkit with a downloadable student pack; use it as a structured participation exercise, not as a Nigerian legal guide.",
        "official European Commission civic-education toolkit",
        "The page describes a student pack, educational activities and direct EU source materials about democratic participation.",
    ),
    _resource(
        "d078-role-politics-european-election-results-data",
        "European Parliament Election Results: Downloadable Data",
        "European Parliament",
        "https://results.elections.europa.eu/en/tools/download-datasheets/",
        "dataset", "advanced", 80, "europe", "free",
        "Public election data are downloadable in structured formats; check election year, coverage and accompanying data signatures before analysis.",
        "official European Parliament election-results dataset page",
        "The official results portal provides downloadable election data for European elections since 1979 in multiple formats.",
    ),
    _resource(
        "d078-role-politics-eurobarometer-data",
        "Eurobarometer Public-Opinion Survey Data",
        "European Commission and European Parliament",
        "https://eurobarometer.europa.eu/",
        "dataset", "expert", 90, "europe", "free",
        "Public survey results and datasets; check questionnaire, field dates, sampling, weighting and comparability before interpreting trends.",
        "official EU inter-institutional public-opinion survey and data portal",
        "The official portal identifies the inter-institutional Eurobarometer dataset collection and public-opinion survey records.",
    ),
    _resource(
        "d078-role-politics-european-parliament-political-groups",
        "Political Groups in the European Parliament",
        "European Parliament",
        "https://www.europarl.europa.eu/about-parliament/en/organisation-and-rules/organisation/political-groups",
        "webpage", "intermediate", 100, "europe", "free",
        "Free official institutional page; group composition and names change across parliamentary terms.",
        "official European Parliament political-groups reference page",
        "The Parliament page lists the political groups and links to their current institutional profiles.",
    ),
    _resource(
        "d078-role-politics-noun-nigeria-foreign-policy-videos",
        "INR391 Nigeria's Foreign Policy: NOUN Lesson Videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/node/5538",
        "video", "beginner", 10, "nigeria", "mixed",
        "The NOUN page lists short lesson videos and displays Login/Register; playback was not verified without an account. Link out only; do not copy or host the videos.",
        "official Nigerian university instructional-video course page",
        "The NOUN page identifies INR391 and lists videos on foreign-policy history, determinants, implementation and Nigeria's peace-and-security role.",
    ),
    _resource(
        "d078-role-politics-noun-pol854-guide",
        "POL854 Foreign Policy Analysis and Nigeria's External Relations",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/POL%20854.pdf",
        "document", "intermediate", 40, "nigeria", "free",
        "The official NOUN course-guide PDF is directly accessible; examples are partly historical, so validate present policy and current legal claims against current sources.",
        "official Nigerian university courseware PDF",
        "The NOUN PDF identifies POL854 and contains units on Nigeria's foreign-policy analysis, objectives and external relations.",
    ),
    _resource(
        "d078-role-politics-nigeria-4d-foreign-policy",
        "Nigeria's 4D Foreign Policy Framework",
        "Federal Ministry of Foreign Affairs, Nigeria",
        "https://foreignaffairs.gov.ng/policy/",
        "webpage", "beginner", 20, "nigeria", "free",
        "Free current government policy page; treat it as the Ministry's official self-description, not independent evaluation or neutral evidence of outcomes.",
        "official Nigerian Ministry of Foreign Affairs policy page",
        "The Ministry page describes the 4D framework and constitutional foreign-policy objectives.",
    ),
    _resource(
        "d078-role-politics-niia-foreign-policy-lecture-report",
        "NIIA Foreign Policy Lecture: Relevance of the UN in World Order",
        "Nigerian Institute of International Affairs",
        "https://niia.gov.ng/wp-content/uploads/2025/11/FP-LECTURE-SERIES-Prof-Tijani-Bande.pdf",
        "document", "intermediate", 50, "nigeria", "free",
        "Free report from an NIIA lecture; use it as an institutional event record and compare its claims with research and primary policy documents.",
        "official Nigerian foreign-policy institute lecture report PDF",
        "The NIIA report identifies its 2025 foreign-policy lecture on the UN's role in world order and Nigeria's diplomacy and peacekeeping.",
        "https://niia.gov.ng/report-on-the-2nd-foreign-policy-lecture/",
    ),
    _resource(
        "d078-role-politics-niia-foreign-policy-news-video",
        "Nigeria's Foreign Policy Faces Global Reassessment",
        "News Central TV",
        "https://www.youtube.com/watch?v=AdovkAgLyXs",
        "video", "intermediate", 60, "nigeria", "free",
        "Free YouTube news report from an NIIA lecture event; it is short editorial coverage, not a full lecture or substitute for primary sources.",
        "verified Nigerian news-channel video report of an NIIA lecture",
        "The verified News Central channel describes this report as coverage of NIIA's foreign-policy lecture on Nigeria's global role.",
    ),
    _resource(
        "d078-role-politics-nigeria-foreign-policy-open-article-2023",
        "Nigeria's Foreign-Policy Role in Africa's Development, 2010–2022",
        "People Centred: The Journal of Development Administration / African Journals Online",
        "https://jda.africasocialwork.net/wp-content/uploads/2023/12/832-An-Appraisal-of-Nigerias-Foreign-Policy-Role-in-Africas-Development-2010-2022.pdf",
        "document", "advanced", 90, "nigeria", "free",
        "Open-access article under CC BY-NC 4.0; cite the authors, do not reuse commercially, and keep the article's 2010–2022 study period visible.",
        "peer-reviewed open-access Nigerian foreign-policy research article PDF",
        "The journal PDF identifies the article, University of Nigeria author affiliation, 2010–2022 scope and CC BY-NC 4.0 terms.",
        "https://www.ajol.info/index.php/jda/article/view/261256",
    ),
    _resource(
        "d078-role-politics-nigeria-foreign-policy-open-article-2025",
        "Assessing Nigeria's Foreign Policy: First Two Years of the Tinubu Administration",
        "African Journal of Politics and Administrative Studies / African Journals Online",
        "https://www.ajol.info/index.php/ajpas/article/view/311953",
        "document", "expert", 100, "nigeria", "free",
        "Open-access 2025 article page with PDF download and CC BY 4.0 terms; treat it as a scholarly argument, not settled consensus, and check its period and evidence.",
        "open-access Nigerian foreign-policy research article page",
        "The AJOL record identifies a 2025 open-access article, its authors, two-year policy scope and CC BY 4.0 license.",
    ),
    _resource(
        "d078-role-politics-openlearn-introducing-ir",
        "Introducing International Relations",
        "Open University OpenLearn",
        "https://www.open.edu/openlearn/society-politics-law/introducing-international-relations/content-section-0",
        "course", "beginner", 30, "global", "free",
        "Free OpenLearn course adapted from an undergraduate Open University module; optional progress and badges may require a free account.",
        "free Open University online introductory course",
        "The OpenLearn course page identifies undergraduate source material and a free course under a Creative Commons license.",
    ),
    _resource(
        "d078-role-security-un-peacekeeping-video",
        "UN Peacekeeping: How Do They Decide to Start a New Mission?",
        "United Nations Department of Peace Operations",
        "https://www.youtube.com/watch?v=MiubA5lY2FY",
        "video", "beginner", 10, "global", "free",
        "Free official UN YouTube explainer; use it for UN mandate basics, not as operational training or a substitute for Security Council mandates.",
        "official United Nations educational video",
        "The verified UN channel identifies the speaker as a Department of Peace Operations communications lead explaining how missions are authorized.",
    ),
    _resource(
        "d078-role-security-noun-pcr417-courseware",
        "PCR417 International Relations and Security",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/PCR%20417%20International%20Relations%20and%20Security.pdf",
        "document", "intermediate", 40, "nigeria", "free",
        "Free official NOUN courseware PDF; use as a Nigerian undergraduate foundation and verify contemporary legal, policy and conflict claims with current primary sources.",
        "official Nigerian university course guide PDF",
        "The NOUN PDF identifies PCR417 as an undergraduate course on international relations and security and outlines its unit structure.",
    ),
    _resource(
        "d078-role-security-unodc-public-organized-crime-course",
        "UNODC Public eLearning: Organized Crime",
        "United Nations Office on Drugs and Crime",
        "https://www.unodc.org/elearning/en/courses/public.html",
        "course", "intermediate", 50, "global", "mixed",
        "The public course is free after self-registration; access requires an email account and platform login. Restricted institutional courses are not included.",
        "official UNODC public self-paced course catalogue",
        "UNODC states that public-area self-paced modules are free after registration and lists a 90-minute organized-crime course.",
    ),
    _resource(
        "d078-role-security-unodc-tertiary-organized-crime-modules",
        "UNODC University Teaching Modules on Organized Crime",
        "United Nations Office on Drugs and Crime Education for Justice Initiative",
        "https://sherloc.unodc.org/cld/en/education/tertiary/organized-crime.html",
        "document", "expert", 80, "global", "free",
        "Free open-source teaching modules for tertiary education; materials are designed for teaching and adaptation, so follow the stated reuse terms and attribute sources.",
        "UNODC tertiary teaching-module collection",
        "The UNODC page describes multidisciplinary tertiary modules on organized crime, international cooperation and criminal-justice responses.",
    ),
    _resource(
        "d078-role-security-unssc-pki-fundamentals-non-un",
        "Peacekeeping-Intelligence Fundamentals for Non-UN Learners",
        "United Nations System Staff College / UN SDG:Learn",
        "https://www.unsdglearn.org/courses/peacekeeping-intelligence-fundamentals-non-un/",
        "course", "advanced", 100, "global", "mixed",
        "Course is free and open to non-UN learners; registration is needed. It concerns peacekeeping-intelligence within UN mandates, not clandestine or general law-enforcement intelligence.",
        "official UN-system self-paced course listing for non-UN audiences",
        "The UN SDG:Learn listing marks the course free, self-paced and advanced and describes its UN peacekeeping scope.",
    ),
    _resource(
        "d078-role-security-uncclearn-climate-security-course",
        "Climate Change, Peace and Security: Integrated-Lens Course",
        "UN CC:Learn, UN Women, UNEP and UN Climate Security Mechanism",
        "https://www.uncclearn.org/courses/climate-change-peace-and-security-understanding-climate-related-security-risks-through-an-integrated-lens/",
        "course", "intermediate", 60, "global", "free",
        "Free self-paced course; check current enrolment and any account requirements. It covers climate-related security analysis, not a general criminology or conflict-causality course.",
        "UN system online course on climate-related peace and security risks",
        "The course page describes analysis of climate, peace and security interlinkages and conflict-prevention approaches.",
    ),
    _resource(
        "d078-role-security-human-security-open-textbook",
        "Human Security in World Affairs: Problems and Opportunities",
        "BCcampus Open Education and University of Northern British Columbia",
        "https://www.opentextbc.ca/humansecurity/open/download?type=pdf",
        "book", "advanced", 70, "global", "free",
        "Open textbook is free to read and download; print copies may cost money. Its human-security lens is interdisciplinary and comparative, not Nigeria-specific.",
        "university-published open textbook PDF",
        "The publisher identifies a freely available open textbook used from senior undergraduate level and above.",
        "https://humansecurity.opened.ca/textbook-of-human-security/",
    ),
    _resource(
        "d078-role-politics-inec-party-regulations-2026",
        "Regulations and Guidelines for Political Parties, 2026",
        "Independent National Electoral Commission, Nigeria",
        "https://inecnigeria.org/documents/parties/Regulations-and-Guidelines-2026_UPDATED.pdf",
        "document", "beginner", 40, "nigeria", "free",
        "Free official 2026 INEC PDF; election law and timetables can change, so check the current INEC version before any practical use.",
        "official Nigerian election-regulator political-party regulations PDF",
        "The INEC PDF contains current party and campaign rules, including rallies, campaign timing, finance and compliance obligations.",
    ),
    _resource(
        "d078-role-politics-inec-party-documents",
        "INEC Political Party Documents and Current Guidelines",
        "Independent National Electoral Commission, Nigeria",
        "https://inecnigeria.org/parties/documents",
        "webpage", "beginner", 30, "nigeria", "free",
        "Free official documents page; it is a changing index, so select and retain the dated document that applies to the election being studied.",
        "official INEC political-party regulatory-document page",
        "The page identifies current statutory regulations, guidelines and political-party documents issued by INEC.",
    ),
    _resource(
        "d078-role-politics-ndi-campaign-skills-101",
        "Campaign Skills 101: NDI Planning and Research Handouts",
        "National Democratic Institute",
        "https://ndi.org/dcc-campaign101",
        "webpage", "beginner", 20, "global", "free",
        "Free NDI resource page with campaign-planning materials and worksheets; its examples are comparative, not Nigerian legal or election guidance.",
        "NDI campaign-skills training resource page",
        "The NDI page lists campaign research, voter contact, budget, timeline and plan templates.",
    ),
    _resource(
        "d078-role-politics-ndi-campaign-skills-handbook",
        "Campaign Skills Handbook",
        "National Democratic Institute",
        "https://www.ndi.org/sites/default/files/Campaign%20Skills%20Handbook_EN.pdf",
        "book", "intermediate", 50, "global", "free",
        "Free NDI handbook PDF; the material is older and international/comparative. Use it for planning foundations, not current Nigerian law or current platform practices.",
        "NDI campaign-training handbook PDF",
        "The NDI PDF identifies an 11-module handbook for campaign research, strategy, messaging and planning.",
    ),
    _resource(
        "d078-role-politics-ndi-research-strategy-module",
        "Campaign Skills Module 3: Research, Strategy and Targeting",
        "National Democratic Institute",
        "https://www.ndi.org/sites/default/files/Module%203_Research%2C%20Strategy%20and%20Targeting_EN.pdf",
        "document", "intermediate", 60, "global", "free",
        "Free NDI training PDF; apply its research structure with lawful, consent-aware and non-discriminatory data practices, and localize all examples.",
        "NDI campaign research and strategy training module PDF",
        "The NDI module covers campaign research, strategic choices and targeting as a structured training unit.",
    ),
    _resource(
        "d078-role-politics-ndi-campaign-planning-trainer-guide",
        "Campaign Skills Trainer's Guide: Campaign Planning Module",
        "National Democratic Institute",
        "https://www.ndi.org/sites/default/files/sites/default/files/Campaign-Skills-Trainers-Guide-ENG_1.pdf",
        "document", "advanced", 80, "global", "free",
        "Free training-guide PDF; it is an older comparative resource and should be adapted to current law, local political context and ethical practice.",
        "NDI campaign-planning trainer guide PDF",
        "The NDI guide's campaign-planning module covers goals, strategy, timing, budgets, staffing and resource management.",
    ),
    _resource(
        "d078-role-politics-idea-political-finance-handbook",
        "Funding of Political Parties and Election Campaigns: Political Finance Handbook",
        "International Institute for Democracy and Electoral Assistance",
        "https://www.idea.int/sites/default/files/publications/funding-of-political-parties-and-election-campaigns.pdf",
        "book", "advanced", 70, "global", "free",
        "Free 458-page comparative handbook PDF; use its Africa and regional chapters for concepts, then check current Nigerian legal rules separately.",
        "International IDEA comparative political-finance handbook PDF",
        "International IDEA hosts the downloadable handbook and lists chapters on political finance, Africa and multiple regions.",
        "https://www.idea.int/publications/catalogue/funding-political-parties-and-election-campaigns-handbook-political-finance",
    ),
    _resource(
        "d078-role-politics-idea-political-finance-database",
        "International IDEA Political Finance Database",
        "International Institute for Democracy and Electoral Assistance",
        "https://www.idea.int/data-tools/data/political-finance-database",
        "dataset", "expert", 90, "global", "free",
        "Free comparative database of political-finance regulations; it tracks formal rules, not compliance, and the publisher notes that entries may lag or contain errors.",
        "International IDEA comparative political-finance data tool",
        "The database supports country comparison and data downloads and cautions that legislation does not prove compliance or enforcement.",
    ),
    _resource(
        "d078-role-politics-idea-why-money-politics-video",
        "Why Does Money in Politics Matter for Democracy?",
        "International Institute for Democracy and Electoral Assistance",
        "https://www.youtube.com/watch?v=FRmeoMHE_K4",
        "video", "beginner", 10, "global", "free",
        "Free International IDEA YouTube explainer; use it as an introduction and compare its framing with research and Nigerian regulation.",
        "International IDEA educational video on political finance",
        "The video description identifies International IDEA's political-finance work and the role of money in politics.",
    ),
    _resource(
        "d078-role-politics-uctv-political-messaging-lecture",
        "Political Messaging and Strategy: University Lecture",
        "University of California Television",
        "https://www.youtube.com/watch?v=uYcdxfDiiN8",
        "video", "expert", 100, "global", "free",
        "Free university public-service lecture using a California ballot-measure case; treat its U.S. example as comparative, not a campaign template for Nigeria.",
        "University of California public-service lecture video",
        "UCTV describes its election programming as university teaching and public-service media; the lecture uses a specific California case.",
    ),
]


EUROPEAN_LINKS = [
    ("d078-role-politics-eu-parliament-short-videos", "Begin with short official videos on Parliament, elections and EU decision-making."),
    ("d078-role-politics-eu-democracy-video", "Then examine the Parliament's explainer on election integrity and foreign interference."),
    ("d078-role-politics-european-parliament-explainer", "Use the EPRS briefing to map Parliament's structure, political groups and powers."),
    ("d078-role-politics-europe-in-the-world-textbook", "Study the open textbook for deeper theory and evidence on European integration and external action."),
    ("d078-role-politics-eu-international-affairs-mooc", "Take the self-paced course; auditing is free and certification is optional and paid."),
    ("d078-role-politics-european-parliament-roleplay", "Practise institutional bargaining by debating and voting in the free Parliament simulation."),
    ("d078-role-politics-european-citizens-initiative-toolkit", "Use the toolkit's structured activity to trace citizen participation into EU policy."),
    ("d078-role-politics-european-election-results-data", "Compare election results, party groups and turnout; document year, country and format."),
    ("d078-role-politics-eurobarometer-data", "For advanced analysis, inspect survey instruments, field dates, samples and weighting first."),
    ("d078-role-politics-european-parliament-political-groups", "Check current political-group membership because it changes across Parliament terms."),
]

FOREIGN_AFFAIRS_LINKS = [
    ("d078-role-politics-noun-nigeria-foreign-policy-videos", "Start with the Nigeria-specific NOUN video lessons; account access may be needed."),
    ("d078-role-politics-openlearn-introducing-ir", "Build the international-relations foundation with this free undergraduate-level course."),
    ("d078-role-politics-nigeria-4d-foreign-policy", "Read this as the Ministry's current official policy description, then seek independent evaluation."),
    ("d078-role-politics-noun-pol854-guide", "Use POL854 for Nigerian foreign-policy-analysis foundations; check current details elsewhere."),
    ("d078-role-politics-niia-foreign-policy-lecture-report", "Read NIIA's report on the UN, diplomacy and Nigeria's global role."),
    ("d078-role-politics-niia-foreign-policy-news-video", "Watch the short NIIA event report, distinguishing news framing from primary evidence."),
    ("d078-role-politics-eu-international-affairs-mooc", "Compare foreign-policy actors and tools through the free-to-audit EU external-action course."),
    ("d078-role-politics-europe-in-the-world-textbook", "Use selected open-textbook chapters as comparative, non-Nigerian foreign-policy cases."),
    ("d078-role-politics-nigeria-foreign-policy-open-article-2023", "Critically review the Nigeria-Africa analysis and keep its 2010-2022 period in view."),
    ("d078-role-politics-nigeria-foreign-policy-open-article-2025", "Compare this recent scholarly interpretation with official texts and other research."),
]

SECURITY_LINKS = [
    ("d078-role-security-un-peacekeeping-video", "Begin with the UN's concise explanation of how peacekeeping missions are authorized."),
    ("d078-role-politics-openlearn-introducing-ir", "Review free foundations on international actors, conflict, peace and security."),
    ("d078-role-politics-noun-nigeria-foreign-policy-videos", "Use the listed lesson on Nigeria's peace-and-security role in Africa; login may be required."),
    ("d078-role-security-noun-pcr417-courseware", "Study NOUN's Nigerian undergraduate courseware as a foundation, not current legal authority."),
    ("d078-role-security-unodc-public-organized-crime-course", "Complete the public organized-crime module; free access requires UNODC registration."),
    ("d078-role-security-uncclearn-climate-security-course", "Use this focused course to analyse climate-related risk and conflict-prevention claims."),
    ("d078-role-security-human-security-open-textbook", "Read human-security chapters for an interdisciplinary framework; digital access is free."),
    ("d078-role-security-unodc-tertiary-organized-crime-modules", "Use advanced teaching modules on transnational crime, cooperation and justice responses."),
    ("d078-role-politics-niia-foreign-policy-lecture-report", "Anchor a Nigerian case in NIIA's report on diplomacy, the UN and world order."),
    ("d078-role-security-unssc-pki-fundamentals-non-un", "For advanced context, study UN-mandated peacekeeping intelligence; this is not police training."),
]

CAMPAIGN_LINKS = [
    ("d078-role-politics-idea-why-money-politics-video", "Start with the short introduction to why political finance matters."),
    ("d078-role-politics-ndi-campaign-skills-101", "Use NDI's planning page for research prompts, timelines, budgets and campaign worksheets."),
    ("d078-role-politics-inec-party-documents", "Open INEC's current party-document index and record the issue date of every rule."),
    ("d078-role-politics-inec-party-regulations-2026", "Read the 2026 Nigerian party and campaign rules before any local application."),
    ("d078-role-politics-ndi-campaign-skills-handbook", "Work through the comparative handbook's campaign planning, research and communication chapters."),
    ("d078-role-politics-ndi-research-strategy-module", "Practise research and strategy planning while respecting privacy and non-discrimination."),
    ("d078-role-politics-idea-political-finance-handbook", "Study comparative political-finance options, including Africa-focused material."),
    ("d078-role-politics-ndi-campaign-planning-trainer-guide", "Use the advanced guide to structure goals, teams, budgets, schedules and monitoring."),
    ("d078-role-politics-idea-political-finance-database", "Compare formal finance rules across countries; do not infer compliance from laws alone."),
    ("d078-role-politics-uctv-political-messaging-lecture", "Analyse the university lecture as a comparative case, not Nigerian campaign advice."),
]

TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    **{target_id: EUROPEAN_LINKS for target_id in EUROPEAN_POLITICAL_STUDIES_IDS},
    EUROPEAN_INTEGRATION_ID: EUROPEAN_LINKS,
    FOREIGN_AFFAIRS_ID: FOREIGN_AFFAIRS_LINKS,
    INTERNATIONAL_SECURITY_ID: SECURITY_LINKS,
    POLITICAL_CAMPAIGNING_ID: CAMPAIGN_LINKS,
}

NIGERIA_CONTEXT_REQUIRED = {
    FOREIGN_AFFAIRS_ID: True,
    INTERNATIONAL_SECURITY_ID: True,
    POLITICAL_CAMPAIGNING_ID: True,
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    open_ids = set(coverage.get("open_target_ids") or [])
    closed_by_batch = {
        str(target.get("target_id") or ""): str(target.get("batch_id") or "")
        for target in coverage.get("closed_target_records") or []
    }
    catalog = _role_resource_catalog(_read_json(AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"))
    resources_by_id = {resource["id"]: resource for resource in RESOURCES}

    if len(resources_by_id) != len(RESOURCES):
        raise ValueError("Political/international batch repeats a resource ID")
    duplicate_ids = sorted(set(resources_by_id) & set(catalog))
    if duplicate_ids:
        raise ValueError(f"Political/international batch shadows existing resource IDs: {duplicate_ids}")
    if set(TARGET_LINKS) - set(inventory_by_id):
        raise ValueError("Political/international batch contains a target outside the frozen inventory")
    conflicting_closed_ids = {
        target_id for target_id in TARGET_LINKS
        if target_id not in open_ids and closed_by_batch.get(target_id) != BATCH_ID
    }
    if conflicting_closed_ids:
        raise ValueError(
            "Political/international batch includes targets closed by another batch or absent from the open inventory: "
            f"{sorted(conflicting_closed_ids)}"
        )
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Political/international batch contains a non-item role target")

    targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        if len(links) != 10 or len({resource_id for resource_id, _ in links}) != 10:
            raise ValueError(f"Target must have ten unique ordered resources: {target_id}")
        if any(resource_id not in resources_by_id for resource_id, _ in links):
            raise ValueError(f"Target contains an unresolved resource: {target_id}")
        ordered_links = sorted(
            links,
            key=lambda link: (resources_by_id[link[0]]["sequenceOrder"], link[0]),
        )
        target = {
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected.get("role_ids") or [],
            "area_ids": expected.get("area_ids") or [],
            "quality_review_status": "closed",
            "quality_reviewed_on": ACCESS_DATE,
            "nigeria_context_required": NIGERIA_CONTEXT_REQUIRED.get(target_id, False),
            "resource_links": [
                {"resource_id": resource_id, "locator": locator}
                for resource_id, locator in ordered_links
            ],
        }
        targets.append(target)

    linked_new_ids = {resource_id for links in TARGET_LINKS.values() for resource_id, _ in links}
    if linked_new_ids != set(resources_by_id):
        raise ValueError(f"Political/international batch has unassigned resource records: {sorted(set(resources_by_id) - linked_new_ids)}")

    return {
        "schema_version": 1,
        "batch_id": BATCH_ID,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(targets)},
        "resource_standard": {
            "minimum_links_per_target": 10,
            "minimum_distinct_media_types": 4,
            "minimum_distinct_learning_levels": 4,
            "required_learning_levels": ["beginner", "intermediate", "advanced", "expert"],
            "require_nigeria_specific_link_for": sorted(NIGERIA_CONTEXT_REQUIRED),
            "sequence_order": "beginner-to-expert with all primary/current Nigerian authorities distinguished from comparative foundations",
        },
        "sources_reused_from": [],
        "targets": targets,
        "resources": RESOURCES,
    }


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "resource_count": len(ledger["resources"]),
        "resource_attachment_count": sum(len(target["resource_links"]) for target in ledger["targets"]),
        "output": str(OUTPUT_PATH),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
