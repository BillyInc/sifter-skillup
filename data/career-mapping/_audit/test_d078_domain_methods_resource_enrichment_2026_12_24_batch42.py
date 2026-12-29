from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_introduction_resource_enrichment import load_latest_d078_route_graph
from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch42.json"
NODE_ID = "domain-item:d078-supervised-machine-learning"
RESOURCE_ID = "d078-b42-sklearn-supervised-guide"


class D078SupervisedLearningResourceBatchTests(unittest.TestCase):
    def test_official_user_guide_is_advanced_direct_and_target_specific(self) -> None:
        graph, _ = load_latest_d078_route_graph()

        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)

        node = next(row for row in graph["nodes"] if row.get("id") == NODE_ID)
        resource = next(row for row in node.get("resources", []) if row.get("id") == RESOURCE_ID)
        self.assertEqual(resource["url"], "https://scikit-learn.org/stable/user_guide.html")
        self.assertEqual(resource["mediaType"], "document")
        self.assertEqual(resource["learningLevel"], "advanced")
        self.assertEqual(resource["sequenceOrder"], 70)
        self.assertIn("Choosing the right estimator", resource["sourceProvenance"]["locator"])


if __name__ == "__main__":
    unittest.main()
