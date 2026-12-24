"""Apply the career generator's current row rules to the committed seed transport.

The 2026-09-12 career seed was generated from inputs that have since been
revised, so regenerating it would replace reviewed rows that are not in
question. This script changes only what the generator now does differently for
the same inputs:

* ``_gen_career_seed.py`` emits a role tool only when the role itself is in the
  role library. Tool rows whose role is not seeded are left out.
* A JAMB name uses the catalogue spelling, and the row id follows that name.

Every other row, and every part without such a row, keeps its bytes. Running the
script again changes nothing.

    python data/career-mapping/_repair_career_seed_transport.py [--check]
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import uuid
from pathlib import Path

from _jamb_canonical_names import canonical_name, catalogue_names, load_aliases
from split_large_artifacts import sha256_file, write_manifest


HERE = Path(__file__).resolve().parent
TRANSPORT = HERE.parents[1] / "backend" / "seed_career_v2_2026-09-12_parts_gz"
NAMESPACE = uuid.UUID("5c1f7e00-0000-4000-8000-0000ca4ee401")  # same as the generators
INSERT = re.compile(r"INSERT INTO (?:skillup_dev\.)?(\w+) \(([^)]*)\) VALUES")
JAMB_DOMAIN = re.compile(
    r"^  \('([0-9a-f-]{36})', '((?:[^']|'')*)', '([0-9a-f-]{36})', "
)
ROLE_TOOL = re.compile(
    r"^  \('[0-9a-f-]{36}', '[0-9a-f-]{36}', (?:NULL|'[0-9a-f-]{36}'), 'role', "
    r"'(?:[^']|'')*', '[a-z]+', [^,]+, [^,]+, (?:true|false), (?:true|false), '[^']*', "
    r"'([0-9a-f-]{36})', "
)


def uid(*parts: str) -> str:
    return str(uuid.uuid5(NAMESPACE, "|".join(parts)))


def read_part(path: Path) -> str:
    return gzip.decompress(path.read_bytes()).decode("utf-8")


def seeded_role_ids(parts: list[Path]) -> set[str]:
    roles: set[str] = set()
    for path in parts:
        table = ""
        for line in read_part(path).split("\n"):
            if match := INSERT.match(line):
                table = match[1]
            elif table == "domain_roles" and line.startswith("  ('"):
                roles.add(line[4:40])
    return roles


def repair_text(
    text: str, roles: set[str], names: set[str], domains: dict[str, str]
) -> tuple[str, dict]:
    aliases = load_aliases()
    result: list[str] = []
    changes: dict = {"role_tools_without_role": {}, "jamb_names": []}
    table = ""
    for line in text.split("\n"):
        if match := INSERT.match(line):
            table = match[1]
        elif (
            table == "domain_tools"
            and (tool := ROLE_TOOL.match(line))
            and tool[1] not in roles
        ):
            missing = changes["role_tools_without_role"]
            missing[tool[1]] = missing.get(tool[1], 0) + 1
            if not line.rstrip("\r").endswith(","):
                # The last row of a statement has no comma; the row before it takes its place.
                previous = result.pop()
                ending = "\r" if previous.endswith("\r") else ""
                previous = previous.rstrip("\r")
                if not previous.endswith(","):
                    raise ValueError("a statement would be left without rows")
                result.append(previous[:-1] + ending)
            continue
        elif table == "jamb_programme_domain" and (link := JAMB_DOMAIN.match(line)):
            recorded = link[2].replace("''", "'")
            name = canonical_name(recorded, names, aliases)
            if name != recorded:
                key = domains[link[3]]
                quoted = name.replace("'", "''")
                line = (
                    f"  ('{uid('jpd', name, key)}', '{quoted}', '{link[3]}', "
                    + line[link.end() :]
                )
                changes["jamb_names"].append([recorded, name, key])
        result.append(line)
    return "\n".join(result), changes


def repair(directory: Path, check: bool) -> dict:
    manifest_path = directory / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    parts = [directory / part["path"] for part in manifest["parts"]]
    for path, part in zip(parts, manifest["parts"]):
        if sha256_file(path) != part["sha256"]:
            raise SystemExit(f"checksum mismatch: {path.name}")
    roles, names = seeded_role_ids(parts), catalogue_names()
    keys = json.loads((HERE / "domain_meta.json").read_text(encoding="utf-8"))
    domains = {uid("domain", key): key for key in keys}

    changed: dict = {}
    for path, part in zip(parts, manifest["parts"]):
        before = read_part(path)
        after, changes = repair_text(before, roles, names, domains)
        if after == before:
            continue
        dropped = sum(changes["role_tools_without_role"].values())
        changed[path.name] = changes
        if check:
            continue
        with (
            path.open("wb") as raw,
            gzip.GzipFile(
                filename="", mode="wb", fileobj=raw, compresslevel=9, mtime=0
            ) as handle,
        ):
            handle.write(after.encode("utf-8"))
        part["bytes"], part["sha256"] = path.stat().st_size, sha256_file(path)
        part["correction"] = {
            "by": Path(__file__).name,
            "role_tool_rows_without_a_seeded_role": dropped,
            "jamb_names_set_to_catalogue_spelling": len(changes["jamb_names"]),
        }
    if changed and not check:
        write_manifest(manifest_path, manifest)
    return changed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=TRANSPORT)
    parser.add_argument(
        "--check",
        action="store_true",
        help="report only; exit 1 when a part would change",
    )
    args = parser.parse_args()
    changed = repair(args.directory, args.check)
    print(json.dumps(changed, indent=2))
    if args.check and changed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
