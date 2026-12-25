"""The school search for universities: what a learner types, and the schools offered for it.

Two rules come before finding something for every search:

* a search that fits no school is answered with none, never with a school that only looks
  similar. A spelling is corrected word by word, and only when one word of the approved names
  is clearly meant. A word that is itself a name stays as it is: "Ogun" is not a mistake for
  "Osun", and "udusk" is a code, not a mistake for "Edusoko";
* a university comes before the colleges and programmes that carry its name.
"""

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Optional

from university_names import (
    FULL_NAMES, OTHER_NAMES, SECOND_SPELLINGS, SHORT_NAMES, before_town, full_name, listed_ids, search_key,
)

_WRITTEN_OUT = {
    "uni": "university", "univ": "university", "fed": "federal", "poly": "polytechnic",
    "fu": "federal university", "fut": "federal university of technology",
    "coe": "college of education", "fce": "federal college of education",
}
_STATES = """abia adamawa akwa ibom anambra bauchi bayelsa benue borno cross river delta ebonyi edo ekiti enugu
gombe imo jigawa kaduna kano katsina kebbi kogi kwara lagos nasarawa niger ogun ondo osun oyo plateau rivers
sokoto taraba yobe zamfara fct""".split()
# The state capitals, and places whose names are one letter from a place on the list.
_PLACES = """umuahia yola uyo awka yenagoa makurdi maiduguri calabar asaba abakaliki benin owerri dutse birnin
lokoja ilorin ikeja lafia minna abeokuta akure osogbo ibadan jos harcourt jalingo damaturu gusau abuja
ikare gembu ilesha""".split()
_NOT_ITSELF = re.compile(r" \((?:degree programme with|e-learning code)| Distance Learning Programme| Sandwich Programme")


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower().replace("'", "").replace("\u2019", ""))


@dataclass(frozen=True)
class _Name:
    """One official name of a school, ready to compare."""

    words: tuple[str, ...]
    head: str  # the name without its town, without spaces
    head_words: int
    last_word: int  # where the last word of the head begins
    begins: tuple[int, ...]  # the words after the first where a search may begin

    @classmethod
    def of(cls, name: str) -> "_Name":
        words, head = tuple(_words(name)), _words(before_town(name))
        # "River University" is not part of "Cross River University".
        begins = tuple(i for i in range(1, len(words)) if f"{words[i - 1]} {words[i]}" not in ("cross river", "akwa ibom"))
        return cls(words, "".join(head), len(head), len("".join(head[:-1])), begins)

    def starts(self, typed: str, whole: bool, first: int = 0) -> bool:
        """Whether the name goes on with ``typed`` from this word; ``whole``: up to the end of a word."""
        rest = "".join(self.words[first:])
        if not rest.startswith(typed):
            return False
        end = 0
        ends = {end := end + len(word) for word in self.words[first:]} if whole else ()
        return not whole or len(typed) in ends


@dataclass(frozen=True)
class _School:
    codes: tuple[str, ...]  # the stored code and the usual short names, without spaces
    code_words: tuple[str, ...]
    names: tuple[_Name, ...]
    own_words: frozenset[str]  # of its names and town, without the university it works with
    text: str  # every code and name, to pass over the many schools that do not have the search at all
    partner: bool  # a college or a programme that carries the name of a university


@lru_cache(maxsize=2048)
def _school(stored: str) -> _School:
    shown = full_name({"name": stored, "institution_type": "university"})
    codes = (search_key(stored), *(short for short, name in SHORT_NAMES.items() if name == shown))
    names = [shown, *(other for other, now in OTHER_NAMES.items() if now == shown)]
    return _School(
        codes=codes,
        code_words=tuple(_words(stored)),
        names=tuple(map(_Name.of, names)),
        own_words=frozenset(word for name in names for word in _words(_NOT_ITSELF.split(name)[0])),
        text=" ".join([*codes, *("".join(_words(name)) for name in names)]),
        partner=bool(_NOT_ITSELF.search(shown)),
    )


@dataclass(frozen=True)
class _Typed:
    words: tuple[str, ...]
    keys: tuple[str, ...]
    heads: tuple[str, ...]  # "University of Lagos" for "Lagos University"
    whole: bool  # ends with the name of a state: "University of Niger" is not "University of Niger|ia"

    @classmethod
    def of(cls, words: list[str]) -> "_Typed":
        out = _words(" ".join(_WRITTEN_OUT.get(word, word) for word in words)) if len(words) > 1 else words
        ends = len(out) > 1 and len(out[-1]) > 2 and "university".startswith(out[-1])
        places = [out[:-1]] if ends else []
        places += [out[1:]] if len(out) > 1 and out[0] == "university" and out[1] != "of" else []
        return cls(
            tuple(words),
            tuple(dict.fromkeys(key for key in ("".join(words), "".join(out)) if key)),
            tuple("universityof" + "".join(place) for place in places),
            len(words) > 1 and "".join(words).endswith(tuple(_STATES)),
        )


def _rank(typed: _Typed, stored: str) -> Optional[int]:
    """How well a search fits a school, 0 for best, or None when it does not.

    The code, the usual short name, the full name and any other name of the school all count: LAGOS,
    "unilag" and "University of Lagos" are one school.
    """
    school = _school(stored)
    if any(name.head in typed.heads for name in school.names):
        return 1
    # "ABU Zaria": the code or the short name, and then words of the same school.
    code, *more = typed.words
    if more and code in school.codes and all(word in school.own_words for word in more[:-1]) and (
        any(word.startswith(more[-1]) for word in school.own_words)
    ):
        return 1
    ranks = [rank for key in typed.keys if key in school.text and (rank := _key_rank(key, typed.whole, school)) is not None]
    return min(ranks) if ranks else None


def _key_rank(key: str, whole: bool, school: _School) -> Optional[int]:
    if key == school.codes[0] or any(key == "".join(name.words) for name in school.names):
        return 0
    if key in school.codes or any(key == name.head for name in school.names):
        return 1
    # "Lagos State" and "Osun" are first of all the university of that state or place.
    named_after = {key + "university", key + "stateuniversity", "universityof" + key}
    if any(
        # Also when the last word of the name is being typed: "Lagos State Univers".
        name.head in named_after or (len(key) > name.last_word > 0 and name.starts(key, whole)) for name in school.names
    ):
        return 2
    if any(name.starts(key, whole) for name in school.names):
        return 3
    # The code of a college often starts with its town ("OFFA-DEG"): that is not its name.
    in_code = any("".join(school.code_words[start:]).startswith(key) for start in range(len(school.code_words)))
    in_code = in_code or any(code.startswith(key) for code in school.codes)
    # "uniuyo": "uni" and the start of the place.
    of_place = len(key) > 5 and key.startswith("uni") and any(
        name.words[:2] == ("university", "of") and name.starts(key[3:], whole, 2) for name in school.names
    )
    if of_place or (in_code and not school.partner):
        return 3
    if any(name.starts(key, whole, first) for name in school.names for first in name.begins if first < name.head_words):
        return 4
    # Last, a name that only has it in its town or in the university it works with.
    if in_code or any(name.starts(key, whole, first) for name in school.names for first in name.begins):
        return 5
    return None


def _typing_mistakes(typed: str, name: str, most: int) -> int:
    """Letters missing, added, wrong or swapped between two words; ``most + 1`` for more than ``most``."""
    if abs(len(typed) - len(name)) > most:
        return most + 1
    before, last = [], list(range(len(name) + 1))
    for i, letter in enumerate(typed, 1):
        row = [i] + [most + 1] * len(name)
        for j in range(max(1, i - most), min(len(name), i + most) + 1):
            row[j] = min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (letter != name[j - 1]))
            if i > 1 and j > 1 and letter == name[j - 2] and typed[i - 2] == name[j - 1]:
                row[j] = min(row[j], before[j - 2] + 1)
        if min(row) > most:
            return most + 1
        before, last = last, row
    return min(last[-1], most + 1)


_REAL_WORDS = frozenset(
    word for name in [*FULL_NAMES.values(), *OTHER_NAMES] for word in _words(name)
) | frozenset(_STATES) | frozenset(_PLACES)
# A single word is only a mistake for a word of a university's own name or town.
_UNIVERSITY_WORDS = frozenset(
    word for name in [*FULL_NAMES.values(), *OTHER_NAMES] if not _NOT_ITSELF.search(name) for word in _words(name)
)
_CODE_WORDS = frozenset(
    word for name in [*FULL_NAMES, *SECOND_SPELLINGS, *SHORT_NAMES, *_WRITTEN_OUT] for word in _words(name)
)


@lru_cache(maxsize=2048)
def _meant(word: str) -> str:
    """The one word of the names that a misspelt word is meant to be, otherwise the word itself.

    One mistake is allowed, two in a word of nine letters or more. When two names, or a name
    and a code, are equally near ("oun" is Ogun or Osun) nobody can say which was meant.
    """
    if len(word) < 4 or word in _REAL_WORDS or word in _CODE_WORDS:
        return word
    if re.search(r"\d", word):
        return word
    if any(word[:cut] in _REAL_WORDS and word[cut:] in _REAL_WORDS for cut in range(1, len(word))):
        return word  # two words without the space
    most = 1 if len(word) < 9 else 2
    near: dict[int, list[str]] = {}
    for real in _REAL_WORDS | _CODE_WORDS:
        if (mistakes := _typing_mistakes(word, real, most)) <= most:
            near.setdefault(mistakes, []).append(real)
    nearest = near[min(near)] if near else []
    # A short name is one letter from many others, so it is not guessed.
    clear = len(nearest) == 1 and len(nearest[0]) > 4 and nearest[0] in _REAL_WORDS
    return nearest[0] if clear else word


def _corrected(words: list[str]) -> Optional[list[str]]:
    """The search with its misspelt words corrected, or None when there is nothing to correct."""
    meant = [_meant(word) for word in words]
    # A short word is a code, where one other letter is another school.
    if len(words) == 1 and (len(words[0]) < 6 or meant[0] not in _UNIVERSITY_WORDS):
        return None
    if words and len(words) > 1 and any(real.startswith(words[-1]) for real in _REAL_WORDS):
        meant[-1] = words[-1]  # still being typed
    return meant if meant != words else None


def university_options(rows: list[dict], query: str, *, mistakes: bool = True) -> list[dict]:
    """The universities a search offers, best first, each with the name to show.

    Rows that are not schools are left out, and a second spelling is found through its main
    school. Only when nothing fits is a spelling corrected.
    """
    words = _words(query)
    if not words and (query or "").strip():
        return []
    stands_for = listed_ids(rows)
    groups: dict[str, list[dict]] = {}
    for row in rows:
        main = stands_for[str(row["id"])]
        if main:
            groups.setdefault(main, []).append(row)
    found = _found(groups, words)
    if not found and mistakes and (corrected := _corrected(words)):
        found = _found(groups, corrected)
    return found


def _found(groups: dict[str, list[dict]], words: list[str]) -> list[dict]:
    typed = _Typed.of(words) if words else None
    found = []
    for main, members in groups.items():
        ranks = [rank for row in members if (rank := _rank(typed, row["name"]) if typed else 0) is not None]
        if ranks:
            row = next(member for member in members if str(member["id"]) == main)
            shown = full_name({"name": row["name"], "institution_type": "university"})
            partner = bool(typed) and _school(row["name"]).partner
            found.append(((min(ranks), partner, shown.lower(), main), {**row, "name": shown}))
    return [row for _order, row in sorted(found, key=lambda item: item[0])]
