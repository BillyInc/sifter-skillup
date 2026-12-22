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

from audit_d078_role_resource_coverage_2026_12_09 import build_coverage


class D078RoleResourceCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.coverage = build_coverage()

    def test_role_resource_denominator_and_checkpoint_are_finite(self) -> None:
        self.assertEqual(self.coverage["fixed_target_total"], 202)
        self.assertEqual(self.coverage["quality_closed_targets"], 167)
        self.assertEqual(self.coverage["open_targets"], 35)
        self.assertEqual(self.coverage["status"], "open_role_resource_link_inventory")
        self.assertEqual(self.coverage["quality_closed_count_by_source_node_kind"], {
            "role": 19,
            "role_item_candidate": 129,
            "role_task_family": 19,
        })

    def test_route_contexts_are_a_separate_propagation_denominator(self) -> None:
        self.assertEqual(self.coverage["route_context_total"], 423)
        self.assertEqual(self.coverage["resource_complete_route_contexts"], 110)
        self.assertEqual(self.coverage["open_route_contexts"], 313)
        self.assertFalse(self.coverage["route_contexts_are_duplicate_resource_targets"])

    def test_hidden_role_candidates_remain_terminal_exclusions(self) -> None:
        self.assertEqual(self.coverage["excluded_hidden_unexposed_candidate_total"], 9)
        self.assertTrue(set(self.coverage["excluded_hidden_unexposed_candidate_ids"]).isdisjoint(
            self.coverage["open_target_ids"]
        ))


if __name__ == "__main__":
    unittest.main()
