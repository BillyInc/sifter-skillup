from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
AUDIT_DIR = ROOT / "data" / "career-mapping" / "_audit"
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from audit_d078_area_resource_target_inventory_2026_12_07 import (
    DOMAIN_INVENTORY_PATH,
    GRAPH_PATH,
    _stable_digest,
    build_inventory,
)


class D078AreaResourceTargetInventoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.graph = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))
        cls.domain_inventory = json.loads(DOMAIN_INVENTORY_PATH.read_text(encoding="utf-8"))
        cls.inventory = build_inventory(cls.graph, _stable_digest(GRAPH_PATH), cls.domain_inventory)

    def test_freezes_each_canonical_area_owned_learning_target_once(self) -> None:
        self.assertEqual(self.inventory["target_total"], 201)
        self.assertEqual(self.inventory["target_count_by_source_node_kind"], {
            "area_enrichment_item": 115,
            "area_foundation": 2,
            "area_of_specialization": 7,
            "area_task_family": 63,
            "area_tool_option": 14,
        })
        target_ids = [target["target_id"] for target in self.inventory["targets"]]
        self.assertEqual(len(target_ids), len(set(target_ids)))

    def test_retains_hidden_task_families_without_changing_their_gates(self) -> None:
        hidden_task_targets = [
            target for target in self.inventory["targets"]
            if target["source_node_kind"] == "area_task_family" and target["student_visible"] is False
        ]
        self.assertEqual(len(hidden_task_targets), 20)
        self.assertTrue(all(target["resource_bundle_status"] == "not_audited" for target in hidden_task_targets))

    def test_excludes_only_resolved_aliases_of_domain_targets(self) -> None:
        self.assertEqual(self.inventory["excluded_alias_count"], 6)
        self.assertEqual(
            {row["disposition_code"] for row in self.inventory["excluded_aliases"]},
            {
                "duplicate_of_existing_domain_target",
                "contextual_reference_to_existing_domain_target",
            },
        )
        domain_ids = set()
        domain_targets = self.domain_inventory["domain_learning_items"] + self.domain_inventory["domain_introduction_targets"]
        for domain_target in domain_targets:
            domain_ids.add(domain_target["target_id"])
            source_target_ids = domain_target.get("source_target_ids") or {}
            if isinstance(source_target_ids, dict):
                for source_ids in source_target_ids.values():
                    domain_ids.update(source_ids if isinstance(source_ids, list) else [])
            elif isinstance(source_target_ids, list):
                domain_ids.update(source_target_ids)
        self.assertTrue(all(
            set(row["canonical_target_ids"]).issubset(domain_ids)
            for row in self.inventory["excluded_aliases"]
        ))

    def test_domain_must_be_fully_closed_before_freezing_areas(self) -> None:
        self.assertEqual(self.inventory["domain_gate"]["status"], "closed_domain_resource_link_inventory")
        self.assertEqual(self.inventory["domain_gate"]["target_total"], 115)
        self.assertEqual(self.inventory["domain_gate"]["quality_closed_targets"], 115)
        self.assertEqual(self.inventory["domain_gate"]["open_quality_targets"], 0)

    def test_inventory_contains_only_existing_resource_link_metadata(self) -> None:
        allowed_link_fields = {
            "evidence_fields", "source_id", "title", "url", "locator", "media_type",
            "learning_level", "sequence_order", "access", "provider", "source_role",
            "accessed_on", "verified_on",
        }
        for target in self.inventory["targets"]:
            for resource in target["existing_resource_links"]:
                self.assertTrue(set(resource).issubset(allowed_link_fields))
                self.assertTrue(resource.get("url"))


if __name__ == "__main__":
    unittest.main()
