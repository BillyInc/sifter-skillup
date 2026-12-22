"""Does free text look like a contact detail (email, handle, link, phone number)?

Two rules, both mirrored by the client and checked on both sides against
``src/lib/__fixtures__/contactDetailCases.json``:

- ``looks_like_contact_detail``: the strict rule, for JS students' free text
  (``looksLikeContactDetail`` in ``src/lib/juniorSecondary.ts``).
- ``looks_like_professional_contact_detail``: the same, but a listed tool name
  such as "ASP.NET" is not a link (``looksLikeProfessionalContactDetail`` in
  ``src/lib/professionalStack.ts``). Never use it for JS students.
"""
from __future__ import annotations

import re

_LINK = re.compile(r"(https?:|www\.|\w\.(com|net|org|edu|ng|io|co|me|ly)\b|\w//)", re.I | re.A)
_LONG_DIGITS = re.compile(r"[0-9]{6,}")
_DIGIT_RUN = re.compile(r"\+?[0-9][0-9\s().+-]*[0-9]")
_YEAR = re.compile(r"(19|20)[0-9]{2}")
_WORD_BREAK = re.compile(r"([ ,;()]+)")

# Only these exact names are let through; any other "name.net" is still a link.
DOTTED_TOOL_NAMES = frozenset({
    "ado.net",
    "asp.net",
    "customer.io",
    "diagrams.net",
    "draw.io",
    "engine.io",
    "fly.io",
    "json.net",
    "make.com",
    "ml.net",
    "monday.com",
    "paint.net",
    "socket.io",
    "vb.net",
})


def looks_like_contact_detail(text: str) -> bool:
    if "@" in text or _LINK.search(text) or _LONG_DIGITS.search(text):
        return True
    for run in _DIGIT_RUN.findall(text):
        groups = [g for g in re.findall(r"[0-9]+", run) if not _YEAR.fullmatch(g)]
        if len("".join(groups)) >= 7:
            return True
    return False


def looks_like_professional_contact_detail(text: str) -> bool:
    words = _WORD_BREAK.split(text)
    return looks_like_contact_detail(
        "".join("x" if word.lower().rstrip(".") in DOTTED_TOOL_NAMES else word for word in words)
    )
