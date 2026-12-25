"""Curriculum programme names as people read them."""

import re
from typing import Optional

# Some stored names end in the page codes of their source: "MASS COMMUNICATION — P12, P13, P14".
_PAGE_CODES = re.compile(r"\s+[—–-]\s+P\d+(?:\s*,\s*P\d+)*\s*$")


def plain_programme_name(name: Optional[str]) -> Optional[str]:
    """The name without the page codes of its source. The stored row keeps them."""
    return _PAGE_CODES.sub("", name) if name else name
