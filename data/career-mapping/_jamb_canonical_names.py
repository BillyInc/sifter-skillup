"""Resolve recorded spelling variants of a JAMB name to its catalogue name.

The catalogue name is the one the offering files use, because every row that
belongs to a JAMB identity derives its id from that name. Other source files may
still carry an earlier spelling. The reviewed variants are recorded in
``jamb_name_aliases.json``; nothing is matched by similarity.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Collection


HERE = Path(__file__).resolve().parent
ALIASES_PATH = HERE / "jamb_name_aliases.json"


def load_aliases(path: Path | None = None) -> dict[str, str]:
    return json.loads((path or ALIASES_PATH).read_text(encoding="utf-8"))


def catalogue_names() -> set[str]:
    """Every JAMB name used by the offering files."""
    names: set[str] = set()
    for path in sorted((HERE / "jamb").glob("*_offerings.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        names.update(str(row["jamb_name"]) for row in data.get("programmes", []))
    return names


def canonical_name(
    name: str, catalogue: Collection[str], aliases: dict[str, str] | None = None
) -> str:
    """Return the catalogue spelling, or the name unchanged when none is recorded."""
    if name in catalogue:
        return name
    target = (load_aliases() if aliases is None else aliases).get(name)
    return target if target in catalogue else name


def canonical_keys(
    mapping: dict[str, Any],
    catalogue: Collection[str],
    aliases: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Re-key a name-indexed source, refusing two entries for one identity."""
    aliases = load_aliases() if aliases is None else aliases
    result: dict[str, Any] = {}
    for name, value in mapping.items():
        key = canonical_name(name, catalogue, aliases)
        if key in result:
            raise ValueError(f"two source entries describe the JAMB identity {key!r}")
        result[key] = value
    return result
