from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_introduction_resource_enrichment import load_latest_d078_route_graph
from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch43.json"
RESOURCE_ID = "d078-b43-sas-npar1way-guide"


class D078SasRankTestResourceBatchTests(unittest.TestCase):
    def test_public_guide_has_method_specific_locators_and_license_caveat(self) -> None:
        graph, _ = load_latest_d078_route_graph()

        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)

        nodes = {node["id"]: node for node in graph["nodes"]}
        wilcoxon = next(row for row in nodes["domain-item:d078-wilcoxon-rank-tests"]["resources"] if row.get("id") == RESOURCE_ID)
        kruskal = next(row for row in nodes["domain-item:d078-kruskal-wallis-test"]["resources"] if row.get("id") == RESOURCE_ID)
        self.assertEqual(wilcoxon["mediaType"], "document")
        self.assertEqual(wilcoxon["learningLevel"], "advanced")
        self.assertEqual(wilcoxon["accessType"], "mixed")
        self.assertIn("does not document the paired signed-rank", wilcoxon["sourceProvenance"]["locator"])
        self.assertIn("Kruskal–Wallis test for more than two independent groups", kruskal["sourceProvenance"]["locator"])
        self.assertIn("software is separately licensed", wilcoxon["sourceProvenance"]["access_terms"])


if __name__ == "__main__":
    unittest.main()
