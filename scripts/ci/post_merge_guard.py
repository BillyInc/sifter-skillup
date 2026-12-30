#!/usr/bin/env python3
"""Post-merge guard: fail when a merge silently dropped or mangled work.

Dependency-free (Python 3 standard library + git). See scripts/ci/README.md.

Checks
  A. flattened source   .ts/.tsx/.toml/.py files that were collapsed onto one
                        line with literal backslash-n sequences.
  B. trailing newline   TOML files and JSON manifests must end with a newline.
  C. survival markers   every entry in survival-markers.json must still be
                        present in the working tree.

Usage: python3 scripts/ci/post_merge_guard.py [--root DIR] [--markers FILE]
Exit status: 0 = clean, 1 = findings, 2 = the guard itself could not run.
"""
import argparse
import json
import os
import re
import subprocess
import sys

FLATTEN_EXTS = (".ts", ".tsx", ".toml", ".py")
FLATTEN_MIN_BYTES = 2048
FLATTEN_MAX_NEWLINES = 3
# A real newline-less file is also flagged when literal "\n" dominates real newlines.
FLATTEN_LITERAL_MIN = 20
FLATTEN_LITERAL_RATIO = 4  # literal \n count must exceed real newlines * ratio
MAX_SCAN_BYTES = 8 * 1024 * 1024

# JSON manifests: *manifest*.json outside data/ (generated data artefacts are not
# edited by hand and are covered by their own audits), plus every JSON file under scripts/ci.
JSON_MANIFEST = re.compile(r"^(?!data/)(.*/)?[^/]*manifest[^/]*\.json$|^scripts/ci/[^/]+\.json$")


def tracked_files(root):
    try:
        out = subprocess.run(
            ["git", "-C", root, "ls-files", "-z"],
            check=True, capture_output=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError) as exc:
        raise SystemExit("post-merge-guard: cannot list tracked files: %s" % exc)
    return [p for p in out.decode("utf-8", "surrogateescape").split("\0") if p]


def read_bytes(root, rel):
    path = os.path.join(root, rel)
    if not os.path.isfile(path) or os.path.islink(path):
        return None
    if os.path.getsize(path) > MAX_SCAN_BYTES:
        return None
    with open(path, "rb") as fh:
        return fh.read()


def check_flattened(root, files):
    problems = []
    for rel in files:
        if not rel.endswith(FLATTEN_EXTS):
            continue
        data = read_bytes(root, rel)
        if data is None or len(data) <= FLATTEN_MIN_BYTES:
            continue
        newlines = data.count(b"\n")
        literal = data.count(b"\\n")
        if newlines <= FLATTEN_MAX_NEWLINES:
            problems.append(
                "%s: %d bytes but only %d line breaks (%d literal \\n); looks flattened"
                % (rel, len(data), newlines, literal)
            )
        elif literal >= FLATTEN_LITERAL_MIN and literal > newlines * FLATTEN_LITERAL_RATIO:
            problems.append(
                "%s: %d literal \\n sequences vs %d real line breaks; looks flattened"
                % (rel, literal, newlines)
            )
    return problems


def check_trailing_newline(root, files):
    problems = []
    for rel in files:
        if not (rel.endswith(".toml") or JSON_MANIFEST.search(rel)):
            continue
        data = read_bytes(root, rel)
        if data and not data.endswith(b"\n"):
            problems.append("%s: no trailing newline" % rel)
    return problems


def check_markers(root, markers_path):
    problems = []
    try:
        with open(markers_path, encoding="utf-8") as fh:
            markers = json.load(fh)
    except (OSError, ValueError) as exc:
        return ["%s: cannot read marker registry: %s" % (markers_path, exc)]
    if not isinstance(markers, list) or not markers:
        return ["%s: registry must be a non-empty JSON list" % markers_path]
    for i, m in enumerate(markers):
        label = "marker #%d" % (i + 1)
        if not isinstance(m, dict) or "file" not in m or ("contains" in m) == ("regex" in m):
            problems.append("%s: needs 'file' and exactly one of 'contains' / 'regex'" % label)
            continue
        if not m.get("why"):
            problems.append("%s (%s): missing 'why'" % (label, m["file"]))
            continue
        minc = m.get("minCount", 1)
        data = read_bytes(root, m["file"])
        if data is None:
            problems.append("%s: %s is missing; must survive: %s" % (label, m["file"], m["why"]))
            continue
        text = data.decode("utf-8", "replace")
        if "contains" in m:
            found, what = text.count(m["contains"]), repr(m["contains"])
        else:
            try:
                found = len(re.findall(m["regex"], text, re.MULTILINE))
            except re.error as exc:
                problems.append("%s: bad regex: %s" % (label, exc))
                continue
            what = "/%s/" % m["regex"]
        if found < minc:
            problems.append(
                "%s: %s has %d of %d required match(es) for %s; must survive: %s"
                % (label, m["file"], found, minc, what, m["why"])
            )
    return problems


def main(argv=None):
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(here)))
    ap.add_argument("--markers", default=os.path.join(here, "survival-markers.json"))
    args = ap.parse_args(argv)
    files = tracked_files(args.root)
    sections = [
        ("A. flattened source files", check_flattened(args.root, files)),
        ("B. missing trailing newline", check_trailing_newline(args.root, files)),
        ("C. survival markers", check_markers(args.root, args.markers)),
    ]
    failed = 0
    for title, problems in sections:
        print("%s: %s" % (title, "FAIL" if problems else "ok"))
        for p in problems:
            print("  - " + p)
        failed += len(problems)
    if failed:
        print("post-merge-guard: %d finding(s). A merge may have dropped work that already landed." % failed)
        return 1
    print("post-merge-guard: clean (%d tracked files)" % len(files))
    return 0


if __name__ == "__main__":
    sys.exit(main())
