"""Find and read the checked-in data files the API needs while it runs.

The repository keeps most generated JSON only as ``.json.gz``, and a server may
hold the files beside the backend folder (the repository layout) or inside it.
Every reader goes through here, so a file is found in either form and place.
"""

from __future__ import annotations

import gzip
import json
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
ROOTS = (BACKEND_DIR.parent, BACKEND_DIR)


def data_file(relative: str) -> Path:
    """The path for ``relative``; the repository layout when it is in neither place."""
    for root in ROOTS:
        path = root / relative
        if path.exists() or _packed(path).exists():
            return path
    return ROOTS[0] / relative


def _packed(path: Path) -> Path:
    return path.with_name(path.name + ".gz")


def data_file_exists(path: Path) -> bool:
    return path.exists() or _packed(path).exists()


def read_json(path: Path) -> Any:
    """Read ``path``, or its ``.gz`` when only that one is there."""
    if not path.exists() and _packed(path).exists():
        with gzip.open(_packed(path), "rt", encoding="utf-8-sig") as source:
            return json.load(source)
    return json.loads(path.read_text(encoding="utf-8-sig"))
