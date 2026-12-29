from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch50.json"


class D078DirectMethodAndNigerianDataBatch50Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_six_targets_receive_seven_direct_verified_resources(self) -> None:
        self.assertEqual(self.ledger["target_count"], 6)
        self.assertEqual(len(self.ledger["resources"]), 7)
        for resource in self.ledger["resources"]:
            with self.subTest(resource_id=resource["id"]):
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertEqual(resource["url"], resource["sourceUrl"])
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-25")
                self.assertTrue(resource["sourceProvenance"]["locator"])

    def test_atlasti_and_huggingface_access_boundaries_are_visible(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        self.assertEqual(resources["d078-b50-atlasti-query-manual"]["accessType"], "mixed")
        self.assertIn("paid/institutional license", resources["d078-b50-atlasti-query-manual"]["sourceProvenance"]["access_terms"])
        self.assertEqual(resources["d078-b50-hf-pipelines-reference"]["accessType"], "mixed")
        self.assertIn("model", resources["d078-b50-hf-pipelines-reference"]["sourceProvenance"]["access_terms"])

    def test_regression_docs_keep_method_assumption_boundaries(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        ols = resources["d078-b50-statsmodels-linear-regression"]
        diagnostics = resources["d078-b50-statsmodels-regression-diagnostics"]
        self.assertEqual(ols["learningLevel"], "intermediate")
        self.assertEqual(diagnostics["learningLevel"], "advanced")
        self.assertIn("Time-order", diagnostics["sourceProvenance"]["access_terms"])
        self.assertIn("not automatically repair", self.ledger["item_resource_mappings"][3]["resources"][1]["locator"])

    def test_nbs_nlss_is_nigerian_and_keeps_its_2018_19_vintage_and_gate(self) -> None:
        resource = next(row for row in self.ledger["resources"] if row["id"] == "d078-b50-nbs-nlss-2018-19")
        self.assertEqual(resource["region"], "nigeria")
        self.assertEqual(resource["mediaType"], "dataset")
        self.assertEqual(resource["accessType"], "mixed")
        self.assertIn("2018-2019", resource["sourceProvenance"]["access_terms"])
        self.assertIn("Register/Login", resource["sourceProvenance"]["access_terms"])
        locator = next(row for row in self.ledger["item_resource_mappings"] if row["node_id"] == "area_enrichment_item:d078-econ-nigeria-microdata")["resources"][0]["locator"]
        self.assertIn("not current 2026 indicators", locator)

    def test_graph_merge_preserves_existing_records_and_adds_target_locators(self) -> None:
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
                self.assertTrue(any(resource.get("sourceProvenance", {}).get("locator") for resource in node["resources"] if resource["id"] != "existing-resource"))


if __name__ == "__main__":
    unittest.main()
