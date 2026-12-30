from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import (
    apply_domain_methods_resource_enrichment,
    load_domain_methods_resource_ledger,
)


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch52.json"


class D078DirectToolAndStataResourcesBatch52Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_targets_and_resources_have_direct_typed_links(self) -> None:
        self.assertEqual(self.ledger["target_count"], 3)
        self.assertEqual(len(self.ledger["resources"]), 3)
        for resource in self.ledger["resources"]:
            with self.subTest(resource_id=resource["id"]):
                self.assertEqual(resource["url"], resource["sourceUrl"])
                self.assertEqual(resource["reviewStatus"], "approved_guidance_v1")
                self.assertEqual(resource["dataState"], "source_backed")
                self.assertTrue(resource["sourceProvenance"]["accessed_on"])
                self.assertTrue(resource["sourceProvenance"]["locator"])

    def test_dedoose_and_maxqda_are_explicitly_mixed_access_software(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        for resource_id in ("d078-b52-dedoose-platform-trial", "d078-b52-maxqda-platform-trial"):
            with self.subTest(resource_id=resource_id):
                resource = resources[resource_id]
                self.assertEqual((resource["mediaType"], resource["accessType"]), ("software", "mixed"))
                self.assertIn("trial", resource["sourceProvenance"]["access_terms"].lower())

    def test_stata_reference_preserves_paid_software_boundary(self) -> None:
        resource = next(
            row for row in self.ledger["resources"]
            if row["id"] == "d078-b52-stata-logistic-worked-reference"
        )
        self.assertEqual((resource["mediaType"], resource["learningLevel"]), ("document", "intermediate"))
        self.assertEqual(resource["sequenceOrder"], 80)
        self.assertIn("valid Stata license", resource["sourceProvenance"]["access_terms"])

    def test_graph_merge_attaches_each_resource_without_removing_existing_records(self) -> None:
        graph = {
            "nodes": [
                {
                    "id": target["node_id"],
                    "item_key": target["item_key"],
                    "label": target["item_name"],
                    "resources": [{"id": "existing-resource"}],
                    "learning_resource_ids": [],
                }
                for target in self.ledger["targets"]
            ]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        for target in self.ledger["targets"]:
            node = next(row for row in graph["nodes"] if row["id"] == target["node_id"])
            attached_ids = {resource["id"] for resource in node["resources"]}
            with self.subTest(node_id=target["node_id"]):
                self.assertIn("existing-resource", attached_ids)
                self.assertTrue(set(target["resource_ids"]).issubset(attached_ids))


if __name__ == "__main__":
    unittest.main()
