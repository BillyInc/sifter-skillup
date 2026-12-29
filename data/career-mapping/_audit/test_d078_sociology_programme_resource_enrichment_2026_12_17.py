from __future__ import annotations

import json
import unittest
from pathlib import Path

from d078_domain_introduction_resource_enrichment import load_latest_d078_route_graph
from d078_sociology_programme_resource_enrichment import (
    LEDGER_PATH,
    PROGRAMME_ID,
    apply_sociology_programme_resource_enrichment,
)


class D078SociologyProgrammeResourceEnrichmentTests(unittest.TestCase):
    def test_programme_bundle_has_local_foundations_and_multiple_resource_types(self):
        ledger = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["status"], "locally_prepared_not_live")
        self.assertEqual(ledger["programme_id"], PROGRAMME_ID)
        self.assertEqual(ledger["resource_count"], 6)
        self.assertEqual(
            {resource["mediaType"] for resource in ledger["resources"]},
            {"video", "book", "document", "course"},
        )
        self.assertEqual(
            {resource["learningLevel"] for resource in ledger["resources"]},
            {"beginner", "intermediate"},
        )
        self.assertEqual(
            {resource["region"] for resource in ledger["resources"]},
            {"nigeria", "global", "global_proxy"},
        )
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))

    def test_bundle_merges_into_the_sociology_programme_context(self):
        graph, _ = load_latest_d078_route_graph()
        apply_sociology_programme_resource_enrichment(graph)
        node = next(node for node in graph["nodes"] if node["id"] == PROGRAMME_ID)
        resources = [resource for resource in node["resources"] if resource["id"].startswith("d078-soc-programme-")]
        self.assertEqual(len(resources), 6)
        self.assertTrue(all(resource["ownershipScope"] == "programme" for resource in resources))
        self.assertTrue(all(resource["reviewStatus"] == "approved_guidance_v1" for resource in resources))
        beginner = [resource for resource in resources if resource["learningLevel"] == "beginner"]
        intermediate = [resource for resource in resources if resource["learningLevel"] == "intermediate"]
        self.assertEqual([resource["sequenceOrder"] for resource in sorted(beginner, key=lambda row: row["sequenceOrder"])], [5, 10, 20, 30])
        self.assertEqual([resource["sequenceOrder"] for resource in sorted(intermediate, key=lambda row: row["sequenceOrder"])], [10, 20])


if __name__ == "__main__":
    unittest.main()
