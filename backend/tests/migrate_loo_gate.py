"""Gate over the leave-one-out shards: they must agree on the candidates and cover them all.

Each shard derives its candidate list from its own real-Postgres sweep and runs every
``n``-th one. If the lists ever differed, a candidate could be skipped by every shard while
every shard still passed, so each shard writes ``shard_k.json`` and this checks them together.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


def check(directory: Path, expected_shards: int) -> list[str]:
    """Problems found in the shard reports under ``directory`` (empty means complete)."""
    reports = [
        json.loads(p.read_text()) for p in sorted(directory.rglob("shard_*.json"))
    ]
    problems: list[str] = []
    shards = sorted(r["shard"] for r in reports)
    if shards != list(range(1, expected_shards + 1)):
        problems.append(f"expected shards 1..{expected_shards}, got {shards}")
    if any(r["total"] != expected_shards for r in reports):
        problems.append("a shard ran with a different shard total")
    lists = {tuple(r["candidates"]) for r in reports}
    if len(lists) != 1:
        problems.append(
            f"shards disagree on the candidate list ({len(lists)} variants)"
        )
    if not lists or not next(iter(lists)):
        problems.append("no leave-one-out candidates at all: nothing was exercised")
    else:
        wanted = set(range(len(next(iter(lists)))))
        ran = [i for r in reports for i in r["ran"]]
        if sorted(ran) != sorted(wanted):
            missing = sorted(wanted - set(ran))
            problems.append(f"candidate indices missed or repeated; missing {missing}")
    return problems


def main(argv: list[str]) -> int:
    problems = check(Path(argv[1]), int(argv[2]))
    for problem in problems:
        print(f"::error::{problem}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
