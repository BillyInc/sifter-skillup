from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch40.json"
BATCH_TWENTY_EIGHT_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_17_batch28.json"
NODE_ID = "domain-item:d078-barnard-exact-test"
RESOURCE_ID = "d078-b40-scipy-barnard-reference"
NODE_LABEL = "Barnard's unconditional exact test for 2×2 tables"


class D078SciPyExactTestResourceBatchTests(unittest.TestCase):
    def test_barnard_document_is_direct_advanced_and_target_owned(self) -> None:
        graph = {
            "nodes": [{
                "id": NODE_ID,
                "item_key": "d078-barnard-exact-test",
                "label": NODE_LABEL,
                "resources": [],
                "learning_resource_ids": [],
            }],
        }

        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)

        projected = next(node for node in graph["nodes"] if node["id"] == NODE_ID)
        resource = next(row for row in projected["resources"] if row.get("id") == RESOURCE_ID)
        self.assertEqual(resource["url"], "https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.barnard_exact.html")
        self.assertEqual(resource["mediaType"], "document")
        self.assertEqual(resource["learningLevel"], "advanced")
        self.assertEqual(resource["sequenceOrder"], 20)
        self.assertIn("alternative hypotheses", resource["sourceProvenance"]["locator"])

    def test_boschloo_api_reference_is_labelled_as_documentation(self) -> None:
        ledger = json.loads(BATCH_TWENTY_EIGHT_PATH.read_text(encoding="utf-8"))
        resource = next(row for row in ledger["resources"] if row.get("id") == "d078-b28-scipy-boschloo-reference")

        self.assertEqual(resource["url"], "https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.boschloo_exact.html")
        self.assertEqual(resource["mediaType"], "document")
        self.assertEqual(resource["learningLevel"], "advanced")


if __name__ == "__main__":
    unittest.main()
