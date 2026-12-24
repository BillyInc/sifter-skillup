#!/usr/bin/env python3
"""A second, independent reading of a university's own subject note.

``_parse_local_subject_exceptions.py`` builds the rules. This module checks them.
It shares no code, subject names or subject lists with that parser, so that one
mistake cannot be made twice. It reads the note's stored text and nothing else,
and it only accepts a note when every word of it is understood: any other word,
order or statement makes the note unread, and an unread note is held for review.

A rule may answer "met" or "not met" only when both readings are the same. Please
do not teach this reader rare wordings: a held note tells the student to confirm
with the university, and a misread one gives a wrong answer.
"""

import re
from typing import NamedTuple

# Names a student can enter, by the code of the subject catalogue.
_NAMES = {
    "ENG": ("english language", "use of english", "english"),
    "MATH": ("general mathematics", "mathematics", "maths"),
    "FMATH": ("further mathematics", "further maths", "additional mathematics"),
    "PHY": ("physics",),
    "CHEM": ("chemistry",),
    "BIO": ("biology",),
    "AGRIC": ("agricultural science", "agric science", "agriculture"),
    "GEO": ("geography",),
    "ECON": ("economics",),
    "COMM": ("commerce",),
    "ACC": ("principles of accounts", "principles of accounting", "financial accounting", "accounting", "accounts"),
    "GOV": ("government",),
    "HIS": ("history",),
    "LIT": ("literature in english", "literature-in-english", "english literature", "literature"),
    "CRS": ("christian religious studies", "christian religious knowledge", "crs", "crk"),
    "IRS": ("islamic religious studies", "islamic studies", "irs", "irk"),
    "HAU": ("hausa language", "hausa"),
    "IGB": ("igbo language", "igbo"),
    "YOR": ("yoruba language", "yoruba"),
    "FRE": ("french language", "french"),
    "ARA": ("arabic language", "arabic"),
    "ART": ("fine arts", "fine art", "visual arts", "visual art"),
    "MUS": ("music",),
    "TD": ("technical drawing",),
    "HEC": ("home economics",),
    "FSN": ("food and nutrition", "foods and nutrition"),
    "CIV": ("civic education",),
    "STAT": ("statistics",),
}
_CODE_BY_NAME = {name: code for code, names in _NAMES.items() for name in names}
_CATEGORY_NAMES = {
    "social sciences": "social", "social science": "social",
    "sciences": "science", "science": "science",
    "arts": "arts", "art": "arts",
    "commercial": "commercial",
}
_COMMON_ARTS = {
    "LIT", "HIS", "GOV", "GEO", "CRS", "IRS", "ARA", "FRE", "HAU", "IGB", "YOR", "ART", "MUS",
}
_BUSINESS = {"commercial": {"ECON", "COMM", "ACC"}, "social": {"ECON", "COMM", "GOV", "GEO"}}
_CATEGORIES = {
    "utme": {**_BUSINESS, "arts": _COMMON_ARTS, "science": {"PHY", "CHEM", "BIO", "AGRIC", "GEO"}},
    "olevel": {
        "social": _BUSINESS["social"],
        "commercial": _BUSINESS["commercial"] | {"MKT"},
        "arts": _COMMON_ARTS | {"EFIK"},
        "science": {"PHY", "CHEM", "BIO", "AGRIC", "GEO", "FMATH", "HSC", "PE", "FSN", "TD"},
    },
}
# The pool of an open place: any subject of that exam.
ANY = "ANY"

_NUMBERS = {word: value for value, words in enumerate(
    (("one", "another"), ("two",), ("three",), ("four",), ("five",), ("six",)), 1) for word in words}
_NUMBERS.update({str(value): value for value in range(1, 7)})

_TOKEN = re.compile("|".join((
    r"(?P<olevel>(?:at )?(?:o level|ssce|ssc)(?: or (?:its |their )?equivalents?)?)(?![a-z])",
    r"(?P<sittings>(?:at|in) (?:not more than |a maximum of |one or )?(?:one|two|1|2) sittings?)(?![a-z])",
    rf"(?P<subject>{'|'.join(sorted(map(re.escape, _CODE_BY_NAME), key=len, reverse=True))})(?![a-z])",
    rf"(?P<category>{'|'.join(sorted(_CATEGORY_NAMES, key=len, reverse=True))})(?![a-z])",
    r"(?P<credit>credit pass(?:es)?|credits?(?: level)?)(?![a-z])",
    r"(?P<passes>pass(?:es)?)(?![a-z])",
    r"(?P<include>(?:which |that )?(?:must |should )?includ(?:e|ing)|to include)(?![a-z])",
    r"(?P<verb>requires?|accepts?)(?![a-z])",
    r"(?P<number>one|two|three|four|five|six|another|[1-6])(?![a-z0-9])",
    r"(?P<either>either)(?![a-z])",
    r"(?P<any>any)(?![a-z])",
    r"(?P<other>others?)(?![a-z])",
    r"(?P<noun>subjects?)(?![a-z])",
    r"(?P<least>at least(?: an?)?)(?![a-z])",
    r"(?P<of>of|from|in)(?![a-z])",
    r"(?P<and>, and|and|plus|as well as|with|&)(?![a-z])",
    r"(?P<or>, or|or|/)",
    r"(?P<comma>,)",
)))
_ROUTE = re.compile(
    r"^\W*(?:\([ivxl]+\)\s*)?(utme subjects|utme|o level|direct entry|de)(?:\s*:|(?=\s*\()|(?=\s+(?:requires?|accepts?)\b))\s*"
)
_ROUTE_AFTER = re.compile(r"\s*[(\[](utme subjects|utme)[)\]]$", re.I)
_ROMAN = re.compile(r"^\(?[ivxl]+\)\s*", re.I)
_OTHER_ROUTE = re.compile(
    r"\ba'? ?'?/? ?levels?\b|\bijmb\b|\bjupeb\b|\bnce\b|\b[oh]?nd\b|\bdegrees?\b|\bdiplomas?\b|\bhsc\b|"
    r"direct entry|\bgraduates?\b|\bcertificates?\b"
)
_REFERENCE = re.compile(r"\b(?:utme|o level) (?:[a-z]+ ){0,3}(?:requirements?|qualifications?)\b")
_EXAM_WORDS = re.compile(
    r"\butme\b|\bo level\b|\bordinary level\b|\bo/?l\b|\bssce?\b|\bwaec\b|\bwassce\b|"
    r"\b(?:four|five|six|[4-6]) credits?\b"
)
_SUBJECT_WORDS = re.compile(
    rf"(?<![a-z])(?:{'|'.join(map(re.escape, [*_CODE_BY_NAME, *_CATEGORY_NAMES]))}|subjects?|credits?|sittings?)(?![a-z])"
)
# "Same as in Biology", or a sentence the source cuts off.
_POINTS_ELSEWHERE = re.compile(
    r"\bsame\b|\bas (?:in|for)\b|\bsee\b|\bapplicable\b|\bcompulsory\b|\bmandatory\b|\bnote\b|(?:\band|\bor|,)$"
)
_LIST_ENTRY = re.compile(r"\(?(?:[a-z]|\d|[ivx]+)[).]|(?:or|and|with|plus)\b")


class Rule(NamedTuple):
    """What one exam asks for. ``pools`` holds ``(places, codes or ANY)``."""

    exam: str
    required: frozenset
    passes: frozenset
    pools: tuple
    places: int
    complete: bool
    conditional: bool


class Unread(Exception):
    """The note holds something this reader does not understand."""


def _plain(text):
    text = re.sub(r"[\u2018\u2019\u201c\u201d`\"]", "'", text or "")
    text = re.sub(r"'?\b[Oo0]\b'?\s*[/.]?\s*'?\s*(?:[Ll]evel|LEVEL|L(?![A-Za-z]))'?|\bO'?(?:LEVEL|Level)\b", " o level ", text)
    # A number is printed twice, "five (5)"; the words are enough.
    text = re.sub(r"\b(one|two|three|four|five|six)\s*\(\s*\d\s*\)", r"\1 ", text, flags=re.I)
    return re.sub(r"\s+", " ", text).strip()


def _statements(text):
    """Split a note into ``(route, sentence)``; a route label lasts until the next one."""
    text = re.sub(r"(?<=[a-z.;)\s])\s*(?=(?:UTME(?: SUBJECTS?)?|DIRECT ENTRY|DE|o level)\s*:)", " \n", text)
    route = None
    for part in re.split(r"\n|\.\s+|;\s*|\.$", text):
        part = part.strip(" .;")
        lowered = part.lower()
        label = _ROUTE.match(lowered)
        if label:
            route = "direct entry" if label[1] == "de" else label[1]
            part = part[label.end():].strip()
        if part.strip(" ()*"):
            yield route, part


def _names_the_university(sentence, institution):
    """Remove "A, B and C" before the verb; the note must name this university."""
    sentence = _ROMAN.sub("", sentence).strip()
    roster = re.match(r"((?:[A-Z][A-Z'-]+|,|and|&|\s)+?)\s+(?=requires?\b|accepts?\b|must\b)", sentence)
    if roster:
        codes = {re.sub(r"[^A-Z]", "", code) for code in re.split(r",|\band\b|&", roster[1])}
        if institution and re.sub(r"[^A-Z]", "", institution.upper()) not in codes:
            raise Unread("names another university")
        sentence = sentence[roster.end():]
    return sentence


def _tokens(sentence):
    text, position, result = sentence.lower(), 0, []
    while position < len(text):
        if text[position] == " ":
            position += 1
            continue
        match = _TOKEN.match(text, position)
        if not match:
            raise Unread(f"does not understand '{text[position:position + 25]}'")
        result.append((match.lastgroup, match[0]))
        position = match.end()
    return result


class _Reader:
    def __init__(self, tokens, exam):
        self.tokens, self.at, self.exam = tokens, 0, exam

    def kind(self, ahead=0):
        index = self.at + ahead
        return self.tokens[index][0] if index < len(self.tokens) else None

    def take(self, *kinds):
        if self.kind() not in kinds:
            return None
        self.at += 1
        return self.tokens[self.at - 1][1]

    def need(self, *kinds):
        value = self.take(*kinds)
        if value is None:
            raise Unread(f"expected {'/'.join(kinds)}, found {self.kind()}")
        return value

    def pool(self):
        """Subjects or categories after "any two of": one unmixed list."""
        codes, joins, listed_categories, named, bare = set(), [], False, False, False
        while True:
            if self.kind() == "subject":
                codes.add(_CODE_BY_NAME[self.take("subject")])
                named = True
            elif self.kind() == "category":
                codes |= _CATEGORIES[self.exam][_CATEGORY_NAMES[self.take("category")]]
                bare = not self.take("noun")
                listed_categories = True
            else:
                raise Unread("a list without subjects")
            following = self.kind(1)
            if self.kind() in ("and", "or", "comma") and following in ("subject", "category"):
                joins.append((self.kind(), self.take("and", "or", "comma")))
                continue
            break
        if named and bare:
            raise Unread("a group that may be the name of one subject")
        words = [kind for kind, text in joins if text != "/"]
        slashes = len(joins) - len(words)
        if any(kind != "comma" for kind in words[:-1]) or any(text in ("plus", "with", "as well as") for _, text in joins):
            raise Unread("a list that may hold two requirements")
        if slashes and words and not listed_categories:
            raise Unread("a list that mixes / and other separators")
        return frozenset(codes)

    def counted(self):
        """"any two other Arts subjects", "one of A, B or C", "any three subjects"."""
        self.take("any")
        self.take("other")
        number = self.take("number")
        count = _NUMBERS[number] if number else 1
        other = self.take("other")
        if self.kind() == "category":
            pool = self.pool()
            if self.kind() == "of":
                raise Unread("a category with its own list")
            return count, pool
        noun = self.take("noun")
        if self.take("of"):
            return count, self.pool()
        if not noun or not (number or noun == "subject") or not (number or other or noun == "subject"):
            raise Unread("a number without subjects")
        return count, ANY

    def items(self):
        """The list of requirements of one exam."""
        required, pools, passes, joins, either_or = [], [], [], [], False
        while self.kind():
            if self.kind() == "either":
                self.take("either")
                pools.append((1, self.pool()))
            elif self.kind() == "subject":
                choice = {_CODE_BY_NAME[self.take("subject")]}
                while self.kind() == "or" and self.kind(1) == "subject":
                    either_or = self.take("or") != "/" or either_or
                    choice.add(_CODE_BY_NAME[self.take("subject")])
                if len(choice) > 1:
                    pools.append((1, frozenset(choice)))
                else:
                    required += choice
            elif self.kind() in ("any", "number", "other", "category"):
                if not joins and any(kind == "other" for kind, _ in self.tokens[self.at:self.at + 3]):
                    raise Unread("counts other subjects without naming the first ones")
                pools.append(self.counted())
            elif self.kind() in ("least", "olevel", "passes"):
                passes += self.pass_only()
                if self.kind():
                    raise Unread("words after a pass condition")
                break
            else:
                raise Unread(f"unexpected {self.kind()}")
            if not self.kind():
                break
            separator = self.need("and", "comma")
            joins.append(separator)
        # "A, B or C" may mean A and one of the others, or one of all three. Only
        # the number of places can settle it.
        return required, pools, passes, either_or and joins and set(joins) == {","}

    def pass_only(self):
        self.take("least")
        self.take("olevel")
        self.need("passes")
        self.need("of")
        codes = [_CODE_BY_NAME[self.need("subject")]]
        while self.take("and", "comma"):
            codes.append(_CODE_BY_NAME[self.need("subject")])
        return codes


def _read_statement(route, sentence):
    label = _ROUTE_AFTER.search(sentence)
    if label:
        route, sentence = label[1].lower(), sentence[:label.start()]
    tokens = _tokens(sentence)
    is_olevel = any(kind in ("olevel", "credit", "passes", "sittings") for kind, _ in tokens)
    if route == "utme subjects" and is_olevel:
        raise Unread("the route label contradicts the text")
    if route == "o level" or is_olevel:
        exam = "olevel"
    elif route in ("utme", "utme subjects"):
        exam = "utme"
    else:
        raise Unread("the exam is not stated")
    conditional = any(kind == "sittings" for kind, _ in tokens)
    reader = _Reader([token for token in tokens if token[0] != "sittings"], exam)
    verb = reader.take("verb") or ""
    total = None
    if exam == "olevel":
        reader.take("least")
        if reader.kind() == "number":
            total = _NUMBERS[reader.take("number")]
        saw_level = reader.take("olevel")
        saw_credit = reader.take("credit")
        saw_level = reader.take("olevel") or saw_level
        if not saw_credit:
            if total or not saw_level and reader.kind() != "passes":
                raise Unread("the grade is not stated")
            reader.at -= bool(saw_level)
            required, pools, passes = [], [], reader.pass_only()
            if reader.kind():
                raise Unread("words after a pass condition")
            if verb.startswith("accept"):
                raise Unread("says what is accepted, not what is required")
            return _rule(exam, required, passes, pools, 0, False, True)
        reader.take("comma")
        includes = reader.take("include")
        if not includes:
            reader.need("of")
    required, pools, passes, unclear = reader.items()
    places = len(required) + sum(count for count, _ in pools)
    if unclear and places != total:
        raise Unread("a list that may be one choice or several subjects")
    if exam == "olevel":
        complete = total is not None
        if complete and places != total:
            if places > total or not includes:
                raise Unread("the number of credits and the list differ")
            pools.append((total - places, ANY))
            places = total
    else:
        if passes or places > 3 + ("ENG" in required) or not places:
            raise Unread("more subjects than a UTME candidate can choose")
        complete = places >= 3
    if not complete and not verb.startswith("require"):
        raise Unread("says what is accepted, not what is required")
    return _rule(exam, required, passes, pools, places, complete and not (conditional or passes), conditional or bool(passes))


def _rule(exam, required, passes, pools, places, complete, conditional):
    if len(set(required)) != len(required) or set(required) & set(passes):
        raise Unread("a subject is named twice")
    kept = []
    for count, codes in pools:
        # A compulsory subject already fills its own place. Every other subject
        # may fill any place that allows it, also when it is named elsewhere.
        if codes != ANY:
            codes = codes - set(required)
            if count >= len(codes):
                raise Unread("a choice without alternatives")
        kept.append((count, codes))
    return Rule(
        exam, frozenset(required), frozenset(passes),
        tuple(sorted(kept, key=lambda pool: (pool[0], sorted(pool[1])))), places, complete, conditional,
    )


def _names_another_exam(sentence):
    return bool(_EXAM_WORDS.search(_REFERENCE.sub("", sentence.lower())))


def _kind(route, sentence, after_another_route):
    """``other``: plainly about Direct Entry. ``silent``: names no subject. Else ``own``."""
    lowered = _REFERENCE.sub("", sentence.lower())
    names_exam = _names_another_exam(sentence)
    if route == "direct entry":
        # Under this label an O-level statement of its own may be for everybody.
        return "own" if names_exam and not _OTHER_ROUTE.search(lowered) else "other"
    if route or names_exam or _POINTS_ELSEWHERE.search(lowered):
        return "own"
    if _OTHER_ROUTE.search(lowered):
        return "other"
    if not _SUBJECT_WORDS.search(lowered):
        return "silent"
    return "other" if after_another_route and _LIST_ENTRY.match(lowered) else "own"


def _by_kind(text):
    result, after = {"own": [], "other": [], "silent": []}, False
    for route, sentence in _statements(_plain(text)):
        kind = _kind(route, sentence, after)
        after = kind == "other" or after and kind == "silent"
        result[kind].append((route, sentence))
    return result


def read_note(text, institution=None):
    """Return ``{exam: Rule}`` for a note, or raise ``Unread``."""
    rules = {}
    statements = _by_kind(text)
    if any(re.search(r"[a-z]{3}", sentence) for _, sentence in statements["silent"]):
        raise Unread("a sentence without subjects")
    if any(_names_another_exam(sentence) for _, sentence in statements["other"]):
        raise Unread("an O-level statement beside another entry route")
    for route, sentence in statements["own"]:
        rule = _read_statement(route, _names_the_university(sentence, institution))
        if rule.exam in rules:
            raise Unread("two statements for one exam")
        rules[rule.exam] = rule
    if not rules:
        raise Unread("no subject statement")
    return rules


def states_no_rule(text):
    """True only when nothing in the note can be a UTME or O-level subject rule."""
    return not _by_kind(text)["own"]


def why_not_confirmed(text, institution, options, any_subject):
    """Return None when the stored rules are exactly what the note says.

    ``options`` is ``[(exam, scope, places, has_condition, pass codes, items)]`` with
    items ``(code, role, group, minimum, distinct key)``. ``any_subject`` maps an
    exam to the codes a student can enter for it.
    """
    try:
        rules = read_note(text, institution)
    except Unread as reason:
        return str(reason)
    if sorted(rules) != sorted(option[0] for option in options):
        return "the exams differ"
    for exam, scope, places, has_condition, passes, items in options:
        rule = rules[exam]
        required = {code for code, role, *_ in items if role == "required"}
        groups = {}
        for code, role, group, minimum, distinct in items:
            if role != "required":
                groups.setdefault(group, (int(minimum), distinct, set()))[2].add(code)
        expected = [
            (count, set(any_subject[exam]) - rule.required - ({"ENG"} if exam == "utme" else set()) if codes == ANY else set(codes) & set(any_subject[exam]))
            for count, codes in rule.pools
        ]
        stored = [(minimum, codes) for minimum, _, codes in groups.values()]
        def order(pool):
            return pool[0], sorted(pool[1])
        if required - set(passes) != rule.required or set(passes) != rule.passes:
            return "the compulsory subjects differ"
        if sorted(stored, key=order) != sorted(expected, key=order):
            return "the choices differ"
        if int(places) != rule.places:
            return "the number of subjects differs"
        if scope == "full" and not rule.complete or rule.conditional and not has_condition:
            return "the conditions differ"
        for index, (_, distinct, codes) in enumerate(groups.values()):
            for _, other_distinct, other_codes in list(groups.values())[index + 1:]:
                if codes & other_codes and (not distinct or distinct != other_distinct):
                    return "one subject could fill two places"
    return None
