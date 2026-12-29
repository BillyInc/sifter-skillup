from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch46.json"
TARGET_ID = "domain-item:d078-eviews-tool"


class D078EViewsTimeSeriesResourceBatchTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_resources_are_direct_and_progress_from_core_tutorial_to_advanced_help(self) -> None:
        target = self.ledger["targets"][0]
        node = {
            "id": TARGET_ID,
            "item_key": target["item_key"],
            "label": target["item_name"],
            "item_type": "tool",
            "resources": [],
            "learning_resource_ids": [],
        }
        graph = {"nodes": [node]}
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        attached = {resource["id"]: resource for resource in node["resources"]}
        expected = {
            "d078-b46-eviews-time-series-tutorial": ("tutorial", "intermediate", 25),
            "d078-b46-eviews-auto-arima-guide": ("document", "advanced", 55),
        }
        self.assertEqual(set(expected), set(attached))
        for resource_id, metadata in expected.items():
            with self.subTest(resource_id=resource_id):
                resource = attached[resource_id]
                self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), metadata)
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertEqual(resource["url"], resource["sourceUrl"])
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-24")
                self.assertTrue(resource["sourceProvenance"]["locator"])
                self.assertIn("licensed EViews", resource["sourceProvenance"]["access_terms"])

    def test_tutorial_and_advanced_guide_have_distinct_method_scope(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        tutorial = resources["d078-b46-eviews-time-series-tutorial"]
        guide = resources["d078-b46-eviews-auto-arima-guide"]
        self.assertEqual(tutorial["url"], "https://www.eviews.com/Learning/timeseries.html")
        self.assertEqual(guide["url"], "https://help.eviews.com/content/series-Automatic_ARIMA_Forecasting.html")
        self.assertEqual(tutorial["sourceConfidence"], "high")
        self.assertEqual(guide["sourceConfidence"], "high")
        self.assertIn("Parts A-D", tutorial["sourceProvenance"]["locator"])
        self.assertIn("England and Wales", guide["sourceProvenance"]["locator"])


if __name__ == "__main__":
    unittest.main()
