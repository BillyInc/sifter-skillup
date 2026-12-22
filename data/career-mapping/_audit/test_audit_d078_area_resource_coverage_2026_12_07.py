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

from audit_d078_area_resource_coverage_2026_12_07 import (
    AREA_TERMINAL_STATUS,
    OPEN_TERMINAL_STATUS,
    run_audit,
)


class D078AreaResourceCoverageAuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.coverage = run_audit()

    def test_fixed_area_denominator_reports_closed_and_open_targets(self) -> None:
        self.assertEqual(self.coverage["fixed_target_total"], 201)
        self.assertEqual(self.coverage["quality_closed_targets"], 34)
        self.assertEqual(self.coverage["open_targets"], 167)
        self.assertEqual(self.coverage["status"], OPEN_TERMINAL_STATUS)

    def test_sociology_closes_only_its_full_frozen_slice(self) -> None:
        areas = {area["area_id"]: area for area in self.coverage["area_summaries"]}
        sociology = areas["D078:sociology-social-anthropology"]
        self.assertEqual(sociology["target_total"], 34)
        self.assertEqual(sociology["quality_closed_targets"], 34)
        self.assertEqual(sociology["open_targets"], 0)
        self.assertEqual(sociology["status"], AREA_TERMINAL_STATUS)

    def test_other_areas_remain_explicitly_open_not_stale_or_incomplete(self) -> None:
        other_areas = [
            area for area in self.coverage["area_summaries"]
            if area["area_id"] != "D078:sociology-social-anthropology"
        ]
        self.assertEqual(sum(area["target_total"] for area in other_areas), 167)
        self.assertTrue(all(area["status"] == OPEN_TERMINAL_STATUS for area in other_areas))
        self.assertTrue(all(area["open_targets"] > 0 for area in other_areas))

    def test_visible_targets_reach_projection_without_exposing_hidden_tasks(self) -> None:
        self.assertEqual(self.coverage["targets_in_exported_projection"], 27)
        self.assertIn("Hidden task families remain", self.coverage["quality_note"])


if __name__ == "__main__":
    unittest.main()
