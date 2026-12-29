from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch49.json"


class D078SpatialResourceBatch49Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_batch_adds_nine_directly_linked_resources_to_seven_reviewed_targets(self) -> None:
        self.assertEqual(self.ledger["target_count"], 7)
        self.assertEqual(len(self.ledger["resources"]), 9)
        self.assertEqual(len(self.ledger["item_resource_mappings"]), 7)
        for resource in self.ledger["resources"]:
            with self.subTest(resource_id=resource["id"]):
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertTrue(resource["sourceUrl"].startswith("https://"))
                self.assertTrue(resource["sourceProvenance"]["access_terms"])
                self.assertIn(resource["sourceProvenance"]["accessed_on"], {"2026-12-25", "2026-12-26"})

    def test_gis_tool_items_have_free_nigerian_practice_data_with_layer_licence_caveat(self) -> None:
        resource = next(row for row in self.ledger["resources"] if row["id"] == "d078-b49-rea-electrification-atlas-dataset")
        target_nodes = {
            "area_tool_option:d078-hg-tool-geoda",
            "area_tool_option:d078-hg-tool-pysal-esda",
            "area_tool_option:d078-hg-tool-arcgis-spatial-analyst",
            "area_tool_option:d078-hg-tool-geopandas",
        }
        targets = {row["node_id"]: row for row in self.ledger["targets"]}
        self.assertEqual(resource["region"], "nigeria")
        self.assertEqual(resource["mediaType"], "dataset")
        self.assertEqual(resource["accessType"], "free")
        for target_node in target_nodes:
            self.assertIn(resource["id"], targets[target_node]["resource_ids"])
        self.assertIn("no sign-up", resource["sourceProvenance"]["access_terms"])
        self.assertIn("own licence", resource["sourceProvenance"]["access_terms"])

    def test_geographical_random_forest_keeps_its_nigeria_context_requirement(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["node_id"] == "area_enrichment_item:d078-human-geography-geographical-random-forest")
        self.assertTrue(target["nigeria_context_required"])
        self.assertNotIn("d078-b49-grid3-population-v3", {resource["id"] for resource in self.ledger["resources"]})

    def test_stata_and_arcgis_software_license_boundaries_are_explicit(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        for resource_id in (
            "d078-b49-stata-moran",
            "d078-b49-stata-spatial-regression",
            "d078-b49-arcgis-spatial-analyst-overview",
        ):
            self.assertEqual(resources[resource_id]["accessType"], "mixed")
            self.assertIn("licens", resources[resource_id]["sourceProvenance"]["access_terms"])

    def test_global_moran_and_lisa_materials_preserve_scope_and_context(self) -> None:
        mappings = {row["node_id"]: row["resources"] for row in self.ledger["item_resource_mappings"]}
        moran_links = mappings["domain-item:d078-spatial-autocorrelation-moran-lisa"]
        moran_locators = " ".join(row["locator"] for row in moran_links)
        self.assertIn("permutation inference", moran_locators)
        self.assertIn("Nigerian", moran_locators)
        self.assertIn("LISA", moran_locators)
        regression = mappings["domain-item:d078-spatial-regression-models"][0]["locator"]
        self.assertIn("spatial-lag and spatial-error", regression)
        self.assertIn("PySAL notebooks", regression)

    def test_grf_paper_is_open_access_and_not_misrepresented_as_nigerian_evidence(self) -> None:
        resource = next(row for row in self.ledger["resources"] if row["id"] == "d078-b49-grf-open-access-paper")
        self.assertEqual(resource["accessType"], "free")
        self.assertIn("Dakar, Senegal", resource["targetName"])
        self.assertIn("not Nigeria-specific evidence", resource["sourceProvenance"]["access_terms"])
        self.assertIn("NonCommercial-NoDerivatives", resource["sourceProvenance"]["access_terms"])

    def test_graph_merge_preserves_existing_resources_and_adds_item_locators(self) -> None:
        nodes = [
            {
                "id": target["node_id"],
                "item_key": target["item_key"],
                "label": target["item_name"],
                "resources": [{"id": "existing-resource", "region": "nigeria"}],
                "learning_resource_ids": [],
            }
            for target in self.ledger["targets"]
        ]
        graph = {"nodes": nodes}
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        for node in graph["nodes"]:
            with self.subTest(node_id=node["id"]):
                self.assertIn("existing-resource", {resource["id"] for resource in node["resources"]})
                self.assertGreater(len(node["resources"]), 1)
                self.assertTrue(all(resource.get("sourceProvenance", {}).get("locator") for resource in node["resources"] if resource["id"] != "existing-resource"))


if __name__ == "__main__":
    unittest.main()
