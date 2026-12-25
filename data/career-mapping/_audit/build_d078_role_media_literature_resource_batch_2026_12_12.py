from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z11_media_literature.json"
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
        "d078-role-media-noun-mac111",
        "NOUN MAC 111: Introduction to Mass Communication",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/MAC%20111.pdf#page=1",
        "document", "beginner", 10,
        "Begin with core concepts, media forms and mass communication; the guide uses Nigerian examples and is written for new learners.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; the link does not grant rights to redistribute the PDF.",
        "Official NOUN courseware and course description checked; the introductory level, media forms and Nigerian examples are stated in the guide.",
        "https://nou.edu.ng/coursewarecontent/MAC%20111.pdf",
    ),
    _resource(
        "d078-role-media-noun-mac121",
        "NOUN MAC 121: Introduction to News Reporting and Writing",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/MAC%20121.pdf#page=1",
        "document", "beginner", 12,
        "Introductory Nigerian courseware on print, broadcast and online journalism, news writing, reporting and professional ethics.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; treat legal content as a study outline and verify current law separately.",
        "Official NOUN courseware opened; title, reporting scope and Nigeria-specific context checked. Older legal references are not used as current law.",
        "https://nou.edu.ng/coursewarecontent/MAC%20121.pdf",
    ),
    _resource(
        "d078-role-media-noun-mac225",
        "NOUN MAC 225: News Writing and Reporting",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/MAC%20225%20%282%29.pdf#page=4",
        "document", "intermediate", 30,
        "Practise news gathering, interviews and publishable print or broadcast stories; the guide includes assignments and legal/ethical cautions.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; the link does not grant rights to redistribute the PDF.",
        "Official NOUN courseware opened; the learning objectives, reporting activities and law/ethics unit were checked.",
        "https://nou.edu.ng/coursewarecontent/MAC%20225%20%282%29.pdf",
    ),
    _resource(
        "d078-role-media-noun-mac324",
        "NOUN MAC 324: Film, Cinema and Literature",
        "National Open University of Nigeria",
        "https://www.nou.edu.ng/coursewarecontent/MAC%20324%20FILM%2C%20CINEMA%20AND%20LITERATURE.pdf#page=1",
        "document", "intermediate", 34,
        "Connect literature with film as communication: Nigerian film history, Nollywood, production, criticism, review and film-literature comparison.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; the link does not grant rights to redistribute the PDF.",
        "Official NOUN course guide opened; its objectives and modules explicitly cover Nigerian film, literature, criticism and review.",
        "https://www.nou.edu.ng/coursewarecontent/MAC%20324%20FILM%2C%20CINEMA%20AND%20LITERATURE.pdf",
    ),
    _resource(
        "d078-role-media-noun-mac411",
        "NOUN MAC 411: Media Law and Ethics (foundational course guide)",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/MAC%20411%20MEDIA%20LAW%20AND%20ETHICS.pdf#page=1",
        "document", "intermediate", 36,
        "Use its Nigerian media-law course structure for concepts such as defamation, sources, contempt, copyright and ethics; cross-check every law against current primary sources.",
        "official Nigerian university courseware PDF", "nigeria",
        "Free public courseware for reading; some legal references are older and must not replace current statutes or regulator codes.",
        "Official NOUN guide and its law/ethics modules checked; identified as a conceptual course guide, not current legal authority.",
        "https://nou.edu.ng/coursewarecontent/MAC%20411%20MEDIA%20LAW%20AND%20ETHICS.pdf",
    ),
    _resource(
        "d078-role-media-nigerian-press-code",
        "Code of Ethics for Nigerian Journalists",
        "Nigerian Press Council",
        "https://presscouncil.gov.ng/code-of-ethics/",
        "webpage", "intermediate", 40,
        "Apply Nigerian standards for editorial independence, accuracy, privacy, confidentiality, public interest, attribution and copyright.",
        "official Nigerian press-regulator ethics code", "nigeria",
        "Free official webpage; consult the council's current publications for amendments or replacement guidance.",
        "Official Nigerian Press Council page opened; code provisions on accuracy, privacy, sources, access to information, plagiarism and copyright checked.",
        "https://presscouncil.gov.ng/code-of-ethics/",
    ),
    _resource(
        "d078-role-media-nbc-code-sixth-edition",
        "Nigeria Broadcasting Code: Sixth Edition",
        "National Broadcasting Commission, Nigeria",
        "https://www.nbc.gov.ng/assets/uploads/2026/01/NBC-Brochure-CODE.pdf",
        "document", "advanced", 60,
        "Primary Nigerian broadcast standards for programme content, advertising, political broadcasting, children's programming, local content and technical standards.",
        "official Nigerian broadcast-regulator code PDF", "nigeria",
        "Free regulator-hosted PDF; use with the separately published addendum and re-check the regulator's current-edition label.",
        "The official NBC regulatory library lists this linked Sixth Edition as the current code; the linked PDF binary was not independently rendered in the browser tool.",
        "https://www.nbc.gov.ng/regulations.html",
    ),
    _resource(
        "d078-role-media-nbc-code-addendum-2026",
        "Nigeria Broadcasting Code: Sixth Edition Addendum",
        "National Broadcasting Commission, Nigeria",
        "https://www.nbc.gov.ng/assets/uploads/2026/02/NBC-Brochure-6TH-EDITION-AMENDED-addendum.pdf",
        "document", "advanced", 62,
        "Read alongside the Sixth Edition: the NBC identifies this document as an amendment to the current Nigeria Broadcasting Code.",
        "official Nigerian broadcast-regulator amendment PDF", "nigeria",
        "Free regulator-hosted PDF; check the NBC library for later amendments before relying on a provision.",
        "The official NBC regulatory library labels the linked Sixth Edition addendum as an amendment; the linked PDF binary was not independently rendered in the browser tool.",
        "https://www.nbc.gov.ng/regulations.html",
    ),
    _resource(
        "d078-role-media-ncc-copyright-act-2022",
        "Copyright Act, 2022 (Nigeria; Act No. 8 of 2023)",
        "Nigerian Copyright Commission",
        "https://www.copyright.gov.ng/CopyrightAct/CopyrightAct2023FinalPublication1.pdf#page=7",
        "document", "advanced", 64,
        "Primary statute covering eligible works, literary and audiovisual rights, exceptions, licences, infringement, online content and performers' rights.",
        "official Nigerian Copyright Commission statute PDF", "nigeria",
        "Free official statute PDF; educational reading only, not legal advice or permission to reuse protected works.",
        "The Commission's Act page links this 68-page gazetted Copyright Act; title, Act number, assent date and relevant sections checked.",
        "https://www.copyright.gov.ng/CopyrightAct/",
    ),
    _resource(
        "d078-role-media-nhrc-expression-advisory-2025",
        "Freedom of Expression in Nigeria: NHRC Advisory on the Cybercrimes Act Amendment",
        "National Human Rights Commission, Nigeria",
        "https://www.nigeriarights.gov.ng/files/NHRC%20Advisory%20on%20Right%20to%20Freedom%20of%20Expression%20in%20Nigeria.pdf#page=1",
        "document", "advanced", 66,
        "Read the 2025 Nigerian rights advisory for freedom-of-expression principles and the 2024 Cybercrimes Act amendment as they affect journalists and digital speakers.",
        "official Nigerian human-rights commission legal advisory PDF", "nigeria",
        "Free official advisory for education; check later legislation and obtain qualified advice for live legal decisions.",
        "Official NHRC PDF opened; publication date, audience and analysis of the 2024 Cybercrimes Act amendment and expression rights checked.",
        "https://www.nigeriarights.gov.ng/",
    ),
    _resource(
        "d078-role-media-mcsn-copyright-act-video",
        "The Nigerian Copyright Act 2022: A Guide for Right Owners and Users",
        "Musical Copyright Society Nigeria",
        "https://www.youtube.com/watch?v=_Q29YFq1IEg",
        "video", "intermediate", 44,
        "A Nigerian rights-management explainer focused on creators, music use and rights-owner practice; pair it with the full Act and do not generalise its music examples to every work.",
        "Nigerian collective-management-organisation educational video", "nigeria",
        "Free public YouTube video, subject to player availability and platform terms; playback was not independently verified.",
        "MCSN channel attribution, video title, publication metadata and description of its Nigerian Act/music-rights focus checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=_Q29YFq1IEg",
    ),
    _resource(
        "d078-role-media-wipo-copyright-guide",
        "Understanding Copyright and Related Rights",
        "World Intellectual Property Organization",
        "https://www.wipo.int/edocs/pubdocs/en/wipo_pub_909_2016.pdf#page=4",
        "book", "beginner", 20,
        "Plain-language global introduction to copyright and related rights; use it to orient before studying Nigeria's current Copyright Act.",
        "international intellectual-property learning publication", "global",
        "Free WIPO publication to read; it is not country-specific legal guidance and its publication date should be noted.",
        "Official WIPO publication record and linked PDF checked; scope is a non-specialist international introduction, not jurisdiction-specific advice.",
        "https://www.wipo.int/publications/en/details.jsp?id=4080",
    ),
    _resource(
        "d078-role-media-wipo-copyright-video",
        "WIPO Mobile Apps IP Course: Module 2, Copyright",
        "World Intellectual Property Organization",
        "https://multimedia.wipo.int/wipo/en/ip/wipo_ip_mobile_app_module_2-720p.mp4",
        "video", "intermediate", 42,
        "WIPO's copyright module uses mobile-app examples to explain intellectual property; compare its international overview with Nigeria's Copyright Act.",
        "official international intellectual-property course video", "global",
        "Free WIPO-hosted video; playback was not independently verified and the module is not Nigeria-specific legal advice.",
        "WIPO course page lists Module 2 as copyright and provides a video and PDF; direct MP4 link captured, playback was not independently verified.",
        "https://www.wipo.int/en/web/mobile-apps/index",
    ),
    _resource(
        "d078-role-media-crashcourse-literacy-1",
        "Introduction to Media Literacy: Crash Course Media Literacy #1",
        "CrashCourse",
        "https://www.youtube.com/watch?v=AD7N-1Mj-DU",
        "video", "beginner", 14,
        "Short entry lesson on how media messages work and how to begin distinguishing media messages from their effects.",
        "public educational video lesson", "global",
        "Free public YouTube video, subject to player availability and platform terms; playback was not independently verified.",
        "CrashCourse title and indexed lesson description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=AD7N-1Mj-DU",
    ),
    _resource(
        "d078-role-media-crashcourse-literacy-4",
        "Media and the Mind: Crash Course Media Literacy #4",
        "CrashCourse",
        "https://www.youtube.com/watch?v=TAdkzxB4WFo",
        "video", "intermediate", 46,
        "Build on introductory literacy by examining how people process media messages and how that shapes interpretation.",
        "public educational video lesson", "global",
        "Free public YouTube video, subject to player availability and platform terms; playback was not independently verified.",
        "CrashCourse episode title and indexed description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=TAdkzxB4WFo",
    ),
    _resource(
        "d078-role-media-nptel-intro-video",
        "NPTEL: Introduction to Media and Communication",
        "NPTEL, Indian Institute of Technology Guwahati; Prof. Rituparna Patgiri",
        "https://www.youtube.com/watch?v=2X-v9aljMvY",
        "video", "beginner", 16,
        "Lecture 1 opens a sociology-led course by framing media and communication as linked social phenomena.",
        "university sociology lecture video", "global",
        "Free public NPTEL YouTube lecture, subject to player availability and platform terms; playback was not independently verified.",
        "NPTEL channel, lecture title, instructor, department and course attribution checked; playback was not independently verified.",
        "https://nptel.ac.in/courses/109103002?tab=lessons",
    ),
    _resource(
        "d078-role-media-nptel-africa-news-video",
        "NPTEL: African Representations in News Media",
        "NPTEL, Indian Institute of Technology Guwahati; Prof. Rituparna Patgiri",
        "https://www.youtube.com/watch?v=TkwJseyrrtM",
        "video", "advanced", 52,
        "Advanced comparative lecture for examining how Africa is represented in news; use it to develop critical framing questions, not as a Nigeria-only case.",
        "university sociology lecture video", "global",
        "Free public NPTEL YouTube lecture, subject to player availability and platform terms; playback was not independently verified.",
        "NPTEL course and indexed lecture title/description checked; playback was not independently verified.",
        "https://nptel.ac.in/courses/109103002?tab=lessons",
    ),
    _resource(
        "d078-role-media-nptel-sociology-course",
        "NPTEL Sociology of Media and Communication: 42-lesson course",
        "NPTEL, Indian Institute of Technology Guwahati",
        "https://nptel.ac.in/courses/109103002?tab=lessons",
        "course", "advanced", 50,
        "Progress from media basics and print/television to sociological theory, representation, digital media, social change and AI; lessons are marked Watch only.",
        "official university open online course", "global",
        "Course lessons are free to watch; a certificate and exam may require paid enrolment. Course examples are not Nigeria-specific.",
        "Official NPTEL course page checked for 8 weeks, 42 lessons, course scope, lesson sequence and Watch-only access; certificate is separate.",
        "https://nptel.ac.in/courses/109103002",
    ),
    _resource(
        "d078-role-media-african-media-society-book",
        "Media & Society: A Pocket Textbook",
        "Marion Walton and collaborators",
        "https://marionwalton.github.io/media-and-society/",
        "book", "intermediate", 32,
        "African media and society text using cultural studies and social semiotics; connect media forms to local contexts rather than importing U.S.-only cases.",
        "open African media-studies textbook", "africa",
        "Free online book and PDF under CC BY-SA 4.0; attribution and share-alike apply to reuse.",
        "Publisher-hosted book, African focus, online/PDF availability and CC BY-SA 4.0 license checked.",
        "https://marionwalton.github.io/media-and-society/",
    ),
    _resource(
        "d078-role-media-studies-101-book",
        "Media Studies 101",
        "Open textbook contributors; hosted by eCampusOntario Open Library",
        "https://openlibrary-repo.ecampusontario.ca/jspui/bitstream/123456789/279/1/Media-Studies-101-1487109354.pdf#page=10",
        "book", "intermediate", 38,
        "Open textbook on media analysis, communication and culture, semiotics, institutions, political economy, audiences and representation.",
        "open media-studies textbook PDF", "global",
        "Free PDF under CC BY 4.0; attribution is required for reuse. Examples may need Nigerian contextualisation.",
        "Open textbook metadata, contents and CC BY 4.0 license checked; direct eCampusOntario PDF link captured.",
        "https://mediatexthack.wordpress.com/",
    ),
    _resource(
        "d078-role-media-news-reporting-book",
        "Media News and Reporting: A Guide for Beginning Journalists",
        "Joelle Milholm; Arapahoe Community College Pressbooks",
        "https://pressbooks.ccconline.org/medianewsandreporting/",
        "book", "beginner", 28,
        "Practical reporting text on gathering and verifying information, news writing, ethics and law; use its U.S.-specific legal examples only for comparison.",
        "open journalism textbook", "global",
        "Free online book under CC BY-NC-SA 4.0 except where noted; attribution, non-commercial and share-alike conditions apply to reuse.",
        "Publisher-hosted book, author, journalism scope, ethics/law chapters and CC BY-NC-SA 4.0 license checked.",
        "https://pressbooks.ccconline.org/medianewsandreporting/",
    ),
    _resource(
        "d078-role-media-minnesota-media-culture-book",
        "Understanding Media and Culture: An Introduction to Mass Communication",
        "University of Minnesota Libraries Publishing",
        "https://open.lib.umn.edu/mediaandculture/open/download?type=pdf#page=740",
        "book", "intermediate", 48,
        "Use Chapters 14-15 for media ethics, regulation, law, censorship and ownership; U.S.-specific legal examples are comparative, not Nigerian guidance.",
        "open introductory mass-communication textbook PDF", "global",
        "Free full-text PDF under CC BY-NC-SA; the 2010 text is not substantially updated, so use its concepts, not its current-law claims.",
        "University-hosted full text, chapter contents, stated 2010 edition context and CC BY-NC-SA license checked.",
        "https://open.lib.umn.edu/mediaandculture/",
    ),
    _resource(
        "d078-role-media-unesco-disinformation-handbook",
        "Journalism, Fake News and Disinformation: Handbook for Journalism Education and Training",
        "UNESCO; edited by Cherilyn Ireton and Julie Posetti",
        "https://unesdoc.unesco.org/in/documentViewer.xhtml?ark=%2Fark%3A%2F48223%2Fpf0000265552%2FPDF%2F265552eng.pdf&file=%2Fin%2Frest%2FannotationSVC%2FDownloadWatermarkedAttachment%2Fattach_upload_b32bbe07-eead-4498-8d19-f4e32251a6d7%3F_%3D265552eng.pdf&id=p%3A%3Ausmarcdef_0000265552&locale=en&multi=true&v=2.1.196",
        "document", "advanced", 54,
        "Advanced journalism-education handbook on information disorder, verification and disinformation; use modules for fact-checking and digital verification practice.",
        "international journalism-education handbook PDF", "global",
        "Free UNESCO publication; its open-license terms permit reuse with attribution under CC BY-SA 3.0 IGO.",
        "UNESCO publication record checked for title, 2018 date, journalism-education purpose and verification modules; direct English document link captured.",
        "https://www.unesco.org/en/articles/journalism-fake-news-disinformation",
    ),
    _resource(
        "d078-role-media-cnm-intro-literature-book",
        "Introduction to Literature",
        "Central New Mexico Community College OER",
        "https://nmoer.pressbooks.pub/introductiontoliterature/",
        "book", "beginner", 18,
        "Start with literary genres, close reading and basic analysis before connecting written works with film and other media.",
        "open introductory literature textbook", "global",
        "Free online book under CC BY 4.0; attribution is required for reuse.",
        "Publisher-hosted book contents and introductory scope checked; license recorded from its title-page metadata.",
        "https://nmoer.pressbooks.pub/introductiontoliterature/",
    ),
    _resource(
        "d078-role-media-intermedial-studies-book",
        "Intermedial Studies: An Introduction to Meaning Across Media",
        "Linnaeus University; edited by Lars Elleström",
        "https://lnu.diva-portal.org/smash/get/diva2%3A1616190/FULLTEXT01.pdf#page=14",
        "book", "advanced", 56,
        "Advanced theory for analysing meaning across literature, film, news, digital and other media; apply its concepts to Nigerian texts and screen works.",
        "scholarly open textbook PDF", "global",
        "Free PDF under CC BY-NC-ND 4.0; attribution required, non-commercial sharing only, and no derivatives without permission.",
        "Linnaeus University repository record, book scope, 2022 publication and CC BY-NC-ND 4.0 license checked.",
        "https://lnu.diva-portal.org/smash/record.jsf?pid=diva2%3A1616190",
    ),
    _resource(
        "d078-role-media-yale-literature-lecture",
        "Open Yale ENGL 300: Introduction to Theory of Literature, Lecture 1",
        "Yale University; Professor Paul H. Fry",
        "https://www.youtube.com/watch?v=4YY4CTSQ8nY",
        "video", "advanced", 58,
        "Lecture introduces literary theory, asks what literature is and does, and models how critical frameworks shape interpretation.",
        "university lecture video", "global",
        "Free public YaleCourses video, subject to YouTube availability and terms; recorded in 2009 and playback was not independently verified.",
        "YaleCourses title, course attribution, lecturer and indexed description checked; playback was not independently verified.",
        "https://oyc.yale.edu/english/engl-300/lecture-1",
    ),
    _resource(
        "d078-role-media-up-news-literacy-video",
        "Introduction to Media (News) Literacy",
        "University of the Philippines Department of Journalism",
        "https://www.youtube.com/watch?v=5f2SuPLlc40",
        "video", "intermediate", 43,
        "University journalism-department lesson introduces news/media literacy; pair it with Nigerian press standards and practice on local news examples.",
        "university journalism media-literacy video", "global",
        "Free public YouTube video, subject to player availability and platform terms; playback was not independently verified.",
        "University of the Philippines Journalism Department attribution and indexed project description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=5f2SuPLlc40",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:159:literature-essential": [
        ("d078-role-media-cnm-intro-literature-book", "Start with genres and close reading before moving from text to screen."),
        ("d078-role-media-noun-mac324", "Use the Nigerian course for literature-film links, Nollywood, criticism and review."),
        ("d078-role-media-intermedial-studies-book", "Extend analysis across literature, film, news and digital media."),
        ("d078-role-media-yale-literature-lecture", "Advance to literary theory and competing frameworks for interpretation."),
    ],
    "role-item:19:communication-studies-essential": [
        ("d078-role-media-noun-mac111", "Build core communication concepts and compare print, broadcast, film and online forms."),
        ("d078-role-media-crashcourse-literacy-1", "Watch a short beginner lesson on media messages and their effects."),
        ("d078-role-media-nptel-intro-video", "Add a sociology-led lecture on media and communication as social phenomena."),
        ("d078-role-media-african-media-society-book", "Situate media meanings in African social and cultural settings."),
        ("d078-role-media-nptel-sociology-course", "Progress through 42 lessons from media basics to theory, representation and digital change."),
        ("d078-role-media-nptel-africa-news-video", "Analyse how news representations construct images of Africa."),
    ],
    "role-item:31:media-law-optional": [
        ("d078-role-media-news-reporting-book", "Compare reporting-law and ethics concepts; its legal examples are U.S.-specific."),
        ("d078-role-media-noun-mac411", "Use the Nigerian course map for legal themes, then verify rules in current primary sources."),
        ("d078-role-media-nigerian-press-code", "Apply the Nigerian press code to accuracy, privacy, sources, attribution and accountability."),
        ("d078-role-media-mcsn-copyright-act-video", "Watch a Nigerian rights-sector explanation of copyright for creators and media users."),
        ("d078-role-media-nbc-code-sixth-edition", "Check current Nigerian broadcast-content and industry standards."),
        ("d078-role-media-nbc-code-addendum-2026", "Read the amendment together with the Sixth Edition, not in isolation."),
        ("d078-role-media-ncc-copyright-act-2022", "Read the current Nigerian statute for copyright in media works and broadcasts."),
        ("d078-role-media-nhrc-expression-advisory-2025", "Study Nigerian freedom-of-expression guidance for journalists and digital speakers."),
    ],
    "role-item:32:media-studies-essential": [
        ("d078-role-media-noun-mac111", "Start with mass communication, media forms and their social role in a Nigerian course."),
        ("d078-role-media-african-media-society-book", "Use African media cases to connect culture, society and representation."),
        ("d078-role-media-studies-101-book", "Study semiotics, institutions, audiences, identity and media political economy."),
        ("d078-role-media-crashcourse-literacy-4", "Examine how audiences process messages before analysing media effects."),
        ("d078-role-media-minnesota-media-culture-book", "Use Chapters 14-15 for ethics and regulation; treat U.S. law examples as comparative."),
        ("d078-role-media-nptel-sociology-course", "Advance through sociological media theories, representation, digital media and AI."),
        ("d078-role-media-nptel-africa-news-video", "Apply representation analysis to African news coverage."),
        ("d078-role-media-unesco-disinformation-handbook", "Develop advanced journalism-literacy and verification analysis."),
    ],
    "role-item:49:types-of-media-essential": [
        ("d078-role-media-noun-mac111", "Compare Nigerian course examples across print, broadcast, film and online media."),
        ("d078-role-media-crashcourse-literacy-1", "Get a concise entry to media messages and how forms shape them."),
        ("d078-role-media-african-media-society-book", "Compare African media forms with their cultural and social settings."),
        ("d078-role-media-noun-mac324", "Use film and cinema as media forms, including Nigerian production and audiences."),
        ("d078-role-media-studies-101-book", "Extend to media platforms, institutions, audiences and representation."),
        ("d078-role-media-crashcourse-literacy-4", "Analyse how audiences interpret messages across media."),
        ("d078-role-media-nptel-sociology-course", "Follow lessons on print media, television and communication technologies."),
    ],
    "role-item:7:journalism-optional": [
        ("d078-role-media-noun-mac121", "Begin with Nigerian news reporting across print, broadcast and online settings."),
        ("d078-role-media-news-reporting-book", "Practise sourcing, verification and news writing; contextualise its U.S. law chapter."),
        ("d078-role-media-noun-mac225", "Build intermediate interview, news-gathering and publishable-story skills."),
        ("d078-role-media-nigerian-press-code", "Apply Nigerian standards for fairness, privacy, sources and copyright."),
        ("d078-role-media-up-news-literacy-video", "Watch a university journalism lesson on evaluating news and media."),
        ("d078-role-media-nptel-africa-news-video", "Critically examine representation in African news coverage."),
        ("d078-role-media-unesco-disinformation-handbook", "Advance to practical verification and disinformation curriculum."),
    ],
    "role-item:114:copyright-legislation-optional": [
        ("d078-role-media-wipo-copyright-guide", "Learn global copyright and related-rights concepts before Nigerian statute."),
        ("d078-role-media-noun-mac411", "Review a Nigerian media-law course's copyright unit; cross-check its older legal text."),
        ("d078-role-media-nigerian-press-code", "Apply Nigerian journalism rules on attribution and copyright compliance."),
        ("d078-role-media-wipo-copyright-video", "Use WIPO's mobile-app examples to understand copyright in digital products."),
        ("d078-role-media-mcsn-copyright-act-video", "See a Nigerian music-rights organisation explain practical Act issues."),
        ("d078-role-media-ncc-copyright-act-2022", "Read the authoritative Nigerian Copyright Act and its exceptions, licences and rights."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Media and literature batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Media and literature batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Media and literature batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Media and literature batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_MEDIA_LITERATURE"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Media and literature batch includes a target that is not open in current role coverage")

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
        raise ValueError("Media and literature batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Media and literature batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Media and literature batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Media and literature bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Media and literature bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] in {"nigeria", "africa"} for resource in linked_resources):
            raise ValueError(f"Media and literature bundle has no African or Nigerian source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Media and literature bundle has an empty or overlength locator: {target_id}")
        orders = [resource["sequenceOrder"] for resource in linked_resources]
        if orders != sorted(orders):
            raise ValueError(f"Media and literature links are not sequenced from foundations to advanced study: {target_id}")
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
        raise ValueError(f"Media and literature batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "NOUN mass-communication, journalism, film-literature and media-law courseware",
            "Nigerian Press Council, National Broadcasting Commission, Nigerian Copyright Commission and NHRC sources",
            "UNESCO, WIPO and NPTEL learning materials",
            "African and open media/literature textbooks and university video lessons",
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
