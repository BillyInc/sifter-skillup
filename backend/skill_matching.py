"""How the Skills Matcher decides that a typed skill and a listed skill meet.

Whole words only. A typed skill meets a listed one in one of three ways, and
the strength says which, so results can be labelled and ordered honestly:

* ``LISTED`` (1.0): the listed skill is the typed skill. Differences that do
  not change the skill are ignored: case, accents, hyphens, spacing, plurals,
  British or American spelling, a bracketed note ("Python (computer
  programming)"), a doing verb in front ("perform data analysis") and another
  name for the same thing (Excel and Microsoft Excel).
* ``INSIDE`` (0.6): the listed skill is wider or more specific wording that
  holds the typed one as whole words, next to each other and in the same order:
  "drawing" in "technical drawings". A single typed activity also meets the
  same verb in a listed skill: "teaching" and "teach writing", "data analysis"
  and "analyse scientific data".
* ``PART`` (0.3): the listed skill is one part of a longer typed phrase:
  "communication" for "business communication".

Everyday names (crypto, admin, vet, chemist) meet only the wordings written
for them in ``_EVERYDAY_NAMES``, never every word that starts the same. Most of
them can be read in another way, so they stay at ``INSIDE``. Excel and
Microsoft Word meet spreadsheets and word processing in the same way, and the
answer says so.

Words that only look like one another's plural stay apart: "security" and
"securities", "new" and "news". "Medicine" and "medicines" are related, so they
meet at ``PART``. Words that do have an unusual plural meet it: "mechanic" and
"aircraft mechanics", "menu" and "menus".

Names that are also ordinary words (Excel, Word, Access, Go, React) and the
one-letter names R and C only meet a listed skill that uses them as a name, so
"React" does not meet "react to events" and "R" does not meet "R&D". A person
who types "Chef" means the kitchen, so the software Chef needs "Chef software".
"Team" and "Teams" are people, so the product needs "Microsoft Teams", "MS Teams"
or a phrase such as "Teams software".
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from typing import Iterable, NamedTuple

LISTED = 1.0
INSIDE = 0.6
PART = 0.3

# Different names for one skill. The first is the short name people type.
_SAME_NAMES = (
    ("excel", "microsoft excel", "ms excel"),
    ("word", "microsoft word", "ms word"),
    ("powerpoint", "power point", "microsoft powerpoint", "ms powerpoint"),
    ("access", "microsoft access", "ms access"),
    ("outlook", "microsoft outlook", "ms outlook"),
    ("teamsapp", "microsoft teams", "ms teams", "microsoft team", "ms team"),
    ("windows", "microsoft windows", "ms windows"),
    ("microsoft office", "ms office", "office 365", "microsoft 365"),
    ("power bi", "powerbi", "microsoft power bi", "ms power bi"),
    ("photoshop", "adobe photoshop"),
    ("illustrator", "adobe illustrator"),
    ("indesign", "adobe indesign"),
    ("premiere pro", "adobe premiere pro"),
    ("spss", "ibm spss", "spss statistics", "ibm spss statistics"),
    ("arcgis", "esri arcgis", "esri arcgis software"),
    ("sql", "structured query language", "structured query language sql"),
    ("cad", "cad software", "computer aided design", "cadd", "cadd software"),
    ("gis", "geographic information systems"),
    ("seo", "search engine optimisation"),
    ("ai", "artificial intelligence"),
    ("hr", "human resources"),
    ("ui", "user interface"),
    ("ux", "user experience"),
    ("javascript", "js"),
    ("react", "reactjs"),
    ("vue", "vuejs"),
    ("mathematics", "maths", "math"),
    ("ecommerce", "e commerce"),
    ("xray", "x ray"),
)
# Names that need more care than an ordinary word, because the same letters
# mean something else in a listed skill.
_ORDINARY_WORD_NAMES = frozenset({
    "excel", "word", "access", "outlook", "windows", "illustrator",
    "go", "swift", "rust", "react", "spark", "express", "unity", "less", "sage",
})
_ONE_LETTER_NAMES = frozenset({"r", "c"})
# Listed products that a person who types the word alone does not mean: a trade,
# a fruit, a relative. They need "software" after them, or what the product does.
_NEEDS_MORE_THAN_THE_WORD = {
    "absorb": ("lms", "learning management system"),
    "blackberry": ("phone",),
    "chef": ("configuration management", "software configuration management"),
    "eclipse": ("ide", "integrated development environment"),
    "gramps": ("genealogy",),
    "postman": ("api", "api testing"),
    "puppet": ("configuration management", "software configuration management"),
}
# "vitamin C" and "class C" are not the programming language.
_BEFORE_A_LETTER_GRADE = frozenset({
    "vitamin", "hepatitis", "class", "grade", "type", "category", "group", "level", "schedule",
})
_PRODUCTS = _ORDINARY_WORD_NAMES | _ONE_LETTER_NAMES | frozenset({
    "powerpoint", "photoshop", "indesign", "spss", "arcgis", "sql", "cad", "gis", "javascript", "vue",
    "typescript", "nodejs", "python", "java", "php", "ruby", "perl", "prolog", "kotlin", "scala",
    "matlab", "stata", "sas", "c++", "c#", "f#", ".net", "asp.net", "html", "css", "tableau", "figma",
    "canva", "autocad", "nvivo", "qgis", "quickbooks", "teamsapp",
})
# Words that say how a product is meant or how well it is known, not another skill.
_PRODUCT_NOTES = frozenset({
    "computer", "programming", "language", "software", "coding", "spreadsheet", "advanced",
    "intermediate", "basic", "beginner", "skill", "knowledge", "of", "in", "the",
})
_AFTER_A_NAME = frozenset({
    "for", "with", "programming", "language", "software", "spreadsheet", "framework", "development",
})
_DOING_VERBS = (("carry", "out"), ("perform",), ("use",), ("apply",), ("conduct",), ("provide",), ("do",))
_LITTLE_WORDS = frozenset({
    "a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with",
})
# "Leadership skills" is leadership, but "computer skills" is not any skill with "computer" in it.
_SAYS_LITTLE_ALONE = frozenset({
    "computer", "digital", "hard", "life", "people", "personal", "practical", "social", "soft", "technical",
})
# Nouns that look like "verb + ing" but name something the bare verb does not:
# "accounting" is not "account", "networking" is not "network".
_OWN_MEANING = frozenset({
    "accounting", "acting", "banking", "boxing", "building", "clothing", "engineering", "housing",
    "marketing", "meeting", "networking", "programming",
})
# "Draw up a risk assessment" is not drawing.
_OTHER_ACTIVITY = frozenset({("draw", "up"), ("draw", "conclusion"), ("type", "of")})
# In "conduct financial audits" the last word is the activity: auditing.
_ACTIVITY_VERBS = (("carry", "out"), ("perform",), ("conduct",), ("undertake",), ("execute",))
# Plurals that do not simply drop their last letter.
_IRREGULAR = {
    "ads": "ad", "analyses": "analysis", "apis": "api", "buses": "bus", "calories": "calorie",
    "children": "child", "cookies": "cookie", "craftsmen": "craftsman", "creches": "creche", "crises": "crisis",
    "cvs": "cv", "diagnoses": "diagnosis", "feet": "foot", "foremen": "foreman", "gases": "gas", "hooves": "hoof",
    "hypotheses": "hypothesis", "knives": "knife", "kpis": "kpi", "leaves": "leaf", "lenses": "lens", "loaves": "loaf",
    "mangoes": "mango", "men": "man", "menus": "menu", "movies": "movie", "pcs": "pc", "potatoes": "potato",
    "programme": "program", "programmes": "program", "prostheses": "prosthesis", "shelves": "shelf",
    "smoothies": "smoothie", "syntheses": "synthesis", "taxis": "taxi", "teeth": "tooth", "tomatoes": "tomato",
    "tvs": "tv", "viruses": "virus", "women": "woman",
}
# Words that look like a plural but are another word, or no plural at all:
# "securities" are bought and sold, "security" keeps people safe, and "canvas"
# is not "Canva". The two never meet.
_NOT_A_PLURAL = frozenset({
    "canvas", "glasses", "goods", "lens", "means", "medicines", "news", "securities", "shares", "trusts",
})
# Most words in "-ics" name a field and keep their ending: "ethics" is not a
# "work ethic". These mean the same with and without it.
_SAME_WITHOUT_S = frozenset({
    "aesthetics", "analgesics", "analytics", "antibiotics", "biometrics", "ceramics", "characteristics", "clinics",
    "comics", "cosmetics", "diagnostics", "fabrics", "forensics", "geriatrics", "graphics", "hydraulics", "mechatronics",
    "metrics", "mosaics", "optics", "orthopaedics", "paediatrics", "plastics", "pneumatics", "robotics", "statistics",
    "tactics", "topics",
})
# People also say "electronic repair" and "logistic officer" for these two
# fields. Only a typed skill is read that way, because a listed "electronic
# communication" is not electronics.
_FIELD_SAID_SHORT = {"electronic": "electronics", "logistic": "logistics"}
_AFTER_A_FIELD = frozenset({
    "coordination", "engineer", "engineering", "installation", "maintenance", "management", "manager", "officer",
    "planning", "repair", "repairing", "service", "technician", "technology", "work",
})
# "Medicine" is what a doctor practises, "medicines" are drugs. Someone who sells
# "patent medicine" means the drugs.
_SOLD_OR_GIVEN = frozenset({
    "dispensing", "patent", "sale", "seller", "selling", "shop", "store", "vendor",
})
# A mechanic's work is listed as "aircraft mechanics" or "mechanics of motor
# vehicles". The study of forces and the rules of a game are something else.
_NOT_A_MECHANICS_TRADE = frozenset({
    "and", "classical", "fluid", "fracture", "game", "gameplay", "material", "quantum", "rock", "soil", "solid",
    "statistical", "structural",
})
_MOTOR_VEHICLES = frozenset({
    ("auto",), ("automobile",), ("automotive",), ("car",), ("motor",), ("motor", "vehicle"), ("vehicle",),
})

# What people call a skill every day, and the only listed wordings it meets.
# The first group is another word for exactly that skill. The second can be read
# in more than one way, or names the person instead of the skill, so it is
# never the listed skill itself.
_EVERYDAY_SAME = {
    "agric": ("agriculture", "agricultural"),
    "agriculture": ("agricultural",),
    "crypto": ("cryptocurrency",),
    "lab": ("laboratory",),
    "telecom": ("telecommunication",),
    "telecommunication": ("telecom",),
}
_EVERYDAY_NAMES = {
    # Short names
    "admin": ("administration", "administrative"),
    "administration": ("administrative",),
    "advert": ("advertising", "advertisement"),
    "auto": ("automotive", "motor vehicle"),
    "bio": ("biology",),
    "biochem": ("biochemistry",),
    "chem": ("chemistry",),
    "clinic": ("clinical",),
    "decor": ("decoration", "decorating"),
    "photo": ("photography", "photograph", "photographic"),
    "physio": ("physiotherapy",),
    "psych": ("psychology", "psychological"),
    "rehab": ("rehabilitation",),
    "vet": ("veterinary", "veterinarian"),
    # Another word for the same field
    "art": ("artistic",),
    "client relations": ("client relationship", "customer relationship", "relationship with customers"),
    "customer relations": ("customer relationship", "client relationship", "relationship with customers"),
    "cloth": ("clothing",),
    "diet": ("dietary", "dietetics"),
    "dye": ("dyeing",),
    "electric": ("electrical", "electricity"),
    "environment": ("environmental",),
    "hairdressing": ("hair",),
    "invest": ("investment",),
    "mathematics": ("mathematical",),
    "music": ("musical",),
    "procure": ("procurement",),
    "quantity survey": ("quantity surveying",),
    "rail": ("railway",),
    "robot": ("robotics", "robotic"),
    # The person, for the skill
    "architect": ("architecture", "architectural"),
    "artist": ("artistic",),
    "baker": ("bakery", "baking"),
    "biochemist": ("biochemistry",),
    "chemist": ("chemistry",),
    "confectioner": ("confectionery",),
    "dentist": ("dentistry", "dental"),
    "diplomat": ("diplomacy", "diplomatic"),
    "editor": ("editing", "editorial"),
    "engineer": ("engineering",),
    "entrepreneur": ("entrepreneurship",),
    "first aider": ("first aid",),
    "graphic designer": ("graphic design",),
    "hairdresser": ("hair", "hairdressing"),
    "jeweller": ("jewellery",),
    "leader": ("leadership",),
    "linguist": ("linguistics",),
    "mason": ("masonry",),
    "nutritionist": ("nutrition",),
    "potter": ("pottery",),
    "researcher": ("research",),
    "singer": ("sing", "singing"),
    "system designer": ("system design",),
}
# A product and the kind of work it is made for. "Word" alone is an ordinary
# word, so it needs one of the words below to be the product.
_PRODUCT_KINDS = {
    "excel": ("spreadsheet", "spreadsheets"),
    "google sheets": ("spreadsheet", "spreadsheets"),
    "word": ("word processing", "word processing"),
}
_SAYS_WORD_IS_THE_PRODUCT = frozenset({
    "microsoft", "ms", "software", "computer", "advanced", "intermediate", "beginner",
})
# A real singular and plural that mean different things: what a doctor
# practises, and the drugs.
_DISTANT_PAIRS = {"medicine": "medicines", "medicines": "medicine"}

# First halves too short for the four letters that a joined word is searched by.
_SHORT_FIRST_HALVES = frozenset({"air", "car", "key", "web"})

_TOKEN = re.compile(
    r"[^\W\d_]&[^\W\d_](?![^\W_])"      # R&D, Q&A
    r"|(?<![^\W_])[CcFf](?:\+\+|\#)"    # C++, C#, F#
    r"|\.net(?![^\W_])"                 # .NET, also inside ASP.NET
    r"|[^\W_]+",
    re.IGNORECASE,
)


def _singular(word: str) -> str:
    if word in _IRREGULAR:
        return _IRREGULAR[word]
    if word in _NOT_A_PLURAL:
        return word
    if word in _SAME_WITHOUT_S:
        return word[:-1]
    if len(word) <= 3 or not word.endswith("s") or word.endswith(("ss", "us", "is", "ics", "js")):
        return word
    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"
    if word.endswith(("sses", "shes", "ches", "xes")):
        return word[:-2]
    return word[:-1]


def _normal(token: str) -> str:
    word = token.casefold()
    # Applied to both sides, so only the two spellings of one word meet.
    if len(word) >= 6:
        word = re.sub(r"([iy])z(?=[aei])", r"\1s", word)
        word = re.sub(r"our(?=s?$)", "or", word)
    if len(word) >= 9:
        word = re.sub(r"lling$", "ling", word)
    return _singular(word)


class _Words(NamedTuple):
    words: tuple[str, ...]
    raw: tuple[str, ...]


@lru_cache(maxsize=50000)
def _words(text: str) -> _Words:
    plain = "".join(ch for ch in unicodedata.normalize("NFKD", text) if not unicodedata.combining(ch))
    plain = re.sub(r"[\u2018\u2019\u02bc`]", "'", plain)
    plain = re.sub(r"(?i)'s\b|'", "", plain)
    plain = re.sub(r"[\u2010-\u2015\u2212]", "-", plain)
    # Node.js, Node js and NodeJS are one name.
    plain = re.sub(r"(?i)(?<![^\W_])([a-z]{2,})[. ]js\b", r"\1js", plain)
    # "Lead a team" is not Microsoft Teams. The product gets a name of its own.
    plain = re.sub(r"(?i)(?<![^\W_])(microsoft|ms)[ -]*teams(?![^\W_])", r"\1 TeamsApp", plain)
    plain = re.sub(r"(?<![^\W_])[Uu]se Teams(?= for\b|\s*$)", "use TeamsApp", plain)
    plain = re.sub(r"(?<![^\W_])Teams(?:App)? \(?(?:[Ss]oftware|[Aa]pp(?:lication)?)(?![^\W_])", "TeamsApp", plain)
    # Written together or apart, cybersecurity is read as the same two words.
    plain = re.sub(r"(?i)\bcyber(?=security\b)", "cyber ", plain)
    # "C-level" is not the language C.
    plain = re.sub(r"(?<![^\W_])([CR])-(?=[A-Za-z])(?!(?:[Pp]rogramming|[Ll]anguage))", r"\1", plain)
    # "R & D" is the name R&D; other ampersands are the word "and".
    plain = re.sub(r"(?<![^\W_])([A-Z]) & ([A-Z])(?![^\W_])", r"\1&\2", plain)
    raw = tuple(_TOKEN.findall(re.sub(r"(?<=\s)&(?=\s)|(?<=[^\W_]{2})&(?=[^\W_]{2})", " and ", plain)))
    return _Words(tuple(_normal(token) for token in raw), raw)


def _key(text: str) -> tuple[str, ...]:
    return _words(text).words


_SAME_BY_WORDS = {
    _key(name): tuple(_key(other) for other in group)
    for group in _SAME_NAMES
    for name in group
}
_STRICT = frozenset(_normal(name) for name in _ORDINARY_WORD_NAMES)
_PRODUCT_WORDS = frozenset(_normal(name) for name in _PRODUCTS)
_NOTE_WORDS = frozenset(_normal(name) for name in _PRODUCT_NOTES)


def _by_joined(table: dict[str, tuple[str, ...]]) -> dict[str, tuple[tuple[str, ...], ...]]:
    return {"".join(_key(name)): tuple(_key(wording) for wording in wordings) for name, wordings in table.items()}


_SAME_BY_NAME = {_key(name)[0]: tuple(_key(word)[0] for word in words) for name, words in _EVERYDAY_SAME.items()}
_RELATED_BY_NAME = _by_joined(_EVERYDAY_NAMES)
_MORE_BY_NAME = {
    _key(name)[0]: frozenset({("software",), *(_key(more) for more in mores)})
    for name, mores in _NEEDS_MORE_THAN_THE_WORD.items()
}


def _product_only(words: tuple[str, ...]) -> tuple[str, ...]:
    """"Advanced Excel" and "Python (computer programming)" name the product itself."""
    named = [word for word in words if word not in _NOTE_WORDS]
    return tuple(named) if len(named) == 1 and named[0] in _PRODUCT_WORDS else words


def _without_skill(words: tuple[str, ...]) -> tuple[str, ...]:
    if len(words) > 1 and words[-1] == "skill" and words[:-1] not in {(word,) for word in _SAYS_LITTLE_ALONE}:
        return words[:-1]
    return words


@lru_cache(maxsize=2000)
def _names(term: str) -> tuple[tuple[str, ...], ...]:
    """Every name of a typed skill, as words. Empty when it holds no real word."""
    words = _product_only(_without_skill(_key(term)))
    if all(word in _LITTLE_WORDS for word in words):
        return ()
    if words[1:] in _MORE_BY_NAME.get(words[0], ()):
        return ((words[0], "software"),)
    return _SAME_BY_WORDS.get(words, (words,)) + _trade_names(words)


def _trade_names(words: tuple[str, ...]) -> tuple[tuple[str, ...], ...]:
    """The wording a role lists for a trade that people call by a shorter name."""
    for at, word in enumerate(words):
        if word in _SAME_BY_NAME:
            return tuple((*words[:at], other, *words[at + 1:]) for other in _SAME_BY_NAME[word])
    if words[0] in _FIELD_SAID_SHORT and (len(words) == 1 or words[1] in _AFTER_A_FIELD):
        return ((_FIELD_SAID_SHORT[words[0]], *words[1:]),)
    if "medicine" in words and not _SOLD_OR_GIVEN.isdisjoint(words):
        return (tuple("medicines" if word == "medicine" else word for word in words),)
    if len(words) > 1 and words[-1] in ("mechanic", "mechanics"):
        named = () if words[-1] == "mechanics" else ((*words[:-1], "mechanics"),)
        return named + ((("mechanics", "of", "motor", "vehicle"),) if words[:-1] in _MOTOR_VEHICLES else ())
    return ()


def _product_kind(term: str) -> tuple[str, ...]:
    """The kind of work a typed product is made for, and how to say it: Excel is for spreadsheets."""
    names = _names(term)
    if ("word",) in names and _SAYS_WORD_IS_THE_PRODUCT.isdisjoint(_key(term)):
        return ()
    return next((kind for product, kind in _PRODUCT_KINDS.items() if _key(product) in names), ())


@lru_cache(maxsize=2000)
def _related_names(term: str) -> tuple[tuple[tuple[str, ...], tuple[str, ...]], ...]:
    """What an everyday name stands for, first in its phrase and then alone.

    "Vet" is veterinary, and "soil chemist" is soil chemistry, a kind of chemistry.
    """
    related = [(_key(kind), _key(kind)) for kind in _product_kind(term)[:1]]
    for name in _names(term):
        for at in range(len(name)):
            for wording in _RELATED_BY_NAME.get("".join(name[at:]), ()):
                related.append(((*name[:at], *wording), wording))
    return tuple(related)


def _needs_more(text: str) -> str:
    """The product that a listed skill names with a word that means something else alone, or ""."""
    words, raw = _words(re.sub(r"\([^()]*\)", " ", text))
    named = len(words) == 1 and words[0] in _MORE_BY_NAME and (raw[0][0].isupper() or "(" in text)
    return words[0] if named else ""


def _short_form(text: str) -> tuple[str, ...]:
    """A listed skill without its bracketed note and the doing verb in front."""
    words = _key(re.sub(r"\([^()]*\)", " ", text)) or _key(text)
    return _product_only(_without_skill(words[_after_doing_verb(words):]))


@lru_cache(maxsize=50000)
def _listed_skills(value: str) -> tuple[frozenset[tuple[str, ...]], ...]:
    """The skills one listed entry names, each with the wordings that count as its name.

    Most entries name one skill. "data analysis; Python/R" names three.
    """
    skills: list[frozenset[tuple[str, ...]]] = []
    for part in re.split(r";(?![^()]*\))", value):
        pieces = [_product_only(_key(piece)) for piece in part.split("/")]
        if len(pieces) > 1 and all(len(piece) == 1 and piece[0] in _PRODUCT_WORDS for piece in pieces):
            skills.extend(frozenset({piece}) for piece in pieces)
        elif _needs_more(part):
            skills.append(frozenset({(_needs_more(part), "software"), _key(part)} - {(_needs_more(part),)}))
        elif _key(part):
            skills.append(frozenset({
                _key(part), _product_only(_key(part)), _without_skill(_key(part)), _short_form(part),
            }))
    return tuple(skills)


def _names_it(names: tuple[tuple[str, ...], ...], skill: frozenset[tuple[str, ...]]) -> bool:
    if any(name in skill for name in names):
        return True
    joined = {"".join(name) for name in names}
    return any(len("".join(words)) >= 4 and "".join(words) in joined for words in skill)


@lru_cache(maxsize=20000)
def _verb_forms(verb: str) -> frozenset[str]:
    """The activity nouns a plain verb gives: teach, teaching; negotiate, negotiation."""
    forms = {verb + "ing"}
    if verb.endswith("e"):
        forms = {verb[:-1] + "ing"}
        if verb.endswith("ate"):
            forms.add(verb[:-1] + "ion")
        elif verb.endswith("yse"):
            forms.add(verb[:-1] + "is")
    elif re.search(r"(?:^|[^aeiou])[aeiou][^aeiouwxy]$", verb):
        # One short vowel doubles the last letter: plan gives planning, not planing.
        doubled = verb + verb[-1] + "ing"
        forms = {doubled} if len(verb) <= 4 else {verb + "ing", doubled}
    return frozenset(form for form in forms if form not in _OWN_MEANING)


@lru_cache(maxsize=50000)
def _activities(value: str) -> frozenset[str]:
    """The activities a listed verb phrase describes: "teach writing" is teaching."""
    words, raw = _words(value)
    if not words or words[:2] in _OTHER_ACTIVITY:
        return frozenset()
    # "types of fabric" starts with a plural noun, not with the verb "type".
    forms = _verb_forms(words[0]) if len(raw[0]) <= len(words[0]) else frozenset()
    if len(words) > 1 and any(words[:len(verb)] == verb for verb in _ACTIVITY_VERBS):
        forms |= _verb_forms(words[-1])
    return forms


def _after_doing_verb(words: tuple[str, ...]) -> int:
    """Where the skill starts: 1 in "use Excel for charts", 0 in "Excel for charts"."""
    return next((len(verb) for verb in _DOING_VERBS if words[:len(verb)] == verb and len(words) > len(verb)), 0)


def _named_as_product(name: str, found: _Words, one_letter: bool) -> bool:
    """The word is used as a name in this listed skill, not as an ordinary word or a letter."""
    start = _after_doing_verb(found.words)
    for index, word in enumerate(found.words):
        if word != name or not found.raw[index][0].isupper():
            continue
        if one_letter:
            if index == 0 or found.words[index - 1] not in _BEFORE_A_LETTER_GRADE:
                return True
        elif index == start and set(found.words[index + 1:index + 2]) & _AFTER_A_NAME:
            return True
    return False


def _holds(words: tuple[str, ...], phrase: tuple[str, ...]) -> bool:
    """Whole words, side by side, in order. "cyber security" and "cybersecurity" are the same."""
    size = len(phrase)
    if any(words[at:at + size] == phrase for at in range(len(words) - size + 1)):
        return True
    joined = "".join(phrase)
    if len(joined) < 4:
        return False
    return any(
        "".join(words[at:at + other]) == joined
        for other in (size - 1, size + 1) if other > 0
        for at in range(len(words) - other + 1)
    )


def _inside(name: tuple[str, ...], value: str) -> bool:
    found = _words(value)
    if len(name) == 1:
        word = name[0]
        if len(word) == 1:
            return word in _ONE_LETTER_NAMES and _named_as_product(word, found, True)
        if word in _STRICT:
            return _named_as_product(word, found, False)
        if word in _MORE_BY_NAME:
            # "develop puppet shows", but not "Puppet and Chef".
            return not _needs_more(value) and any(
                other == word and raw[0].islower() for other, raw in zip(found.words, found.raw)
            )
        if word == "mechanic" and len(found.words) > 1 and any(
            other == "mechanics" and (at == 0 or found.words[at - 1] not in _NOT_A_MECHANICS_TRADE)
            for at, other in enumerate(found.words)
        ):
            return True
        if word in _activities(value) or not _verb_forms(word).isdisjoint(found.words):
            return True
    elif name[-1] in _activities(value) and set(name[:-1]) <= set(found.words[1:]):
        # "Data analysis" and "analyse scientific data" are the same words turned round.
        return True
    return _holds(found.words, name)


def _part(name: tuple[str, ...], value: str) -> bool:
    if name == ("mechanic",):
        # "Mechanics" alone is the general subject behind the trade, not the trade.
        return any(("mechanics",) in skill for skill in _listed_skills(value))
    if len(name) < 2:
        return False
    for candidate in (words for skill in _listed_skills(value) for words in skill):
        if len(candidate) >= len(name) or all(word in _LITTLE_WORDS for word in candidate):
            continue
        if len(candidate) == 1 and (len(candidate[0]) < 3 or candidate[0] in _STRICT):
            continue
        if any(name[at:at + len(candidate)] == candidate for at in range(len(name) - len(candidate) + 1)):
            return True
    return False


def _lists(value: str, names: tuple[tuple[str, ...], ...]) -> bool:
    return any(_names_it(names, skill) for skill in _listed_skills(value))


def match_strength(term: str, value: str) -> float:
    """How closely one listed skill meets one typed skill; 0.0 when they do not meet."""
    names = _names(term)
    if _lists(value, names):
        return LISTED
    related = tuple(phrase for phrase, _alone in _related_names(term))
    if any(_inside(name, value) for name in (*names, *related)):
        return INSIDE
    if names and any(_part(name, value) for name in (_key(term), *_trade_names(names[0]))):
        return PART
    if _lists(value, tuple(alone for _phrase, alone in _related_names(term))):
        return PART
    if any(len(name) == 1 and _DISTANT_PAIRS.get(name[0]) in _words(value).words for name in names):
        return PART
    return 0.0


def _start_of(word: str) -> str:
    """The first letters that every ending of a word shares."""
    if word.endswith("js") and len(word) > 2:
        return word[:-2]
    if word.endswith("ing") and len(word) > 5:
        word = word[:-3]
        word = word[:-1] if word[-1:] == word[-2:-1] else word
    elif len(word) > 3 and word[-1] in "ey":
        word = word[:-1]
    elif len(word) == 5 and word.endswith("or"):
        word = word[:-1]                # color and colour
    return word[:5]


def _starts(word: str, alone: bool) -> set[str]:
    """Texts of which every accepted spelling of a word holds at least one."""
    start = _start_of(word)
    if alone:
        # "Database" is also written "data base", and "website" "web site".
        start = start[:3] if start[:3] in _SHORT_FIRST_HALVES else start[:4]
    # _normal() writes "sizing" with an s.
    spelled_with_z = re.sub(r"([iy])s(?=[aei])", r"\1z", word) if len(word) >= 6 else word
    texts = {start, spelled_with_z[:len(start)]}
    texts.update(plural[:5] for plural, single in _IRREGULAR.items() if single == word)
    if len(word) == 3 and word.endswith("y"):
        texts.add(word[:-1] + "i")      # dry and dries
    if "&" in word:
        texts.add(word.replace("&", " & "))
    return texts


def search_texts(term: str) -> list[str]:
    """Short texts to look for when the database narrows a large catalogue first.

    The tool, certificate and context catalogues are not read whole for a typed
    skill. These texts keep that first "contains" search at least as wide as the
    rule: one word of each name of the skill, and every word of a longer typed
    phrase of three letters or more, because one part of it may be listed alone.
    ``match_strength`` then decides.
    """
    names = _names(term)
    if not names:
        return []
    texts: set[str] = set()
    related = [name for pair in _related_names(term) for name in pair]
    for phrase in (_key(term), *_trade_names(names[0])):
        if len(phrase) > 1:
            for word in phrase:
                if len(word) > 2 and word not in _LITTLE_WORDS:
                    texts |= _starts(word, alone=False)
    for name in (*names, *related):
        starts = [_starts(word, alone=len(name) == 1) for word in sorted(name, key=len, reverse=True)]
        if not any(all(any(text in start for text in texts) for start in found) for found in starts):
            texts |= starts[0]
    return sorted(text for text in texts if not any(other != text and other in text for other in texts))


def share_of(value: float) -> float:
    """A strength to show, with three decimals. Only a full 1 reads as 1, so nothing is rounded up to it."""
    return 1.0 if value >= 1 else min(round(value, 3), 0.999)


class SkillMatcher:
    """The typed skills of one request, compared once with each listed skill."""

    def __init__(self, terms: Iterable[str]):
        self.terms = list(terms)
        self._seen: dict[tuple[str, str], float] = {}

    def strength(self, term: str, value: str) -> float:
        key = (term, value)
        if key not in self._seen:
            self._seen[key] = match_strength(term, value)
        return self._seen[key]

    def best(self, values: Iterable[str]) -> dict[str, float]:
        """The strongest link of each typed skill to these listed skills, without the unlinked."""
        listed = list(values)
        found = {term: max((self.strength(term, value) for value in listed), default=0.0) for term in self.terms}
        return {term: strength for term, strength in found.items() if strength > 0}

    def score(self, found: dict[str, float]) -> float:
        return share_of(sum(found.values()) / len(self.terms)) if self.terms else 0.0

    def product_notes(self, found: dict[str, float], values: Iterable[str]) -> str:
        """Says which typed product was met only through the kind of work it is made for."""
        listed = list(values)
        notes = []
        for term, strength in found.items():
            kind = _product_kind(term)
            if kind and strength == INSIDE and not any(
                _inside(name, value) for name in _names(term) for value in listed
            ):
                notes.append(f" For {term}, the listed skill is about {kind[1]}.")
        return "".join(notes)

    def already_has(self, value: str) -> bool:
        """Only a skill listed by name is behind the learner; a related one is still to build."""
        skills = _listed_skills(value)
        return bool(skills) and all(any(_names_it(_names(term), skill) for term in self.terms) for skill in skills)
