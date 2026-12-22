#!/usr/bin/env python3
"""Deterministic, timing-based split of the jest suite into CI shards.

Reads the test file list (one path per line, absolute or relative; the output of
`jest --listTests`) on stdin and prints the files assigned to one shard.

Why not `jest --shard`: it splits by file *count/size*, not duration, so one 170 s
suite (src/lib/d078RouteProjection.test.ts) plus its neighbours made shard 4 take
~2x as long as shards 1-3.

Algorithm (longest-processing-time-first greedy):
  1. weight(file) = seconds from .github/jest-test-timings.json, or DEFAULT_WEIGHT
     for a file that is not in the table (new tests are still run, always);
  2. a shard's estimated wall time is max(longest file, total weight / WORKERS),
     because jest runs WORKERS files at a time on the CI runner (a single huge
     suite pins one worker while the others drain the rest);
  3. sort by (-weight, path); put each file on the shard whose estimate is lowest
     after adding it, ties going to the lowest shard number.
The result depends only on the file list and the timings file, never on the
machine, so every shard computes the same partition and every file lands on
exactly one shard. The workflow's aggregate job still proves that the shards
together ran the whole suite.

Refresh the timings occasionally from a recent run's "PASS file (N s)" lines;
stale numbers only make the split less even, never drop a test.
"""
import argparse
import json
import os
import sys

DEFAULT_WEIGHT = 1.0
WORKERS = 2  # jest workers on a 2-vCPU ubuntu-latest runner


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shard", type=int, required=True, help="1-based shard number")
    ap.add_argument("--of", type=int, required=True, help="number of shards")
    ap.add_argument("--timings", required=True)
    ap.add_argument("--root", default=os.getcwd())
    ap.add_argument("--summary", action="store_true", help="print per-shard weights to stderr")
    args = ap.parse_args()
    if not 1 <= args.shard <= args.of:
        ap.error("shard must be within 1..of")

    root = os.path.realpath(args.root)
    with open(args.timings, encoding="utf-8") as fh:
        timings = json.load(fh)

    files = []
    for line in sys.stdin.read().splitlines():
        line = line.strip()
        if not line:
            continue
        rel = os.path.relpath(os.path.realpath(line), root) if os.path.isabs(line) else line
        files.append(rel.replace(os.sep, "/"))
    files = sorted(set(files))

    sums = [0.0] * args.of
    longest = [0.0] * args.of
    bins = [[] for _ in range(args.of)]

    def estimate(k: int, w: float) -> float:
        return max(longest[k], w, (sums[k] + w) / WORKERS)

    for rel in sorted(files, key=lambda f: (-float(timings.get(f, DEFAULT_WEIGHT)), f)):
        w = float(timings.get(rel, DEFAULT_WEIGHT))
        i = min(range(args.of), key=lambda k: (estimate(k, w), k))
        bins[i].append(rel)
        sums[i] += w
        longest[i] = max(longest[i], w)
    loads = [max(longest[k], sums[k] / WORKERS) for k in range(args.of)]

    if args.summary:
        for k, (b, w) in enumerate(zip(bins, loads), 1):
            print(f"shard {k}/{args.of}: {len(b)} files, ~{w:.0f}s estimated", file=sys.stderr)
    for rel in sorted(bins[args.shard - 1]):
        print(rel)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
