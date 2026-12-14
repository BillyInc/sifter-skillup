from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from d078_domain_introduction_resource_enrichment import (
    apply_domain_introduction_resource_enrichment,
    load_latest_d078_route_graph,
)
from d078_domain_item_resource_enrichment import (
    apply_domain_item_resource_enrichment,
    domain_item_resource_closure_summary,
    load_domain_item_resource_ledger,
)


class D078DomainItemResourceEnrichmentTests(unittest.TestCase):
    def test_spatial_analysis_bundle_closes_one_canonical_item(self):
        graph, _ = load_latest_d078_route_graph()
        apply_domain_introduction_resource_enrichment(graph)
        spatial = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-spatial-social-analysis")
        original_copy = {
            field: spatial.get(field)
            for field in ("why_it_matters", "contextual_use", "programme_learning_context")
        }
        apply_domain_item_resource_enrichment(graph)

        spatial = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-spatial-social-analysis")
        self.assertEqual(len(spatial["resources"]), 10)
        self.assertEqual({field: spatial.get(field) for field in original_copy}, original_copy)
        self.assertTrue(all(resource["mediaType"] and resource["learningLevel"] for resource in spatial["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in spatial["resources"]))
        self.assertTrue(all("description" not in resource for resource in spatial["resources"]))

        summary = domain_item_resource_closure_summary()
        self.assertEqual(summary["target_count"], 1)
        self.assertEqual(summary["closure_target_count"], 1)
        self.assertEqual(summary["resource_count"], 10)
        self.assertNotIn("explanation_target_count", summary)
        self.assertNotIn("unmapped_explanation_target_count", summary)

        domain = next(node for node in graph["nodes"] if node["id"] == "domain:D078")
        self.assertEqual(
            {bundle["targetId"] for bundle in domain["learningResourceBundles"]},
            {"D078:domain-definition:001", "D078:domain-overview:001"},
        )
        self.assertNotIn("explanationResourceMappings", domain)

    def test_item_bundle_uses_target_resource_mappings_without_copy_changes(self):
        ledger = load_domain_item_resource_ledger()
        graph = {"nodes": [{
            "id": "domain-item:d078-spatial-social-analysis",
            "limitations": ["One", "Two"],
            "why_it_matters": "Keep existing copy unchanged.",
        }]}

        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "item-ledger.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            apply_domain_item_resource_enrichment(graph, ledger_path)

        self.assertEqual(len(graph["nodes"][0]["resources"]), 10)
        self.assertEqual(graph["nodes"][0]["why_it_matters"], "Keep existing copy unchanged.")


if __name__ == "__main__":
    unittest.main()
