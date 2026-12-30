from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch47.json"


class D078RMethodReferenceBatchTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_six_targets_get_method_specific_current_manuals(self) -> None:
        expected = {
            "domain-item:d078-anova-and-repeated-measures": "d078-b47-r-aov-reference",
            "domain-item:d078-count-regression": "d078-b47-r-negative-binomial-reference",
            "domain-item:d078-friedman-test": "d078-b47-r-friedman-reference",
            "domain-item:d078-kruskal-wallis-test": "d078-b47-r-kruskal-reference",
            "domain-item:d078-multinomial-logistic-regression": "d078-b47-r-multinomial-reference",
            "domain-item:d078-ordinal-regression": "d078-b47-r-ordinal-reference",
        }
        self.assertEqual(self.ledger["target_count"], 6)
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        for target in self.ledger["targets"]:
            with self.subTest(node_id=target["node_id"]):
                resource_id = expected[target["node_id"]]
                resource = resources[resource_id]
                self.assertEqual(target["resource_ids"], [resource_id])
                self.assertEqual(resource["mediaType"], "document")
                self.assertEqual(resource["accessType"], "free")
                self.assertEqual(resource["ownershipScope"], "domain")
                self.assertTrue(resource["url"].startswith("https://stat.ethz.ch/R-manual/R-patched/"))
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-24")

    def test_model_and_test_design_boundaries_are_explicit(self) -> None:
        locators = {row["node_id"]: row["resources"][0]["locator"] for row in self.ledger["item_resource_mappings"]}
        self.assertIn("not independent groups", locators["domain-item:d078-friedman-test"])
        self.assertIn("independent groups", locators["domain-item:d078-kruskal-wallis-test"])
        self.assertIn("proportional-odds", locators["domain-item:d078-ordinal-regression"])
        self.assertIn("predictors should be scaled", locators["domain-item:d078-multinomial-logistic-regression"])

    def test_domain_projection_merge_keeps_existing_resources(self) -> None:
        nodes = [
            {
                "id": target["node_id"],
                "item_key": target["item_key"],
                "label": target["item_name"],
                "resources": [{"id": "existing-learning-material"}],
                "learning_resource_ids": [],
            }
            for target in self.ledger["targets"]
        ]
        graph = {"nodes": nodes}
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        for node in graph["nodes"]:
            with self.subTest(node_id=node["id"]):
                self.assertIn("existing-learning-material", {row["id"] for row in node["resources"]})
                self.assertEqual(len(node["resources"]), 2)


if __name__ == "__main__":
    unittest.main()
