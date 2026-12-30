from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch48.json"


class D078CurrentSPSSAndFisherReferenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_four_direct_document_records_have_access_and_version_metadata(self) -> None:
        self.assertEqual(self.ledger["target_count"], 4)
        for resource in self.ledger["resources"]:
            with self.subTest(resource_id=resource["id"]):
                self.assertEqual(resource["mediaType"], "document")
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertEqual(resource["url"], resource["sourceUrl"])
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-24")
                self.assertTrue(resource["sourceProvenance"]["access_terms"])

    def test_spss_pairing_and_licensing_boundaries_are_retained(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        friedman = resources["d078-b48-spss-friedman-reference"]
        probit = resources["d078-b48-spss-probit-manual"]
        wilcoxon = resources["d078-b48-spss-wilcoxon-reference"]
        self.assertEqual(friedman["accessType"], "mixed")
        self.assertEqual(probit["accessType"], "mixed")
        self.assertEqual(wilcoxon["accessType"], "mixed")
        locators = {row["node_id"]: row["resources"][0]["locator"] for row in self.ledger["item_resource_mappings"]}
        self.assertIn("matched/related-samples", locators["domain-item:d078-friedman-test"])
        self.assertIn("paired signed-rank branch only", locators["domain-item:d078-wilcoxon-rank-tests"])
        self.assertIn("Regression or Standard Edition licensing", locators["domain-item:d078-probit-regression"])

    def test_fisher_reference_is_direct_current_r_documentation(self) -> None:
        resource = next(resource for resource in self.ledger["resources"] if resource["id"] == "d078-b48-r-fisher-exact-reference")
        self.assertEqual(resource["url"], "https://stat.ethz.ch/R-manual/R-patched/library/stats/html/fisher.test.html")
        self.assertIn("fixed-margin", resource["sourceProvenance"]["locator"])
        self.assertIn("computationally intensive", self.ledger["item_resource_mappings"][0]["resources"][0]["locator"])

    def test_domain_projection_merge_keeps_existing_learning_materials(self) -> None:
        nodes = [
            {"id": target["node_id"], "item_key": target["item_key"], "label": target["item_name"], "resources": [{"id": "existing-resource"}], "learning_resource_ids": []}
            for target in self.ledger["targets"]
        ]
        graph = {"nodes": nodes}
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        for node in graph["nodes"]:
            with self.subTest(node_id=node["id"]):
                self.assertEqual(len(node["resources"]), 2)
                self.assertIn("existing-resource", {resource["id"] for resource in node["resources"]})


if __name__ == "__main__":
    unittest.main()
