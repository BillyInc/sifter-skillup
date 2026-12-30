from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from audit_d078_resource_finite_closure_2026_12_25 import build_report


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_28_batch53.json"
DISPOSITION_PATH = AUDIT_DIR / "D078_RESOURCE_PROGRESSION_DISPOSITIONS_2026_12_26.json"


class D078DomainResourceBatch53Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ledger = json.loads(BATCH_PATH.read_text(encoding="utf-8"))
        cls.report = build_report()

    def test_batch_has_complete_typed_mappings_for_its_fixed_targets(self) -> None:
        ledger = self.ledger
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["status"], "locally_prepared_not_live")
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 27)
        self.assertEqual(len(ledger["targets"]), 27)
        self.assertEqual(len(ledger["resources"]), 30)
        resources = {resource["id"]: resource for resource in ledger["resources"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        self.assertEqual(set(mappings), {target["node_id"] for target in ledger["targets"]})
        for target in ledger["targets"]:
            with self.subTest(node_id=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                for resource_id in target["resource_ids"]:
                    resource = resources[resource_id]
                    self.assertTrue(resource["url"].startswith("https://"))
                    self.assertEqual(resource["domainId"], "D078")
                    self.assertEqual(resource["ownershipScope"], "domain")
                    self.assertEqual(resource["dataState"], "source_backed")
                    self.assertTrue(resource["sourceProvenance"].get("verification_status"))

    def test_finite_gate_closes_domain_progression_without_moving_denominator(self) -> None:
        report = self.report
        detail = report["resource_detail_summary"]
        self.assertEqual(report["counts"]["resource_target_total"], 533)
        self.assertEqual(report["counts"]["domain_targets"], 115)
        self.assertEqual(detail["progression_review_target_count"], 137)
        self.assertEqual(detail["terminal_progression_disposition_count"], 2)
        self.assertFalse(any(row["target_layer"] == "domain" for row in detail["progression_review_queue"]))
        disposition_ids = {
            row["target_id"]
            for row in json.loads(DISPOSITION_PATH.read_text(encoding="utf-8"))["dispositions"]
        }
        self.assertIn("career-context:D078:d078-statistical-tool-choice", disposition_ids)
        new_resource_ids = {resource["id"] for resource in self.ledger["resources"]}
        report_resource_ids = {
            resource_id
            for target in report["target_audit_rows"]
            for resource_id in target["resource_ids"]
        }
        self.assertTrue(new_resource_ids.issubset(report_resource_ids))


if __name__ == "__main__":
    unittest.main()
