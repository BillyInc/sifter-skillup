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
            (BATCH_SEVEN_LEDGER, 27, 6),
            (BATCH_EIGHT_LEDGER, 11, 2),
            (BATCH_NINE_LEDGER, 38, 6),
            (BATCH_TEN_LEDGER, 27, 6),
            (BATCH_ELEVEN_LEDGER, 15, 6),
            (BATCH_TWELVE_LEDGER, 17, 6),
            (BATCH_THIRTEEN_LEDGER, 16, 6),
            (BATCH_FOURTEEN_LEDGER, 14, 6),
            (BATCH_FIFTEEN_LEDGER, 14, 6),
            (BATCH_SIXTEEN_LEDGER, 16, 6),
            (BATCH_SEVENTEEN_LEDGER, 18, 6),
            (BATCH_EIGHTEEN_LEDGER, 18, 6),
            (BATCH_NINETEEN_LEDGER, 34, 5),
            (BATCH_TWENTY_LEDGER, 26, 6),
            (BATCH_TWENTY_ONE_LEDGER, 16, 6),
            (BATCH_TWENTY_THREE_LEDGER, 14, 7),
            (BATCH_TWENTY_FOUR_LEDGER, 14, 4),
            (BATCH_TWENTY_FIVE_LEDGER, 10, 2),
            (BATCH_TWENTY_SIX_LEDGER, 18, 3),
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
        self.assertEqual(len(ledger["resources"]), 27)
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
        self.assertEqual(len(ledger["resources"]), 15)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-networkx-tool": 2,
            "domain-item:d078-nvivo-tool": 2,
            "domain-item:d078-qualitative-approach": 3,
            "domain-item:d078-qualitative-coding-tool": 3,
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
        self.assertEqual(len(ledger["resources"]), 17)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-responsible-research": 2,
            "domain-item:d078-secondary-data": 4,
            "domain-item:d078-social-network-tool": 2,
            "domain-item:d078-spss-tool": 2,
            "domain-item:d078-statistical-tool-choice": 4,
            "domain-item:d078-survey-data-collection-tool": 3,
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
        self.assertEqual(nbs["accessType"], "dynamic")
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
        self.assertEqual(len(ledger["resources"]), 18)
        self.assertTrue(all(target["quality_review_status"] == "closed" for target in ledger["targets"]))
        self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in ledger["resources"]))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in ledger["resources"]))
        self.assertTrue(all("description" not in resource and "explanation" not in resource for resource in ledger["resources"]))

        expected_counts = {
            "domain-item:d078-conversation-analysis": 3,
            "domain-item:d078-critical-discourse-analysis": 3,
            "domain-item:d078-dedoose-tool": 3,
            "domain-item:d078-eviews-tool": 3,
            "domain-item:d078-fisher-exact-test": 3,
            "domain-item:d078-friedman-test": 3,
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
        self.assertIn("dynamic", {resource["accessType"] for resource in resources})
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
        self.assertTrue(all(target["quality_reviewed_on"] == "2026-12-05" for target in ledger["targets"]))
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
                "d078-b24-mirt-dif-video", "d078-b24-mirt-dif-reference",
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
        self.assertTrue(all(target["quality_reviewed_on"] == "2026-12-05" for target in ledger["targets"]))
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


if __name__ == "__main__":
    unittest.main()
