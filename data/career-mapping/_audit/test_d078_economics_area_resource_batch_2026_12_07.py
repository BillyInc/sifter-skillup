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

from build_d078_economics_area_resource_batch_2026_12_07 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078EconomicsAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _apply_batch(self) -> dict:
        nodes = [{
            "id": target["target_id"],
            "kind": target["source_node_kind"],
            "label": target["target_name"],
            "area_id": target["area_id"],
            "student_visible": target.get("student_visible"),
            "student_selectable": target.get("student_selectable"),
            "resources": [],
            "learning_resource_ids": [],
        } for target in self.area_inventory["targets"]]
        graph = {
            "schema_version": self.area_inventory["source_graph"]["schema_version"],
            "nodes": nodes,
        }
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "economics.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph,
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_33_economics_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        actual = {target["target_id"] for target in self.ledger["targets"]}
        self.assertEqual(len(expected), 33)
        self.assertEqual(actual, expected)
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")

    def test_every_target_has_located_varied_links_and_nigerian_evidence(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            target_id = target["target_id"]
            node = nodes[target_id]
            resources = node["resources"]
            self.assertGreaterEqual(len(resources), 3, target_id)
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target_id)
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target_id)
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target_id)
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources), target_id)
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target_id)
            self.assertEqual(node["student_visible"], inventory_by_id[target_id]["student_visible"])
            self.assertEqual(node["student_selectable"], inventory_by_id[target_id]["student_selectable"])

    def test_new_source_links_are_direct_and_access_limits_are_retained(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        used_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        self.assertTrue({resource["id"] for resource in NEW_RESOURCES}.issubset(used_ids))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in NEW_RESOURCES))
        self.assertEqual(resources["d078-area-econ-nbs-nlfs-data"]["accessType"], "dynamic")
        self.assertEqual(resources["d078-area-econ-nbs-ghs-panel-data"]["accessType"], "dynamic")
        self.assertEqual(resources["d078-area-econ-cbn-statistics"]["accessType"], "mixed")
        self.assertIn("confidentiality", resources["d078-area-econ-nbs-ghs-panel-data"]["sourceProvenance"]["access_terms"])
        self.assertIn("update is in progress", resources["d078-area-econ-imf-gfsm-manual"]["sourceProvenance"]["access_terms"])

    def test_hidden_task_families_remain_hidden(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            inventory_target = next(
                item for item in self.area_inventory["targets"]
                if item["target_id"] == target["target_id"]
            )
            if inventory_target["source_node_kind"] == "area_task_family" and inventory_target.get("student_visible") is False:
                self.assertFalse(nodes[target["target_id"]]["student_visible"])


if __name__ == "__main__":
    unittest.main()
