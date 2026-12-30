from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch45.json"
TARGET_ID = "domain-item:stata-quantitative-social-science-workflow"


class D078StataResourceBatchTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_resource_bundle_is_direct_and_orders_basics_to_advanced_reference(self) -> None:
        target = self.ledger["targets"][0]
        node = {
            "id": TARGET_ID,
            "item_key": target["item_key"],
            "label": target["item_name"],
            "item_type": "tool",
            "resources": [{"id": "nbs-panel", "region": "nigeria"}],
            "learning_resource_ids": [],
        }
        graph = {"nodes": [node]}
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        attached = {resource["id"]: resource for resource in node["resources"]}
        expected = {
            "d078-b45-stata-basics-tutorial": ("tutorial", "beginner", 5),
            "d078-b45-stata-panel-webinar-video": ("video", "intermediate", 40),
            "d078-b45-stata-arima-video": ("video", "intermediate", 48),
            "d078-b45-stata-time-series-manual": ("document", "advanced", 60),
        }
        self.assertEqual(set(expected).issubset(attached), True)
        for resource_id, metadata in expected.items():
            with self.subTest(resource_id=resource_id):
                resource = attached[resource_id]
                self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), metadata)
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertTrue(resource["sourceProvenance"]["locator"])

    def test_current_manual_retains_software_access_and_copyright_limits(self) -> None:
        resource = next(row for row in self.ledger["resources"] if row["id"] == "d078-b45-stata-time-series-manual")
        self.assertEqual(resource["url"], "https://www.stata.com/manuals/ts.pdf")
        self.assertEqual(resource["accessType"], "mixed")
        self.assertIn("license terms", resource["sourceProvenance"]["access_terms"])
        self.assertIn("licensed Stata", resource["sourceProvenance"]["access_terms"])

    def test_nigeria_panel_link_is_preserved_as_local_application(self) -> None:
        mapping = self.ledger["item_resource_mappings"][0]["resources"]
        panel = next(row for row in mapping if row["resource_id"] == "d078-b45-stata-panel-webinar-video")
        self.assertIn("Nigeria General Household Survey Panel Wave 5", panel["locator"])
        self.assertTrue(self.ledger["targets"][0]["nigeria_context_required"])


if __name__ == "__main__":
    unittest.main()
