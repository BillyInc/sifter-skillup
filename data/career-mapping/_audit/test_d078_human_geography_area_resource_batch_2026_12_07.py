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

    def test_arcgis_learning_bundle_includes_free_qgis_alternatives(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        geopandas = resources["d078-area-human-geography-geopandas-install"]
        self.assertEqual(geopandas["mediaType"], "software")
        pysal = resources["d078-area-human-geography-pysal-esda-local-moran"]
        self.assertEqual(pysal["mediaType"], "tutorial")
        target = next(
            row for row in self.ledger["targets"]
            if row["target_id"] == "area_tool_option:d078-hg-tool-arcgis-spatial-analyst"
        )
        resource_ids = {link["resource_id"] for link in target["resource_links"]}
        self.assertNotIn("d078-area-human-geography-arcgis-spatial-analyst", resource_ids)
        self.assertTrue({
            "d078-b52-human-geography-qgis-download",
            "d078-b52-human-geography-qgis-training-manual-44",
            "d078-b52-human-geography-qgis-user-guide-44",
        }.issubset(resource_ids))
        self.assertTrue(all(resources[resource_id]["accessType"] == "free" for resource_id in {
            "d078-b52-human-geography-qgis-download",
            "d078-b52-human-geography-qgis-training-manual-44",
            "d078-b52-human-geography-qgis-user-guide-44",
        }))
        self.assertTrue(all("Free/open-source QGIS alternative" in link["locator"] for link in target["resource_links"] if link["resource_id"].startswith("d078-b52-human-geography-qgis-")))

    def test_qgis_bundle_adds_advanced_accessibility_workflow_without_new_targets(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        target_id = "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool"
        target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
        resources = nodes[target_id]["resources"]
        advanced = next(
            resource for resource in resources
            if resource["id"] == "d078-b52-human-geography-qgis-network-analysis-44"
        )

        self.assertEqual(self.ledger["target_count"], 18)
        self.assertEqual(target["quality_reviewed_on"], "2026-12-26")
        self.assertEqual((advanced["mediaType"], advanced["learningLevel"], advanced["sequenceOrder"]), ("document", "advanced", 60))
        self.assertIn("Sections 6.3.2–6.3.6", advanced["sourceProvenance"]["locator"])
        self.assertIn("generic, not Nigerian", advanced["sourceProvenance"]["locator"])
        self.assertTrue(any(resource.get("region") == "nigeria" for resource in resources))

    def test_qgis_target_has_current_download_and_version_matched_manuals(self) -> None:
        graph = self._apply_batch()
        target_id = "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool"
        target_node = next(node for node in graph["nodes"] if node.get("id") == target_id)
        resources = {resource["id"]: resource for resource in target_node.get("resources", [])}
        download = resources["d078-b52-human-geography-qgis-download"]
        training = resources["d078-b52-human-geography-qgis-training-manual-44"]
        guide = resources["d078-b52-human-geography-qgis-user-guide-44"]
        network = resources["d078-b52-human-geography-qgis-network-analysis-44"]

        self.assertEqual((download["mediaType"], download["accessType"], download["sequenceOrder"]), ("software", "free", 5))
        self.assertIn("3.44.16", download["sourceProvenance"]["locator"])
        self.assertEqual((training["mediaType"], training["learningLevel"], training["sequenceOrder"]), ("document", "intermediate", 30))
        self.assertEqual((guide["mediaType"], guide["learningLevel"], guide["sequenceOrder"]), ("document", "intermediate", 35))
        self.assertIn("4.4", training["url"])
        self.assertIn("4.4", guide["url"])
        self.assertIn("4.4", network["url"])

    def test_open_depth_gaps_receive_direct_sources_at_the_missing_levels(self) -> None:
        targets = {row["target_id"]: row for row in self.ledger["targets"]}
        resources = {row["id"]: row for row in self.ledger["resources"]}
        expected = {
            "area_enrichment_item:d078-human-geography-geographical-random-forest": {
                "d078-area-human-geography-random-forest-statquest-video": ("video", "beginner"),
            },
            "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection": {
                "d078-area-human-geography-wpp2024-methodology": ("document", "advanced"),
            },
            "area_enrichment_item:d078-human-geography-population-migration-urbanisation-interpretation": {
                "d078-area-human-geography-iom-nigeria-dtm-methodology": ("webpage", "advanced"),
                "d078-area-human-geography-unhabitat-urbanization-method": ("document", "advanced"),
            },
            "area_enrichment_item:d078-human-geography-population-spatial-data-provenance-scale": {
                "d078-area-human-geography-gsgf-second-edition": ("document", "advanced"),
            },
            "area_tool_option:d078-hg-tool-geoda": {
                "d078-area-human-geography-geoda-advanced-spatial-error-model": ("document", "advanced"),
            },
            "area_tool_option:d078-hg-tool-geopandas": {
                "d078-area-human-geography-geopandas-spatial-indexing": ("tutorial", "advanced"),
            },
            "area_tool_option:d078-hg-tool-pysal-esda": {
                "d078-area-human-geography-pysal-intro-workshop-video": ("video", "beginner"),
            },
        }
        for target_id, expected_resources in expected.items():
            target_resource_ids = {link["resource_id"] for link in targets[target_id]["resource_links"]}
            with self.subTest(target_id=target_id):
                for resource_id, expected_metadata in expected_resources.items():
                    resource = resources[resource_id]
                    self.assertIn(resource_id, target_resource_ids)
                    self.assertEqual((resource["mediaType"], resource["learningLevel"]), expected_metadata)
                    self.assertEqual(resource["accessType"], "free")
                    self.assertTrue(resource["url"].startswith("https://"))

    def test_nigerian_migration_scope_and_statistical_geospatial_caveats_are_explicit(self) -> None:
        resources = {row["id"]: row for row in self.ledger["resources"]}
        iom = resources["d078-area-human-geography-iom-nigeria-dtm-methodology"]
        framework = resources["d078-area-human-geography-gsgf-second-edition"]
        with self.subTest(resource="IOM Nigeria DTM"):
            self.assertEqual(iom["region"], "nigeria")
            self.assertIn("not a census of all Nigerian migration", iom["sourceProvenance"]["locator"])
        with self.subTest(resource="UN GSGF"):
            self.assertIn("or a Nigerian boundary authority", framework["sourceProvenance"]["locator"])
            self.assertIn("national statistical and geospatial authority", framework["sourceProvenance"]["access_terms"])

    def test_hidden_core_task_family_stays_hidden(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        hidden_target = "area-task:d078-human-geography-population-core-task-family"
        self.assertFalse(nodes[hidden_target]["student_visible"])
        self.assertFalse(nodes[hidden_target]["student_selectable"])
        self.assertGreaterEqual(len(nodes[hidden_target]["resources"]), 3)


if __name__ == "__main__":
    unittest.main()
