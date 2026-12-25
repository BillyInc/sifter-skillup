from __future__ import annotations

import copy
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

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    LEDGER_PATH,
    _read_json,
    apply_area_resource_enrichment,
    area_resource_closure_summary,
)
from build_d078_sociology_area_resource_batch_2026_12_07 import build_batch


class D078SociologyAreaResourceEnrichmentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _graph(self) -> dict:
        nodes = []
        for target in self.area_inventory["targets"]:
            nodes.append({
                "id": target["target_id"],
                "kind": target["source_node_kind"],
                "label": target["target_name"],
                "area_id": target["area_id"],
                "student_visible": target.get("student_visible"),
                "student_selectable": target.get("student_selectable"),
                "resources": [],
                "learning_resource_ids": [],
            })
        return {
            "schema_version": self.area_inventory["source_graph"]["schema_version"],
            "nodes": nodes,
        }

    def _apply_batch(self, ledger: dict | None = None, domain_inventory: dict | None = None) -> dict:
        with tempfile.TemporaryDirectory() as temp_dir:
            temp = Path(temp_dir)
            ledger_path = temp / "ledger.json"
            area_path = temp / "area.json"
            domain_path = temp / "domain.json"
            ledger_path.write_text(json.dumps(ledger or self.ledger), encoding="utf-8")
            area_path.write_text(json.dumps(self.area_inventory), encoding="utf-8")
            domain_path.write_text(json.dumps(domain_inventory or self.domain_inventory), encoding="utf-8")
            return apply_area_resource_enrichment(
                self._graph(), ledger_path, area_path, domain_path,
            )

    def test_closes_all_frozen_sociology_targets_with_located_varied_links(self) -> None:
        graph = self._apply_batch()
        sociology_target_ids = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == "D078:sociology-social-anthropology"
        }
        closed_ids = {target["target_id"] for target in self.ledger["targets"]}
        self.assertEqual(len(sociology_target_ids), 34)
        self.assertEqual(closed_ids, sociology_target_ids)
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            node = nodes[target["target_id"]]
            self.assertGreaterEqual(len(node["resources"]), 3)
            self.assertGreaterEqual(len({resource["mediaType"] for resource in node["resources"]}), 3)
            self.assertGreaterEqual(len({resource["learningLevel"] for resource in node["resources"]}), 2)
            self.assertTrue(any(resource["region"] == "nigeria" for resource in node["resources"]))
            self.assertTrue(all(resource["ownershipScope"] == "subgroup" for resource in node["resources"]))
            for resource in node["resources"]:
                self.assertIn(target["target_name"], resource["sourceProvenance"]["locator"])

    def test_tools_use_the_student_visible_tool_resource_type(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            if inventory_by_id[target["target_id"]].get("item_type") == "tool":
                self.assertTrue(all(
                    resource["resourceType"] == "tool_learning"
                    for resource in nodes[target["target_id"]]["resources"]
                ))

    def test_resource_enrichment_preserves_existing_visibility_and_selection_gates(self) -> None:
        graph = self._apply_batch()
        original_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        projected_by_id = {node["id"]: node for node in graph["nodes"]}
        for target_id, target in original_by_id.items():
            if target["source_node_kind"] != "area_task_family":
                continue
            self.assertEqual(projected_by_id[target_id]["student_visible"], target["student_visible"])
            self.assertEqual(projected_by_id[target_id]["student_selectable"], target["student_selectable"])

    def test_sociology_links_are_directly_usable_and_the_batch_is_local_only(self) -> None:
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")
        self.assertTrue(all(resource["url"].startswith("https://") for resource in self.ledger["resources"]))
        nou_nigeria_pdf = next(
            resource for resource in self.ledger["resources"]
            if resource["id"] == "d078-area-noun-css132-ethnography-pdf"
        )
        self.assertEqual(nou_nigeria_pdf["accessType"], "free")
        self.assertIn("do not represent it as a current required Sociology course", nou_nigeria_pdf["sourceProvenance"]["access_terms"])

    def test_area_enrichment_requires_terminal_domain_closure(self) -> None:
        domain = copy.deepcopy(self.domain_inventory)
        domain["status"] = "open_domain_resource_link_inventory"
        with self.assertRaisesRegex(ValueError, "terminal domain closure"):
            self._apply_batch(domain_inventory=domain)

    def test_area_enrichment_rejects_out_of_denominator_targets(self) -> None:
        ledger = copy.deepcopy(self.ledger)
        ledger["targets"][0]["target_id"] = "area-task:not-in-frozen-inventory"
        with self.assertRaisesRegex(ValueError, "outside the frozen denominator"):
            self._apply_batch(ledger=ledger)

    def test_ledger_summary_has_fixed_bounded_target_count(self) -> None:
        self.assertEqual(area_resource_closure_summary(LEDGER_PATH)["target_count"], 34)


if __name__ == "__main__":
    unittest.main()
