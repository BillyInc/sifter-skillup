"""Pure UTME score indication (comparison with a verified published cut-off).

This module never reads or writes storage and never logs. The student's score
is request-scoped: it is compared once and discarded.

What an indication is
---------------------
Only ONE comparison is supported: the student's self-reported UTME total
against ``programme_school_cutoff.jamb_cutoff`` ("minimum JAMB score the school
states") for the exact university + JAMB programme, and only when a human has
verified that row (``verified_at`` is set). The result is an indication, never
an admission decision: admission also depends on the institution's own
screening and the places available.

Nothing here invents a threshold. With no verified row the state is
``not_available``. The school aggregate (UTME + Post-UTME + O-level points) is
deliberately not computed: Post-UTME is out of product scope and no verified
per-school formula or O-level points conversion exists.

Configurable assumption
-----------------------
``UTME_SCORE_MIN`` / ``UTME_SCORE_MAX`` bound the accepted total. The scale
maximum is not stated in the repository data (the seeded cut-offs lie between
200 and 280); 400 is the published UTME total (four subjects out of 100) and
must be confirmed by the product owner, like the O-level grade bands.
"""

from __future__ import annotations

from typing import Any, Mapping, Optional

UTME_SCORE_MIN = 0
UTME_SCORE_MAX = 400

AT_OR_ABOVE = "at_or_above_published_minimum"
BELOW = "below_published_minimum"
NOT_AVAILABLE = "not_available"

INDICATION_DISCLAIMER = (
    "This is an indication only, not an admission decision. Admission also depends on "
    "the university's own screening and the places available. "
    "Confirm with JAMB or the university."
)
NOT_AVAILABLE_NOTE = (
    "A verified published cut-off for this programme at this university is not available "
    "in this app. Check the university's or JAMB's official source."
)


def is_valid_utme_score(value: Any) -> bool:
    """True for an int (not bool) inside the configured range."""
    return (
        isinstance(value, int)
        and not isinstance(value, bool)
        and UTME_SCORE_MIN <= value <= UTME_SCORE_MAX
    )


def is_verified_utme_cutoff(row: Mapping[str, Any]) -> bool:
    """A cut-off row may back an indication only when every condition holds."""
    cutoff = row.get("jamb_cutoff")
    return (
        row.get("form") == "UTME"
        and row.get("verified_at") is not None
        and isinstance(cutoff, int)
        and not isinstance(cutoff, bool)
    )


def latest_verified_cutoff(rows: list[Mapping[str, Any]]) -> Optional[Mapping[str, Any]]:
    """Newest-year verified UTME row, or None."""
    usable = [r for r in rows if is_verified_utme_cutoff(r) and isinstance(r.get("year"), int)]
    return max(usable, key=lambda r: r["year"]) if usable else None


def not_available(reason: str = "no_verified_cutoff") -> dict:
    return {
        "state": NOT_AVAILABLE,
        "indication": True,
        "label": "Not available",
        "note": NOT_AVAILABLE_NOTE,
        "published": None,
        "reason": reason,
    }


def score_indication(score: int, cutoff_rows: list[Mapping[str, Any]]) -> dict:
    """Compare ``score`` with the newest verified UTME cut-off in ``cutoff_rows``.

    ``cutoff_rows`` must already be limited to one school + JAMB programme; this
    function additionally re-checks verification, form and a numeric cut-off.
    """
    row = latest_verified_cutoff(cutoff_rows)
    if row is None:
        return not_available()
    cutoff = int(row["jamb_cutoff"])
    year = int(row["year"])
    # Migration: year 2025 = the 2025/26 admission cycle.
    cycle = f"{year}/{(year + 1) % 100:02d}"
    at_or_above = score >= cutoff
    verdict = (
        "at or above" if at_or_above else "below"
    )
    return {
        "state": AT_OR_ABOVE if at_or_above else BELOW,
        "indication": True,
        "label": "At or above the published minimum" if at_or_above else "Below the published minimum",
        "note": (
            f"Your score is {verdict} the published minimum UTME score (cut-off) for this "
            f"programme at this university in the {cycle} admission cycle. {INDICATION_DISCLAIMER}"
        ),
        "published": {
            "jambCutoff": cutoff,
            "year": year,
            "form": "UTME",
            "sourceUrl": row.get("source_url"),
            "verifiedAt": row.get("verified_at"),
        },
        "reason": None,
    }
