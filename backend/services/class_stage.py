"""Read a learner's stage from the free-text class label a school recorded."""
import re
import unicodedata
from typing import Any, Optional

# ── Stage labels in free-text class names ───────────────────────────────────
# A class label can arrive as typed text, a document column or a vision-model
# read: "JS1", "JSS 1A", "J.S.S.1", "JS_1", "JSS 1 Gold", "Junior Secondary 1",
# "Basic 7" (Basic 7-9 = JS1-JS3), fullwidth digits, and so on. ONE function
# turns any of them into a canonical label so every check (stage/class
# agreement, roster scoping, import) agrees on what counts as a JS class.
JS_LABELS = frozenset({"js1", "js2", "js3", "js"})
_BASIC_TO_JS = {"7": "js1", "8": "js2", "9": "js3"}
_STAGE_LABEL_RE = re.compile(
    r"^(?P<prefix>jss|js|juniorsec(?:ondary)?(?:school)?|sss|ss|seniorsec(?:ondary)?(?:school)?|basic)"
    # then the stage digit, followed by EITHER a two-digit range ("1-3", "7-9",
    # "1to3") OR a section suffix: letters ("A", "Gold", "A2") or a 4+ digit
    # year/session ("2024", "2025/2026"). A bare extra digit ("JS 12") is
    # neither, so it is not a JS label.
    r"(?P<n>\d)(?:(?:to)?(?P<n2>\d)|(?P<rest>(?:[^\W\d_]+\d*)?|\d{4,}))$"
)


def compact_label(value: Any) -> str:
    """NFKC, lower-case, native digits to ASCII, everything but letters/digits
    dropped ("J.S.S. 1-A" -> "jss1a")."""
    if not isinstance(value, str):
        return ""
    out = []
    for ch in unicodedata.normalize("NFKC", value).lower():
        if ch.isdecimal():
            out.append(str(unicodedata.decimal(ch)))
        elif ch.isalnum():
            out.append(ch)
    return "".join(out)


def class_stage_label(value: Any) -> Optional[str]:
    """Canonical stage named by a class label: ``js1``-``js3``, ``ss1``-``ss3``,
    the family-only ``js`` / ``ss`` when a range or an unnumbered label is
    given ("Basic 7-9", "JS 1-3"), or None when the text names no JS/SS stage
    ("Gold", "Primary 6", "Basic 5")."""
    match = _STAGE_LABEL_RE.match(compact_label(value))
    if not match:
        return None
    prefix, n, n2 = match.group("prefix"), match.group("n"), match.group("n2")
    if prefix == "basic":
        if n2:  # only the JS range "Basic 7-9" names a stage family
            return "js" if (n, n2) == ("7", "9") else None
        return _BASIC_TO_JS.get(n)
    family = "js" if prefix.startswith(("js", "junior")) else "ss"
    if n2:  # "JS 1-3", "SS 1-3": a range, so family only
        return family if (n, n2) == ("1", "3") else None
    return f"{family}{n}" if n in {"1", "2", "3"} else None


_BEFORE_UNIVERSITY_TYPES = {"js1", "js2", "js3", "senior_secondary", "ss3_secondary", "jamb"}
_PROGRAMME_STARTED_TYPES = {"student", "undergraduate", "graduate", "professional"}


def is_before_university(user_type: Any, student_class: Any = None, recorded_stage: Any = None) -> Optional[bool]:
    """Whether the learner has yet to start a university programme.

    The learner's own user type decides. Guidance started by a school stores
    none, so then the class, and last the stage the school recorded for the
    account, are read. None when nothing recorded answers it.
    """
    own_type = str(user_type or "").strip().lower()
    if own_type in _BEFORE_UNIVERSITY_TYPES:
        return True
    if own_type in _PROGRAMME_STARTED_TYPES:
        return False
    for value in (own_type, student_class, recorded_stage):
        if class_stage_label(value) or compact_label(value) == "jamb":
            return True
    return False if compact_label(recorded_stage) == "undergraduate" else None
