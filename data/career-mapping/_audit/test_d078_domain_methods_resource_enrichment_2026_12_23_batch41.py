from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_introduction_resource_enrichment import load_latest_d078_route_graph
from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch41.json"
NODE_ID = "domain-item:d078-exploratory-factor-analysis"
RESOURCE_ID = "d078-b41-r-factanal-api"


class D078FactorAnalysisResourceBatchTests(unittest.TestCase):
    def test_factanal_is_attached_as_advanced_efa_document(self) -> None:
        graph, _ = load_latest_d078_route_graph()

        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)

        node = next(row for row in graph["nodes"] if row.get("id") == NODE_ID)
        resource = next(row for row in node.get("resources", []) if row.get("id") == RESOURCE_ID)
        self.assertEqual(resource["url"], "https://stat.ethz.ch/R-manual/R-devel/library/stats/html/factanal.html")
        self.assertEqual(resource["mediaType"], "document")
        self.assertEqual(resource["learningLevel"], "advanced")
        self.assertEqual(resource["sequenceOrder"], 40)
        self.assertIn("not confirmatory factor analysis", resource["sourceProvenance"]["access_terms"])


if __name__ == "__main__":
    unittest.main()
