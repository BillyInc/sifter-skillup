from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from d078_domain_introduction_resource_enrichment import (
    apply_domain_introduction_resource_enrichment,
    load_latest_d078_route_graph,
)
from d078_domain_item_resource_enrichment import apply_domain_item_resource_enrichment
from d078_domain_methods_resource_enrichment import (
    apply_domain_methods_resource_enrichment,
    domain_methods_resource_closure_summary,
    load_domain_methods_resource_ledger,
)

BATCH_TWO_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23.json")
BATCH_THREE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch3.json")
BATCH_FOUR_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch4.json")
BATCH_FIVE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch5.json")
BATCH_SIX_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_25_batch6.json")
BATCH_SEVEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_25_batch7.json")
BATCH_EIGHT_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_26_batch8.json")
BATCH_NINE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_01_batch9.json")
BATCH_TEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_01_batch10.json")
BATCH_ELEVEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_01_batch11.json")
BATCH_TWELVE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_01_batch12.json")
BATCH_THIRTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_02_batch13.json")
BATCH_FOURTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_02_batch14.json")
BATCH_FIFTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_02_batch15.json")
BATCH_SIXTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_02_batch16.json")
BATCH_SEVENTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_02_batch17.json")
BATCH_EIGHTEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_03_batch18.json")
BATCH_NINETEEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_03_batch19.json")
BATCH_TWENTY_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_04_batch20.json")
BATCH_TWENTY_ONE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_04_batch21.json")
BATCH_TWENTY_TWO_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_04_batch22.json")
BATCH_TWENTY_THREE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_04_batch23.json")
BATCH_TWENTY_FOUR_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_05_batch24.json")
BATCH_TWENTY_FIVE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_05_batch25.json")
BATCH_TWENTY_SIX_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_05_batch26.json")
BATCH_TWENTY_SEVEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_06_batch27.json")
BATCH_TWENTY_EIGHT_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_17_batch28.json")
BATCH_TWENTY_NINE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_17_batch29.json")
BATCH_THIRTY_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_17_batch30.json")
BATCH_THIRTY_ONE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_17_batch31.json")
BATCH_THIRTY_TWO_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_18_batch32.json")
BATCH_THIRTY_THREE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_19_batch33.json")
BATCH_THIRTY_FOUR_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_19_batch34.json")
BATCH_THIRTY_FIVE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_19_batch35.json")
BATCH_THIRTY_SIX_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_20_batch36.json")
BATCH_THIRTY_SEVEN_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_22_batch37.json")
BATCH_THIRTY_EIGHT_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_23_batch38.json")
BATCH_THIRTY_NINE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_12_23_batch39.json")
RESOURCE_REFERENCE_DISPOSITIONS = Path(__file__).with_name("D078_RESOURCE_REFERENCE_DISPOSITIONS_2026_12_18.json")
BATCH_ONE_LEDGER = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_20.json")


def mark_as_link_only_ledger(ledger):
    allowed_root_fields = {
        "schema_version", "batch_id", "content_scope", "target_count", "status",
        "quality_review_status", "targets", "resources", "item_resource_mappings",
    }
    ledger = {key: value for key, value in ledger.items() if key in allowed_root_fields}
    ledger["content_scope"] = "resource_links_only"
    ledger["target_count"] = len(ledger.get("targets") or [])
    ledger.pop("scope_note", None)
    for resource in ledger.get("resources") or []:
        resource.pop("delivery", None)
        (resource.get("sourceProvenance") or {}).pop("scope_note", None)
    return ledger


class D078DomainMethodsResourceEnrichmentTests(unittest.TestCase):
    def test_bundle_and_closeout_stay_on_existing_learning_items(self):
        graph, _ = load_latest_d078_route_graph()
        apply_domain_introduction_resource_enrichment(graph)
        apply_domain_item_resource_enrichment(graph)
        original_nodes = {
            node["id"]: {field: node.get(field) for field in ("why_it_matters", "contextual_use")}
            for node in graph["nodes"]
        }
        apply_domain_methods_resource_enrichment(graph)

        ledger = load_domain_methods_resource_ledger()
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertTrue(node["resources"])
            self.assertEqual(
                {field: node.get(field) for field in ("why_it_matters", "contextual_use")},
                original_nodes[target["node_id"]],
            )
            self.assertNotIn("explanationResourceMappings", node)
            self.assertTrue(all(resource["mediaType"] for resource in node["resources"]))
            self.assertTrue(all(resource["learningLevel"] for resource in node["resources"]))
            self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in node["resources"]))
            self.assertTrue(all("item_fit_evidence" not in resource["sourceProvenance"] for resource in node["resources"]))

        summary = domain_methods_resource_closure_summary()
        self.assertEqual(summary["target_count"], 6)
        self.assertEqual(summary["closure_target_count"], 6)
        self.assertEqual(summary["resource_count"], 23)
        self.assertEqual(summary["resource_attachment_count"], 38)
        self.assertNotIn("explanation_target_count", summary)
        self.assertNotIn("unmapped_explanation_target_count", summary)

    def test_item_resource_mapping_applies_without_prose_fields(self):
        ledger = mark_as_link_only_ledger(load_domain_methods_resource_ledger())
        self.assertIn("item_resource_mappings", ledger)
        self.assertNotIn("explanation_resource_mappings", ledger)
        for target in ledger["targets"]:
            self.assertNotIn("why_it_matters", target)
            self.assertNotIn("contextual_use", target)

        graph, _ = load_latest_d078_route_graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "item-ledger.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            apply_domain_methods_resource_enrichment(graph, ledger_path)

        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertTrue(node["resources"])

    def test_one_valid_resource_can_close_a_target_without_type_or_level_quotas(self):
        ledger = mark_as_link_only_ledger(load_domain_methods_resource_ledger())
        target = next(row for row in ledger["targets"] if not row.get("nigeria_context_required"))
        resource_id = target["resource_ids"][0]
        target["resource_ids"] = [resource_id]
        mapping = next(row for row in ledger["item_resource_mappings"] if row["node_id"] == target["node_id"])
        mapping["resources"] = [reference for reference in mapping["resources"] if reference["resource_id"] == resource_id][:1]

        graph, _ = load_latest_d078_route_graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "single-resource-ledger.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            apply_domain_methods_resource_enrichment(graph, ledger_path)

        node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
        self.assertEqual([resource["id"] for resource in node["resources"]], [resource_id])

    def test_each_batch_uses_its_declared_closeout_denominator(self):
        for ledger_path, resource_count, target_count in (
            (BATCH_ONE_LEDGER, 23, 6),
            (BATCH_TWO_LEDGER, 23, 6),
            (BATCH_THREE_LEDGER, 24, 6),
            (BATCH_FOUR_LEDGER, 31, 6),
            (BATCH_FIVE_LEDGER, 30, 6),
            (BATCH_SIX_LEDGER, 19, 6),
            (BATCH_SEVEN_LEDGER, 30, 6),
            (BATCH_EIGHT_LEDGER, 11, 2),
            (BATCH_NINE_LEDGER, 38, 6),
            (BATCH_TEN_LEDGER, 27, 6),
            (BATCH_ELEVEN_LEDGER, 16, 6),
            (BATCH_TWELVE_LEDGER, 20, 6),
            (BATCH_THIRTEEN_LEDGER, 16, 6),
            (BATCH_FOURTEEN_LEDGER, 14, 6),
            (BATCH_FIFTEEN_LEDGER, 14, 6),
            (BATCH_SIXTEEN_LEDGER, 16, 6),
            (BATCH_SEVENTEEN_LEDGER, 24, 6),
            (BATCH_EIGHTEEN_LEDGER, 18, 6),
            (BATCH_NINETEEN_LEDGER, 34, 5),
            (BATCH_TWENTY_LEDGER, 26, 6),
            (BATCH_TWENTY_ONE_LEDGER, 16, 6),
            (BATCH_TWENTY_THREE_LEDGER, 14, 7),
            (BATCH_TWENTY_FOUR_LEDGER, 14, 4),
            (BATCH_TWENTY_FIVE_LEDGER, 10, 2),
            (BATCH_TWENTY_SIX_LEDGER, 18, 3),
            (BATCH_TWENTY_EIGHT_LEDGER, 2, 1),
            (BATCH_TWENTY_NINE_LEDGER, 1, 1),
            (BATCH_THIRTY_LEDGER, 8, 6),
            (BATCH_THIRTY_THREE_LEDGER, 1, 3),
        ):
            with self.subTest(batch=ledger_path.name):
                summary = domain_methods_resource_closure_summary(ledger_path)
                self.assertEqual(summary["target_count"], target_count)
                self.assertEqual(summary["closure_target_count"], target_count)
                self.assertEqual(summary["resource_count"], resource_count)
                self.assertEqual(sum(target["closure_target_count"] for target in summary["targets"]), target_count)
                ledger = load_domain_methods_resource_ledger(ledger_path)
                self.assertNotIn("explanation_resource_mappings", ledger)
                self.assertEqual(len(ledger["item_resource_mappings"]), target_count)
                if ledger.get("content_scope"):
                    self.assertEqual(ledger["target_count"], target_count)
                self.assertTrue(all(
                    "fit_note" not in reference
                    for mapping in ledger["item_resource_mappings"]
                    for reference in mapping["resources"]
                ))
                self.assertTrue(all("description" not in resource for resource in ledger["resources"]))
                self.assertTrue(all(
                    not {"why_it_matters", "contextual_use", "closure_rule"}.intersection(target)
                    for target in ledger["targets"]
                ))

    def test_batch_twenty_eight_adds_beginner_to_advanced_boschloo_sequence(self):
        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_TWO_LEDGER)
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_EIGHT_LEDGER)

        node = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-boschloo-exact-test")
        approved = [resource for resource in node["resources"] if resource.get("reviewStatus") == "approved_guidance_v1"]
        self.assertEqual(
            [resource["id"] for resource in approved],
            [
                "d078-b28-boschloo-video",
                "d078-b22-boschloo-infercalcr-tutorial",
                "d078-b28-scipy-boschloo-reference",
                "d078-b22-exact-r-manual",
            ],
        )
        self.assertEqual(
            [(resource["learningLevel"], resource["sequenceOrder"]) for resource in approved],
            [("beginner", 5), ("intermediate", 10), ("advanced", 20), ("advanced", 30)],
        )
        self.assertEqual(approved[2]["mediaType"], "document")

    def test_method_resource_rejects_nonpositive_sequence_order(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_EIGHT_LEDGER)
        ledger["resources"][0]["sequenceOrder"] = 0
        graph, _ = load_latest_d078_route_graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "invalid-sequence-ledger.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "positive sequence order"):
                apply_domain_methods_resource_enrichment(graph, ledger_path)

    def test_batch_twenty_nine_reclassifies_the_barnard_video_as_the_beginner_entry(self):
        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_TWO_LEDGER)
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_NINE_LEDGER)

        node = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-barnard-exact-test")
        approved = [resource for resource in node["resources"] if resource.get("reviewStatus") == "approved_guidance_v1"]
        self.assertEqual(
            [(resource["id"], resource["learningLevel"], resource["sequenceOrder"]) for resource in approved],
            [
                ("d078-b22-barnard-course-video", "beginner", 5),
                ("d078-b22-barnard-nbi-note", "intermediate", 10),
                ("d078-b22-exact-r-manual", "advanced", 30),
            ],
        )

    def test_batch_four_resource_links_match_the_closed_target_bundles(self):
        ledger = load_domain_methods_resource_ledger(BATCH_FOUR_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 31)
        ethics_video = next(
            resource for resource in ledger["resources"]
            if resource["id"] == "d078-method4-digital-webscraping-ethics"
        )
        self.assertEqual(ethics_video["url"], "https://www.youtube.com/watch?v=CnRLp-RLlas")
        self.assertEqual(
            ethics_video["sourceUrl"],
            "https://repository.ncrm.ac.uk/resources/online/all/web_scraping_covid_19",
        )
        self.assertIn("direct_fetch_unavailable", ethics_video["sourceProvenance"]["verification_status"])

        mappings = {row["node_id"]: row["resources"] for row in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        for target in ledger["targets"]:
            self.assertEqual(target["quality_review_status"], "closed")
            target_resource_ids = set(target["resource_ids"])
            references = mappings[target["node_id"]]
            self.assertEqual(
                {reference["resource_id"] for reference in references},
                target_resource_ids,
            )
            self.assertTrue(all(reference.get("locator", "").strip() for reference in references))
            self.assertTrue(all(resource_id in resources_by_id for resource_id in target_resource_ids))
            if target.get("nigeria_context_required"):
                self.assertTrue(any(
                    resources_by_id[resource_id].get("region") == "nigeria"
                    for resource_id in target_resource_ids
                ))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_FOUR_LEDGER)
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in ledger["targets"]:
            attached = nodes[target["node_id"]]["resources"]
            self.assertEqual({resource["id"] for resource in attached}, set(target["resource_ids"]))
            self.assertEqual(
                [resource["sequenceOrder"] for resource in attached],
                sorted(resource["sequenceOrder"] for resource in attached),
            )

    def test_batch_seven_is_resource_link_only_and_attaches_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_SEVEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["quality_review_status"], "not_audited")
        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_SEVEN_LEDGER)
        resource_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], original_labels[target["node_id"]])
            self.assertEqual(node["label"], target["item_name"])
            self.assertEqual(len(node["resources"]), len(target["resource_ids"]))
            self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in node["resources"]))
            self.assertTrue(all("description" not in resource for resource in node["resources"]))
        self.assertEqual(len(ledger["targets"]), 6)
        self.assertEqual(len(ledger["resources"]), 30)
        self.assertTrue(any(
            target["node_id"] == "runtime-item:domain:d078:d078-society-and-social-world-knowledge"
            for target in ledger["targets"]
        ))
        self.assertTrue(all(resource_by_id[resource_id] for target in ledger["targets"] for resource_id in target["resource_ids"]))

    def test_batch_eight_attaches_two_remaining_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_EIGHT_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["target_count"], 2)
        self.assertEqual(ledger["quality_review_status"], "not_audited")
        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_EIGHT_LEDGER)
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], original_labels[target["node_id"]])
            self.assertEqual(node["label"], target["item_name"])
            self.assertEqual([resource["id"] for resource in node["resources"]], sorted(
                target["resource_ids"],
                key=lambda resource_id: (resources_by_id[resource_id]["sequenceOrder"], resource_id),
            ))
            self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in node["resources"]))
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, {
            "domain-item:d078-excel-data-tool",
            "domain-item:d078-certification-boundaries",
        })
        certification_target = next(target for target in ledger["targets"] if target["item_key"] == "d078-certification-boundaries")
        certification_resources = [resources_by_id[resource_id] for resource_id in certification_target["resource_ids"]]
        self.assertTrue(any(resource.get("region") == "nigeria" for resource in certification_resources))
        self.assertTrue(any(resource.get("accessType") == "mixed" for resource in certification_resources))
        self.assertEqual(
            [resource["id"] for resource in certification_resources if resource["id"].startswith("d078-cert-trree-module")],
            ["d078-cert-trree-module1", "d078-cert-trree-module2", "d078-cert-trree-module3"],
        )
        self.assertFalse(any(resource["id"] == "d078-cert-nhrec-trree-guidance" for resource in certification_resources))
        self.assertEqual(
            [resource["learningLevel"] for resource in certification_resources if resource["id"].startswith("d078-cert-trree-module")],
            ["beginner", "intermediate", "intermediate"],
        )
        excel_target = next(target for target in ledger["targets"] if target["item_key"] == "d078-excel-data-tool")
        self.assertEqual(excel_target["quality_review_status"], "closed")
        self.assertEqual(excel_target["quality_reviewed_on"], "2026-11-26")
        excel_resources = [resources_by_id[resource_id] for resource_id in excel_target["resource_ids"]]
        self.assertTrue({"beginner", "intermediate", "advanced"}.issubset({
            resource["learningLevel"] for resource in excel_resources
        }))
        self.assertIn("video", {resource["mediaType"] for resource in excel_resources})

    def test_batch_nine_closes_six_existing_software_targets_with_ordered_resource_types(self):
        ledger = load_domain_methods_resource_ledger(BATCH_NINE_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 38)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))

        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_NINE_LEDGER)

        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        mappings = {row["node_id"]: row["resources"] for row in ledger["item_resource_mappings"]}
        expected_nodes = {
            "domain-item:d078-jamovi-tool",
            "domain-item:d078-matplotlib-tool",
            "domain-item:d078-mesa-tool",
            "domain-item:d078-pandas-tool",
            "domain-item:d078-jupyter",
            "domain-item:d078-scikit-learn",
        }
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, expected_nodes)

        all_media_types = set()
        all_levels = set()
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
                self.assertEqual(node["label"], original_labels[target["node_id"]])
                self.assertEqual(node["label"], target["item_name"])
                self.assertEqual(
                    {reference["resource_id"] for reference in mappings[target["node_id"]]},
                    set(target["resource_ids"]),
                )
                self.assertTrue(all(reference.get("locator", "").strip() for reference in mappings[target["node_id"]]))
                attached = node["resources"]
                self.assertEqual(
                    [resource["id"] for resource in attached],
                    sorted(target["resource_ids"], key=lambda resource_id: (resources_by_id[resource_id]["sequenceOrder"], resource_id)),
                )
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in attached))
                self.assertIn("video", {resource["mediaType"] for resource in attached})
                self.assertGreaterEqual(len({resource["mediaType"] for resource in attached}), 2)
                all_media_types.update(resource["mediaType"] for resource in attached)
                all_levels.update(resource["learningLevel"] for resource in attached)

        self.assertTrue({"book", "document", "video", "course", "tutorial", "practice", "dataset"}.issubset(all_media_types))
        self.assertTrue({"beginner", "intermediate", "advanced", "expert"}.issubset(all_levels))
        self.assertEqual(
            resources_by_id["d078-b9-mesa-historical-network-case"]["sourceProvenance"]["access_terms"],
            "Free CC BY 4.0 lesson; code requires mesa>=2.4.0,<3.0 and a solid Python foundation; use a version-pinned environment",
        )
        self.assertEqual(
            resources_by_id["d078-b9-jamovi-practice-datasets"]["mediaType"],
            "dataset",
        )

    def test_batch_ten_stores_only_links_for_six_existing_research_method_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 27)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))

        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_TEN_LEDGER)

        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        mappings = {row["node_id"]: row["resources"] for row in ledger["item_resource_mappings"]}
        expected_counts = {
            "domain-item:archival-and-historical-research": 4,
            "domain-item:case-study-and-comparative-case-design": 4,
            "domain-item:d078-document-analysis": 4,
            "domain-item:d078-interviews": 5,
            "domain-item:d078-mixed-methods": 5,
            "domain-item:d078-observation-ethnography": 5,
        }
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        all_media_types = set()
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
                self.assertEqual(node["label"], original_labels[target["node_id"]])
                self.assertEqual(node["label"], target["item_name"])
                self.assertTrue(ledger["merge_existing_resources"])
                self.assertEqual(
                    {reference["resource_id"] for reference in mappings[target["node_id"]]},
                    set(target["resource_ids"]),
                )
                self.assertTrue(all(reference.get("locator", "").strip() for reference in mappings[target["node_id"]]))
                attached = node["resources"]
                attached_ids = [resource.get("id") for resource in attached if resource.get("id")]
                self.assertEqual(len(attached_ids), len(set(attached_ids)))
                self.assertTrue(set(target["resource_ids"]).issubset(attached_ids))
                self.assertEqual(
                    attached,
                    sorted(attached, key=lambda resource: (resource.get("sequenceOrder", 0), resource.get("id", ""))),
                )
                added_resources = [resource for resource in attached if resource.get("id") in target["resource_ids"]]
                self.assertIn("video", {resource["mediaType"] for resource in added_resources})
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in added_resources))
                all_media_types.update(resource["mediaType"] for resource in added_resources)
        self.assertTrue({"book", "document", "video", "course"}.issubset(all_media_types))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

    def test_batch_eleven_stores_only_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_ELEVEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 16)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-networkx-tool": 2,
            "domain-item:d078-nvivo-tool": 2,
            "domain-item:d078-qualitative-approach": 3,
            "domain-item:d078-qualitative-coding-tool": 4,
            "domain-item:d078-quantitative-approach": 3,
            "domain-item:d078-research-question-design": 2,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertTrue(all(resources_by_id[resource_id]["url"].startswith("https://") for resource_id in target["resource_ids"]))
                if target["nigeria_context_required"]:
                    self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_ELEVEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], original_labels[target["node_id"]])
            self.assertEqual(node["label"], target["item_name"])
            resource_ids = {resource.get("id") for resource in node["resources"]}
            self.assertTrue(set(target["resource_ids"]).issubset(resource_ids))

    def test_batch_twelve_stores_only_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWELVE_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 20)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-responsible-research": 2,
            "domain-item:d078-secondary-data": 4,
            "domain-item:d078-social-network-tool": 2,
            "domain-item:d078-spss-tool": 2,
            "domain-item:d078-statistical-tool-choice": 4,
            "domain-item:d078-survey-data-collection-tool": 6,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertTrue(all(resources_by_id[resource_id]["url"].startswith("https://") for resource_id in target["resource_ids"]))
                if target["nigeria_context_required"]:
                    self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_TWELVE_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], original_labels[target["node_id"]])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_thirteen_stores_only_sourced_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 16)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "runtime-item:domain:d078:d078-society-and-social-world-knowledge": 2,
            "domain-item:d078-python": 3,
            "domain-item:d078-statsmodels": 3,
            "domain-item:discourse-and-conversation-analysis": 3,
            "domain-item:experiments-quasi-experiments-and-causal-inference": 3,
            "domain-item:focus-groups-and-workshops": 2,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                if target["nigeria_context_required"]:
                    self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        original_labels = {
            target["node_id"]: next(node["label"] for node in graph["nodes"] if node["id"] == target["node_id"])
            for target in ledger["targets"]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], original_labels[target["node_id"]])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_fourteen_stores_only_sourced_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_FOURTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 14)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:longitudinal-panel-and-multilevel-data": 1,
            "domain-item:measurement-and-operationalisation": 2,
            "domain-item:open-science-preregistration-and-reproducibility": 2,
            "domain-item:participatory-and-action-research": 3,
            "domain-item:pilot-and-cognitive-pretesting": 3,
            "domain-item:programme-evaluation-and-theory-of-change": 3,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        self.assertEqual(sum(expected_counts.values()), 14)
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                if target["nigeria_context_required"]:
                    self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_FOURTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_fifteen_stores_verified_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_FIFTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 14)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:psychometrics-and-scale-construction": 2,
            "domain-item:r-statistical-computing": 3,
            "domain-item:reference-and-literature-management": 3,
            "domain-item:reliability-validity-and-uncertainty": 2,
            "domain-item:stata-quantitative-social-science-workflow": 3,
            "domain-item:systematic-and-scoping-evidence-synthesis": 2,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        self.assertEqual(sum(expected_counts.values()), 15)
        self.assertEqual(len(resources_by_id), 14)
        self.assertEqual(
            [mapping["node_id"] for mapping in ledger["item_resource_mappings"]],
            [target["node_id"] for target in ledger["targets"]],
        )
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                if target["nigeria_context_required"]:
                    self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        nbs = resources_by_id["d078-b15-nbs-ghs-panel"]
        self.assertEqual(nbs["mediaType"], "dataset")
        self.assertEqual(nbs["accessType"], "mixed")
        self.assertEqual(
            [target["node_id"] for target in ledger["targets"] if "d078-b15-nbs-ghs-panel" in target["resource_ids"]],
            ["domain-item:r-statistical-computing", "domain-item:stata-quantitative-social-science-workflow"],
        )

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_FIFTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_sixteen_stores_verified_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_SIXTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 16)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-anova-and-repeated-measures": 3,
            "domain-item:d078-atlasti-tool": 3,
            "domain-item:d078-chi-square-tests": 2,
            "domain-item:d078-confirmatory-factor-analysis": 2,
            "domain-item:d078-exploratory-factor-analysis": 3,
            "domain-item:d078-count-regression": 3,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        self.assertEqual(sum(expected_counts.values()), 16)
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertEqual(len({resources_by_id[resource_id]["sequenceOrder"] for resource_id in target["resource_ids"]}), expected_counts[target["node_id"]])
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 2)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_SIXTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_seventeen_stores_verified_links_for_six_existing_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_SEVENTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 24)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-conversation-analysis": 7,
            "domain-item:d078-critical-discourse-analysis": 3,
            "domain-item:d078-dedoose-tool": 5,
            "domain-item:d078-eviews-tool": 3,
            "domain-item:d078-fisher-exact-test": 3,
            "domain-item:d078-friedman-test": 3,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        self.assertEqual(sum(expected_counts.values()), 24)
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 2)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_SEVENTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_eighteen_stores_verified_links_for_six_existing_software_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_EIGHTEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 18)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-huggingface-transformers-tool": 3,
            "domain-item:d078-igraph-tool": 3,
            "domain-item:d078-jasp-tool": 3,
            "domain-item:d078-maxqda-tool": 3,
            "domain-item:d078-netlogo-tool": 3,
            "domain-item:d078-qualcoder-tool": 3,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        self.assertEqual(sum(expected_counts.values()), 18)
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 2)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_EIGHTEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_nineteen_stores_links_only_for_five_existing_software_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_NINETEEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 5)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 34)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))
        self.assertTrue(all("why_it_matters" not in target and "contextual_use" not in target for target in ledger["targets"]))

        out_of_scope_ledger = json.loads(json.dumps(ledger))
        out_of_scope_ledger["resources"][0]["delivery"] = "New explanatory prose"
        graph, _ = load_latest_d078_route_graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "out-of-scope-ledger.json"
            ledger_path.write_text(json.dumps(out_of_scope_ledger), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "unsupported link-only field"):
                apply_domain_methods_resource_enrichment(graph, ledger_path)

        expected_counts = {
            "domain-item:d078-nltk-tool": 6,
            "domain-item:d078-spacy-tool": 5,
            "domain-item:d078-odk-tool": 9,
            "domain-item:d078-qualtrics-tool": 7,
            "domain-item:d078-sas-stat-tool": 7,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 2)
                self.assertTrue(all(resources_by_id[resource_id]["resourceType"] == "skill_learning" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_NINETEEN_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_twenty_stores_only_source_links_for_six_existing_statistics_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 26)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_counts = {
            "domain-item:d078-t-tests": 7,
            "domain-item:d078-linear-regression-ols": 4,
            "domain-item:d078-logistic-regression": 6,
            "domain-item:d078-pearson-correlation": 6,
            "domain-item:d078-spearman-rank-correlation": 6,
            "domain-item:d078-kendall-rank-correlation": 4,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 3)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_twenty_one_stores_only_links_for_six_existing_qualitative_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_ONE_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 16)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_counts = {
            "domain-item:case-study-and-comparative-case-design": 2,
            "domain-item:d078-document-analysis": 3,
            "domain-item:d078-interviews": 2,
            "domain-item:d078-mixed-methods": 3,
            "domain-item:d078-observation-ethnography": 4,
            "domain-item:d078-qualitative-approach": 3,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertTrue(all(resources_by_id[resource_id]["resourceType"] == "skill_learning" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_ONE_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_twenty_two_stores_only_links_for_six_open_quantitative_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_TWO_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 21)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_counts = {
            "domain-item:d078-barnard-exact-test": 3,
            "domain-item:d078-boschloo-exact-test": 2,
            "domain-item:d078-kruskal-wallis-test": 4,
            "domain-item:d078-multinomial-logistic-regression": 4,
            "domain-item:d078-ordinal-regression": 5,
            "domain-item:d078-probit-regression": 4,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 2)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_TWO_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))

    def test_batch_twenty_three_stores_only_links_for_seven_network_scenario_and_simulation_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_THREE_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 7)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 14)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_counts = {
            "domain-knowledge:graph-theory-concepts-for-networks": 3,
            "domain-method:network-analysis": 4,
            "domain-method:social-network-analysis": 4,
            "domain-item:d078-exponential-random-graph-models": 4,
            "domain-item:d078-statnet-ergm-tool": 4,
            "domain-item:d078-odd-agent-model-documentation": 2,
            "domain-item:d078-scenario-analysis": 1,
        }
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, set(expected_counts))
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                references = mappings[target["node_id"]]
                self.assertEqual(len(target["resource_ids"]), expected_counts[target["node_id"]])
                self.assertEqual({reference["resource_id"] for reference in references}, set(target["resource_ids"]))
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertGreaterEqual(len({resources_by_id[resource_id]["mediaType"] for resource_id in target["resource_ids"]}), 1)

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_SIX_LEDGER)
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_THREE_LEDGER)
        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(node["label"], target["item_name"])
            self.assertTrue(set(target["resource_ids"]).issubset({resource.get("id") for resource in node["resources"]}))
        sna_node = next(node for node in graph["nodes"] if node["id"] == "domain-method:social-network-analysis")
        self.assertTrue(any(resource.get("region") == "nigeria" for resource in sna_node["resources"]))

    def test_survey_questionnaire_bundle_is_free_ordered_and_nigeria_grounded(self):
        ledger = load_domain_methods_resource_ledger(BATCH_ONE_LEDGER)
        target = next(row for row in ledger["targets"] if row["item_key"] == "d078-survey-method")
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        resources = [resources_by_id[resource_id] for resource_id in target["resource_ids"]]

        self.assertEqual(target["quality_review_status"], "closed")
        self.assertEqual(target["quality_reviewed_on"], "2026-11-27")
        self.assertEqual(len(resources), 9)
        self.assertEqual(
            [resource["sequenceOrder"] for resource in resources],
            [10, 20, 30, 40, 50, 60, 70, 80, 90],
        )
        self.assertEqual({resource["accessType"] for resource in resources}, {"free"})
        self.assertTrue({"book", "video", "tutorial", "document"}.issubset({
            resource["mediaType"] for resource in resources
        }))
        self.assertTrue({"beginner", "intermediate", "advanced"}.issubset({
            resource["learningLevel"] for resource in resources
        }))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in resources))
        self.assertFalse(any(resource["id"] == "d078-method-kobo-xlsform" for resource in ledger["resources"]))
        self.assertIn("https://support.kobotoolbox.org/getting_started_xlsform.html", {
            resource["url"] for resource in resources
        })
        self.assertIn("https://microdata.nigerianstat.gov.ng/index.php/catalog/178/download/1336", {
            resource["url"] for resource in resources
        })
        self.assertIn("https://microdata.nigerianstat.gov.ng/index.php/catalog/178/download/1338", {
            resource["url"] for resource in resources
        })

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_ONE_LEDGER)
        node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
        self.assertEqual([resource["id"] for resource in node["resources"]], target["resource_ids"])
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in node["resources"]))

    def test_sampling_bundle_is_ordered_multiformat_and_nigeria_grounded(self):
        ledger = load_domain_methods_resource_ledger(BATCH_ONE_LEDGER)
        target = next(row for row in ledger["targets"] if row["item_key"] == "sampling-recruitment-and-representativeness")
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        resources = [resources_by_id[resource_id] for resource_id in target["resource_ids"]]

        self.assertEqual(target["quality_review_status"], "closed")
        self.assertEqual(target["quality_reviewed_on"], "2026-11-28")
        self.assertEqual(len(resources), 8)
        self.assertEqual(
            [resource["sequenceOrder"] for resource in resources],
            [10, 20, 30, 40, 45, 70, 75, 80],
        )
        self.assertTrue({"book", "video", "course", "practice", "document", "dataset"}.issubset({
            resource["mediaType"] for resource in resources
        }))
        self.assertTrue({"beginner", "intermediate", "advanced"}.issubset({
            resource["learningLevel"] for resource in resources
        }))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in resources))
        self.assertIn("mixed", {resource["accessType"] for resource in resources})
        self.assertIn(
            "https://www.health.gov.ng/wp-content/uploads/2025/10/NDHS-2024-Final-Report_Disseminated17102025.pdf",
            {resource["url"] for resource in resources},
        )
        self.assertIn(
            "https://microdata.nigerianstat.gov.ng/index.php/catalog/82",
            {resource["url"] for resource in resources},
        )
        self.assertNotIn(
            "https://dhsprogram.com/pubs/pdf/SR294/SR294.pdf",
            {resource["url"] for resource in resources},
        )
        video = resources_by_id["d078-method-ncrm-complex-samples-video"]
        self.assertIn("15-minute", video["delivery"])
        self.assertIn("captions_not_verified", video["sourceProvenance"]["verification_status"])
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in resources))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_ONE_LEDGER)
        node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
        self.assertEqual([resource["id"] for resource in node["resources"]], target["resource_ids"])

    def test_resource_link_only_scope_guard_rejects_unapproved_content_fields(self):
        ledger = load_domain_methods_resource_ledger(BATCH_SEVEN_LEDGER)
        graph, _ = load_latest_d078_route_graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "scope-violation.json"
            ledger.pop("content_scope")
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "must declare resource_links_only"):
                apply_domain_methods_resource_enrichment(graph, ledger_path)

            base_ledger = json.loads(json.dumps(ledger))
            base_ledger["content_scope"] = "resource_links_only"
            mutations = (
                lambda candidate: candidate["targets"][0].__setitem__("description", "Out-of-scope text"),
                lambda candidate: candidate["resources"][0].__setitem__("explanation", "Out-of-scope text"),
                lambda candidate: candidate["resources"][0]["sourceProvenance"].__setitem__("summary", "Out-of-scope text"),
                lambda candidate: candidate["item_resource_mappings"][0]["resources"][0].__setitem__("fit_note", "Out-of-scope text"),
                lambda candidate: candidate.__setitem__("learning_outcome", "Out-of-scope text"),
            )
            for mutate in mutations:
                candidate = json.loads(json.dumps(base_ledger))
                mutate(candidate)
                ledger_path.write_text(json.dumps(candidate), encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "unsupported link-only field"):
                    apply_domain_methods_resource_enrichment(graph, ledger_path)

    def test_batch_six_attaches_only_metadata_and_direct_locators_to_six_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_SIX_LEDGER)
        self.assertEqual(len(ledger["targets"]), 6)
        self.assertEqual(ledger["quality_review_status"], "not_audited")
        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_SIX_LEDGER)
        resource_by_id = {resource["id"]: resource for resource in ledger["resources"]}

        for target in ledger["targets"]:
            node = next(node for node in graph["nodes"] if node["id"] == target["node_id"])
            self.assertEqual(
                [resource["id"] for resource in node["resources"]],
                sorted(target["resource_ids"], key=lambda resource_id: (resource_by_id[resource_id]["sequenceOrder"], resource_id)),
            )
            self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in node["resources"]))
            self.assertTrue(all("item_fit_evidence" not in resource["sourceProvenance"] for resource in node["resources"]))
            self.assertTrue(all("description" not in resource for resource in node["resources"]))

    def test_domain_introduction_is_preserved_as_two_explicit_targets(self):
        graph, _ = load_latest_d078_route_graph()
        apply_domain_introduction_resource_enrichment(graph)
        apply_domain_item_resource_enrichment(graph)
        apply_domain_methods_resource_enrichment(graph)

        domain = next(node for node in graph["nodes"] if node["id"] == "domain:D078")
        bundles = domain["learningResourceBundles"]
        self.assertEqual(
            {bundle["targetId"] for bundle in bundles},
            {"D078:domain-definition:001", "D078:domain-overview:001"},
        )
        self.assertTrue(all(bundle["resources"] for bundle in bundles))
        self.assertNotIn("explanationResourceMappings", domain)

    def test_batch_twenty_four_closes_four_psychometrics_targets_with_verified_links(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_FOUR_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 4)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 14)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertEqual(
            {target["node_id"]: target["quality_reviewed_on"] for target in ledger["targets"]},
            {
                "domain-item:d078-item-response-theory": "2026-12-24",
                "domain-item:d078-r-mirt-tool": "2026-12-24",
                "domain-item:d078-reliability-estimation-alpha-omega": "2026-12-05",
                "domain-item:d078-r-psych-tool": "2026-12-05",
            },
        )
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "rationale", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_resource_ids = {
            "domain-item:d078-item-response-theory": {
                "d078-b24-irt-interactive-tutorial", "d078-b24-irt-iowa-lecture",
                "d078-b24-irt-grm-r-tutorial", "d078-b24-noun-mirt-study",
                "d078-b24-mirt-dif-video", "d078-b24-mirt-cran-package",
                "d078-b24-mirt-reference", "d078-b24-mirt-dif-reference",
            },
            "domain-item:d078-r-mirt-tool": {
                "d078-b24-irt-grm-r-tutorial", "d078-b24-noun-mirt-study",
                "d078-b24-mirt-dif-video", "d078-b24-mirt-cran-package",
                "d078-b24-mirt-reference", "d078-b24-mirt-dif-reference",
            },
            "domain-item:d078-reliability-estimation-alpha-omega": {
                "d078-b24-reliability-flora-omega", "d078-b24-reliability-r-video",
                "d078-b24-nigeria-language-validation", "d078-b24-psych-reference-manual",
            },
            "domain-item:d078-r-psych-tool": {
                "d078-b24-psych-cran-package", "d078-b24-psych-scoring-vignette",
                "d078-b24-psych-reference-manual",
            },
        }
        targets_by_id = {target["node_id"]: target for target in ledger["targets"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual(
            resources_by_id["d078-b24-psych-reference-manual"]["url"],
            "https://cran.r-project.org/web/packages/psych/psych.pdf#page=1",
        )
        self.assertEqual(resources_by_id["d078-b24-psych-reference-manual"]["learningLevel"], "advanced")
        self.assertEqual(set(targets_by_id), set(expected_resource_ids))
        for node_id, resource_ids in expected_resource_ids.items():
            with self.subTest(target=node_id):
                self.assertEqual(set(targets_by_id[node_id]["resource_ids"]), resource_ids)
                references = mappings[node_id]
                self.assertEqual({reference["resource_id"] for reference in references}, resource_ids)
                self.assertTrue(all(reference["locator"].strip() for reference in references))
        for node_id in (
            "domain-item:d078-item-response-theory",
            "domain-item:d078-r-mirt-tool",
            "domain-item:d078-reliability-estimation-alpha-omega",
        ):
            target = targets_by_id[node_id]
            self.assertTrue(target["nigeria_context_required"])
            self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_FOUR_LEDGER)
        for node_id, resource_ids in expected_resource_ids.items():
            node = next(node for node in graph["nodes"] if node["id"] == node_id)
            self.assertTrue(resource_ids.issubset({
                resource.get("id") for resource in node["resources"]
                if isinstance(resource, dict) and resource.get("id")
            }))

    def test_batch_twenty_five_closes_ipa_and_process_tracing_with_verified_links(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_FIVE_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 2)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 10)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertEqual(
            {target["node_id"]: target["quality_reviewed_on"] for target in ledger["targets"]},
            {
                "domain-item:d078-item-response-theory": "2026-12-24",
                "domain-item:d078-r-mirt-tool": "2026-12-24",
                "domain-item:d078-reliability-estimation-alpha-omega": "2026-12-05",
                "domain-item:d078-r-psych-tool": "2026-12-05",
            },
        )
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "rationale", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_resource_ids = {
            "domain-item:d078-interpretative-phenomenological-analysis": {
                "d078-b25-ipa-birkbeck-intro", "d078-b25-ipa-apa-webinar",
                "d078-b25-ipa-sample-chapter", "d078-b25-ipa-nigeria-case",
            },
            "domain-item:d078-process-tracing": {
                "d078-b25-process-collier-article", "d078-b25-process-collier-exercises",
                "d078-b25-process-ricks-liu-guide", "d078-b25-process-ricks-liu-appendix",
                "d078-b25-process-gothenburg-video", "d078-b25-process-nigeria-thesis",
            },
        }
        targets_by_id = {target["node_id"]: target for target in ledger["targets"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual(set(targets_by_id), set(expected_resource_ids))
        for node_id, resource_ids in expected_resource_ids.items():
            with self.subTest(target=node_id):
                self.assertEqual(set(targets_by_id[node_id]["resource_ids"]), resource_ids)
                self.assertEqual({reference["resource_id"] for reference in mappings[node_id]}, resource_ids)
                self.assertTrue(all(reference["locator"].strip() for reference in mappings[node_id]))
                self.assertTrue(any(resources_by_id[resource_id]["mediaType"] == "video" for resource_id in resource_ids))
                self.assertTrue(any(resources_by_id[resource_id]["mediaType"] == "document" for resource_id in resource_ids))
                self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in resource_ids))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_FIVE_LEDGER)
        for node_id, resource_ids in expected_resource_ids.items():
            node = next(node for node in graph["nodes"] if node["id"] == node_id)
            self.assertTrue(resource_ids.issubset({
                resource.get("id") for resource in node["resources"]
                if isinstance(resource, dict) and resource.get("id")
            }))

    def test_batch_twenty_six_closes_llm_nlp_and_quanteda_targets_with_verified_links(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_SIX_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 3)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 18)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(target["quality_reviewed_on"] == "2026-12-05" for target in ledger["targets"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "rationale", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        expected_resource_ids = {
            "domain-item:d078-llm-assisted-text-construct-measurement": {
                "d078-b26-llm-scalar-paper", "d078-b26-llm-scalar-video",
                "d078-b26-llm-evaluation-primer", "d078-b26-llm-primer-replication",
                "d078-b26-codebook-llms-paper", "d078-b26-psychometric-nlp-evaluation",
                "d078-b26-naijasenti-paper", "d078-b26-naijasenti-data",
            },
            "domain-item:d078-nlp-and-text-mining": {
                "d078-b26-text-mining-r-book", "d078-b26-text-analysis-basics-video",
                "d078-b26-sklearn-text-features", "d078-b26-hf-transformer-pipelines",
                "d078-b26-naijasenti-paper", "d078-b26-naijasenti-data",
            },
            "domain-item:d078-quanteda-tool": {
                "d078-b26-quanteda-quickstart", "d078-b26-quanteda-cran",
                "d078-b26-quanteda-tutorials", "d078-b26-quanteda-qstep-guide",
                "d078-b26-quanteda-video", "d078-b26-quanteda-joss-paper",
                "d078-b26-naijasenti-data",
            },
        }
        targets_by_id = {target["node_id"]: target for target in ledger["targets"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual(set(targets_by_id), set(expected_resource_ids))
        for node_id, resource_ids in expected_resource_ids.items():
            with self.subTest(target=node_id):
                self.assertEqual(set(targets_by_id[node_id]["resource_ids"]), resource_ids)
                self.assertEqual({reference["resource_id"] for reference in mappings[node_id]}, resource_ids)
                self.assertTrue(all(reference["locator"].strip() for reference in mappings[node_id]))
                self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in resource_ids))
                self.assertTrue(any(resources_by_id[resource_id]["mediaType"] == "video" for resource_id in resource_ids))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_SIX_LEDGER)
        for node_id, resource_ids in expected_resource_ids.items():
            node = next(node for node in graph["nodes"] if node["id"] == node_id)
            self.assertTrue(resource_ids.issubset({
                resource.get("id") for resource in node["resources"]
                if isinstance(resource, dict) and resource.get("id")
            }))

    def test_batch_twenty_seven_closes_the_final_ten_fixed_domain_targets(self):
        ledger = load_domain_methods_resource_ledger(BATCH_TWENTY_SEVEN_LEDGER)
        self.assertEqual(ledger["content_scope"], "resource_links_only")
        self.assertTrue(ledger["merge_existing_resources"])
        self.assertEqual(ledger["target_count"], 10)
        self.assertEqual(ledger["quality_review_status"], "closed")
        self.assertEqual(len(ledger["resources"]), 41)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(target["quality_reviewed_on"] == "2026-12-06" for target in ledger["targets"]))
        self.assertTrue(all(target["nigeria_context_required"] for target in ledger["targets"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(
            not {"description", "explanation", "rationale", "delivery"}.intersection(resource)
            for resource in ledger["resources"]
        ))

        targets_by_id = {target["node_id"]: target for target in ledger["targets"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual(set(targets_by_id), {
            "domain-item:d078-casevo-tool",
            "domain-item:d078-certification-boundaries",
            "domain-item:d078-ml-survey-nonresponse-adjustment",
            "domain-item:d078-regularized-linear-regression",
            "domain-item:d078-sensitivity-and-robustness-analysis",
            "domain-item:d078-spatial-autocorrelation-moran-lisa",
            "domain-item:d078-spatial-regression-models",
            "domain-item:d078-supervised-machine-learning",
            "domain-item:d078-tree-ensemble-prediction",
            "domain-item:d078-wilcoxon-rank-tests",
        })
        for node_id, target in targets_by_id.items():
            with self.subTest(target=node_id):
                resource_ids = set(target["resource_ids"])
                references = mappings[node_id]
                self.assertEqual({reference["resource_id"] for reference in references}, resource_ids)
                self.assertTrue(all(reference["locator"].strip() for reference in references))
                self.assertTrue(any(resources_by_id[resource_id]["region"] == "nigeria" for resource_id in resource_ids))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_SEVEN_LEDGER)
        for node_id, target in targets_by_id.items():
            node = next(node for node in graph["nodes"] if node["id"] == node_id)
            expected = set(target["resource_ids"])
            self.assertTrue(expected.issubset({
                resource.get("id") for resource in node["resources"]
                if isinstance(resource, dict) and resource.get("id")
            }))

    def test_batch_thirty_adds_typed_resources_to_six_underfilled_domain_items(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_LEDGER)
        self.assertEqual(ledger["target_count"], 6)
        self.assertEqual(len(ledger["resources"]), 8)
        resources_by_id = {resource["id"]: resource for resource in ledger["resources"]}
        mappings = {mapping["node_id"]: mapping["resources"] for mapping in ledger["item_resource_mappings"]}
        self.assertEqual(len({resource["mediaType"] for resource in ledger["resources"]}), 4)
        self.assertEqual(
            {resource["learningLevel"] for resource in ledger["resources"]},
            {"beginner", "intermediate", "advanced"},
        )
        for target in ledger["targets"]:
            with self.subTest(target=target["node_id"]):
                self.assertEqual(
                    {reference["resource_id"] for reference in mappings[target["node_id"]]},
                    set(target["resource_ids"]),
                )
                self.assertTrue(all(reference["locator"].strip() for reference in mappings[target["node_id"]]))
                self.assertTrue(all(resources_by_id[resource_id]["sequenceOrder"] > 0 for resource_id in target["resource_ids"]))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_LEDGER)
        nodes_by_id = {node["id"]: node for node in graph["nodes"]}
        for target in ledger["targets"]:
            node = nodes_by_id[target["node_id"]]
            node_resources = node.get("resources") or []
            attached = {resource.get("id") for resource in node_resources if isinstance(resource, dict)}
            self.assertTrue(set(target["resource_ids"]).issubset(attached))
            for resource_id in target["resource_ids"]:
                expected_url = resources_by_id[resource_id]["url"]
                self.assertFalse(any(
                    isinstance(resource, dict) and not resource.get("id") and resource.get("url") == expected_url
                    for resource in node_resources
                ))

        chisq_resource = resources_by_id["d078-b30-spss-chi-square-manual"]
        self.assertEqual(chisq_resource["url"], "https://www.ibm.com/docs/en/spss-statistics/32.0.0?topic=features-chi-square-test")
        self.assertIn(
            "d078-b30-spss-chi-square-manual",
            {resource.get("id") for resource in nodes_by_id["domain-item:d078-chi-square-tests"]["resources"]},
        )
        ttest_resource = resources_by_id["d078-b30-spss-ttest-reference"]
        self.assertEqual(ttest_resource["url"], "https://www.ibm.com/docs/en/spss-statistics/32.0.0?topic=reference-t-test")
        self.assertIn("domain-item:d078-t-tests", {target["node_id"] for target in ledger["targets"]})
        self.assertIn(
            "d078-b30-spss-ttest-reference",
            {resource.get("id") for resource in nodes_by_id["domain-item:d078-t-tests"]["resources"]},
        )

    def test_batch_thirty_replaces_eight_stale_ibm_links_with_current_docs(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_replacements = {
            "d078-legacy-resource-1760acf46d01dc53": "d078-b30-spss-chi-square-manual",
            "d078-legacy-resource-1dd3a79ccaac7a83": "d078-b30-spss-chi-square-manual",
            "d078-legacy-resource-5e525135336f5e0f": "d078-b30-spss-chi-square-manual",
            "d078-legacy-resource-e515c64e3d7bc66f": "d078-b30-spss-chi-square-manual",
            "d078-legacy-resource-68b128c95dbb8d48": "d078-b30-spss-ttest-reference",
            "d078-legacy-resource-68eab3f7a065f362": "d078-b30-spss-ttest-reference",
            "d078-legacy-resource-9588618bc8832340": "d078-b30-spss-ttest-reference",
            "d078-legacy-resource-f7bbc40f32025de6": "d078-b30-spss-ttest-reference",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        projection_path = Path(__file__).resolve().parents[3] / "src" / "data" / "d078MethodAwareUiData.json"
        nodes = json.loads(projection_path.read_text(encoding="utf-8"))["nodes_by_id"]
        self.assertEqual((ledger["candidate_count"], ledger["reviewed_candidate_count"], ledger["open_candidate_count"]), (147, 59, 88))
        for candidate_id, resource_id in expected_replacements.items():
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], [resource_id])
                self.assertEqual(records[candidate_id]["reviewed_on"], "2026-12-19")
                self.assertTrue(records[candidate_id]["disposition_reason"])
                node = nodes[records[candidate_id]["node_id"]]
                self.assertIn(resource_id, {resource.get("id") for resource in node["resources"]})

    def test_batch_thirty_one_upgrades_probit_links_and_adds_a_staged_bundle(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_ONE_LEDGER)
        self.assertEqual(ledger["target_count"], 1)
        self.assertEqual(len(ledger["resources"]), 7)
        self.assertEqual(
            {resource["mediaType"] for resource in ledger["resources"]},
            {"video", "book", "tutorial", "document", "software"},
        )
        self.assertEqual(
            {resource["learningLevel"] for resource in ledger["resources"]},
            {"beginner", "intermediate", "advanced", "expert"},
        )

        graph, _ = load_latest_d078_route_graph()
        apply_domain_introduction_resource_enrichment(graph)
        apply_domain_item_resource_enrichment(graph)
        apply_domain_methods_resource_enrichment(graph)
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_ONE_LEDGER)
        node = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-probit-regression")
        resources = [resource for resource in node["resources"] if resource.get("id", "").startswith("d078-b31-")]
        self.assertEqual(len(resources), 7)
        self.assertEqual(
            {(resource["learningLevel"], resource["sequenceOrder"]) for resource in resources},
            {
                ("beginner", 5),
                ("intermediate", 5),
                ("advanced", 10),
                ("advanced", 20),
                ("expert", 10),
                ("expert", 20),
                ("expert", 30),
            },
        )
        for source_url in (
            "https://stat.ethz.ch/R-manual/R-devel/library/stats/html/family.html",
            "https://stat.ethz.ch/R-manual/R-devel/library/stats/html/glm.html",
            "https://www.stata.com/manuals/rprobit.pdf",
            "https://www.statsmodels.org/stable/generated/statsmodels.genmod.families.links.Probit.html",
        ):
            self.assertFalse(any(
                isinstance(resource, dict) and not resource.get("id") and resource.get("url") == source_url
                for resource in node["resources"]
            ))

    def test_batch_thirty_two_promotes_current_netlogo_documentation(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_TWO_LEDGER)
        self.assertEqual(ledger["target_count"], 1)
        self.assertEqual(len(ledger["resources"]), 1)
        self.assertEqual(ledger["resources"][0]["url"], "https://docs.netlogo.org/")
        self.assertEqual(ledger["resources"][0]["learningLevel"], "all_levels")

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph)
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_TWO_LEDGER)
        node = next(node for node in graph["nodes"] if node["id"] == "domain-item:d078-netlogo-tool")
        promoted = [resource for resource in node["resources"] if resource.get("id") == "d078-b32-netlogo-704-docs"]
        self.assertEqual(len(promoted), 1)
        self.assertFalse(any(
            isinstance(resource, dict)
            and not resource.get("id")
            and resource.get("url") == "https://docs.netlogo.org/"
            for resource in node["resources"]
        ))

    def test_batch_thirty_three_adds_patched_r_correlation_reference_to_three_methods(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_THREE_LEDGER)
        self.assertEqual(ledger["target_count"], 3)
        self.assertEqual(len(ledger["resources"]), 1)
        resource = ledger["resources"][0]
        self.assertEqual(resource["url"], "https://stat.ethz.ch/R-manual/R-patched/library/stats/html/cor.html")
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "advanced", 60))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_THREE_LEDGER)
        nodes = {node["id"]: node for node in graph["nodes"]}
        expected_nodes = {
            "domain-item:d078-pearson-correlation",
            "domain-item:d078-spearman-rank-correlation",
            "domain-item:d078-kendall-rank-correlation",
        }
        self.assertEqual({target["node_id"] for target in ledger["targets"]}, expected_nodes)
        for target in ledger["targets"]:
            with self.subTest(node_id=target["node_id"]):
                attached = [item for item in nodes[target["node_id"]]["resources"] if item.get("id") == resource["id"]]
                self.assertEqual(len(attached), 1)
                self.assertEqual(attached[0]["mediaType"], "document")
                self.assertEqual(attached[0]["learningLevel"], "advanced")
                mapping = next(row for row in ledger["item_resource_mappings"] if row["node_id"] == target["node_id"])
                expected_locator = next(row["locator"] for row in mapping["resources"] if row["resource_id"] == resource["id"])
                self.assertEqual(attached[0]["sourceProvenance"]["locator"], expected_locator)

    def test_batch_thirty_three_terminally_replaces_three_r_devel_references(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_candidates = {
            "d078-legacy-resource-3d85d920c04dcb28",
            "d078-legacy-resource-89fdef258ccfc89d",
            "d078-legacy-resource-fb05d31a5375dea4",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual(ledger["candidate_count"], 147)
        self.assertTrue(expected_candidates.issubset(records))
        for candidate_id in expected_candidates:
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], ["d078-b33-r-stats-correlation-manual"])
                self.assertTrue(records[candidate_id]["disposition_reason"])

    def test_batch_thirty_four_replaces_stale_mirror_manual_and_adds_cfa_efa_locators(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_FOUR_LEDGER)
        self.assertEqual(ledger["target_count"], 2)
        self.assertEqual(len(ledger["resources"]), 1)
        resource = ledger["resources"][0]
        self.assertEqual(resource["id"], "d078-b24-psych-reference-manual")
        self.assertEqual(resource["url"], "https://cran.r-project.org/web/packages/psych/psych.pdf#page=1")
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "advanced", 45))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_TWENTY_FOUR_LEDGER)
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_FOUR_LEDGER)
        nodes = {node["id"]: node for node in graph["nodes"]}
        expected_nodes = {
            "domain-item:d078-reliability-estimation-alpha-omega",
            "domain-item:d078-r-psych-tool",
            "domain-item:d078-confirmatory-factor-analysis",
            "domain-item:d078-exploratory-factor-analysis",
        }
        for node_id in expected_nodes:
            with self.subTest(node_id=node_id):
                attached = [item for item in nodes[node_id]["resources"] if item.get("id") == resource["id"]]
                self.assertEqual(len(attached), 1)
                self.assertEqual(attached[0]["url"], resource["url"])
                self.assertEqual(attached[0]["mediaType"], "document")
                self.assertEqual(attached[0]["learningLevel"], "advanced")
        locators = {
            row["node_id"]: row["resources"][0]["locator"]
            for row in ledger["item_resource_mappings"]
        }
        self.assertIn("limited non-iterative", locators["domain-item:d078-confirmatory-factor-analysis"])
        self.assertIn("fa() entry", locators["domain-item:d078-exploratory-factor-analysis"])

    def test_batch_thirty_four_terminally_replaces_four_stale_psych_manual_references(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_candidates = {
            "d078-legacy-resource-1ab300ef9dbdc9f9",
            "d078-legacy-resource-350032c885e1cc00",
            "d078-legacy-resource-8ee0f2e54feedb90",
            "d078-legacy-resource-e2c23353d398e51d",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual((ledger["candidate_count"], ledger["reviewed_candidate_count"], ledger["open_candidate_count"]), (147, 59, 88))
        for candidate_id in expected_candidates:
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], ["d078-b24-psych-reference-manual"])
                self.assertTrue(records[candidate_id]["disposition_reason"])

    def test_batch_thirty_five_adds_current_r_manual_to_domain_item(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_FIVE_LEDGER)
        self.assertEqual(ledger["target_count"], 1)
        self.assertEqual(len(ledger["resources"]), 1)
        resource = ledger["resources"][0]
        self.assertEqual(resource["id"], "d078-b35-r-introduction-manual")
        self.assertEqual(resource["url"], "https://cran.r-project.org/doc/manuals/r-release/R-intro.pdf")
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "beginner", 10))

        graph, _ = load_latest_d078_route_graph()
        apply_domain_methods_resource_enrichment(graph, BATCH_FIFTEEN_LEDGER)
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_FIVE_LEDGER)
        node = next(row for row in graph["nodes"] if row["id"] == "domain-item:r-statistical-computing")
        attached = [row for row in node["resources"] if row.get("id") == resource["id"]]
        self.assertEqual(len(attached), 1)
        self.assertEqual(attached[0]["mediaType"], "document")
        self.assertIn("section 6.3", attached[0]["sourceProvenance"]["locator"])
        self.assertIn("section 7.1", attached[0]["sourceProvenance"]["locator"])

    def test_batch_thirty_five_terminally_replaces_four_r_index_references(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_candidates = {
            "d078-legacy-resource-1930c862fc77df74",
            "d078-legacy-resource-1defadccebb89fa8",
            "d078-legacy-resource-f7c01d4ffd5fffb8",
            "d078-legacy-resource-f933537db2bbc052",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertTrue(expected_candidates.issubset(records))
        for candidate_id in expected_candidates:
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], ["d078-b35-r-introduction-manual"])
                self.assertTrue(records[candidate_id]["disposition_reason"])

    def test_batch_thirty_six_adds_intermediate_official_python_tutorial(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_SIX_LEDGER)
        self.assertEqual(ledger["target_count"], 1)
        resource = ledger["resources"][0]
        self.assertEqual(resource["id"], "d078-b36-python-official-tutorial")
        self.assertEqual(resource["url"], "https://docs.python.org/3/tutorial/")
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("tutorial", "intermediate", 40))
        self.assertIn("assumes basic programming knowledge", resource["sourceProvenance"]["access_terms"])

        graph = {
            "nodes": [{
                "id": "domain-item:d078-python",
                "label": "Python",
                "item_key": "python",
                "resources": [{"id": "existing-nigerian-practice", "region": "nigeria"}],
                "learning_resource_ids": [],
            }],
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_SIX_LEDGER)
        node = next(row for row in graph["nodes"] if row["id"] == "domain-item:d078-python")
        attached = [row for row in node["resources"] if row.get("id") == resource["id"]]
        self.assertEqual(len(attached), 1)
        self.assertEqual(attached[0]["sequenceOrder"], 40)
        self.assertIn("not people new to programming", attached[0]["sourceProvenance"]["access_terms"])

    def test_batch_thirty_six_terminally_replaces_three_python_references(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_candidates = {
            "d078-legacy-resource-8d7c58846701ec0a",
            "d078-legacy-resource-9c3a9b700c0ac5a6",
            "d078-legacy-resource-fff54dc21f6f53b7",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual((ledger["reviewed_candidate_count"], ledger["open_candidate_count"]), (59, 88))
        self.assertEqual(ledger["open_unique_url_count"], 74)
        for candidate_id in expected_candidates:
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], ["d078-b36-python-official-tutorial"])
                self.assertTrue(records[candidate_id]["disposition_reason"])

    def test_batch_thirty_seven_attaches_one_jasp_guide_with_exact_test_locators(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_SEVEN_LEDGER)
        self.assertEqual(ledger["target_count"], 3)
        resource = ledger["resources"][0]
        self.assertEqual(resource["id"], "d078-b37-jasp-statistical-analysis-student-guide-2025")
        self.assertEqual(
            resource["url"],
            "https://jasp-stats.org/wp-content/uploads/2025/07/Statistical-Analysis-in-JASP-A-guide-for-students-2025.pdf",
        )
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "intermediate", 60))
        self.assertIn("do not redistribute", resource["sourceProvenance"]["access_terms"])

        nodes = []
        for target in ledger["targets"]:
            nodes.append({
                "id": target["node_id"],
                "label": target["item_name"],
                "item_key": target["item_key"],
                "resources": ([{"id": "existing-nigerian-context", "region": "nigeria"}]
                              if target["nigeria_context_required"] else []),
                "learning_resource_ids": [],
            })
        graph = {"nodes": nodes}
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_SEVEN_LEDGER)

        mappings = {mapping["node_id"]: mapping["resources"][0]["locator"] for mapping in ledger["item_resource_mappings"]}
        self.assertIn("printed pp. 100", mappings["domain-item:d078-kruskal-wallis-test"].casefold())
        self.assertIn("printed pp. 109", mappings["domain-item:d078-friedman-test"].casefold())
        wilcoxon_locator = mappings["domain-item:d078-wilcoxon-rank-tests"]
        self.assertIn("two independent groups", wilcoxon_locator)
        self.assertIn("paired/related observations", wilcoxon_locator)
        for node in graph["nodes"]:
            with self.subTest(node_id=node["id"]):
                attached = [row for row in node["resources"] if row.get("id") == resource["id"]]
                self.assertEqual(len(attached), 1)
                self.assertEqual(attached[0]["mediaType"], "document")
                self.assertEqual(attached[0]["sequenceOrder"], 60)

    def test_batch_thirty_eight_adds_direct_advanced_statsmodels_references(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_EIGHT_LEDGER)
        self.assertEqual(ledger["target_count"], 3)
        self.assertEqual(len(ledger["resources"]), 4)
        resources = {resource["id"]: resource for resource in ledger["resources"]}
        expected_resources = {
            "d078-b38-statsmodels-poisson-api": ("https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.Poisson.html", 40),
            "d078-b38-statsmodels-negative-binomial-api": ("https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.NegativeBinomial.html", 40),
            "d078-b38-statsmodels-mnlogit-api": ("https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.MNLogit.html", 50),
            "d078-b38-statsmodels-ordered-model-api": ("https://www.statsmodels.org/stable/generated/statsmodels.miscmodels.ordinal_model.OrderedModel.html", 60),
        }
        self.assertEqual(set(resources), set(expected_resources))
        for resource_id, (url, sequence_order) in expected_resources.items():
            with self.subTest(resource_id=resource_id):
                resource = resources[resource_id]
                self.assertEqual(resource["url"], url)
                self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "advanced", sequence_order))
                self.assertIn("not a guided lesson", resource["sourceProvenance"]["access_terms"])

        graph = {"nodes": [
            {"id": target["node_id"], "label": target["item_name"], "item_key": target["item_key"], "resources": [{"id": "existing-lesson", "mediaType": "course", "sequenceOrder": 10}], "learning_resource_ids": []}
            for target in ledger["targets"]
        ]}
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_EIGHT_LEDGER)
        nodes = {node["id"]: node for node in graph["nodes"]}
        expected_by_node = {
            "domain-item:d078-count-regression": {"d078-b38-statsmodels-poisson-api", "d078-b38-statsmodels-negative-binomial-api"},
            "domain-item:d078-multinomial-logistic-regression": {"d078-b38-statsmodels-mnlogit-api"},
            "domain-item:d078-ordinal-regression": {"d078-b38-statsmodels-ordered-model-api"},
        }
        for node_id, expected_ids in expected_by_node.items():
            with self.subTest(node_id=node_id):
                node = nodes[node_id]
                attached = {resource["id"]: resource for resource in node["resources"]}
                self.assertTrue(expected_ids.issubset(attached))
                self.assertIn("existing-lesson", attached)
                for resource_id in expected_ids:
                    self.assertEqual(attached[resource_id]["mediaType"], "document")
                    self.assertEqual(attached[resource_id]["learningLevel"], "advanced")
                    self.assertTrue(attached[resource_id]["sourceProvenance"]["locator"])

    def test_batch_thirty_eight_terminally_replaces_three_general_statsmodels_indexes(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected = {
            "d078-legacy-resource-a17dad25de421179": [
                "d078-b38-statsmodels-poisson-api",
                "d078-b38-statsmodels-negative-binomial-api",
            ],
            "d078-legacy-resource-c1dbf83c62a9151f": ["d078-b38-statsmodels-mnlogit-api"],
            "d078-legacy-resource-d8270b5710ff9f68": ["d078-b38-statsmodels-ordered-model-api"],
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual((ledger["reviewed_candidate_count"], ledger["open_candidate_count"], ledger["open_unique_url_count"]), (59, 88, 74))
        for candidate_id, replacement_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], replacement_ids)
                self.assertEqual(records[candidate_id]["reviewed_on"], "2026-12-23")
                self.assertTrue(records[candidate_id]["disposition_reason"])

    def test_batch_thirty_nine_adds_logit_and_statsmodels_reference_bundle(self):
        ledger = load_domain_methods_resource_ledger(BATCH_THIRTY_NINE_LEDGER)
        self.assertEqual(ledger["target_count"], 2)
        resources = {resource["id"]: resource for resource in ledger["resources"]}
        self.assertEqual(set(resources), {
            "d078-b39-statsmodels-logit-api",
            "d078-b39-statsmodels-user-guide",
            "d078-b39-statsmodels-forecasting-notebook",
        })
        self.assertEqual(resources["d078-b39-statsmodels-logit-api"]["sequenceOrder"], 70)
        self.assertEqual(resources["d078-b39-statsmodels-user-guide"]["sequenceOrder"], 40)
        self.assertEqual(resources["d078-b39-statsmodels-forecasting-notebook"]["sequenceOrder"], 50)
        self.assertEqual(resources["d078-b39-statsmodels-forecasting-notebook"]["mediaType"], "tutorial")
        self.assertIn("US macrodata", resources["d078-b39-statsmodels-forecasting-notebook"]["sourceProvenance"]["access_terms"])

        graph = {"nodes": [
            {"id": target["node_id"], "label": target["item_name"], "item_key": target["item_key"], "resources": [], "learning_resource_ids": []}
            for target in ledger["targets"]
        ]}
        apply_domain_methods_resource_enrichment(graph, BATCH_THIRTY_NINE_LEDGER)
        nodes = {node["id"]: node for node in graph["nodes"]}
        self.assertEqual(nodes["domain-item:d078-logistic-regression"]["resources"][0]["url"], resources["d078-b39-statsmodels-logit-api"]["url"])
        self.assertEqual(
            {resource["id"] for resource in nodes["domain-item:d078-statsmodels"]["resources"]},
            {"d078-b39-statsmodels-user-guide", "d078-b39-statsmodels-forecasting-notebook"},
        )

    def test_batch_thirty_nine_terminally_disposes_three_user_guide_attachments(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected = {
            "d078-legacy-resource-28493ef65724a62c": ("replaced_by_verified_resource", ["d078-b39-statsmodels-forecasting-notebook"]),
            "d078-legacy-resource-7caaf123e0d63f54": ("replaced_by_verified_resource", ["d078-b39-statsmodels-logit-api"]),
            "d078-legacy-resource-baccf10e7299a8c7": ("promoted_to_typed_resource", ["d078-b39-statsmodels-user-guide"]),
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual((ledger["reviewed_candidate_count"], ledger["open_candidate_count"], ledger["open_unique_url_count"]), (59, 88, 74))
        for candidate_id, (disposition, resource_ids) in expected.items():
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], disposition)
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], resource_ids)
                self.assertEqual(records[candidate_id]["reviewed_on"], "2026-12-23")


    def test_batch_thirty_seven_terminally_replaces_three_jasp_announcement_references(self):
        ledger = json.loads(RESOURCE_REFERENCE_DISPOSITIONS.read_text(encoding="utf-8"))
        expected_candidates = {
            "d078-legacy-resource-10efb614a52145d2",
            "d078-legacy-resource-7648685f78c7cf7e",
            "d078-legacy-resource-9bf258cdf68ac58d",
        }
        records = {row["candidate_id"]: row for row in ledger["records"]}
        for candidate_id in expected_candidates:
            with self.subTest(candidate_id=candidate_id):
                self.assertEqual(records[candidate_id]["disposition"], "replaced_by_verified_resource")
                self.assertEqual(records[candidate_id]["replacement_resource_ids"], ["d078-b37-jasp-statistical-analysis-student-guide-2025"])
                self.assertTrue(records[candidate_id]["disposition_reason"])


if __name__ == "__main__":
    unittest.main()
