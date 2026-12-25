"""Stored admission text that is not a requirement, for the printed reports.

The app hides the same text: ``isNotARule`` in src/lib/sanitizeRequirementText.ts,
whose seed test checks that both patterns are the same.
"""

import re
from typing import Any

# The opening of a brochure contents page, or a column heading alone.
_NOT_A_RULE = re.compile(
    r"^(?:EDUCATION \d|AGRICULTURE\/VET\.MEDICINE |OF ARTS \(Hons\.\)\]|OFENGINEERING\/ENVIRONMENTAL\/|UTME SUBJECTS$)"
)


def is_not_a_rule(text: Any) -> bool:
    return bool(_NOT_A_RULE.match(str(text or "").strip()))


def printable_requirement(label: str, text: Any) -> str:
    """The text to print under ``label``: the stored text, or that it is not clear."""
    if not is_not_a_rule(text):
        return str(text)
    exam = "UTME" if "UTME" in label else "O-Level"
    return (
        f"The {exam} subjects for this programme are not clearly recorded yet. "
        "Check the current JAMB brochure or ask the university."
    )
