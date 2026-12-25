from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from build_d078_computational_digital_area_resource_batch_2026_12_08 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078ComputationalDigitalAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _apply_batch(self) -> dict:
        graph = {
            "schema_version": self.area_inventory["source_graph"]["schema_version"],
            "nodes": [{
                "id": target["target_id"],
                "kind": target["source_node_kind"],
                "label": target["target_name"],
                "area_id": target["area_id"],
                "student_visible": target.get("student_visible"),
                "student_selectable": target.get("student_selectable"),
                "resources": [],
                "learning_resource_ids": [],
            } for target in self.area_inventory["targets"]],
        }
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "computational-digital.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph,
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_18_area_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 18)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_every_target_has_varied_located_links_and_nigerian_evidence(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            node = nodes[target["target_id"]]
            resources = node["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target["target_id"])
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target["target_id"])
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources), target["target_id"])
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target["target_id"])
            self.assertEqual(node["student_visible"], inventory_by_id[target["target_id"]]["student_visible"])
            self.assertEqual(node["student_selectable"], inventory_by_id[target["target_id"]]["student_selectable"])

    def test_new_r_course_is_direct_open_and_scoped_to_social_sciences(self) -> None:
        course = NEW_RESOURCES[0]
        self.assertEqual(course["url"], "https://datacarpentry.github.io/r-socialsci/")
        self.assertEqual(course["mediaType"], "course")
        self.assertEqual(course["learningLevel"], "beginner")
        self.assertEqual(course["accessType"], "free")
        self.assertIn("CC BY 4.0", course["sourceProvenance"]["access_terms"])
        self.assertIn("not a Nigerian dataset", course["sourceProvenance"]["access_terms"])
        self.assertTrue(any(
            link["resource_id"] == course["id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        ))

    def test_all_area_task_family_gates_remain_unchanged(self) -> None:
        graph = self._apply_batch()
        inventory = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            source = inventory[target["target_id"]]
            if source["source_node_kind"] == "area_task_family":
                self.assertEqual(nodes[target["target_id"]]["student_visible"], source["student_visible"])
                self.assertEqual(nodes[target["target_id"]]["student_selectable"], source["student_selectable"])


if __name__ == "__main__":
    unittest.main()
