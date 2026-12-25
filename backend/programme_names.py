"""Curriculum programme names as people read them (src/lib/programmeName.ts does the same in the app)."""

import re
from typing import Any, Optional

# Some stored names end in the page codes of their source: "MASS COMMUNICATION — P12, P13, P14".
_PAGE_CODES = re.compile(r"\s+[—–-]\s+P\d+(?:\s*,\s*P\d+)*(?![\w-])")
# Fields where a page code belongs: a reference to a source, or the learner's own note.
_KEPT_FIELD = re.compile(r"^body$|url|locator|reference|source|(?:^|[a-z])ids?$", re.IGNORECASE)


def plain_programme_name(name: Optional[str]) -> Optional[str]:
    """The name without the page codes of its source. The stored row keeps them."""
    return _PAGE_CODES.sub("", name).strip() if name else name


def with_plain_programme_names(value: Any) -> Any:
    """A copy of a saved choice in which every programme name is without page codes."""
    if isinstance(value, str):
        return plain_programme_name(value) if _PAGE_CODES.search(value) else value
    if isinstance(value, list):
        return [with_plain_programme_names(entry) for entry in value]
    if isinstance(value, dict):
        return {
            key: entry if _KEPT_FIELD.search(str(key)) else with_plain_programme_names(entry)
            for key, entry in value.items()
        }
    return value
