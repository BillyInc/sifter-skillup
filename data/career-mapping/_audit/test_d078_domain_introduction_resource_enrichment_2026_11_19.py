import json
import tempfile
import unittest
from pathlib import Path

from d078_domain_introduction_resource_enrichment import (
    DOMAIN_INTRO_TARGET_IDS,
    apply_domain_introduction_resource_enrichment,
    load_domain_introduction_resource_ledger,
    load_latest_d078_route_graph,
)


class D078DomainIntroductionResourceEnrichmentTests(unittest.TestCase):
    def test_only_definition_and_single_overview_receive_resource_bundles(self):
        graph = {"nodes": [{
            "id": "domain:D078",
            "label": "Social Sciences & Behavioural Research",
            "overview": "The domain overview.",
            "student_orientation": {
                "whatItStudies": "What the field studies.",
                "questions": [f"Question {index}." for index in range(1, 6)],
                "outputs": [f"Output {index}." for index in range(1, 6)],
                "howWorkHappens": [f"Step {index}." for index in range(1, 5)],
                "whereProgrammeFits": "Where Sociology fits.",
            },
        }]}

        apply_domain_introduction_resource_enrichment(graph)

        domain = graph["nodes"][0]
        bundles = domain["learningResourceBundles"]
        ledger = load_domain_introduction_resource_ledger()
        mapped_ids = {row["targetId"] for row in bundles}

        self.assertEqual(ledger["closure_target_count"], 2)
        self.assertEqual(mapped_ids, DOMAIN_INTRO_TARGET_IDS)
        self.assertEqual(len(bundles), 2)
        self.assertEqual(sum(len(row["resources"]) for row in bundles), 18)
        self.assertEqual(domain["overview"], "The domain overview.")
        self.assertNotIn("description", domain)
        self.assertNotIn("resources", domain)
        self.assertTrue(all(row["resources"] for row in bundles))
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(ledger["quality_reviewed_on"], "2026-12-03")
        bundles_by_id = {row["targetId"]: row for row in bundles}
        definition = bundles_by_id["D078:domain-definition:001"]["resources"]
        overview = bundles_by_id["D078:domain-overview:001"]["resources"]
        self.assertEqual(len(definition), 6)
        self.assertEqual(len(overview), 12)
        self.assertTrue({"video", "course", "book", "document"}.issubset({row["mediaType"] for row in definition}))
        self.assertTrue({"video", "course", "book", "document", "practice"}.issubset({row["mediaType"] for row in overview}))
        self.assertIn("advanced", {row["learningLevel"] for row in definition})
        self.assertIn("intermediate", {row["learningLevel"] for row in overview})
        self.assertTrue(any(row["region"] == "nigeria" for row in definition))
        self.assertTrue(any(row["region"] == "nigeria" for row in overview))
        self.assertTrue(all(row["quality_review_status"] == "closed" for row in ledger["target_bundles"]))
        self.assertTrue(all(row["quality_reviewed_on"] == "2026-12-03" for row in ledger["target_bundles"]))
        self.assertNotIn("explanationResourceMappings", domain)
        self.assertTrue(all(
            resource["url"].startswith("https://")
            and resource["mediaType"]
            and resource["learningLevel"]
            and resource["sourceProvenance"]["locator"]
            for row in bundles
            for resource in row["resources"]
        ))
        self.assertTrue(all(
            "item_fit_evidence" not in resource["sourceProvenance"]
            for row in bundles
            for resource in row["resources"]
        ))
        self.assertTrue(all(
            "rationale" not in reference
            for bundle in ledger["target_bundles"]
            for reference in bundle["resources"]
        ))
        self.assertTrue(all("description" not in resource for resource in ledger["resources"]))

    def test_existing_domain_copy_is_not_changed_by_resource_attachment(self):
        graph = {"nodes": [{
            "id": "domain:D078",
            "overview": "The domain overview.",
            "student_orientation": {"newExplanation": "A newly added prose field."},
        }]}

        apply_domain_introduction_resource_enrichment(graph)

        self.assertEqual(
            {row["targetId"] for row in graph["nodes"][0]["learningResourceBundles"]},
            DOMAIN_INTRO_TARGET_IDS,
        )
        self.assertEqual(graph["nodes"][0]["overview"], "The domain overview.")
        self.assertEqual(graph["nodes"][0]["student_orientation"], {"newExplanation": "A newly added prose field."})
        self.assertNotIn("explanationResourceMappings", graph["nodes"][0])

    def test_legacy_unused_resource_rows_do_not_block_active_bundles(self):
        ledger = load_domain_introduction_resource_ledger()
        active_ids = {
            reference["resource_id"]
            for bundle in ledger["target_bundles"]
            for reference in bundle["resources"]
        }
        legacy_only = dict(ledger["resources"][0], id="d078-intro-inactive-test-resource")
        ledger["resources"].append(legacy_only)
        legacy_only["url"] = "not-a-current-resource"
        legacy_only["reviewStatus"] = "review_required"
        graph = {"nodes": [{"id": "domain:D078", "overview": "The domain overview."}]}

        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "domain-ledger.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            apply_domain_introduction_resource_enrichment(graph, ledger_path)

        domain = graph["nodes"][0]
        self.assertEqual(len(domain["learningResourceBundles"]), 2)
        self.assertEqual(sum(len(row["resources"]) for row in domain["learningResourceBundles"]), 18)
        self.assertNotIn("resources", domain)

    def test_current_route_graph_uses_the_same_two_target_contract(self):
        graph, source_path = load_latest_d078_route_graph()
        original_domain = next(node for node in graph["nodes"] if node["id"] == "domain:D078")
        original_description = original_domain.get("description")
        original_overview = original_domain.get("overview")
        apply_domain_introduction_resource_enrichment(graph)
        domain = next(node for node in graph["nodes"] if node["id"] == "domain:D078")

        self.assertTrue(source_path.exists())
        self.assertEqual(
            {bundle["targetId"] for bundle in domain["learningResourceBundles"]},
            DOMAIN_INTRO_TARGET_IDS,
        )
        self.assertEqual(domain.get("description"), original_description)
        self.assertEqual(domain.get("overview"), original_overview)
        self.assertNotIn("explanationResourceMappings", domain)


if __name__ == "__main__":
    unittest.main()
