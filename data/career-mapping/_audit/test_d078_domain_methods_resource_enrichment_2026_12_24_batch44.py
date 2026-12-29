from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_area_resource_enrichment import apply_area_resource_enrichment
from d078_domain_introduction_resource_enrichment import load_latest_d078_route_graph
from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment


NLTK_BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_03_batch19.json"
DOMAIN_BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch44.json"
AREA_BATCH_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_07_sociology.json"
RESOURCE_ID = "d078-b44-spacy-linguistic-features"


class D078SpacyLinguisticFeaturesResourceBatchTests(unittest.TestCase):
    def test_official_document_is_ordered_and_reused_with_owner_specific_locators(self) -> None:
        graph, _ = load_latest_d078_route_graph()

        apply_domain_methods_resource_enrichment(graph, NLTK_BATCH_PATH)
        apply_domain_methods_resource_enrichment(graph, DOMAIN_BATCH_PATH)
        apply_area_resource_enrichment(graph, AREA_BATCH_PATH)

        nodes = {node["id"]: node for node in graph["nodes"]}
        domain_resource = next(
            row for row in nodes["domain-item:d078-spacy-tool"]["resources"]
            if row.get("id") == RESOURCE_ID
        )
        area_resource = next(
            row for row in nodes["area_enrichment_item:d078-soc-quant-text-r"]["resources"]
            if row.get("id") == RESOURCE_ID
        )
        nltk_area_resource = next(
            row for row in nodes["area_enrichment_item:d078-soc-quant-text-r"]["resources"]
            if row.get("id") == "d078-b19-nltk-intro-book"
        )
        nltk_domain_resource = next(
            row for row in nodes["domain-item:d078-nltk-tool"]["resources"]
            if row.get("id") == "d078-b19-nltk-intro-book"
        )

        self.assertEqual(domain_resource["url"], "https://spacy.io/usage/linguistic-features")
        self.assertEqual(domain_resource["mediaType"], "document")
        self.assertEqual(domain_resource["learningLevel"], "intermediate")
        self.assertEqual(domain_resource["sequenceOrder"], 35)
        self.assertEqual(area_resource["ownershipScope"], "subgroup")
        self.assertIn("part-of-speech tagging", domain_resource["sourceProvenance"]["locator"])
        self.assertIn("Quantitative text analysis", area_resource["targetName"])
        self.assertIn("Target: Quantitative text analysis", area_resource["sourceProvenance"]["locator"])
        self.assertEqual(nltk_area_resource["mediaType"], "book")
        self.assertEqual(nltk_area_resource["learningLevel"], "beginner")
        self.assertIn("historical NLTK 3.0/Python 3.4", nltk_area_resource["sourceProvenance"]["locator"])
        self.assertIn("current API documentation", nltk_domain_resource["sourceProvenance"]["locator"])


if __name__ == "__main__":
    unittest.main()
