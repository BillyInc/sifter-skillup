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

from build_d078_human_geography_area_resource_batch_2026_12_07 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078HumanGeographyAreaResourceBatchTests(unittest.TestCase):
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
            ledger_path = Path(directory) / "human-geography.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph,
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_18_human_geography_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 18)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_targets_have_varied_resources_nigerian_context_and_exact_locators(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            resources = nodes[target["target_id"]]["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target["target_id"])
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target["target_id"])
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target["target_id"])

    def test_tool_resources_are_tool_specific_and_arcgis_license_is_disclosed(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        arcgis = resources["d078-area-human-geography-arcgis-spatial-analyst"]
        self.assertEqual(arcgis["accessType"], "paid")
        self.assertIn("Professional Plus", arcgis["sourceProvenance"]["access_terms"])
        geopandas = resources["d078-area-human-geography-geopandas-install"]
        self.assertEqual(geopandas["mediaType"], "software")
        pysal = resources["d078-area-human-geography-pysal-esda-local-moran"]
        self.assertEqual(pysal["mediaType"], "tutorial")

    def test_hidden_core_task_family_stays_hidden(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        hidden_target = "area-task:d078-human-geography-population-core-task-family"
        self.assertFalse(nodes[hidden_target]["student_visible"])
        self.assertFalse(nodes[hidden_target]["student_selectable"])
        self.assertGreaterEqual(len(nodes[hidden_target]["resources"]), 3)


if __name__ == "__main__":
    unittest.main()
