#!/usr/bin/env python3
"""Build a reproducible queue of unresolved JAMB subject-pool wording.

This is an inventory only: it does not infer subject pools or change seeds.
Each row preserves the source text, affected institution list, and existing
institution-specific source notes so a reviewer can resolve the proper scope.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
CAREER = ROOT / "data" / "career-mapping"
OUTPUT = CAREER / "_audit" / "jamb_unresolved_subject_pools_2026_10_08.json"
DISPOSITION_INPUT = CAREER / "_audit" / "jamb_subject_pool_manual_dispositions_2026_12_13.json"
sys.path.insert(0, str(CAREER))

import _gen_subject_rule_records as rule_records  # noqa: E402


TARGET_WORDING = re.compile(
    r"\b(?:relevant|suitable|appropriate|related|cognate|pertinent)\b|"
    r"\bany\s+other\b|\bany\s+from\b|\bincluding\b|\bto\s+include\b",
    re.IGNORECASE,
)


def disposition_key(row: dict) -> tuple[str, str, str]:
    normalized_text = " ".join(rule_records.as_text(row.get("source_text")).split())
    return (
        rule_records.as_text(row.get("jamb_programme")).casefold(),
        rule_records.as_text(row.get("exam_type")).casefold(),
        normalized_text.casefold(),
    )


def main() -> int:
    programmes = rule_records.load_programmes()
    parsed_rules = rule_records.resolve_contextual_rules(programmes)
    queue = []
    dispositioned = []
    disposition_payload = json.loads(DISPOSITION_INPUT.read_text(encoding="utf-8"))
    dispositions = {
        disposition_key(row): row for row in disposition_payload.get("rows", [])
    }
    matched_dispositions: set[tuple[str, str, str]] = set()
    for name, programme in sorted(programmes.items()):
        for exam_type, field in (
            ("utme", "utme_subjects"),
            ("olevel", "olevel_requirement"),
        ):
            value = programme.get(field)
            source_text = rule_records.as_text(value)
            if not source_text:
                continue
            compiled = rule_records.source_rule(
                source_text,
                exam_type,
                parsed_override=parsed_rules[name].get(exam_type),
            )
            if compiled["rule_status"] in {"matchable", "cross_reference"}:
                continue
            if not TARGET_WORDING.search(source_text):
                continue
            notes = []
            for waiver in programme.get("institution_waivers") or []:
                note = rule_records.as_text(waiver.get("note"))
                if TARGET_WORDING.search(note):
                    notes.append(
                        {
                            "institution": waiver.get("institution")
                            or waiver.get("institutions"),
                            "note": note,
                            "source_file": waiver.get("source_file"),
                            "source_url": waiver.get("source_url"),
                            "source_locator": waiver.get("source_label"),
                        }
                    )
            row = {
                "jamb_programme": name,
                "exam_type": exam_type,
                "source_text": source_text,
                "source_url": programme.get("source_url")
                or "https://ibass.jamb.gov.ng/brochure-by-programme",
                "source_locator": programme.get("source_locator"),
                "offering_institutions": programme.get("institutions") or [],
                "qualifier_or_pool_mentions": sorted(
                    {match.group(0).lower() for match in TARGET_WORDING.finditer(source_text)}
                ),
                "institution_scoped_source_notes": notes,
            }
            disposition = dispositions.get(disposition_key(row))
            if disposition:
                row["manual_disposition"] = disposition
                dispositioned.append(row)
                matched_dispositions.add(disposition_key(row))
            else:
                queue.append(row)

    manual_check_queue = [
        row
        for row in dispositioned
        if row["manual_disposition"].get("manual_jamb_brochure_check") == "required"
    ]
    institution_check_queue = [
        row
        for row in dispositioned
        if row["manual_disposition"].get("institution_record_check") != "complete"
    ]
    closed_dispositions = [
        row
        for row in dispositioned
        if row["manual_disposition"].get("disposition") == "fix_not_found"
        and row["manual_disposition"].get("manual_jamb_brochure_check") == "complete"
        and row["manual_disposition"].get("institution_record_check") == "complete"
    ]
    institution_specific_resolutions = [
        row
        for row in dispositioned
        if row["manual_disposition"].get("disposition") == "resolved_institution_specific"
        and row["manual_disposition"].get("institution_record_check") == "complete"
    ]
    stale_dispositions = [
        row
        for key, row in dispositions.items()
        if key not in matched_dispositions
    ]

    payload = {
        "generated_by": str(Path(__file__).relative_to(ROOT)).replace("\\", "/"),
        "scope": "Unparsed O'Level/UTME source rows containing relevant/suitable/including/any-other wording",
        "row_count": len(queue),
        "source_inventory_row_count": len(queue) + len(dispositioned),
        "dispositioned_row_count": len(dispositioned),
        "manual_jamb_check_required_count": len(manual_check_queue),
        "institution_record_check_required_count": len(institution_check_queue),
        "fix_not_found_closed_count": len(closed_dispositions),
        "institution_specific_resolution_count": len(institution_specific_resolutions),
        "stale_disposition_count": len(stale_dispositions),
        "disposition_file": str(DISPOSITION_INPUT.relative_to(ROOT)).replace("\\", "/"),
        "unique_wording_count": len({row["source_text"].casefold() for row in queue}),
        "rows": queue,
        "manual_check_queue": manual_check_queue,
        "institution_check_queue": institution_check_queue,
        "closed_dispositions": closed_dispositions,
        "institution_specific_resolutions": institution_specific_resolutions,
        "stale_dispositions": stale_dispositions,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Rows still needing source resolution/repair: {payload['row_count']}")
    print(f"Rows routed to manual JAMB brochure check: {payload['manual_jamb_check_required_count']}")
    print(f"Rows awaiting institution-programme checks: {payload['institution_record_check_required_count']}")
    print(f"Fix-not-found rows closed after national and institution checks: {payload['fix_not_found_closed_count']}")
    print(f"Rows resolved by institution-scoped rules: {payload['institution_specific_resolution_count']}")
    print(f"Stale manual dispositions requiring reconciliation: {payload['stale_disposition_count']}")
    print(f"-> {OUTPUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
