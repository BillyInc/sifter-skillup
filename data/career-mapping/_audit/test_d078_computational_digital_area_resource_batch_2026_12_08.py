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
                target["target_name"] in link["locator"]
                for link in target["resource_links"]
            ), target["target_id"])
            self.assertTrue(all(
                item["sourceProvenance"]["locator"]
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

    def test_reproducible_social_data_starts_with_beginner_course(self) -> None:
        target_id = "area-task:d078-computational-digital-social-science-reproducible-social-data"
        target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
        resource_ids = [row["resource_id"] for row in target["resource_links"]]
        self.assertEqual(target["quality_reviewed_on"], "2026-12-29")
        self.assertEqual(resource_ids[0], "d078-area-css-datacarpentry-r-socialsci-course")
        self.assertGreaterEqual(len(resource_ids), 5)
        locator = target["resource_links"][0]["locator"]
        self.assertIn("no-prior-programming", locator)
        self.assertIn("rerunnable analysis reports", locator)
        course = next(resource for resource in self.ledger["resources"] if resource["id"] == resource_ids[0])
        self.assertEqual(course["learningLevel"], "beginner")
        self.assertEqual(course["sequenceOrder"], 5)

    def test_network_analysis_has_intermediate_hands_on_tutorial(self) -> None:
        target_id = "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method"
        target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
        link = next(row for row in target["resource_links"] if row["resource_id"] == "d078-area-sna-glasgow-intermediate-r-tutorial")
        resource = next(row for row in NEW_RESOURCES if row["id"] == link["resource_id"])

        self.assertEqual(resource["mediaType"], "tutorial")
        self.assertEqual(resource["learningLevel"], "intermediate")
        self.assertEqual(resource["accessType"], "free")
        self.assertIn("Moodle access", link["locator"])
        self.assertIn(target["target_name"], link["locator"])
        self.assertIn("No reuse licence", resource["sourceProvenance"]["access_terms"])

    def test_eight_open_depth_rungs_have_direct_free_target_specific_resources(self) -> None:
        expected = {
            "area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation": (
                "d078-area-abm-tudelft-experimental-design", "advanced", "document",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics": (
                "d078-area-css-ukds-rdm-foundations", "beginner", "webpage",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling": (
                "d078-area-css-sicss-digital-trace-intro-video", "beginner", "video",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment": (
                "d078-area-css-jupyterbook-execution-guide", "advanced", "document",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data": (
                "d078-area-css-pandas-large-data-guide", "advanced", "document",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling": (
                "d078-area-css-ibm-text-classification-video", "beginner", "video",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow": (
                "d078-area-css-python-data-analysis-book", "advanced", "book",
            ),
            "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": (
                "d078-area-css-advanced-r-book", "advanced", "book",
            ),
        }
        resource_by_id = {resource["id"]: resource for resource in self.ledger["resources"]}
        target_by_id = {target["target_id"]: target for target in self.ledger["targets"]}
        self.assertEqual(len(expected), 8)
        for target_id, (resource_id, level, media_type) in expected.items():
            resource = resource_by_id[resource_id]
            target = target_by_id[target_id]
            link = next(row for row in target["resource_links"] if row["resource_id"] == resource_id)
            self.assertEqual(resource["learningLevel"], level, target_id)
            self.assertEqual(resource["mediaType"], media_type, target_id)
            self.assertEqual(resource["accessType"], "free", target_id)
            self.assertTrue(resource["url"].startswith("https://"), target_id)
            self.assertTrue(resource["sourceUrl"].startswith("https://"), target_id)
            self.assertIn(target["target_name"], link["locator"], target_id)
            self.assertIn("2026-12-29", resource["sourceProvenance"]["accessed_on"], target_id)
            self.assertTrue(resource["sourceProvenance"]["verification_status"], target_id)

    def test_new_resource_levels_are_ordered_as_explicit_rungs(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        for resource_id in (
            "d078-area-css-ukds-rdm-foundations",
            "d078-area-css-sicss-digital-trace-intro-video",
            "d078-area-css-ibm-text-classification-video",
        ):
            self.assertEqual(resources[resource_id]["learningLevel"], "beginner")
            self.assertEqual(resources[resource_id]["sequenceOrder"], 5)
        for resource_id in (
            "d078-area-abm-tudelft-experimental-design",
            "d078-area-css-jupyterbook-execution-guide",
            "d078-area-css-pandas-large-data-guide",
            "d078-area-css-python-data-analysis-book",
            "d078-area-css-advanced-r-book",
        ):
            self.assertEqual(resources[resource_id]["learningLevel"], "advanced")
            self.assertEqual(resources[resource_id]["sequenceOrder"], 80)

    def test_r_workflow_reuses_manual_in_learning_order_with_specific_locator(self) -> None:
        target_id = "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow"
        target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
        resource_ids = [row["resource_id"] for row in target["resource_links"]]
        self.assertEqual(target["quality_reviewed_on"], "2026-12-19")
        self.assertIn("d078-b35-r-introduction-manual", resource_ids)
        self.assertLess(resource_ids.index("d078-area-css-datacarpentry-r-socialsci-course"), resource_ids.index("d078-b35-r-introduction-manual"))
        self.assertLess(resource_ids.index("d078-b35-r-introduction-manual"), resource_ids.index("d078-b26-quanteda-quickstart"))
        locator = next(row["locator"] for row in target["resource_links"] if row["resource_id"] == "d078-b35-r-introduction-manual")
        self.assertIn("section 6.3", locator)
        self.assertIn("NaijaSenti", locator)
        inventory = _read_json(DOMAIN_INVENTORY_PATH)
        domain_target = next(row for row in inventory["domain_learning_items"] if row["canonical_item_key"] == "r_statistical_computing")
        domain_resource = next(
            row for row in domain_target["existing_enrichment_ledger_bundle"]["resources"]
            if row["id"] == "d078-b35-r-introduction-manual"
        )
        self.assertEqual(domain_resource["sequenceOrder"], 10)
        projection = json.loads((ROOT / "src/data/d078MethodAwareUiData.json").read_text(encoding="utf-8"))
        projected_resources = projection["nodes_by_id"][target_id]["resources"]
        projected_order = [
            row["id"] for row in sorted(projected_resources, key=lambda row: (row.get("sequenceOrder", 999), row["id"]))
        ]
        self.assertLess(projected_order.index("d078-area-css-datacarpentry-r-socialsci-course"), projected_order.index("d078-b35-r-introduction-manual"))
        self.assertLess(projected_order.index("d078-b35-r-introduction-manual"), projected_order.index("d078-b26-quanteda-quickstart"))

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
