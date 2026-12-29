from __future__ import annotations

import json
from typing import Any

from d078_area_resource_enrichment import _read_json, _validate_resource
from d078_role_resource_enrichment import (
    AUDIT_DIR,
    GRAPH_PATH,
    ROLE_INVENTORY_PATH,
    _role_resource_catalog,
)


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_15_final_open_items.json"
ACCESS_DATE = "2026-12-15"
BATCH_ID = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_15_FINAL_OPEN_ITEMS"
TARGET_IDS = (
    "role-item:162:manage-database-optional",
    "role-item:42:sanskrit-optional",
    "role-item:58:algorithms-optional",
    "role-item:59:analyse-legislation-essential",
    "role-item:72:biometrics-optional",
    "role-item:79:civil-law-optional",
    "role-item:80:commercial-law-essential",
    "role-item:82:computer-simulation-optional",
    "role-item:98:civil-law-optional",
)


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
            "locator": title,
            "access_terms": access_terms,
            "accessed_on": ACCESS_DATE,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource("d078-final-db-sqlbolt", "SQLBolt: interactive SQL lessons and exercises", "SQLBolt", "https://sqlbolt.com/", "tutorial", "beginner", 10, "global", "free", "Free browser-based lessons and exercises; example databases are practice material, not criminology data.", "interactive SQL tutorial", "Official SQLBolt page opened; SELECT, joins, aggregates, table creation and updates verified."),
    _resource("d078-final-db-freecodecamp-video", "SQL for Data Analytics: free introductory video course", "freeCodeCamp.org", "https://www.youtube.com/watch?v=7mz73uXD9DA", "video", "beginner", 20, "global", "free", "Free public YouTube lesson; platform advertisements and account prompts may vary.", "public database-learning video", "Video listing and stated SQL-for-analytics scope checked."),
    _resource("d078-final-db-sqlzoo", "SQLZoo: interactive SQL tutorials and database exercises", "SQLZoo", "https://sqlzoo.net/wiki/SQL_Tutorial", "practice", "intermediate", 30, "global", "free", "Free interactive practice covering queries, joins, aggregates, window functions and table operations.", "interactive SQL practice site", "Official SQLZoo tutorial page opened; tutorial and database-creation sections checked."),
    _resource("d078-final-db-postgresql-tutorial", "PostgreSQL official tutorial: tables, queries, joins and transactions", "PostgreSQL Global Development Group", "https://www.postgresql.org/docs/current/tutorial.html", "course", "intermediate", 40, "global", "free", "Free official documentation; examples use PostgreSQL and require a local or hosted database to execute.", "official PostgreSQL tutorial", "Official PostgreSQL 19 tutorial page opened; database creation, SQL and administration pathway checked."),
    _resource("d078-final-db-sqlite-docs", "SQLite documentation and live SQL tools", "SQLite", "https://sqlite.org/docs.html", "software", "advanced", 50, "global", "free", "Free documentation and software; select SQLite only when its embedded-database design fits the record system.", "official SQLite documentation", "Official SQLite documentation opened; command-line, SQL syntax and live tools located."),
    _resource("d078-final-db-postgres-privileges", "PostgreSQL role privileges and database access controls", "PostgreSQL Global Development Group", "https://www.postgresql.org/docs/current/ddl-priv.html", "document", "advanced", 60, "global", "free", "Free official technical documentation; access controls must follow institutional policy and applicable Nigerian privacy law.", "official PostgreSQL security documentation", "Official PostgreSQL 19 privileges page opened; object ownership and GRANT privileges checked."),
    _resource("d078-final-db-postgres-backup", "PostgreSQL Backup and Restore documentation", "PostgreSQL Global Development Group", "https://www.postgresql.org/docs/current/backup.html", "document", "expert", 70, "global", "free", "Free official technical documentation; safe deployment requires tested restoration, authorization and an institution-specific retention policy.", "official PostgreSQL administration documentation", "Official PostgreSQL 19 backup page opened; SQL dump, file-system backup and continuous archiving topics checked."),
    _resource("d078-final-sanskrit-learn-course", "Learn Sanskrit Online: self-paced lessons and tools", "Learn Sanskrit Online", "https://learnsanskrit.org/", "course", "beginner", 80, "global", "free", "Free lessons and tools; the site is licensed CC BY 4.0. Choose Classical Sanskrit resources matching the text being studied.", "open Sanskrit learning course", "Official site opened; beginner lessons, tools and CC BY 4.0 notice checked."),
    _resource("d078-final-sanskrit-learn-grammar", "Sanskrit Grammar: beginner-to-advanced structured guide", "Learn Sanskrit Online", "https://learnsanskrit.org/grammar/", "book", "beginner", 90, "global", "free", "Free online grammar guide under the site's CC BY 4.0 terms; some older links redirect to newer pages.", "open Sanskrit grammar guide", "Official grammar guide opened; ordered lessons from sounds through sandhi, cases and advanced grammar located."),
    _resource("d078-final-sanskrit-cambridge-videos", "Cambridge Introduction to Sanskrit: companion video lessons", "A. M. Ruppel", "https://www.youtube.com/channel/UCTnCQNG_1WIlunxbp1SAOvw", "video", "beginner", 100, "global", "mixed", "Public companion videos are free; the associated Cambridge textbook may need to be purchased. Video access depends on YouTube.", "author companion video channel", "Author's official channel identified as companion videos for The Cambridge Introduction to Sanskrit."),
    _resource("d078-final-sanskrit-yunova", "Learn Sanskrit: 53-topic course in English and Hindi", "YUNOVA", "https://yunova.in/skills/sanskrit", "course", "intermediate", 110, "global", "free", "Provider lists all lessons as free with no sign-in; instruction is in Hindi and English, so confirm language fit before starting.", "online Sanskrit course", "Provider course page checked; 53 topics, 13 modules, language options and free-access claim recorded."),
    _resource("d078-final-sanskrit-vedicreader", "VedicReader: grammar course from Sanskrit texts", "VedicReader", "https://vedicreader.com/v/learn", "course", "intermediate", 120, "global", "mixed", "Twenty-four lessons and quizzes are free after account creation; examples use the Gita and Ramayana and have a religious-text focus.", "interactive Sanskrit grammar course", "Course page opened; lesson structure, examples and free-account boundary checked."),
    _resource("d078-final-sanskrit-utexas", "Ancient Sanskrit Online: University of Texas lesson series", "University of Texas at Austin Linguistics Research Center", "https://lrc.la.utexas.edu/eieol/vedol", "tutorial", "advanced", 130, "global", "free", "Free text-based lesson series for Ancient/Vedic Sanskrit, not a general Classical Sanskrit course; the site states that it is being updated and may contain errors.", "university language-learning lesson series", "Official UT Austin page opened; ancient/Classical distinction and update notice checked."),
    _resource("d078-final-sanskrit-cologne-lexicon", "Cologne Digital Sanskrit Dictionaries", "University of Cologne, Institute of Indology and Tamil Studies", "https://www.sanskrit-lexicon.uni-koeln.de/", "dataset", "advanced", 140, "global", "free", "Free historical lexicons and downloads; entries reflect editions published from 1832 to 1993 and require philological context.", "university digital dictionaries", "Official Cologne lexicon site opened; 44 dictionaries, download formats and date span checked."),
    _resource("d078-final-sanskrit-heritage-reader", "Sanskrit Heritage Reader: dictionary, morphology and text parsing", "University of Hyderabad / Sanskrit Heritage project", "https://sanskrit.uohyd.ac.in/SKT/index.en.html", "software", "advanced", 150, "global", "free", "Free computational aid for segmentation and morphological analysis; parser output is a hypothesis to verify against grammar and text editions.", "Sanskrit computational-language tool", "Official project description checked; dictionaries, parsing and morphology tools verified."),
    _resource("d078-final-sanskrit-gretil-corpus", "GRETIL: Sanskrit and other Indian-language electronic texts", "Göttingen Register of Electronic Texts in Indian Languages", "https://gretil.sub.uni-goettingen.de/gretil.html", "dataset", "expert", 160, "global", "free", "Free text repository with editions of varying provenance and quality; its introduction says the catalogue reflects the register through 2019 and is no longer updated.", "university electronic-text repository", "Official GRETIL index opened; text collection, contribution caveat and last-updated notice checked."),
    _resource("d078-final-sanskrit-gretil-library", "GRETIL e-library: Indological books and articles", "Göttingen Register of Electronic Texts in Indian Languages", "https://gretil.sub.uni-goettingen.de/gr_elib.htm", "book", "expert", 170, "global", "mixed", "Public catalogue with individual book and article access terms; verify each title's edition, copyright and download status.", "academic e-library catalogue", "Official GRETIL e-library page checked; catalog scope and individual-resource access caveat recorded."),
    _resource("d078-final-algorithms-open-data-structures", "Open Data Structures: implementation and algorithm analysis", "Pat Morin", "https://opendatastructures.org/", "book", "intermediate", 180, "global", "free", "Free open textbook and source code under a Creative Commons Attribution license; it teaches general data structures, not a universal requirement for statisticians.", "open algorithm textbook", "Official textbook site opened; covered structures, implementations and CC BY license checked."),
    _resource("d078-final-algorithms-sklearn-guide", "Scikit-learn User Guide: statistical learning algorithms", "scikit-learn developers", "https://scikit-learn.org/stable/user_guide.html", "software", "advanced", 190, "global", "free", "Free open-source documentation; select algorithms only when the question, data quality and validation design justify them.", "official machine-learning software documentation", "Official project user-guide URL recorded for supervised, unsupervised and model-selection documentation."),
    _resource("d078-final-algorithms-interpretable-ml", "Interpretable Machine Learning: model explanation and limitations", "Christoph Molnar", "https://christophm.github.io/interpretable-ml-book/", "book", "expert", 200, "global", "free", "Free online book; model explanations do not establish causal effects, fairness or validity without task-specific evidence.", "open machine-learning methods book", "Official online book and interpretability-method scope checked."),
    _resource("d078-final-simulation-netlogo-sample", "NetLogo Sample Model: explore social grouping and emergent patterns", "Northwestern University Center for Connected Learning and Computer-Based Modeling", "https://docs.netlogo.org/sample.html", "tutorial", "beginner", 210, "global", "free", "Free interactive example; its simplified party model is a teaching device, not empirical evidence about real populations.", "official NetLogo tutorial", "Official NetLogo 7.0.4 sample-model tutorial opened; beginner challenge and model assumptions checked."),
    _resource("d078-final-simulation-netlogo-videos", "NetLogo Video Tutorials: build models step by step", "Northwestern University Center for Connected Learning and Computer-Based Modeling", "https://bind.netlogo.org/videos.html", "video", "beginner", 220, "global", "free", "Free public video tutorials; disease and forest-fire examples are modeling exercises, not forecasts or population-specific evidence.", "official NetLogo video tutorials", "Official NetLogo-linked video page checked; model-building topics and examples recorded."),
    _resource("d078-final-simulation-netlogo-web", "NetLogo Web: run interactive agent-based models", "Northwestern University Center for Connected Learning and Computer-Based Modeling", "https://www.netlogoweb.org/launch", "software", "intermediate", 230, "global", "free", "Free browser-based software; requires JavaScript and model assumptions must be documented and tested.", "official NetLogo Web application", "Official NetLogo launch page and JavaScript requirement checked."),
    _resource("d078-final-simulation-monte-carlo", "Monte Carlo Simulation Techniques: open lecture notes", "Open research preprint", "https://arxiv.org/abs/2006.10506", "document", "expert", 240, "global", "free", "Free preprint lecture notes on sampling and variance reduction; check assumptions and version before relying on a method.", "open academic preprint", "Preprint record checked; scope includes direct and rejection sampling, MCMC and variance reduction."),
    _resource("d078-final-biostat-openintro", "Introductory Statistics for the Life and Biomedical Sciences", "OpenIntro", "https://www.openintro.org/book/biostat/", "book", "beginner", 250, "global", "free", "Free textbook and self-paced R labs; biological/health-data statistics only, not biometric identity recognition or medical advice.", "open biostatistics textbook", "Official OpenIntro page opened; life-science focus and R laboratory materials checked."),
    _resource("d078-final-biostat-openlearn", "Medical Statistics: free OpenLearn course", "The Open University OpenLearn", "https://www.open.edu/openlearn/science-maths-technology/medical-statistics/", "course", "intermediate", 260, "global", "free", "Free Level 2, 16-hour course; medical examples teach statistical methods, not clinical assessment or treatment.", "Open University course page", "Official OpenLearn course page opened; free access, level and duration checked."),
    _resource("d078-final-biostat-nextgenu", "Biostatistics: free NextGenU course and certificate", "NextGenU / University of the Incarnate Word / APTR / CDC", "https://courses.nextgenu.org/course/view.php?id=241", "course", "intermediate", 270, "global", "free", "Course page states that registration, learning, testing and completion certificate are free; sign-up is required. Health examples are comparative, not Nigerian clinical authority.", "free public-health course", "Course page opened; scope, co-sponsors and free-learning/certificate terms checked."),
    _resource("d078-final-biostat-hawaii", "Biostatistics, Study Methodology and Epidemiology: modular course", "University of Hawai‘i John A. Burns School of Medicine", "https://www.hawaii.edu/medicine/pediatrics/biostats/biostats.html", "course", "advanced", 280, "global", "free", "Free modular course materials; content is older and should be paired with current statistical guidance and local ethics review.", "university biostatistics course materials", "University course page checked; biostatistics, methodology and epidemiology modules identified."),
    _resource("d078-final-biostat-openintro-labs", "OpenIntro Biostatistics: self-paced R labs and datasets", "OpenIntro Biostatistics", "https://github.com/OI-Biostat/oi_biostat_labs", "practice", "advanced", 290, "global", "free", "Free companion labs and data; biological/health-data analysis only, with methods and dataset provenance documented.", "open statistical practice materials", "OpenIntro textbook identifies the labs, datasets and R exercises as free companion learning tools."),
    _resource("d078-final-biostat-who-database", "WHO Mortality Database: country, age, sex and cause data", "World Health Organization", "https://www.who.int/data/data-collection-tools/who-mortality-database", "dataset", "advanced", 300, "global", "mixed", "Public data and metadata; access, completeness and comparability vary by country and period. Statistical training only, not individual clinical inference.", "WHO mortality statistics database", "Official WHO database locator and country-period mortality scope checked."),
    _resource("d078-final-biostat-nhrec-code", "National Code for Health Research Ethics", "National Health Research Ethics Committee of Nigeria", "https://www.nhrec.net/nhrec/National_Code_for_Health_Research_Ethics_v7.0.pdf", "document", "advanced", 310, "nigeria", "free", "Free Nigerian health-research ethics code; apply its stated scope and obtain ethics review for health research involving people.", "official Nigerian health-research ethics code", "Official NHREC code link and its health-research scope checked."),
    _resource("d078-final-biostat-h3africa-consent", "H3Africa Guidelines for Informed Consent", "Human Heredity and Health in Africa Consortium", "https://h3africa.org/wp-content/uploads/2019/07/H3Africa-IC-Guideline-3rd-Edition-.pdf", "document", "expert", 320, "africa", "free", "Free African research guidance; use with current Nigerian law, local ethics approval and participant-specific consent.", "H3Africa research ethics guidance PDF", "Official consortium guidance link and genomic-data consent scope checked."),
    _resource("d078-final-biostat-nbs-policy", "NBS Microdata Policy and Data Privacy Policy", "National Bureau of Statistics, Nigeria", "https://www.nigerianstat.gov.ng/page/data-privacy-policy", "webpage", "expert", 330, "nigeria", "free", "Free Nigerian statistical-agency guidance on microdata access, anonymisation and respondent confidentiality; confirm current policy before data access.", "official NBS data-policy page", "Official NBS policy page opened; microdata access and confidentiality scope checked."),
    _resource("d078-final-legal-saylor-book", "Business Law and the Legal Environment: open textbook", "Saylor Academy", "https://saylordotorg.github.io/text_business-law-and-the-legal-environment-v1.0-a/", "book", "beginner", 340, "global", "free", "Free open textbook with United States examples; comparative legal-literacy material, not Nigerian law or legal advice.", "open business-law textbook", "Official Saylor-hosted table of contents opened; legal systems, civil law, contracts and commercial topics checked."),
    _resource("d078-final-legal-saylor-advanced", "Advanced Business Law and the Legal Environment", "Saylor Academy", "https://resources.saylor.org/wwwresources/archived/site/textbooks/Advanced%20Business%20Law%20and%20the%20Legal%20Environment.pdf#page=2", "document", "expert", 345, "global", "free", "Free older open textbook with United States law examples; use comparatively, verify current Nigerian primary law and do not treat it as legal advice.", "open advanced business-law textbook", "Saylor-hosted advanced textbook and its business-law scope identified in the open-textbook catalog."),
    _resource("d078-final-legal-saylor-video", "Business Law: introductory lecture", "Saylor Academy", "https://www.youtube.com/watch?v=_KHIWhwj5as", "video", "beginner", 350, "global", "free", "Free public Saylor video; United States examples are comparative, not Nigerian law.", "Saylor public lecture video", "Saylor Academy video title, channel attribution and free-course context checked."),
    _resource("d078-final-legal-cama", "Companies and Allied Matters Act 2020: official Nigerian text", "Corporate Affairs Commission, Nigeria", "https://www.cac.gov.ng/wp-content/uploads/2020/12/CAMA-NOTE-BOOK-FULL-VERSION.pdf#page=3", "document", "advanced", 360, "nigeria", "free", "Free official Act text; check gazettes, amendments and regulations in force. It supports legal literacy, not company-law advice or practice rights.", "official Nigerian Companies Act PDF", "CAC-hosted CAMA 2020 text and contents verified through official search indexing; verify amendments before use."),
    _resource("d078-final-legal-nilds-legislative-handbook", "Handbook on Legislative Practice and Procedure of the National Assembly", "National Institute for Legislative and Democratic Studies, Nigeria", "https://ir.nilds.gov.ng/handle/123456789/60", "document", "expert", 370, "nigeria", "free", "Free Nigerian legislative-practice repository record with downloadable handbook; parliamentary procedure is not a general genealogist duty or legal opinion.", "NILDS institutional repository document", "Official NILDS repository record checked; handbook title and downloadable document identified."),
    _resource("d078-final-legal-nigerialii-contract-case", "Enemchukwu v Okoye: Nigerian contract and civil-procedure judgment", "Nigeria Legal Information Institute", "https://nigerialii.org/akn/ng/judgment/ngca/2016/103/eng%402016-01-20", "document", "advanced", 380, "nigeria", "free", "Free Nigerian appellate judgment for legal-literacy study; a single case does not establish the law for every state or issue and is not legal advice.", "NigeriaLII court judgment", "NigeriaLII indexed judgment title, date and contract-law issues checked."),
    _resource("d078-final-legal-noun-commercial-course", "NOUN CLL307: Commercial Law course page", "National Open University of Nigeria", "https://digital.nou.edu.ng/index.php/courses/cll307-commercial-law-0", "course", "intermediate", 390, "nigeria", "mixed", "Official course listing is public; access to some digital course media requires a registered NOUN account.", "official Nigerian university course page", "NOUN page opened; course code, Commercial Law title and account/register controls checked."),
    _resource("d078-final-legal-lumen-civil-law", "Introduction to Business: civil and criminal law section", "Lumen Learning", "https://s3.amazonaws.com/lumenlearning/success/waymaker/business/Introduction-to-Business.pdf#page=156", "document", "intermediate", 400, "global", "free", "Free introductory textbook section with U.S. legal examples; use comparatively and verify all Nigerian rules from primary sources.", "open business-law textbook section", "Indexed textbook page checked; civil/criminal distinction, contract and business-law learning outcomes recorded."),
]


TARGET_LINKS: dict[str, list[tuple[str, int, str]]] = {
    "role-item:162:manage-database-optional": [
        ("d078-final-db-sqlbolt", 10, "Begin with interactive SQL queries, joins and table operations for a relational database."),
        ("d078-final-db-freecodecamp-video", 20, "Watch a free SQL-for-analytics walkthrough before building a test database."),
        ("d078-b13-python-py4e-course", 30, "Python for Everybody: beginner course sections on database-backed applications."),
        ("d078-final-db-sqlzoo", 40, "Practise joins, aggregates, window functions and table creation against sample databases."),
        ("d078-final-db-postgresql-tutorial", 50, "PostgreSQL tutorial: create tables, query records, use transactions and progress to administration."),
        ("d078-final-db-sqlite-docs", 60, "Use SQLite documentation to compare an embedded database and its supported tools."),
        ("d078-final-db-postgres-privileges", 70, "Study database roles and access grants; do not give case records broader access than authorized."),
        ("d078-method4-data-nbs-privacy-policy", 80, "NBS policy: microdata access, anonymisation and confidentiality in a Nigerian statistical setting."),
        ("d078-final-db-postgres-backup", 90, "Expert PostgreSQL guidance on backups, restores and recovery assumptions."),
        ("d078-method5-nigeria-dpa", 100, "Nigeria Data Protection Act: legal context for personal information stored in databases."),
        ("d078-method4-nigeria-gaid-2025", 110, "Nigeria's 2025 data-protection implementation directive; check current rules and institutional policy."),
    ],
    "role-item:42:sanskrit-optional": [
        ("d078-final-sanskrit-learn-course", 10, "Start with free self-paced lessons; choose Classical Sanskrit or the text-specific language variety."),
        ("d078-final-sanskrit-learn-grammar", 20, "Use the structured grammar guide for script, sounds, cases, verbs and sandhi."),
        ("d078-final-sanskrit-cambridge-videos", 30, "Free companion videos support the Cambridge textbook; the core book may be paid."),
        ("d078-final-sanskrit-yunova", 40, "Follow the free 53-topic course if Hindi or English instruction fits the learner."),
        ("d078-final-sanskrit-vedicreader", 50, "Use the free-account course for grammar practice through its selected classical texts."),
        ("d078-final-sanskrit-utexas", 60, "Advanced text-based Ancient/Vedic Sanskrit lessons; this is distinct from Classical Sanskrit."),
        ("d078-final-sanskrit-heritage-reader", 70, "Use the Sanskrit Heritage parser to check morphology and segmentation, then verify by reading."),
        ("d078-final-sanskrit-cologne-lexicon", 80, "Consult historical dictionaries for lexical research; compare edition date and sense in context."),
        ("d078-final-sanskrit-gretil-corpus", 90, "Read machine-searchable Sanskrit texts with edition and repository provenance recorded."),
        ("d078-final-sanskrit-gretil-library", 100, "Expert e-library materials for Indological reading; check access rights and edition for each item."),
    ],
    "role-item:58:algorithms-optional": [
        ("d078-b13-python-py4e-course", 10, "Python for Everybody: begin with programming and data structures in a free course."),
        ("d078-b9-pandas-datacarpentry-socialsci", 20, "Data Carpentry: practise reproducible Python data workflows in social-science examples."),
        ("d078-role-applied-openintro-statistics-book", 30, "OpenIntro Statistics: connect algorithms to statistical questions and uncertainty."),
        ("d078-final-algorithms-open-data-structures", 40, "Open Data Structures: implement and analyse standard data structures and algorithms."),
        ("d078-b9-sklearn-mooc", 50, "Scikit-learn MOOC: apply machine-learning algorithms with reproducible exercises."),
        ("d078-b9-pandas-open-book", 60, "Python for Data Analysis: advanced data manipulation and computational workflows."),
        ("d078-network-networkx-centrality-docs", 70, "NetworkX algorithm reference: inspect graph centrality definitions and implementation."),
        ("d078-final-algorithms-sklearn-guide", 80, "Scikit-learn documentation: compare algorithms, validation and model-selection tools."),
        ("d078-area-econ-cbn-statistics", 90, "CBN Nigerian series for testing a documented statistical workflow; check definitions and revisions."),
        ("d078-final-algorithms-interpretable-ml", 100, "Expert open text on model interpretation; an explanation is not causal or fairness proof."),
        ("d078-method5-nigeria-dpa", 110, "Nigeria Data Protection Act: expert privacy context when algorithms use personal data."),
    ],
    "role-item:59:analyse-legislation-essential": [
        ("d078-role-genealogy-nara-start-research", 10, "NARA beginner guide to records and genealogy; U.S. records are comparative."),
        ("d078-role-sociolegal-noun-law112-methods", 20, "NOUN Legal Methods II: introductory legal sources and method in a Nigerian courseware context."),
        ("d078-role-national-archives-research-portal", 30, "National Archives of Nigeria: identify Nigerian archival records and research entry points."),
        ("d078-role-sociolegal-lab-workbook", 40, "Socio-legal workbook: connect legal texts to social evidence and research design."),
        ("d078-role-sociolegal-nigerialii-library", 50, "NigeriaLII: locate freely accessible Nigerian legislation and judgments."),
        ("d078-role-family-noun-law343-family-law-courseware", 60, "NOUN Family Law I: consult only where a historical family-law rule affected a record or event."),
        ("d078-method2-nigeria-archives-video", 70, "Nigeria archives lecture; contextual, not legal interpretation."),
        ("d078-role-sociolegal-nigeria-law-reporting", 80, "Federal Justice Department Nigerian law-reporting resource."),
        ("d078-role-sociolegal-legal-social-open-book", 90, "Open book on combining legal and social analysis; do not present research as legal advice."),
        ("d078-final-legal-nilds-legislative-handbook", 100, "NILDS legislative handbook; legislation matters here only when it affects a historical record."),
    ],
    "role-item:72:biometrics-optional": [
        ("d078-final-biostat-openintro", 10, "Biological or health data only; not fingerprint or face recognition. OpenIntro text and labs."),
        ("d078-final-biostat-openlearn", 20, "Biological or health data only; not fingerprint or face recognition. Medical statistics, not diagnosis."),
        ("d078-final-biostat-nextgenu", 30, "Biological or health data only; not fingerprint or face recognition. NextGenU course; account required."),
        ("d078-thanatology-biology-nbs-bulletin", 40, "Biological or health data only; not fingerprint or face recognition. Nigerian mortality tables."),
        ("d078-final-biostat-hawaii", 50, "Biological or health data only; not fingerprint or face recognition. Biostatistics and epidemiology modules."),
        ("d078-final-biostat-openintro-labs", 60, "Biological or health data only; not fingerprint or face recognition. R statistical practice labs."),
        ("d078-final-biostat-who-database", 70, "Biological or health data only; not fingerprint or face recognition. WHO mortality data; check coverage."),
        ("d078-final-biostat-nhrec-code", 80, "Biological or health data only; not fingerprint or face recognition. NHREC health-research ethics code."),
        ("d078-final-biostat-nbs-policy", 90, "Biological or health data only; not fingerprint or face recognition. NBS microdata confidentiality policy."),
        ("d078-final-biostat-h3africa-consent", 100, "Biological or health data only; not fingerprint or face recognition. H3Africa genomic consent guidance."),
        ("d078-science-genomics-nigeria-data-act", 110, "Biological or health data only; not fingerprint or face recognition. Nigeria law on sensitive health/genetic data."),
    ],
    "role-item:79:civil-law-optional": [
        ("d078-final-legal-saylor-book", 10, "Introductory comparative business-law text; its examples are U.S.-specific."),
        ("d078-final-legal-saylor-video", 20, "Free introductory business-law lecture; use it for concepts, not Nigerian rules."),
        ("d078-role-sociolegal-noun-law112-methods", 30, "NOUN Legal Methods II: Nigerian legal-method foundations."),
        ("d078-final-legal-lumen-civil-law", 40, "Open business-law section distinguishing civil from criminal matters in a U.S. setting."),
        ("d078-role-sociolegal-nigerialii-library", 50, "NigeriaLII: check Nigerian legislation and judgments for the relevant jurisdiction."),
        ("d078-role-socialwork-openlearn-law", 60, "OpenLearn social-work law course is UK-specific comparative study, not Nigerian law."),
        ("d078-role-sociolegal-lab-workbook", 70, "Socio-legal workbook: relate legal institutions and rules to bounded policy questions."),
        ("d078-final-legal-cama", 80, "CAMA 2020: primary Nigerian company-law text; confirm amendments and current regulations."),
        ("d078-role-sociolegal-nigeria-law-reporting", 90, "Federal Ministry of Justice reporting page for Nigerian law materials."),
        ("d078-final-legal-nigerialii-contract-case", 100, "Nigerian appellate case for advanced legal-literacy practice; not a substitute for counsel."),
        ("d078-role-sociolegal-legal-social-open-book", 110, "Expert socio-legal study; economic advisers provide analysis, not legal opinions."),
        ("d078-final-legal-saylor-advanced", 120, "Advanced comparative business-law text; its detailed legal examples are U.S.-specific."),
    ],
    "role-item:98:civil-law-optional": [
        ("d078-final-legal-saylor-book", 10, "Introductory comparative business-law text; its examples are U.S.-specific."),
        ("d078-final-legal-saylor-video", 20, "Free introductory business-law lecture; use it for concepts, not Nigerian rules."),
        ("d078-role-sociolegal-noun-law112-methods", 30, "NOUN Legal Methods II: Nigerian legal-method foundations."),
        ("d078-final-legal-lumen-civil-law", 40, "Open business-law section distinguishing civil from criminal matters in a U.S. setting."),
        ("d078-role-sociolegal-nigerialii-library", 50, "NigeriaLII: check Nigerian legislation and judgments for the relevant jurisdiction."),
        ("d078-role-socialwork-openlearn-law", 60, "OpenLearn social-work law course is UK-specific comparative study, not Nigerian law."),
        ("d078-role-sociolegal-lab-workbook", 70, "Socio-legal workbook: relate legal institutions and rules to bounded policy questions."),
        ("d078-final-legal-cama", 80, "CAMA 2020: primary Nigerian company-law text; confirm amendments and current regulations."),
        ("d078-role-sociolegal-nigeria-law-reporting", 90, "Federal Ministry of Justice reporting page for Nigerian law materials."),
        ("d078-final-legal-nigerialii-contract-case", 100, "Nigerian appellate case for advanced legal-literacy practice; not a substitute for counsel."),
        ("d078-role-sociolegal-legal-social-open-book", 110, "Expert socio-legal study; economic advisers provide analysis, not legal opinions."),
        ("d078-final-legal-saylor-advanced", 120, "Advanced comparative business-law text; its detailed legal examples are U.S.-specific."),
    ],
    "role-item:80:commercial-law-essential": [
        ("d078-final-legal-saylor-book", 10, "Open introductory business-law text; U.S. commercial examples are comparative only."),
        ("d078-final-legal-saylor-video", 20, "Free introductory video provides a first orientation to business-law concepts."),
        ("d078-final-legal-noun-commercial-course", 30, "NOUN CLL307 Commercial Law course listing; some media may require an account."),
        ("d078-final-legal-lumen-civil-law", 40, "Open textbook section on civil and business-law foundations; U.S. context only."),
        ("d078-role-sociolegal-nigerialii-library", 50, "NigeriaLII: locate Nigerian commercial legislation and judgments."),
        ("d078-final-legal-nigerialii-contract-case", 60, "Nigerian appellate contract-law example; check the case's jurisdiction and later treatment."),
        ("d078-final-legal-cama", 70, "CAMA 2020: Nigerian company-formation and corporate-governance primary law."),
        ("d078-role-pf-nigeria-tax-act-2025-gazette", 80, "Nigeria Tax Act 2025 gazette: read the enacted Nigerian tax text and verify amendments."),
        ("d078-role-trade-ncs-fiscal-policy-circular-2026", 90, "Nigeria Customs 2026 fiscal-policy circular: trade and tariff context for its stated year."),
        ("d078-role-trade-uncitral-commercial-contracts-guide", 100, "UNCITRAL international-contract guide: comparative advanced commercial framework."),
        ("d078-final-legal-nilds-legislative-handbook", 110, "NILDS expert legislative-practice handbook; economists analyse rules, not give legal advice."),
    ],
    "role-item:82:computer-simulation-optional": [
        ("d078-role-applied-openintro-statistics-book", 10, "OpenIntro statistics foundations include simulation-based reasoning."),
        ("d078-final-simulation-netlogo-sample", 20, "Run the NetLogo beginner model and inspect the assumptions that generate its patterns."),
        ("d078-final-simulation-netlogo-videos", 30, "Free videos build small agent-based models from scratch."),
        ("d078-b9-mesa-complexity-course", 40, "Mesa course: build agent-based models with Python and inspect model behaviour."),
        ("d078-final-simulation-netlogo-web", 50, "Use the free NetLogo browser tool for interactive model exploration."),
        ("d078-b23-jasss-odd-update", 60, "ODD protocol: document model overview, design concepts and details for reproducibility."),
        ("d078-psych-stanford-simulation-validation-video", 70, "Stanford seminar on validation strategies for human-simulation models."),
        ("d078-psych-nigeriawatch-database", 80, "Nigeria Watch data and methods: Nigerian context for bounded violence and conflict models."),
        ("d078-final-simulation-monte-carlo", 90, "Advanced Monte Carlo methods: sampling and variance reduction with assumptions stated."),
        ("d078-b9-mesa-historical-network-case", 100, "Expert tutorial simulating historical communication networks; reproduce and document assumptions."),
        ("d078-psych-llm-social-simulation-validation-review", 110, "Expert review of validation limits in generative social simulation; not a predictive authority."),
    ],
}


def resource_catalog(graph: dict[str, Any], include_new: bool = False) -> dict[str, dict[str, Any]]:
    catalog = _role_resource_catalog(graph)
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if ledger_path.resolve() == OUTPUT_PATH.resolve():
            continue
        ledger = _read_json(ledger_path)
        for resource in ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            if not resource_id:
                raise ValueError(f"Prior D078 role resource has no ID: {ledger_path.name}")
            _validate_resource(resource_id, resource)
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting D078 role resource ID: {resource_id}")
            catalog.setdefault(resource_id, resource)
    if include_new:
        for resource in RESOURCES:
            resource_id = str(resource.get("id") or "")
            if not resource_id or resource_id in catalog:
                raise ValueError(f"Duplicate, missing or shadowed final-batch resource ID: {resource_id!r}")
            _validate_resource(resource_id, resource)
            catalog[resource_id] = resource
    return catalog


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    open_ids = set(coverage.get("open_target_ids") or [])
    closed_by_batch = {
        str(row.get("target_id") or ""): str(row.get("batch_id") or "")
        for row in coverage.get("closed_target_records") or []
    }
    graph = _read_json(GRAPH_PATH)
    catalog = resource_catalog(graph, include_new=True)
    if len(TARGET_LINKS) != len(TARGET_IDS) or set(TARGET_LINKS) != set(TARGET_IDS):
        raise ValueError("Final target inventory and resource bundles differ")

    targets = []
    for target_id in TARGET_IDS:
        if target_id not in inventory_by_id:
            raise ValueError(f"Final batch target is outside the frozen inventory: {target_id}")
        if target_id not in open_ids and closed_by_batch.get(target_id) != BATCH_ID:
            raise ValueError(f"Final batch target is not open or already closed by this batch: {target_id}")
        expected = inventory_by_id[target_id]
        if expected.get("source_node_kind") != "role_item_candidate":
            raise ValueError(f"Final batch contains a non-item target: {target_id}")
        refs = TARGET_LINKS[target_id]
        if len(refs) < 10 or len({ref[0] for ref in refs}) != len(refs):
            raise ValueError(f"Final target bundle needs ten unique links: {target_id}")
        missing = [resource_id for resource_id, _, _ in refs if resource_id not in catalog]
        if missing:
            raise ValueError(f"Final target resource links do not resolve: {target_id}/{missing}")
        sequence_orders = [order for _, order, _ in refs]
        if sequence_orders != sorted(set(sequence_orders)):
            raise ValueError(f"Final target links require unique beginner-to-expert ordering: {target_id}")
        attached = [catalog[resource_id] for resource_id, _, _ in refs]
        if len({resource.get("mediaType") for resource in attached}) < 4:
            raise ValueError(f"Final target bundle needs four resource types: {target_id}")
        if not {"beginner", "intermediate", "advanced", "expert"}.issubset(
            {resource.get("learningLevel") for resource in attached}
        ):
            raise ValueError(f"Final target bundle must span beginner through expert: {target_id}")
        needs_nigeria = target_id != "role-item:42:sanskrit-optional"
        if needs_nigeria and not any(resource.get("region") == "nigeria" for resource in attached):
            raise ValueError(f"Final target bundle needs Nigerian context: {target_id}")
        locator_prefix = ""
        if target_id == "role-item:59:analyse-legislation-essential":
            locator_prefix = "Historical record context only: "
        elif target_id in {
            "role-item:79:civil-law-optional",
            "role-item:80:commercial-law-essential",
            "role-item:98:civil-law-optional",
        }:
            locator_prefix = "Legal literacy only: "
        targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected.get("role_ids") or [],
            "area_ids": expected.get("area_ids") or [],
            "quality_review_status": "closed",
            "quality_reviewed_on": ACCESS_DATE,
            "nigeria_context_required": needs_nigeria,
            "resource_links": [
                {"resource_id": resource_id, "sequence_order": order, "locator": f"{locator_prefix}{locator}"}
                for resource_id, order, locator in refs
            ],
        })
    for target in targets:
        for link in target["resource_links"]:
            if not link["locator"].strip() or len(link["locator"]) > 130:
                raise ValueError(f"Final target locator must be 1-130 characters: {target['target_id']}")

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
            "sequence_order": "explicit per target, beginner to expert; shared resources receive context-specific ordering",
            "nigeria_context_required": "all targets where Nigerian context is relevant; Sanskrit language foundation is global",
        },
        "resources": RESOURCES,
        "targets": targets,
    }


def main() -> None:
    batch = build_batch()
    OUTPUT_PATH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": batch["batch_id"],
        "target_count": batch["target_count"],
        "resource_count": len(batch["resources"]),
        "attachment_count": sum(len(target["resource_links"]) for target in batch["targets"]),
        "status": batch["status"],
        "output": str(OUTPUT_PATH),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
