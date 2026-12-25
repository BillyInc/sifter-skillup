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

from build_d078_psychology_area_resource_batch_2026_12_08 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078PsychologyAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _graph(self) -> dict:
        return {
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

    def _apply_batch(self, graph: dict | None = None) -> dict:
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "psychology.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph or self._graph(),
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_45_area_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 45)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_every_target_has_located_media_variety_learning_levels_and_nigeria_context(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            resources = nodes[target["target_id"]]["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target["target_id"])
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target["target_id"])
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources))
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target["target_id"])
            self.assertEqual(nodes[target["target_id"]]["student_visible"], inventory_by_id[target["target_id"]]["student_visible"])
            self.assertEqual(nodes[target["target_id"]]["student_selectable"], inventory_by_id[target["target_id"]]["student_selectable"])

    def test_all_new_direct_sources_are_attached_and_limited_claims_are_recorded(self) -> None:
        by_id = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(len(by_id), len(NEW_RESOURCES))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in NEW_RESOURCES))
        attached_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        self.assertTrue(set(by_id).issubset(attached_ids))

        noun_video = by_id["d078-psych-noun-pad251-video-library"]
        self.assertEqual(noun_video["accessType"], "mixed")
        self.assertIn("not independently verified", noun_video["sourceProvenance"]["access_terms"])
        simulation = by_id["d078-psych-llm-social-simulation-validation-review"]
        self.assertIn("not a settled universal standard", simulation["sourceProvenance"]["access_terms"])
        conflict_data = by_id["d078-psych-nigeriawatch-database"]
        self.assertIn("not a complete census", conflict_data["sourceProvenance"]["access_terms"])
        sbcc = by_id["d078-psych-nigeria-health-swap-sbcc-manual"]
        self.assertIn("not a universal behaviour-change standard", sbcc["sourceProvenance"]["access_terms"])

    def test_hidden_core_task_stays_hidden_and_nonclinical_boundary_is_preserved(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        core_id = "area-task:d078-psychology-social-behaviour-core-task-family"
        source = next(target for target in self.area_inventory["targets"] if target["target_id"] == core_id)
        self.assertFalse(source["student_visible"])
        self.assertFalse(source["student_selectable"])
        self.assertFalse(nodes[core_id]["student_visible"])
        self.assertFalse(nodes[core_id]["student_selectable"])
        self.assertGreaterEqual(len(nodes[core_id]["resources"]), 3)
        self.assertIn("does not include clinical assessment", source["target_name"])
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")


if __name__ == "__main__":
    unittest.main()
