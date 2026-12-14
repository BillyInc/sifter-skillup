from __future__ import annotations

import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from audit_d078_role_resource_target_inventory_2026_12_09 import build_inventory


class D078RoleResourceTargetInventoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.inventory = build_inventory()

    def test_requires_closed_domain_and_area_stages_before_role_inventory(self) -> None:
        self.assertEqual(self.inventory["domain_gate"]["status"], "closed_domain_resource_link_inventory")
        self.assertEqual(self.inventory["area_gate"]["status"], "closed_area_resource_link_inventory")
        self.assertEqual(self.inventory["content_scope"], "resource_links_only")

    def test_freezes_exact_unique_role_resource_target_denominator(self) -> None:
        self.assertEqual(self.inventory["target_total"], 202)
        self.assertEqual(self.inventory["candidate_census_total"], 211)
        self.assertEqual(
            self.inventory["target_count_by_source_node_kind"],
            {"role": 19, "role_item_candidate": 164, "role_task_family": 19},
        )
        target_ids = [target["target_id"] for target in self.inventory["targets"]]
        self.assertEqual(len(target_ids), len(set(target_ids)))
        self.assertTrue(all(target["inventory_disposition"] == "open_resource_review_required" for target in self.inventory["targets"]))
        self.assertTrue(all(target["student_visible"] is True for target in self.inventory["targets"]))
        self.assertEqual(self.inventory["excluded_hidden_unexposed_candidate_total"], 9)
        self.assertTrue(all(
            target["inventory_disposition"] == "terminal_exclusion_hidden_not_in_student_route"
            and target["student_visible"] is False
            and target["student_selectable"] is False
            for target in self.inventory["excluded_candidates"]
        ))

    def test_separates_423_route_contexts_from_211_bundle_targets(self) -> None:
        self.assertEqual(self.inventory["route_context_total"], 423)
        self.assertFalse(self.inventory["route_contexts_are_resource_targets"])
        self.assertEqual(self.inventory["role_area_pair_count"], 26)
        self.assertEqual(self.inventory["cross_area_role_count"], 7)
        target_ids = {target["target_id"] for target in self.inventory["targets"]}
        for route in self.inventory["route_contexts"]:
            self.assertTrue(route["route_id"].startswith("method-area-role-route:"))
            self.assertTrue(set(route["role_item_ids"]).issubset(target_ids))

    def test_unreviewed_existing_candidate_links_do_not_count_as_closed_resources(self) -> None:
        role_items = [target for target in self.inventory["targets"] if target["source_node_kind"] == "role_item_candidate"]
        self.assertEqual(len(role_items), 164)
        self.assertTrue(all(target["inventory_disposition"] == "open_resource_review_required" for target in role_items))
        self.assertTrue(all(target["route_context_count"] > 0 for target in role_items))
        self.assertTrue(all(target["existing_learning_link_count"] == 1 for target in role_items))
        self.assertEqual(sum(target["existing_learning_link_count"] == 0 for target in self.inventory["excluded_candidates"]), 2)


if __name__ == "__main__":
    unittest.main()
