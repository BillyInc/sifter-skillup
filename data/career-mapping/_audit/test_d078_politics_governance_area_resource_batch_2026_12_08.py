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

from build_d078_politics_governance_area_resource_batch_2026_12_08 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078PoliticsGovernanceAreaResourceBatchTests(unittest.TestCase):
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
            ledger_path = Path(directory) / "politics-governance.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph or self._graph(),
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_38_area_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 38)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_each_target_has_located_media_variety_learning_levels_and_nigeria_context(self) -> None:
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

    def test_new_source_records_keep_local_scope_and_limited_claims(self) -> None:
        by_id = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(len(by_id), len(NEW_RESOURCES))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in NEW_RESOURCES))
        nigeria_ai = by_id["d078-area-pol-nigeria-national-ai-strategy-2024-draft"]
        self.assertIn("DRAFT", nigeria_ai["sourceProvenance"]["access_terms"])
        self.assertIn("not as proof of enacted", nigeria_ai["sourceProvenance"]["locator"])
        ria = by_id["d078-area-pol-nsib-investigation-rulemaking-ria-handbook"]
        self.assertIn("must not be generalized", ria["sourceProvenance"]["locator"])
        rayyan = by_id["d078-area-pol-rayyan-official-getting-started-help"]
        self.assertEqual(rayyan["accessType"], "mixed")
        self.assertIn("free-plan limits", rayyan["sourceProvenance"]["access_terms"])
        imonitor = by_id["d078-area-pol-budget-office-imonitor-portal"]
        self.assertEqual(imonitor["accessType"], "free")
        self.assertIn("2018 submissions", imonitor["sourceProvenance"]["locator"])
        self.assertIn("before submitting personal information", imonitor["sourceProvenance"]["access_terms"])
        youtube = by_id["d078-area-pol-lse-public-policy-definition-video"]
        self.assertEqual(youtube["mediaType"], "video")
        self.assertIn("not_independently_verified", youtube["sourceProvenance"]["verification_status"])

    def test_hidden_task_family_visibility_and_selection_gates_remain_unchanged(self) -> None:
        graph = self._apply_batch()
        inventory = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            source = inventory[target["target_id"]]
            if source["source_node_kind"] == "area_task_family":
                self.assertEqual(nodes[target["target_id"]]["student_visible"], source["student_visible"])
                self.assertEqual(nodes[target["target_id"]]["student_selectable"], source["student_selectable"])

    def test_student_safe_display_label_does_not_block_stable_target_closure(self) -> None:
        graph = self._graph()
        target_id = "area_enrichment_item:d078-a03-method-policy-evidence-review"
        node = next(item for item in graph["nodes"] if item["id"] == target_id)
        node["label"] = "Review evidence for policy choices"
        projected = self._apply_batch(graph)
        projected_node = next(item for item in projected["nodes"] if item["id"] == target_id)
        self.assertEqual(node["label"], "Review evidence for policy choices")
        self.assertGreaterEqual(len(projected_node["resources"]), 3)


if __name__ == "__main__":
    unittest.main()
