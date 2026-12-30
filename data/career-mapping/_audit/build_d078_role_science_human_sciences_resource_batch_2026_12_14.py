from __future__ import annotations

import json
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_14_science_human_sciences.json"
ACCESS_DATE = "2026-12-14"
BATCH_ID = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_14_SCIENCE_HUMAN_SCIENCES"

GENOMICS_IDS = (
    "role-item:102:genomics-essential",
    "role-item:132:genomics-essential",
    "role-item:111:interpret-pedigree-charts-essential",
    "role-item:152:interpret-pedigree-charts-essential",
)
PSYCHOLOGY_IDS = (
    "role-item:117:ethics-optional",
    "role-item:121:experimental-psychology-optional",
    "role-item:128:forensic-psychiatry-essential",
    "role-item:83:conduct-psychological-research-optional",
)
ARCHAEOLOGY_IDS = (
    "role-item:34:osteology-optional",
    "role-item:135:geological-time-scale-optional",
    "role-item:86:conservation-techniques-optional",
)
GEOLOGY_IDS = ("role-item:136:geology-optional",)
BIOLOGY_IDS = (
    "role-item:62:applied-zoology-optional",
    "role-item:70:biology-essential",
    "role-item:71:biology-optional",
)
APPLIED_ZOOLOGY_IDS = ("role-item:62:applied-zoology-optional",)
BEHAVIOUR_BIOLOGY_IDS = ("role-item:70:biology-essential",)
THANATOLOGY_BIOLOGY_IDS = ("role-item:71:biology-optional",)
REVIEWED_TODAY_IDS = {*BEHAVIOUR_BIOLOGY_IDS, *THANATOLOGY_BIOLOGY_IDS}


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
    accessed_on: str = ACCESS_DATE,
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
            "accessed_on": accessed_on,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource("d078-science-genomics-nhgri-guide", "A Brief Guide to Genomics", "National Human Genome Research Institute", "https://www.genome.gov/about-genomics/fact-sheets/A-Brief-Guide-to-Genomics", "webpage", "beginner", 10, "global", "free", "Free public educational fact sheet; health-related examples are explanatory and are not individual medical advice.", "official NHGRI educational fact sheet", "NHGRI page explains DNA, genes, genomes, variation and sequencing for general readers."),
    _resource("d078-science-genomics-nhgri-sequencing-video", "How to Sequence a Human Genome in 7 Easy Steps", "National Human Genome Research Institute", "https://www.youtube.com/watch?v=UDqW_0bKAH8", "video", "beginner", 20, "global", "free", "Free public NHGRI video; YouTube advertising and account prompts may vary.", "official NHGRI video", "NHGRI describes researchers demonstrating DNA extraction, sequencing and data interpretation."),
    _resource("d078-science-genomics-dna-from-beginning", "DNA from the Beginning: Genetics Animations and Activities", "Cold Spring Harbor Laboratory DNA Learning Center", "https://www.dnaftb.org/", "practice", "beginner", 30, "global", "free", "Free educational animations, interviews and problems; use for conceptual learning, not clinical interpretation.", "institutional genetics learning resource", "The educational site organizes genetics concepts through animations, evidence, biographies and problem activities."),
    _resource("d078-science-genomics-ncbi-pedigree", "Pedigree and Family-History Taking", "NCBI Bookshelf / National Library of Medicine", "https://www.ncbi.nlm.nih.gov/books/NBK132143/", "book", "intermediate", 40, "global", "free", "Free NCBI Bookshelf chapter; its clinical examples are for education and do not authorize diagnosis or disclosure of family health data.", "NCBI Bookshelf chapter", "The chapter explains standardized pedigree symbols and family-history documentation."),
    _resource("d078-science-genomics-medportal-pedigree", "Pedigree Analysis: Team-Based Learning Activity", "MedEdPORTAL", "https://pmc.ncbi.nlm.nih.gov/articles/PMC6342058/", "practice", "intermediate", 50, "global", "free", "Open-access educational activity; adapt only with appropriate instructor review and do not infer an individual's diagnosis.", "open-access peer-reviewed teaching activity", "The resource supplies preparation and application exercises on basic genetics and pedigree analysis."),
    _resource("d078-science-genomics-ebi-variation", "Human Genetic Variation: Introduction", "EMBL-European Bioinformatics Institute", "https://www.ebi.ac.uk/training/online/courses/human-genetic-variation-introduction/", "course", "intermediate", 60, "global", "free", "Self-paced course materials are free and CC BY 4.0 except where a page states otherwise; registration is optional for access.", "official EMBL-EBI self-paced course", "The course includes videos, activities and quizzes on genetic variants, study types and data formats."),
    _resource("d078-science-genomics-ebi-intro-bioinformatics", "Introductory Bioinformatics Learning Pathway", "EMBL-European Bioinformatics Institute", "https://www.ebi.ac.uk/training/online/courses/introductory-bioinformatics-pathway/", "course", "advanced", 70, "global", "free", "Free self-paced online training; individual course tools may have their own terms.", "official EMBL-EBI training pathway", "EMBL-EBI identifies the pathway as free online training in introductory bioinformatics."),
    _resource("d078-science-genomics-igsr-data", "International Genome Sample Resource: Data and Yoruba-in-Ibadan Samples", "International Genome Sample Resource / EMBL-EBI", "https://www.internationalgenome.org/data/", "dataset", "advanced", 80, "africa", "free", "Open research data with reuse and citation terms; data downloads may be large. Yoruba-in-Ibadan is one sample population, not a proxy for all Nigerians or Yoruba people.", "official open genomic data portal", "The portal supports browsing by population, data type and collection and includes Yoruba-in-Ibadan samples."),
    _resource("d078-science-genomics-h3africa-consent", "H3Africa Guidelines for Informed Consent", "Human Heredity and Health in Africa Consortium", "https://h3africa.org/wp-content/uploads/2019/07/H3Africa-IC-Guideline-3rd-Edition-.pdf", "document", "expert", 90, "africa", "free", "Free consortium guidance for research education; apply alongside current Nigerian law, local ethics review and participant-specific consent.", "H3Africa research ethics guidance PDF", "The guideline addresses genomic data and biospecimen sharing, consent, community engagement and privacy in African research."),
    _resource("d078-science-genomics-nigeria-data-act", "Nigeria Data Protection Act 2023", "Nigeria Data Protection Commission", "https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf", "document", "expert", 100, "nigeria", "free", "Free official Act text; check the Commission's current guidance and obtain qualified legal advice for operational compliance.", "official Nigerian legislation PDF", "The Act text identifies genetic and biometric data as sensitive personal data in the specified statutory context."),

    _resource("d078-science-psych-openstax-research", "Psychology 2e: Approaches to Research", "OpenStax / Rice University", "https://openstax.org/books/psychology-2e/pages/2-2-approaches-to-research", "book", "beginner", 10, "global", "free", "Free open textbook; examples are largely US-based and should not be treated as Nigerian ethics or law.", "OpenStax open textbook chapter", "The section compares experiments, surveys, observation and archival methods and their limits."),
    _resource("d078-science-psych-experiments-video", "Methods of Testing in Psychology: Observation, Self-Report and Experimentation", "Professor Dave Explains", "https://www.youtube.com/watch?v=DcxL7hhVruk", "video", "beginner", 20, "global", "free", "Free public video; platform advertising and account prompts may vary.", "public educational psychology video", "The video directly compares observation, self-report and experimental approaches in psychology."),
    _resource("d078-science-psych-openstax-ethics", "Psychology 2e: Ethics in Research", "OpenStax / Rice University", "https://openstax.org/books/psychology-2e/pages/2-4-ethics", "webpage", "intermediate", 30, "global", "free", "Free open-textbook section; US institutional-review terminology is comparative, not a substitute for Nigerian review rules.", "OpenStax ethics section", "The section covers voluntary participation, informed consent, debriefing and ethical review in experiments."),
    _resource("d078-science-psych-nhrec-code", "National Code for Health Research Ethics", "National Health Research Ethics Committee of Nigeria", "https://www.nhrec.net/nhrec/National_Code_for_Health_Research_Ethics_v7.0.pdf", "document", "intermediate", 40, "nigeria", "free", "Free official Nigerian code; its stated scope is health research involving human participants and it does not automatically govern every non-health social-science project.", "official Nigerian research ethics code", "The current code states its scope and Nigerian requirements for health research involving human participants."),
    _resource("d078-science-psych-rcpsych-video", "What Is Forensic Psychiatry?", "Royal College of Psychiatrists", "https://www.youtube.com/watch?v=X-b6WMta-vA", "video", "intermediate", 50, "global", "free", "Free public professional-college video; UK institutional context is comparative.", "official Royal College of Psychiatrists video", "The College video introduces the medical specialty and its relationship to law and psychiatry."),
    _resource("d078-science-psych-nigeria-mental-health-act", "National Mental Health Act: Official Nigerian Ministry Policy Index", "Federal Ministry of Health and Social Welfare, Nigeria", "https://health.gov.ng/public-health-policies/", "webpage", "advanced", 60, "nigeria", "free", "Free Nigerian government policy index with a direct download link; verify the current text and any subsequent regulations before legal use.", "official Federal Ministry of Health policy index", "The Ministry's public-health policy index lists its National Mental Health Act document."),
    _resource("d078-science-psych-apa-code", "Ethical Principles of Psychologists and Code of Conduct", "American Psychological Association", "https://www.apa.org/ethics/code/principles.pdf", "document", "advanced", 70, "global", "free", "Free professional ethics code for comparative study; it is not Nigerian law and the APA periodically revises its standards.", "APA professional ethics code", "The code addresses informed consent, participant withdrawal, privacy, risk and experimental-treatment disclosure."),
    _resource("d078-science-psych-openstax-full", "Psychology 2e: Open Textbook", "OpenStax / Rice University", "https://openstax.org/details/books/psychology-2e", "book", "advanced", 80, "global", "free", "Free web and PDF textbook; use its research-methods and social-behavioural chapters as academic foundations.", "OpenStax textbook", "OpenStax provides the complete free psychology textbook and chapter materials."),
    _resource("d078-science-psych-forensic-curriculum", "Forensic Psychiatry Specialty Curriculum", "Royal College of Psychiatrists", "https://www.rcpsych.ac.uk/docs/default-source/training/curricula-and-guidance/2022-curricula/forensic-psychiatry-curriculum-final-16-june-22.pdf", "document", "expert", 90, "global", "free", "Free UK postgraduate specialist curriculum; included to define the advanced medical boundary, not as an undergraduate qualification route.", "professional specialty curriculum PDF", "The curriculum describes specialist clinical and legal capabilities required of forensic psychiatrists."),
    _resource("d078-science-psych-rcpsych-specialty", "Forensic Psychiatry: Specialty Overview", "Royal College of Psychiatrists", "https://www.rcpsych.ac.uk/members/your-faculties/forensic-psychiatry/about-us", "webpage", "expert", 100, "global", "free", "Free professional-college overview; UK practice is comparative and specialist.", "professional faculty overview", "The College describes forensic psychiatry as a medical specialty involving mental health, justice systems and clinical care."),

    _resource("d078-science-arch-onlaah-course", "African Archaeology and Heritage MOOC", "Online Learning on African Archaeology and Heritage", "https://www.onlaah.com/", "course", "beginner", 10, "africa", "free", "Course is offered free to everyone through its Coursera platform; platform registration may be requested.", "official African archaeology MOOC hub", "The project page links its open course and describes African archaeology and heritage learning."),
    _resource("d078-science-arch-onlaah-video", "Online Learning on African Archaeology and Heritage: Introduction", "German Archaeological Institute", "https://www.youtube.com/watch?v=AMBHIjOqnzI", "video", "beginner", 20, "africa", "free", "Free public project-introduction video; it introduces the learning initiative rather than teaching excavation skills.", "official project-introduction video", "The video describes the accessible African archaeology and heritage MOOC initiative."),
    _resource("d078-science-arch-coursera", "Archaeology and Heritage of Africa", "Universitat Autonoma de Barcelona / ONLAAH", "https://www.coursera.org/learn/archaeology-heritage-africa", "course", "intermediate", 30, "africa", "mixed", "Course learning content is open access; Coursera account or paid certificate prompts may vary by platform and region.", "university-led open online course", "The course covers African archaeology, methods, heritage management and case studies."),
    _resource("d078-science-arch-openlearn-thugga", "Exploring a Romano-African City: Thugga", "The Open University OpenLearn", "https://www.open.edu/openlearn/history-the-arts/history/exploring-romano-african-city-thugga/content-section-0?intro=1", "course", "intermediate", 40, "global", "free", "Free OpenLearn course with readings and videos; use as a comparative North African case, not Nigerian site evidence.", "Open University free course", "The course uses archaeology, history and audiovisual material to analyse Roman and indigenous North African contexts."),
    _resource("d078-science-arch-osteology-text", "Introduction to Human Osteology", "Grand Valley State University ScholarWorks", "https://scholarworks.gvsu.edu/books/4/", "book", "advanced", 50, "global", "free", "Open textbook under CC BY-NC 4.0; human remains images may be sensitive, and methods require appropriate training, permissions and context.", "open-access university textbook", "The book explains basic human osteology for archaeological and forensic anthropology settings."),
    _resource("d078-science-arch-bioarchaeology", "Bioarchaeology: Interpreting Human Behaviour from Skeletal Remains", "Social Sciences LibreTexts", "https://socialsci.libretexts.org/Bookshelves/Anthropology/Archaeology/Traces_-_An_Open_Introduction_to_Archaeology/02%3A_Getting_in_the_Dirt-_How_do_we_do_archaeology/2.07%3A_Bioarchaeology-_Interpreting_Human_Behavior_From_Skeletal_Remains", "webpage", "advanced", 60, "global", "free", "Free open educational chapter; it is an interpretive overview, not permission or practical certification to recover or handle remains.", "open archaeology textbook chapter", "The chapter situates human remains in archaeological context and links to open osteology learning materials."),
    _resource("d078-science-arch-iccrom-conservation", "Conservation and Management of Archaeological Sites and Artefacts", "ICCROM / ACCU Nara", "https://www.iccrom.org/courses/conservation-and-management-archaeological-sites-and-artefacts", "course", "advanced", 70, "global", "mixed", "The programme is free when offered but is selective, cohort-based and aimed at experienced heritage professionals; current availability may vary.", "international heritage conservation training page", "The course covers survey, excavation documentation, interpretation, management and conservation of archaeological sites and artefacts."),
    _resource("d078-science-arch-nigeria-act", "National Commission for Museums and Monuments Act", "Laws of the Federation of Nigeria / Policy and Legal Advocacy Centre", "https://placng.org/lawsofnigeria/laws/N19.pdf", "document", "expert", 80, "nigeria", "free", "Free legal text hosted by a Nigerian legal-policy repository; confirm current amendments and obtain qualified legal advice before fieldwork.", "Nigerian legislation text", "The Act addresses antiquities, excavation permits, archaeological discoveries and the Commission's authority."),
    _resource("d078-science-arch-ics-chart", "International Chronostratigraphic Chart 2026/06", "International Commission on Stratigraphy", "https://stratigraphy.org/ICSchart/ChronostratChart2026-06.pdf", "document", "expert", 90, "global", "free", "Free official chart; numerical ages can be revised and the chart does not date an archaeological artefact by itself.", "official international scientific standard chart", "The ICS identifies this as its current 2026/06 chart and explains that boundaries and numerical ages have different evidential status."),
    _resource("d078-science-arch-usgs-time", "Fossils, Rocks and Time", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/fossils/scale.html", "webpage", "expert", 100, "global", "free", "Free educational USGS material; it explains geological time, not archaeological dating of an individual object.", "official USGS educational publication", "The page explains how geologic intervals and fossils help organize Earth's history."),

    _resource("d078-science-geology-open-text", "An Introduction to Geology: Open Textbook", "Colorado Community College System Pressbooks", "https://pressbooks.ccconline.org/accintrogeology/", "book", "beginner", 10, "global", "free", "Free college-level open textbook; apply geologic interpretation only where the human-geography question calls for it.", "open college geology textbook", "The textbook covers introductory geology, geologic time and Earth history."),
    _resource("d078-science-geology-usgs-videos", "USGS Educational Videos and Animations: Geology", "U.S. Geological Survey", "https://www.usgs.gov/educational-resources/usgs-educational-videos-and-animations", "video", "beginner", 20, "global", "free", "Free USGS educational videos with captions or associated text; examples may be US-specific.", "official government video collection", "The USGS collection includes teaching videos on geology, earthquakes, landslides, mapping and earth science."),
    _resource("d078-science-geology-ics-chart", "International Chronostratigraphic Chart 2026/06", "International Commission on Stratigraphy", "https://stratigraphy.org/ICSchart/ChronostratChart2026-06.pdf", "document", "beginner", 30, "global", "free", "Free authoritative chart; use the version date because the international standard is periodically updated.", "official scientific reference chart", "The chart identifies formal geological time units and current consensus numerical ages."),
    _resource("d078-science-geology-usgs-time-intro", "How Was the Geologic Time Scale Made?", "U.S. Geological Survey", "https://www.usgs.gov/youth-and-education-in-science/introduction", "webpage", "intermediate", 40, "global", "free", "Free USGS educational explanation; a simplified teaching aid, not a substitute for the current ICS chart.", "official USGS education page", "The page introduces how the geologic time scale was constructed and used."),
    _resource("d078-science-geology-mit-video", "Geologic Time: The Ticking of Our Planet's 4.6 Billion Year Clock", "MIT BLOSSOMS", "https://web.mit.edu/blossoms/videos/lessons/geologic_time_ticking_our_planet%E2%80%99s_46_billion_year_clock/", "video", "intermediate", 50, "global", "free", "Free video lesson; its page flags a specific incorrect pyramids date, so avoid repeating that example and use the ICS chart for current ages.", "MIT educational video lesson", "The lesson uses a video and activities to build a conceptual understanding of deep time."),
    _resource("d078-science-geology-ngsa-mapping", "Geological Mapping in Nigeria", "Nigerian Geological Survey Agency", "https://ngsa.gov.ng/geological-mapping/", "webpage", "intermediate", 60, "nigeria", "free", "Free government information page; detailed state geological sheets may be available for purchase.", "official Nigerian geological survey information", "NGSA describes geological mapping and national geological-map products."),
    _resource("d078-science-geology-ngsa-national-map", "Litho-Structural Map of Nigeria", "Nigerian Geological Survey Agency", "https://ngsa.gov.ng/wp-content/uploads/2023/07/NGSA-National-Map-2m-Litho-structural-Map-FINAL.pdf", "dataset", "advanced", 70, "nigeria", "free", "Free national-scale map; scale and intended geoscientific use limit local parcel or community-level inference.", "official NGSA map PDF", "The map combines national geological and geophysical interpretation at 1:2,000,000 scale."),
    _resource("d078-science-geology-ngsa-geodata", "Nigeria Geological Survey Agency GeoData Centre", "Nigerian Geological Survey Agency", "https://ngsa.gov.ng/geodata-centre/", "dataset", "advanced", 80, "nigeria", "mixed", "Authoritative Nigerian geoscience repository; some data access, formats or services may be subject to specific terms.", "official Nigerian geoscience data portal", "The centre describes its repository of Nigerian geological maps, geochemical, aeromagnetic and mineral-resource data."),
    _resource("d078-science-geology-openlearn", "An Introduction to Geology", "The Open University OpenLearn", "https://www.open.edu/openlearn/science-maths-technology/an-introduction-geology", "course", "advanced", 90, "global", "free", "Free OpenLearn course; its broad geology is a supplement to, not a replacement for, specialist Nigerian geospatial and hazard evidence.", "Open University free course", "The course introduces geological processes, rock types and society's use of natural resources."),
    _resource("d078-science-geology-ngsa-maps", "Geological Maps of Nigeria", "Nigerian Geological Survey Agency", "https://ngsa.gov.ng/geological-maps/", "webpage", "expert", 100, "nigeria", "mixed", "Official map index; some state map sheets are available for purchase and coverage/scale must be checked before use.", "official Nigerian geological map catalogue", "The page lists Nigerian geological map resources and identifies map products available from the Agency."),

    _resource("d078-science-biology-openstax", "Biology 2e: Open Textbook", "OpenStax / Rice University", "https://openstax.org/books/biology-2e/pages/preface", "book", "beginner", 10, "global", "free", "Free web and PDF textbook; use relevant foundations without implying that a social-science role is clinical or laboratory practice.", "OpenStax biology textbook", "OpenStax describes broad coverage of genetics, organismal biology, evolution and ecology."),
    _resource("d078-science-biology-ecology", "Biology 2e: The Scope of Ecology", "OpenStax / Rice University", "https://openstax.org/books/biology-2e/pages/44-1-the-scope-of-ecology", "webpage", "beginner", 20, "global", "free", "Free chapter section; apply ecology when the research question includes human-environment or animal-environment relations.", "OpenStax ecology chapter", "The section introduces ecological levels, organisms and environmental interactions."),
    _resource("d078-science-biology-behaviour", "Biology 2e: Behavioral Biology", "OpenStax / Rice University", "https://openstax.org/books/biology-2e/pages/45-7-behavioral-biology-proximate-and-ultimate-causes-of-behavior", "webpage", "intermediate", 30, "global", "free", "Free textbook section; animal behaviour concepts are not automatically transferable to human behaviour without an appropriate theory and design.", "OpenStax animal-behaviour section", "The chapter addresses proximate and ultimate explanations, learning, communication and animal behaviour."),
    _resource("d078-science-biology-usgs-ecosystems", "Ecosystems Education: Ecology, Ecosystems and Biology", "U.S. Geological Survey", "https://www.usgs.gov/educational-resources/ecosystems-education", "webpage", "intermediate", 40, "global", "free", "Free USGS educational resource page; the Agency notes that it is updating education pages, so the availability of specific activities may vary.", "official USGS education page", "The page identifies its ecology and ecosystems topic and links to selected materials while its education pages are being updated."),
    _resource("d078-science-biology-mit-animal-behavior", "MIT 9.20: Introduction to Animal Behavior", "MIT OpenCourseWare", "https://www.youtube.com/watch?v=CqJkz9SfGk4", "video", "intermediate", 50, "global", "free", "Free public MIT OpenCourseWare lecture; YouTube access and advertising may vary.", "official MIT OpenCourseWare lecture", "The lecture introduces approaches to studying animal behaviour and links to the full course."),
    _resource("d078-science-biology-aza-methods", "Methods for Animal Behavior Research", "Association of Zoos and Aquariums", "https://www.aza.org/methods-for-animal-behavior-research", "course", "advanced", 60, "global", "free", "Free undergraduate-level online tutorial with chapter materials and supplementary PDFs; do not conduct animal studies without ethics approval and appropriate expertise.", "professional association educational tutorial", "The tutorial covers successive stages of animal-behaviour research and includes video samples."),
    _resource("d078-science-biology-sampling-practice", "Animal Behaviour Sampling: Student Practice Video", "Animal Behavior Society", "https://www.youtube.com/watch?v=ay-7LNMab40", "practice", "advanced", 70, "global", "free", "Free student practice video; use only as an observation exercise and do not disturb or manipulate wildlife.", "animal-behaviour observation training video", "The resource directs students to develop a research question and ethogram before practicing observation."),
    _resource("d078-science-biology-gbif-nigeria", "GBIF Biodiversity Occurrence Data for Nigeria", "Global Biodiversity Information Facility", "https://www.gbif.org/country/NG/about", "dataset", "advanced", 80, "nigeria", "free", "Open occurrence data have publisher-specific licenses, uneven coverage and sampling biases; inspect each dataset's license and metadata.", "international open biodiversity data portal", "The Nigeria profile summarizes species occurrence records, geographic coverage and data publishers."),
    _resource("d078-science-biology-ncf-birds", "Nigerian Conservation Foundation: Birds of Nigeria Dataset", "Nigerian Conservation Foundation / GBIF", "https://www.gbif.org/dataset/ddb362fd-38cf-4bac-b7a2-19c614fcfae9", "dataset", "expert", 90, "nigeria", "free", "Public biodiversity records with their own metadata and reuse license; spatial and taxonomic gaps must be reported.", "Nigeria biodiversity occurrence dataset", "The dataset project digitizes Nigerian bird and protected-area evidence for open biodiversity use."),
    _resource("d078-science-biology-ncf-report", "Nigeria Conservation Foundation 2024 Impact Report", "Nigerian Conservation Foundation", "https://ncfnigeria.org/wp-content/uploads/2025/07/NCF-2024-Impact-Report.pdf", "document", "expert", 100, "nigeria", "free", "Free organizational report; treat it as the Foundation's account of its work and distinguish advocacy claims from independently evaluated outcomes.", "Nigerian conservation organization report", "The report describes NCF's Nigeria biodiversity and conservation work."),

    _resource("d078-socialbiology-openstax-psychology", "Psychology 2e: Biological Bases of Behavior", "OpenStax / Rice University", "https://openstax.org/books/psychology-2e/pages/3-introduction", "book", "beginner", 10, "global", "free", "Free open textbook chapter; use as biological background only when the social-behaviour question warrants it, not as a clinical or causal shortcut.", "OpenStax open textbook chapter", "OpenStax introduces genetics, nervous-system function and endocrine systems as biological mechanisms studied in psychology.", "2026-12-15"),
    _resource("d078-socialbiology-human-genetics", "Psychology 2e: Human Genetics, Genes and Environment", "OpenStax / Rice University", "https://openstax.org/books/psychology-2e/pages/3-1-human-genetics", "webpage", "beginner", 20, "global", "free", "Free textbook section; it emphasizes gene-environment interaction and does not justify genetic determinism or group-level biological stereotyping.", "OpenStax textbook section", "The section introduces genotype, phenotype, evolution and gene-environment interaction in behavior research.", "2026-12-15"),
    _resource("d078-socialbiology-nervous-system", "Psychology 2e: Cells of the Nervous System", "OpenStax / Rice University", "https://openstax.org/books/psychology-2e/pages/3-2-cells-of-the-nervous-system", "webpage", "intermediate", 30, "global", "free", "Free textbook section; use for foundational vocabulary, not diagnosis, treatment or claims that neural correlates explain social institutions.", "OpenStax textbook section", "The section explains neurons, signaling and neurotransmission as introductory biological mechanisms.", "2026-12-15"),
    _resource("d078-socialbiology-noba-social-neuroscience", "Social Neuroscience: Linking Biological and Social Levels", "Noba Project / University of Colorado Boulder and University of Delaware", "https://nobaproject.com/modules/social-neuroscience", "webpage", "intermediate", 40, "global", "free", "Free educational module; treat neural and physiological measures as one level of evidence alongside social context and behavior.", "open educational psychology module", "The module defines social neuroscience and explains reciprocal links among social processes, physiology and behavior.", "2026-12-15"),
    _resource("d078-socialbiology-mit-brain-video", "MIT 9.00SC Lecture 3: Brain Structure and Functions", "MIT OpenCourseWare", "https://www.youtube.com/watch?v=SjjGiqf96rI", "video", "intermediate", 50, "global", "free", "Free MIT OpenCourseWare lecture under CC BY-NC-SA; YouTube access, captions and advertising may vary.", "official MIT OpenCourseWare lecture video", "MIT identifies this as Lecture 3 on brain structure and functions in its undergraduate Introduction to Psychology course.", "2026-12-15"),
    _resource("d078-socialbiology-mit-emotion-video", "MIT 9.00SC: Emotion and Motivation", "MIT OpenCourseWare", "https://ocw.mit.edu/courses/9-00sc-introduction-to-psychology-fall-2011/pages/emotion-motivation/", "video", "intermediate", 60, "global", "free", "Free OpenCourseWare lecture page with video and readings; use as an introductory account, not as a clinical assessment resource.", "official MIT OpenCourseWare lecture page", "The lecture discusses emotion, its expression and brain systems involved in emotional processing and regulation.", "2026-12-15"),
    _resource("d078-socialbiology-computational-methods", "Computational Methods in Social Neuroscience: Recent Advances", "National Library of Medicine / PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC8343570/", "document", "advanced", 70, "global", "free", "Free open-access review; methods and findings are specialized and should be read with attention to design, measurement and inference limits.", "peer-reviewed open-access methods review", "The review surveys computational models, neuroimaging, behavioral measures and current methodological directions in social neuroscience.", "2026-12-15"),
    _resource("d078-socialbiology-nhrec-code", "National Code for Health Research Ethics in Nigeria", "National Health Research Ethics Committee of Nigeria", "https://www.nhrec.net/nhrec/National_Code_for_Health_Research_Ethics_v7.0.pdf", "document", "advanced", 80, "nigeria", "free", "Official Nigerian code; applies to health research involving human participants in Nigeria and is not automatically the governing code for every social-science project.", "official Nigerian research ethics code", "The code specifies its scope and requirements for health research involving human participants in Nigeria.", "2026-12-15"),
    _resource("d078-socialbiology-deep-social-neuroscience", "Deep Social Neuroscience: Promise and Peril of Neural Networks", "National Library of Medicine / PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10880882/", "document", "expert", 90, "global", "free", "Free open-access review; an advanced methods discussion, not a recommendation to collect neural data or use predictive models in student projects.", "peer-reviewed open-access methods review", "The paper explains possible neural-network uses in social neuroscience and the associated methodological risks.", "2026-12-15"),
    _resource("d078-socialbiology-nigeria-data-protection", "Nigeria Data Protection Act 2023: Health and Genetic Data", "Nigeria Data Protection Commission", "https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf", "document", "expert", 100, "nigeria", "free", "Official Act text; use for legal literacy and refer operational questions to current Commission guidance or qualified counsel.", "official Nigerian legislation PDF", "The Act defines personal and sensitive personal data and includes health status and specified genetic or biometric data.", "2026-12-15"),

    _resource("d078-thanatology-biology-who-cause-death", "WHO Cause-of-Death Overview: From Measurement to Statistics", "World Health Organization", "https://www.who.int/standards/classifications/classification-of-diseases/cause-of-death", "webpage", "beginner", 10, "global", "free", "Free WHO overview; use to distinguish biological cause-of-death recording from social meanings, rituals and bereavement; certification remains a medical responsibility.", "official WHO cause-of-death resource", "WHO outlines the capture, coding, selection and analysis pipeline and states that medical certification is the responsibility of the practitioner.", "2026-12-15"),
    _resource("d078-thanatology-biology-who-intro-video", "Welcome to the ICD Universe: Introduction to ICD-11", "WHO International Classification of Diseases", "https://www.youtube.com/watch?v=jPW0sahWWg0", "video", "beginner", 20, "global", "free", "Free public WHOICD11 video; YouTube access, captions and advertising may vary. It introduces classification, not medical practice.", "official WHO ICD-11 video", "The official WHOICD11 channel describes this short video as a general introduction to ICD-11 and its purpose.", "2026-12-15"),
    _resource("d078-thanatology-biology-nbs-bulletin", "Nigeria Demographic Statistical Bulletin 2022: Historical Mortality Tables", "National Bureau of Statistics Nigeria", "https://www.nigerianstat.gov.ng/pdfuploads/DEMOGRAPHIC_BULLETIN_2022_FINAL.pdf#page=32", "document", "intermediate", 30, "nigeria", "free", "Free official Nigerian bulletin; the linked tables report historical estimates through 2022 and must not be represented as current death-registration completeness or present-day rates.", "official Nigerian statistical bulletin PDF", "The bulletin includes state-level crude death-rate tables for 2015–2022 and documents the referenced National Population Commission source.", "2026-12-15"),
    _resource("d078-thanatology-biology-npc-vitalreg", "Nigeria VitalReg and Electronic Civil Registration: NPC Overview", "National Population Commission Nigeria", "https://www.nationalpopulation.gov.ng/news/npc-barnksforte-unicef-partner-to-improve-vitalreg-system-in-nigeria", "webpage", "intermediate", 40, "nigeria", "free", "Free official NPC explainer on VitalReg and e-CRVS; use for institutional context, not as a mortality dataset or a current completeness estimate.", "official Nigerian Population Commission explainer", "NPC describes the VitalReg system and its intended role in recording civil events including deaths and supporting vital statistics.", "2026-12-15"),
    _resource("d078-thanatology-biology-nan-ecrvs-video", "NPC Rolls Out Digital Birth and Death Registration in Oyo", "News Agency of Nigeria", "https://www.youtube.com/watch?v=bAItIKdLHOo", "video", "intermediate", 50, "nigeria", "free", "Free public News Agency of Nigeria report; this concerns the Oyo rollout and must not be generalized into a national mortality-coverage estimate.", "Nigerian news-agency video report", "The report covers NPC's 2026 electronic civil-registration rollout in Oyo State.", "2026-12-15"),
    _resource("d078-thanatology-biology-un-vital-statistics", "Principles and Recommendations for a Vital Statistics System, Revision 3", "United Nations Statistics Division", "https://unstats.un.org/unsd/demographic/standmeth/principles/M19Rev3en.pdf", "book", "advanced", 60, "global", "free", "Free UN statistical standard; it is a system-design reference, not Nigerian law or a clinical cause-of-death manual.", "United Nations statistical handbook PDF", "The revision covers vital-statistics systems, civil registration, complementary sources and quality assurance.", "2026-12-15"),
    _resource("d078-thanatology-biology-who-mortality-database", "WHO Mortality Database: Country, Age, Sex and Cause Data", "World Health Organization", "https://www.who.int/data/data-collection-tools/who-mortality-database", "dataset", "advanced", 70, "global", "free", "Free WHO data and documentation; country coverage and completeness vary, and users must inspect metadata, ICD revisions and source notes before comparing trends.", "official WHO mortality data portal", "WHO describes the database as detailed national data transmitted by competent authorities and provides download files and documentation.", "2026-12-15"),
    _resource("d078-thanatology-biology-who-score-nigeria", "WHO SCORE 2025: Nigeria Health-Data System Assessment", "World Health Organization", "https://cdn-auth-cms.who.int/media/aut/docs/default-source/documents/ddi/score/country-profiles-2025/nga_who_score_2025_en.pdf#page=8", "document", "advanced", 80, "nigeria", "free", "Free WHO assessment covering data from 2018–2024; use to assess data-system availability and quality, not as an individual-level mortality dataset.", "official WHO Nigeria SCORE country-profile PDF", "The profile reports Nigeria's SCORE assessment and availability of health-data indicators, including mortality-related system measures.", "2026-12-15"),
    _resource("d078-thanatology-biology-who-icd-guide", "ICD-11 Reference Guide: Mortality and Cause-of-Death Data", "World Health Organization", "https://icdcdn.who.int/icd11referenceguide/en/html/index.html", "document", "expert", 90, "global", "free", "Free WHO reference guide; its page is marked draft. Use as a technical reference for interpreting classified data, never to certify a death or make a medical determination.", "official WHO ICD-11 reference guide", "The guide includes mortality statistics, underlying-cause concepts, verbal autopsy and digital reporting sections; the hosted guide is labelled draft.", "2026-12-15"),
    _resource("d078-thanatology-biology-who-anacod", "WHO ANACoD-3: Analysing Mortality Levels and Causes of Death", "World Health Organization", "https://anacod-cdn.azureedge.net/v11/", "software", "expert", 100, "global", "free", "Free data-analysis tool for advanced users with population and mortality data; it supports quality and trend checks, not cause-of-death certification or clinical judgement.", "official WHO mortality-analysis tool", "WHO describes ANACoD-3 as supporting completeness checks, plausibility analysis and multi-period mortality trends.", "2026-12-15"),
]


GROUPS = {
    "genomics": (GENOMICS_IDS, "Genomics and family-pedigree evidence", [resource["id"] for resource in RESOURCES[:10]]),
    "psychology": (PSYCHOLOGY_IDS, "Psychology research, ethics and forensic-psychiatry boundaries", [resource["id"] for resource in RESOURCES[10:20]]),
    "archaeology": (ARCHAEOLOGY_IDS, "Archaeology, osteology, conservation and geological-time context", [resource["id"] for resource in RESOURCES[20:30]]),
    "geology": (GEOLOGY_IDS, "Geology as context for human geography and Nigerian place-based analysis", [resource["id"] for resource in RESOURCES[30:40]]),
    "applied_zoology": (APPLIED_ZOOLOGY_IDS, "Applied zoology only when the named task concerns animal behaviour or human–animal relations", [resource["id"] for resource in RESOURCES[40:50]]),
    "human_behaviour_biology": (BEHAVIOUR_BIOLOGY_IDS, "Conditional biological evidence for social-behaviour research; use only when the question and evidence require it", [resource["id"] for resource in RESOURCES[50:60]]),
    "thanatology_biology": (THANATOLOGY_BIOLOGY_IDS, "Conditional biology for thanatology: distinguish mortality measures from social meanings; no medical certification", [resource["id"] for resource in RESOURCES[60:70]]),
}

SUPERSEDED_RESOURCE_IDS_BY_TARGET = {
    target_id: [resource["id"] for resource in RESOURCES[40:50]]
    for target_id in (*BEHAVIOUR_BIOLOGY_IDS, *THANATOLOGY_BIOLOGY_IDS)
}
SUPERSEDED_RESOURCE_IDS_BY_TARGET[THANATOLOGY_BIOLOGY_IDS[0]].append(
    "d078-thanatology-biology-wh-anacod"
)

NIGERIA_CONTEXT_REQUIRED = {
    target_id: True
    for target_ids, _, _ in GROUPS.values()
    for target_id in target_ids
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

    if len(resources_by_id) != len(RESOURCES) or len(RESOURCES) != 70:
        raise ValueError("Science and human-sciences batch must contain 70 unique resource records")
    duplicate_ids = sorted(set(resources_by_id) & set(catalog))
    if duplicate_ids:
        raise ValueError(f"Science and human-sciences batch shadows existing resource IDs: {duplicate_ids}")

    targets = []
    for target_ids, focus, resource_ids in GROUPS.values():
        if len(resource_ids) != 10 or len(set(resource_ids)) != 10:
            raise ValueError(f"Each resource bundle must contain ten unique links: {focus}")
        for target_id in target_ids:
            if target_id not in inventory_by_id:
                raise ValueError(f"Science and human-sciences batch contains a target outside the frozen inventory: {target_id}")
            expected = inventory_by_id[target_id]
            if target_id not in open_ids and closed_by_batch.get(target_id) != BATCH_ID:
                raise ValueError(f"Science and human-sciences batch includes a target not open or closed by this batch: {target_id}")
            if expected.get("source_node_kind") != "role_item_candidate":
                raise ValueError(f"Science and human-sciences batch contains a non-item target: {target_id}")
            target = {
                "target_id": target_id,
                "target_name": expected["target_name"],
                "role_ids": expected.get("role_ids") or [],
                "area_ids": expected.get("area_ids") or [],
                "quality_review_status": "closed",
                "quality_reviewed_on": "2026-12-15" if target_id in REVIEWED_TODAY_IDS else ACCESS_DATE,
                "nigeria_context_required": True,
                "resource_links": [
                    {
                        "resource_id": resource_id,
                        "locator": f"{focus}: {resources_by_id[resource_id]['targetName']}"[:130],
                    }
                    for resource_id in resource_ids
                ],
            }
            targets.append(target)

    if len(targets) != 15 or set(target["target_id"] for target in targets) != {
        *GENOMICS_IDS, *PSYCHOLOGY_IDS, *ARCHAEOLOGY_IDS, *GEOLOGY_IDS, *BIOLOGY_IDS
    }:
        raise ValueError("Science and human-sciences target inventory drifted")
    if set(resource_id for _, _, resource_ids in GROUPS.values() for resource_id in resource_ids) != set(resources_by_id):
        raise ValueError("Science and human-sciences batch has unassigned or unexpected resources")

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
            "sequence_order": "beginner-to-expert; local sources are distinguished from international foundations, and specialist or clinical boundaries remain explicit",
        },
        "superseded_resource_ids_by_target": SUPERSEDED_RESOURCE_IDS_BY_TARGET,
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
