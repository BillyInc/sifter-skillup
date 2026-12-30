from __future__ import annotations

import importlib.util
from pathlib import Path
import unittest


SCRIPT_PATH = Path(__file__).with_name("audit_d078_domain_resource_target_inventory_2026_11_24.py")
SPEC = importlib.util.spec_from_file_location("d078_domain_resource_inventory", SCRIPT_PATH)
assert SPEC and SPEC.loader
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class DomainResourceTargetInventoryTests(unittest.TestCase):
    def test_denominator_contains_domain_items_and_two_introduction_targets(self) -> None:
        inventory = MODULE.build_inventory()
        counts = inventory["counts"]
        self.assertEqual(counts["domain_learning_items_and_methods"], 113)
        self.assertEqual(counts["domain_introduction_targets"], 2)
        self.assertEqual(counts["fixed_domain_target_total"], 115)
        self.assertEqual(counts["domain_context_item_records"], 52)
        self.assertEqual(counts["route_graph_domain_learning_item_nodes"], 112)
        self.assertEqual(counts["crosswalked_context_and_graph_representations"], 51)
        reconciliation = inventory["scope"]["source_reconciliation"]
        self.assertEqual(reconciliation["graph_only_item_targets"], 61)
        self.assertEqual(reconciliation["context_only_item_targets"], 1)

    def test_target_universe_excludes_future_layers(self) -> None:
        inventory = MODULE.build_inventory()
        target_ids = {
            target["target_id"]
            for target in inventory["domain_learning_items"] + inventory["domain_introduction_targets"]
        }
        self.assertFalse(any(target_id.startswith("area-") for target_id in target_ids))
        self.assertFalse(any(target_id.startswith("role-") for target_id in target_ids))
        self.assertEqual(len(target_ids), inventory["counts"]["fixed_domain_target_total"])

    def test_only_explicit_target_reviews_are_declared_quality_closed(self) -> None:
        inventory = MODULE.build_inventory()
        counts = inventory["counts"]
        self.assertEqual(counts["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(counts["items_with_enrichment_ledger_bundles_open"], 0)
        self.assertEqual(counts["items_with_graph_resource_bundles_without_ledger"], 0)

        self.assertEqual(counts["items_with_links_only_needing_bundle_review"], 0)
        self.assertEqual(counts["items_with_canonical_learning_links"], 113)
        self.assertEqual(counts["canonical_learning_link_count"], 319)
        self.assertEqual(counts["items_with_any_existing_resource_evidence"], 113)
        self.assertEqual(counts["items_without_any_existing_resource_evidence"], 0)
        self.assertEqual(counts["quality_closed_targets"], 115)
        self.assertEqual(counts["open_quality_targets"], 0)
        self.assertEqual(inventory["status"], "closed_domain_resource_link_inventory")
        self.assertEqual(counts["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(counts["items_with_enrichment_ledger_bundles_open"], 0)
        self.assertEqual(counts["items_with_graph_resource_bundles_without_ledger"], 0)
        closed = [
            target["target_id"]
            for target in inventory["domain_learning_items"] + inventory["domain_introduction_targets"]
            if target["quality_review_status"] == "closed"
        ]
        self.assertEqual(sorted(closed), sorted([
            "career-context:D078:ai_assisted_and_digital_trace_research_ethics",
            "career-context:D078:d078-agent-based-modeling",
            "career-context:D078:d078-care-for-research-data",
            "career-context:D078:d078-communicate-evidence",
            "career-context:D078:d078-computational-social-research",
            "career-context:D078:d078-evaluate-evidence-and-limits",
            "career-context:D078:d078-excel-data-tool",
            "career-context:D078:d078-spatial-social-analysis",
            "career-context:D078:d078-survey-method",
            "career-context:D078:sampling_recruitment_and_representativeness",
            "career-context:D078:d078-jamovi-tool",
            "career-context:D078:d078-matplotlib-tool",
            "career-context:D078:d078-mesa-tool",
            "career-context:D078:d078-pandas-tool",
            "career-context:D078:d078_jupyter",
            "career-context:D078:d078_scikit_learn",
            "career-context:D078:archival_and_historical_research",
            "career-context:D078:case_study_and_comparative_case_design",
            "career-context:D078:d078-document-analysis",
            "career-context:D078:d078-interviews",
            "career-context:D078:d078-mixed-methods",
            "career-context:D078:d078-observation-ethnography",
            "career-context:D078:d078-networkx-tool",
            "career-context:D078:d078-nvivo-tool",
            "career-context:D078:d078-qualitative-approach",
            "career-context:D078:d078-qualitative-coding-tool",
            "career-context:D078:d078-quantitative-approach",
            "career-context:D078:d078-research-question-design",
            "career-context:D078:d078-responsible-research",
            "career-context:D078:d078-secondary-data",
            "career-context:D078:d078-social-network-tool",
            "career-context:D078:d078-spss-tool",
            "career-context:D078:d078-statistical-tool-choice",
            "career-context:D078:d078-survey-data-collection-tool",
            "career-context:D078:d078-society-and-social-world-knowledge",
            "career-context:D078:d078_python",
            "career-context:D078:d078_statsmodels",
            "career-context:D078:discourse_and_conversation_analysis",
            "career-context:D078:experiments_quasi_experiments_and_causal_inference",
            "career-context:D078:focus_groups_and_workshops",
            "career-context:D078:longitudinal_panel_and_multilevel_data",
            "career-context:D078:measurement_and_operationalisation",
            "career-context:D078:open_science_preregistration_and_reproducibility",
            "career-context:D078:participatory_and_action_research",
            "career-context:D078:pilot_and_cognitive_pretesting",
            "career-context:D078:programme_evaluation_and_theory_of_change",
            "career-context:D078:psychometrics_and_scale_construction",
            "career-context:D078:r_statistical_computing",
            "career-context:D078:reference_and_literature_management",
            "career-context:D078:reliability_validity_and_uncertainty",
            "career-context:D078:stata_quantitative_social_science_workflow",
            "career-context:D078:systematic_and_scoping_evidence_synthesis",
            "route-graph:domain-item:d078-anova-and-repeated-measures",
            "route-graph:domain-item:d078-atlasti-tool",
            "route-graph:domain-item:d078-chi-square-tests",
            "route-graph:domain-item:d078-confirmatory-factor-analysis",
            "route-graph:domain-item:d078-exploratory-factor-analysis",
            "route-graph:domain-item:d078-count-regression",
            "route-graph:domain-item:d078-conversation-analysis",
            "route-graph:domain-item:d078-critical-discourse-analysis",
            "route-graph:domain-item:d078-dedoose-tool",
            "route-graph:domain-item:d078-eviews-tool",
            "route-graph:domain-item:d078-fisher-exact-test",
            "route-graph:domain-item:d078-friedman-test",
            "route-graph:domain-item:d078-huggingface-transformers-tool",
            "route-graph:domain-item:d078-igraph-tool",
            "route-graph:domain-item:d078-jasp-tool",
            "route-graph:domain-item:d078-maxqda-tool",
            "route-graph:domain-item:d078-netlogo-tool",
            "route-graph:domain-item:d078-qualcoder-tool",
            "route-graph:domain-item:d078-nltk-tool",
            "route-graph:domain-item:d078-spacy-tool",
            "route-graph:domain-item:d078-odk-tool",
            "route-graph:domain-item:d078-qualtrics-tool",
            "route-graph:domain-item:d078-sas-stat-tool",
            "route-graph:domain-item:d078-t-tests",
            "route-graph:domain-item:d078-linear-regression-ols",
            "route-graph:domain-item:d078-logistic-regression",
            "route-graph:domain-item:d078-pearson-correlation",
            "route-graph:domain-item:d078-spearman-rank-correlation",
            "route-graph:domain-item:d078-kendall-rank-correlation",
            "route-graph:domain-item:d078-barnard-exact-test",
            "route-graph:domain-item:d078-boschloo-exact-test",
            "route-graph:domain-item:d078-kruskal-wallis-test",
            "route-graph:domain-item:d078-multinomial-logistic-regression",
            "route-graph:domain-item:d078-ordinal-regression",
            "route-graph:domain-item:d078-probit-regression",
            "route-graph:domain-knowledge:graph-theory-concepts-for-networks",
            "route-graph:domain-method:network-analysis",
            "route-graph:domain-method:social-network-analysis",
            "route-graph:domain-item:d078-exponential-random-graph-models",
            "route-graph:domain-item:d078-statnet-ergm-tool",
            "route-graph:domain-item:d078-odd-agent-model-documentation",
            "route-graph:domain-item:d078-scenario-analysis",
            "route-graph:domain-item:d078-item-response-theory",
            "route-graph:domain-item:d078-r-mirt-tool",
            "route-graph:domain-item:d078-reliability-estimation-alpha-omega",
            "route-graph:domain-item:d078-r-psych-tool",
            "route-graph:domain-item:d078-interpretative-phenomenological-analysis",
            "route-graph:domain-item:d078-process-tracing",
            "route-graph:domain-item:d078-llm-assisted-text-construct-measurement",
            "route-graph:domain-item:d078-nlp-and-text-mining",
            "route-graph:domain-item:d078-quanteda-tool",
            "route-graph:domain-item:d078-casevo-tool",
            "route-graph:domain-item:d078-certification-boundaries",
            "route-graph:domain-item:d078-ml-survey-nonresponse-adjustment",
            "route-graph:domain-item:d078-regularized-linear-regression",
            "route-graph:domain-item:d078-sensitivity-and-robustness-analysis",
            "route-graph:domain-item:d078-spatial-autocorrelation-moran-lisa",
            "route-graph:domain-item:d078-spatial-regression-models",
            "route-graph:domain-item:d078-supervised-machine-learning",
            "route-graph:domain-item:d078-tree-ensemble-prediction",
            "route-graph:domain-item:d078-wilcoxon-rank-tests",
            "D078:domain-definition:001",
            "D078:domain-overview:001",
        ]))
        survey = next(
            target for target in inventory["domain_learning_items"]
            if target["target_id"] == "career-context:D078:d078-survey-method"
        )
        self.assertEqual(survey["quality_review_status"], "closed")
        self.assertEqual(survey["quality_reviewed_on"], "2026-11-27")
        self.assertEqual(survey["bundle_status"], "enrichment_ledger_bundle_quality_closed")
        survey_bundle = survey["existing_enrichment_ledger_bundle"]
        self.assertEqual(survey_bundle["bundle_sources"], ["d078_domain_methods_resource_enrichment_2026_11_20.json"])
        self.assertEqual(len(survey_bundle["resources"]), 9)
        self.assertTrue({"book", "video", "tutorial", "document"}.issubset({
            resource["mediaType"] for resource in survey_bundle["resources"]
        }))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in survey_bundle["resources"]))
        spatial = next(
            target for target in inventory["domain_learning_items"]
            if target["target_id"] == "career-context:D078:d078-spatial-social-analysis"
        )
        self.assertEqual(spatial["quality_review_status"], "closed")
        self.assertEqual(spatial["quality_reviewed_on"], "2026-11-27")
        spatial_resources = spatial["existing_enrichment_ledger_bundle"]["resources"]
        self.assertEqual(len(spatial_resources), 10)
        self.assertTrue({"document", "video", "tutorial", "dataset", "book"}.issubset({
            resource["mediaType"] for resource in spatial_resources
        }))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in spatial_resources))
        sampling = next(
            target for target in inventory["domain_learning_items"]
            if target["target_id"] == "career-context:D078:sampling_recruitment_and_representativeness"
        )
        self.assertEqual(sampling["quality_review_status"], "closed")
        self.assertEqual(sampling["quality_reviewed_on"], "2026-11-28")
        sampling_resources = sampling["existing_enrichment_ledger_bundle"]["resources"]
        self.assertEqual(len(sampling_resources), 8)
        self.assertTrue({"book", "video", "course", "practice", "document", "dataset"}.issubset({
            resource["mediaType"] for resource in sampling_resources
        }))
        self.assertTrue(any(resource["region"] == "nigeria" for resource in sampling_resources))
        batch_four = next(
            target for target in inventory["domain_learning_items"]
            if target["target_id"] == "career-context:D078:ai_assisted_and_digital_trace_research_ethics"
        )
        self.assertEqual(batch_four["quality_reviewed_on"], "2026-11-28")
        self.assertEqual(batch_four["existing_enrichment_ledger_bundle"]["bundle_sources"], [
            "d078_domain_methods_resource_enrichment_2026_11_23_batch4.json",
        ])
        self.assertEqual(len(batch_four["existing_enrichment_ledger_bundle"]["resources"]), 6)
        self.assertTrue(any(
            resource["id"] == "d078-method4-nigeria-gaid-2025"
            for resource in batch_four["existing_enrichment_ledger_bundle"]["resources"]
        ))
        data_target = next(
            target for target in inventory["domain_learning_items"]
            if target["target_id"] == "career-context:D078:d078-care-for-research-data"
        )
        self.assertEqual(len(data_target["existing_enrichment_ledger_bundle"]["resources"]), 9)
        self.assertTrue(any(
            resource["id"] == "d078-method4-data-ukds-workshop-video"
            for resource in data_target["existing_enrichment_ledger_bundle"]["resources"]
        ))
        self.assertTrue(all(
            "rationale" not in resource
            for target in inventory["domain_learning_items"]
            for resource in target["canonical_learning_links"]
        ))
        self.assertTrue(all(
            target["bundle_status"] in {
                "enrichment_ledger_bundle_requires_quality_audit",
                "enrichment_ledger_bundle_quality_closed",
            }
            for target in inventory["domain_learning_items"]
            if target["existing_enrichment_ledger_bundle"] is not None
        ))

    def test_introduction_targets_use_only_definition_and_single_overview(self) -> None:
        inventory = MODULE.build_inventory()
        targets = inventory["domain_introduction_targets"]
        self.assertEqual({target["target_id"] for target in targets}, {
            "D078:domain-definition:001",
            "D078:domain-overview:001",
        })
        self.assertTrue(all(target["target_bundle_present"] for target in targets))
        self.assertTrue(all(target["resource_ids"] for target in targets))
        self.assertEqual(inventory["counts"]["introduction_targets_with_bundles"], 2)

    def test_batch_six_fills_previous_no_evidence_targets(self) -> None:
        inventory = MODULE.build_inventory()
        empty_targets = {
            target["target_id"]
            for target in inventory["domain_learning_items"]
            if target["bundle_status"] == "no_current_resource_evidence"
        }
        self.assertEqual(empty_targets, set())

    def test_batch_seven_runtime_projection_attaches_to_one_canonical_context_target(self) -> None:
        inventory = MODULE.build_inventory()
        target = next(
            target for target in inventory["domain_learning_items"]
            if target["canonical_item_key"] == "d078-society-and-social-world-knowledge"
        )
        self.assertEqual(target["target_id"], "career-context:D078:d078-society-and-social-world-knowledge")
        self.assertIn(
            "runtime-item:domain:d078:d078-society-and-social-world-knowledge",
            target["source_target_ids"]["runtime_projection_node_ids"],
        )
        self.assertTrue(target["existing_enrichment_ledger_bundle"])
        self.assertEqual(target["existing_enrichment_ledger_bundle"]["bundle_sources"], [
            "d078_domain_methods_resource_enrichment_2026_11_25_batch7.json",
            "d078_domain_methods_resource_enrichment_2026_12_02_batch13.json",
        ])
        self.assertEqual(len(inventory["domain_learning_items"]), 113)

    def test_batch_eight_bundles_two_existing_targets_without_expanding_scope(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        for target_id in (
            "career-context:D078:d078-excel-data-tool",
            "route-graph:domain-item:d078-certification-boundaries",
        ):
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                expected_sources = ["d078_domain_methods_resource_enrichment_2026_11_26_batch8.json"]
                if "certification-boundaries" in target_id:
                    expected_sources.append("d078_domain_methods_resource_enrichment_2026_12_06_batch27.json")
                self.assertEqual(target["existing_enrichment_ledger_bundle"]["bundle_sources"], expected_sources)
                expected_status = "enrichment_ledger_bundle_quality_closed"
                self.assertEqual(target["bundle_status"], expected_status)
        certification = targets_by_id["route-graph:domain-item:d078-certification-boundaries"]
        certification_resource_ids = certification["existing_enrichment_ledger_bundle"]["resource_ids"]
        self.assertIn("d078-cert-trree-module2", certification_resource_ids)
        self.assertIn("d078-cert-trree-module3", certification_resource_ids)
        self.assertNotIn("d078-cert-nhrec-trree-guidance", certification_resource_ids)
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)

    def test_batch_nine_adds_only_six_existing_tool_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        batch_nine_targets = {
            "career-context:D078:d078-jamovi-tool": 7,
            "career-context:D078:d078-matplotlib-tool": 6,
            "career-context:D078:d078-mesa-tool": 7,
            "career-context:D078:d078-pandas-tool": 6,
            "career-context:D078:d078_jupyter": 5,
            "career-context:D078:d078_scikit_learn": 7,
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(sum(batch_nine_targets.values()), 38)
        for target_id, expected_resource_count in batch_nine_targets.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertEqual(bundle["bundle_sources"], [
                    "d078_domain_methods_resource_enrichment_2026_12_01_batch9.json",
                ])
                self.assertEqual(len(bundle["resources"]), expected_resource_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertEqual(target["quality_reviewed_on"], "2026-12-01")
                sequence = [resource["sequenceOrder"] for resource in bundle["resources"]]
                self.assertEqual(sequence, sorted(sequence))
        archive = targets_by_id["career-context:D078:archival_and_historical_research"]
        archive_resources = {resource["id"]: resource for resource in archive["existing_enrichment_ledger_bundle"]["resources"]}
        archive_catalogue = archive_resources["d078-method2-nigeria-archives"]
        self.assertEqual(
            archive_catalogue["url"],
            "https://nationalarchivesofnigeria.org/index.php/informationobject/browse?sf_culture=en&sort=title&sortDir=asc",
        )
        self.assertEqual(archive_catalogue["accessType"], "free")
        self.assertIn("public visitors do not need to log in", archive_catalogue["delivery"])
        self.assertIn("item-level access and reproduction conditions may differ", archive_catalogue["delivery"].casefold())
        document_analysis = targets_by_id["career-context:D078:d078-document-analysis"]
        document_resources = {resource["id"]: resource for resource in document_analysis["existing_enrichment_ledger_bundle"]["resources"]}
        archives_catalogue = document_resources["d078-b21-nigeria-archives"]
        self.assertEqual(archives_catalogue["accessType"], "free")
        self.assertEqual(archives_catalogue["mediaType"], "webpage")
        self.assertEqual(archives_catalogue["url"], archive_catalogue["url"])
        self.assertIn("public visitors do not need to log in", archives_catalogue["delivery"])
        self.assertIn("item-level access and reproduction conditions may differ", archives_catalogue["delivery"].casefold())
        interview = targets_by_id["career-context:D078:d078-interviews"]
        interview_resources = {resource["id"]: resource for resource in interview["existing_enrichment_ledger_bundle"]["resources"]}
        self.assertEqual(
            interview_resources["d078-method-ukds-interview-methods"]["url"],
            "https://ukdataservice.ac.uk/app/uploads/teachingresourceinterviewmethods.pdf",
        )

    def test_batch_ten_adds_only_six_existing_method_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:archival_and_historical_research": 8,
            "career-context:D078:case_study_and_comparative_case_design": 10,
            "career-context:D078:d078-document-analysis": 11,
            "career-context:D078:d078-interviews": 11,
            "career-context:D078:d078-mixed-methods": 12,
            "career-context:D078:d078-observation-ethnography": 15,
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_resource_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                previous_source = (
                    "d078_domain_methods_resource_enrichment_2026_11_20.json"
                    if target_id.endswith(":d078-interviews") or target_id.endswith(":d078-mixed-methods")
                    else "d078_domain_methods_resource_enrichment_2026_11_23.json"
                )
                expected_sources = [
                    previous_source,
                    "d078_domain_methods_resource_enrichment_2026_12_01_batch10.json",
                ]
                if target_id != "career-context:D078:archival_and_historical_research":
                    expected_sources.append("d078_domain_methods_resource_enrichment_2026_12_04_batch21.json")
                self.assertEqual(bundle["bundle_sources"], expected_sources)
                self.assertEqual(len(bundle["resources"]), expected_resource_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertEqual(
                    target["quality_reviewed_on"],
                    "2026-12-04" if target_id != "career-context:D078:archival_and_historical_research" else "2026-12-01",
                )

    def test_batch_eleven_closes_six_existing_method_and_tool_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:d078-networkx-tool": 6,
            "career-context:D078:d078-nvivo-tool": 2,
            "career-context:D078:d078-qualitative-approach": 12,
            "career-context:D078:d078-qualitative-coding-tool": 3,
            "career-context:D078:d078-quantitative-approach": 10,
            "career-context:D078:d078-research-question-design": 6,
        }
        self.assertEqual(sum(expected_resources.values()), 39)
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                expected_sources = {
                    "career-context:D078:d078-networkx-tool": [
                        "d078_domain_methods_resource_enrichment_2026_11_25_batch6.json",
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                    ],
                    "career-context:D078:d078-nvivo-tool": [
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                    ],
                    "career-context:D078:d078-qualitative-approach": [
                        "d078_domain_methods_resource_enrichment_2026_11_20.json",
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                        "d078_domain_methods_resource_enrichment_2026_12_04_batch21.json",
                    ],
                    "career-context:D078:d078-qualitative-coding-tool": [
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                    ],
                    "career-context:D078:d078-quantitative-approach": [
                        "d078_domain_methods_resource_enrichment_2026_11_20.json",
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                    ],
                    "career-context:D078:d078-research-question-design": [
                        "d078_domain_methods_resource_enrichment_2026_11_23_batch5.json",
                        "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
                    ],
                }
                self.assertTrue(set(expected_sources[target_id]).issubset(bundle["bundle_sources"]))
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                expected_review_date = (
                    "2026-12-04" if target_id == "career-context:D078:d078-qualitative-approach" else "2026-12-01"
                )
                self.assertGreaterEqual(target["quality_reviewed_on"], expected_review_date)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                if target_id.endswith(("qualitative-approach", "quantitative-approach", "research-question-design")):
                    self.assertTrue(any(resource["region"] == "nigeria" for resource in bundle["resources"]))

    def test_batch_twelve_closes_six_existing_domain_item_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:d078-responsible-research": 8,
            "career-context:D078:d078-secondary-data": 8,
            "career-context:D078:d078-social-network-tool": 8,
            "career-context:D078:d078-spss-tool": 4,
            "career-context:D078:d078-statistical-tool-choice": 8,
            "career-context:D078:d078-survey-data-collection-tool": 6,
        }
        self.assertEqual(sum(expected_resources.values()), 42)
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                expected_source = (
                    "d078_domain_methods_resource_enrichment_2026_12_17_batch30.json"
                    if target_id == "career-context:D078:d078-spss-tool"
                    else "d078_domain_methods_resource_enrichment_2026_12_01_batch12.json"
                )
                self.assertIn(expected_source, bundle["bundle_sources"])
                self.assertEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                expected_review_date = "2026-12-19" if target_id == "career-context:D078:d078-spss-tool" else "2026-12-01"
                self.assertGreaterEqual(target["quality_reviewed_on"], expected_review_date)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        for target_id in (
            "career-context:D078:d078-responsible-research",
            "career-context:D078:d078-secondary-data",
        ):
            self.assertTrue(any(
                resource["region"] == "nigeria"
                for resource in targets_by_id[target_id]["existing_enrichment_ledger_bundle"]["resources"]
            ))

    def test_batch_thirteen_closes_six_existing_domain_item_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:d078-society-and-social-world-knowledge": 7,
            "career-context:D078:d078_python": 4,
            "career-context:D078:d078_statsmodels": 3,
            "career-context:D078:discourse_and_conversation_analysis": 8,
            "career-context:D078:experiments_quasi_experiments_and_causal_inference": 7,
            "career-context:D078:focus_groups_and_workshops": 7,
        }
        self.assertEqual(sum(expected_resources.values()), 36)
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                expected_source = (
                    "d078_domain_methods_resource_enrichment_2026_12_20_batch36.json"
                    if target_id == "career-context:D078:d078_python"
                    else "d078_domain_methods_resource_enrichment_2026_12_02_batch13.json"
                )
                self.assertIn(expected_source, bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                expected_review_date = "2026-12-20" if target_id == "career-context:D078:d078_python" else "2026-12-02"
                self.assertGreaterEqual(target["quality_reviewed_on"], expected_review_date)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        society = targets_by_id["career-context:D078:d078-society-and-social-world-knowledge"]
        self.assertTrue(any(resource["region"] == "nigeria" for resource in society["existing_enrichment_ledger_bundle"]["resources"]))

    def test_batch_fourteen_closes_six_existing_domain_item_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:longitudinal_panel_and_multilevel_data": 5,
            "career-context:D078:measurement_and_operationalisation": 6,
            "career-context:D078:open_science_preregistration_and_reproducibility": 8,
            "career-context:D078:participatory_and_action_research": 7,
            "career-context:D078:pilot_and_cognitive_pretesting": 8,
            "career-context:D078:programme_evaluation_and_theory_of_change": 7,
        }
        self.assertEqual(sum(expected_resources.values()), 41)
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertEqual(bundle["bundle_sources"][-1], "d078_domain_methods_resource_enrichment_2026_12_02_batch14.json")
                self.assertEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-02")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        for target_id in (
            "career-context:D078:open_science_preregistration_and_reproducibility",
            "career-context:D078:participatory_and_action_research",
            "career-context:D078:pilot_and_cognitive_pretesting",
            "career-context:D078:programme_evaluation_and_theory_of_change",
        ):
            self.assertTrue(any(
                resource["region"] == "nigeria"
                for resource in targets_by_id[target_id]["existing_enrichment_ledger_bundle"]["resources"]
            ))

    def test_batch_fifteen_closes_six_existing_software_methods_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "career-context:D078:psychometrics_and_scale_construction": 6,
            "career-context:D078:r_statistical_computing": 4,
            "career-context:D078:reference_and_literature_management": 6,
            "career-context:D078:reliability_validity_and_uncertainty": 6,
            "career-context:D078:stata_quantitative_social_science_workflow": 3,
            "career-context:D078:systematic_and_scoping_evidence_synthesis": 8,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                expected_source = (
                    "d078_domain_methods_resource_enrichment_2026_12_19_batch35.json"
                    if target_id == "career-context:D078:r_statistical_computing"
                    else "d078_domain_methods_resource_enrichment_2026_12_20_batch36.json"
                    if target_id == "career-context:D078:d078_python"
                    else "d078_domain_methods_resource_enrichment_2026_12_02_batch15.json"
                )
                self.assertIn(expected_source, bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                expected_review_date = (
                    "2026-12-19" if target_id == "career-context:D078:r_statistical_computing"
                    else "2026-12-20" if target_id == "career-context:D078:d078_python"
                    else "2026-12-02"
                )
                self.assertGreaterEqual(target["quality_reviewed_on"], expected_review_date)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        for target_id in (
            "career-context:D078:r_statistical_computing",
            "career-context:D078:stata_quantitative_social_science_workflow",
        ):
            self.assertTrue(any(
                resource["region"] == "nigeria"
                for resource in targets_by_id[target_id]["existing_enrichment_ledger_bundle"]["resources"]
            ))

    def test_batch_sixteen_closes_six_existing_statistics_and_software_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "route-graph:domain-item:d078-anova-and-repeated-measures": 3,
            "route-graph:domain-item:d078-atlasti-tool": 3,
            "route-graph:domain-item:d078-chi-square-tests": 2,
            "route-graph:domain-item:d078-confirmatory-factor-analysis": 2,
            "route-graph:domain-item:d078-exploratory-factor-analysis": 3,
            "route-graph:domain-item:d078-count-regression": 3,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_02_batch16.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-02")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)

    def test_batch_eighteen_closes_six_existing_software_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "route-graph:domain-item:d078-huggingface-transformers-tool": 3,
            "route-graph:domain-item:d078-igraph-tool": 8,
            "route-graph:domain-item:d078-jasp-tool": 3,
            "route-graph:domain-item:d078-maxqda-tool": 3,
            "route-graph:domain-item:d078-netlogo-tool": 3,
            "route-graph:domain-item:d078-qualcoder-tool": 3,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_03_batch18.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-03")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)

    def test_batch_nineteen_closes_five_existing_software_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "route-graph:domain-item:d078-nltk-tool": 6,
            "route-graph:domain-item:d078-spacy-tool": 6,
            "route-graph:domain-item:d078-odk-tool": 9,
            "route-graph:domain-item:d078-qualtrics-tool": 7,
            "route-graph:domain-item:d078-sas-stat-tool": 7,
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                expected_sources = [
                    "d078_domain_methods_resource_enrichment_2026_12_03_batch19.json",
                ]
                if target_id == "route-graph:domain-item:d078-spacy-tool":
                    expected_sources.append("d078_domain_methods_resource_enrichment_2026_12_24_batch44.json")
                self.assertEqual(bundle["bundle_sources"], expected_sources)
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                expected_reviewed_on = "2026-12-24" if target_id == "route-graph:domain-item:d078-spacy-tool" else "2026-12-03"
                self.assertEqual(target["quality_reviewed_on"], expected_reviewed_on)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertTrue(all("delivery" not in resource for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)

    def test_batch_twenty_closes_six_existing_statistical_method_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "route-graph:domain-item:d078-t-tests": 7,
            "route-graph:domain-item:d078-linear-regression-ols": 4,
            "route-graph:domain-item:d078-logistic-regression": 6,
            "route-graph:domain-item:d078-pearson-correlation": 6,
            "route-graph:domain-item:d078-spearman-rank-correlation": 6,
            "route-graph:domain-item:d078-kendall-rank-correlation": 4,
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_04_batch20.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-04")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertTrue(all("delivery" not in resource for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 3)


    def test_batch_seventeen_closes_six_existing_methods_and_tools_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resources = {
            "route-graph:domain-item:d078-conversation-analysis": 3,
            "route-graph:domain-item:d078-critical-discourse-analysis": 3,
            "route-graph:domain-item:d078-dedoose-tool": 3,
            "route-graph:domain-item:d078-eviews-tool": 3,
            "route-graph:domain-item:d078-fisher-exact-test": 3,
            "route-graph:domain-item:d078-friedman-test": 3,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, expected_count in expected_resources.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_02_batch17.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-02")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))

    def test_batch_twenty_one_adds_links_without_changing_the_fixed_domain_closure_count(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_additions = {
            "career-context:D078:case_study_and_comparative_case_design": {"d078-b21-case-study-bennett-playlist", "d078-b21-nigeria-archives"},
            "career-context:D078:d078-document-analysis": {"d078-b21-document-analysis-bowen-pdf", "d078-b21-content-analysis-corrigall-video", "d078-b21-nigeria-archives"},
            "career-context:D078:d078-interviews": {"d078-b21-interview-probing-video", "d078-b21-interview-probing-tactics-video"},
            "career-context:D078:d078-mixed-methods": {"d078-b21-mixed-methods-uva-mixing", "d078-b21-mixed-methods-uva-design", "d078-b21-mixed-methods-nih-best-practices"},
            "career-context:D078:d078-observation-ethnography": {"d078-b21-observation-ethnography-uva-intro", "d078-b21-observation-participant-uva", "d078-b21-observation-field-notes", "d078-b21-observation-interpretation"},
            "career-context:D078:d078-qualitative-approach": {"d078-b21-qual-writing-uva", "d078-b21-qual-ethics-uva", "d078-b21-qual-research-ethics-noun"},
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        for target_id, added_ids in expected_additions.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_04_batch21.json", bundle["bundle_sources"])
                self.assertTrue(added_ids.issubset({resource["id"] for resource in bundle["resources"]}))
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)

    def test_batch_twenty_two_closes_six_open_quantitative_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_additions = {
            "route-graph:domain-item:d078-barnard-exact-test": {"d078-b22-barnard-nbi-note", "d078-b22-barnard-course-video", "d078-b22-exact-r-manual"},
            "route-graph:domain-item:d078-boschloo-exact-test": {"d078-b22-boschloo-infercalcr-tutorial", "d078-b22-exact-r-manual"},
            "route-graph:domain-item:d078-kruskal-wallis-test": {"d078-b22-kruskal-umd-course", "d078-b22-kruskal-umd-video", "d078-b22-kruskal-foltz-video", "d078-b22-kruskal-northampton-video"},
            "route-graph:domain-item:d078-multinomial-logistic-regression": {"d078-b22-multinomial-ncrm-course", "d078-b22-multinomial-ncrm-video-1", "d078-b22-multinomial-ncrm-video-2", "d078-b22-multinomial-ncrm-workshop"},
            "route-graph:domain-item:d078-ordinal-regression": {"d078-b22-ordinal-ncrm-course", "d078-b22-ordinal-ncrm-video-1", "d078-b22-ordinal-ncrm-video-2", "d078-b22-ordinal-ncrm-video-3", "d078-b22-ordinal-ncrm-workshop"},
            "route-graph:domain-item:d078-probit-regression": {"d078-b22-probit-stata-webinar", "d078-b22-probit-stata-continuous-video", "d078-b22-probit-stata-categorical-video", "d078-b22-probit-ucla-worked-example"},
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, added_ids in expected_additions.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_04_batch22.json", bundle["bundle_sources"])
                self.assertTrue(added_ids.issubset({resource["id"] for resource in bundle["resources"]}))
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-04")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)

    def test_batch_twenty_three_closes_seven_network_and_simulation_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resource_counts = {
            "route-graph:domain-knowledge:graph-theory-concepts-for-networks": 7,
            "route-graph:domain-method:network-analysis": 9,
            "route-graph:domain-method:social-network-analysis": 10,
            "route-graph:domain-item:d078-exponential-random-graph-models": 4,
            "route-graph:domain-item:d078-statnet-ergm-tool": 4,
            "route-graph:domain-item:d078-odd-agent-model-documentation": 2,
            "route-graph:domain-item:d078-scenario-analysis": 6,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles_open"], 0)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, expected_count in expected_resource_counts.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_04_batch23.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-04")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        sna_bundle = targets_by_id["route-graph:domain-method:social-network-analysis"]["existing_enrichment_ledger_bundle"]
        self.assertTrue(any(resource.get("region") == "nigeria" for resource in sna_bundle["resources"]))

    def test_batch_thirty_seven_adds_shared_jasp_guide_to_three_rank_test_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_counts = {
            "route-graph:domain-item:d078-kruskal-wallis-test": 5,
            "route-graph:domain-item:d078-friedman-test": 4,
            "route-graph:domain-item:d078-wilcoxon-rank-tests": 6,
        }
        for target_id, expected_count in expected_counts.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_22_batch37.json", bundle["bundle_sources"])
                resources = {resource["id"]: resource for resource in bundle["resources"]}
                self.assertGreaterEqual(len(resources), expected_count)
                guide = resources["d078-b37-jasp-statistical-analysis-student-guide-2025"]
                self.assertEqual(guide["mediaType"], "document")
                self.assertEqual(guide["learningLevel"], "intermediate")
                self.assertEqual(guide["sequenceOrder"], 60)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertEqual(target["quality_reviewed_on"], "2026-12-24")
                self.assertTrue(guide["sourceProvenance"].get("locator"))

    def test_batch_thirty_eight_adds_direct_statsmodels_docs_after_lessons(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected = {
            "route-graph:domain-item:d078-count-regression": {
                "d078-b38-statsmodels-poisson-api": 40,
                "d078-b38-statsmodels-negative-binomial-api": 40,
            },
            "route-graph:domain-item:d078-multinomial-logistic-regression": {
                "d078-b38-statsmodels-mnlogit-api": 50,
            },
            "route-graph:domain-item:d078-ordinal-regression": {
                "d078-b38-statsmodels-ordered-model-api": 60,
            },
        }
        for target_id, expected_resources in expected.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_23_batch38.json", bundle["bundle_sources"])
                resources = {resource["id"]: resource for resource in bundle["resources"]}
                for resource_id, sequence_order in expected_resources.items():
                    resource = resources[resource_id]
                    self.assertEqual(resource["mediaType"], "document")
                    self.assertEqual(resource["learningLevel"], "advanced")
                    self.assertEqual(resource["sequenceOrder"], sequence_order)
                    self.assertTrue(resource["sourceProvenance"].get("locator"))
                self.assertEqual(target["quality_review_status"], "closed")

    def test_batch_thirty_nine_adds_direct_logit_and_statsmodels_topics(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected = {
            "route-graph:domain-item:d078-logistic-regression": {
                "d078-b39-statsmodels-logit-api": ("document", "advanced", 70),
            },
            "career-context:D078:d078_statsmodels": {
                "d078-b39-statsmodels-user-guide": ("document", "advanced", 40),
                "d078-b39-statsmodels-forecasting-notebook": ("tutorial", "intermediate", 50),
            },
        }
        for target_id, expected_resources in expected.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_23_batch39.json", bundle["bundle_sources"])
                resources = {resource["id"]: resource for resource in bundle["resources"]}
                for resource_id, expected_metadata in expected_resources.items():
                    resource = resources[resource_id]
                    self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), expected_metadata)
                    self.assertTrue(resource["sourceProvenance"].get("locator"))

    def test_batch_twenty_four_closes_four_psychometrics_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_additions = {
            "route-graph:domain-item:d078-item-response-theory": {
                "d078-b24-irt-interactive-tutorial", "d078-b24-irt-iowa-lecture",
                "d078-b24-irt-grm-r-tutorial", "d078-b24-noun-mirt-study",
                "d078-b24-mirt-dif-video", "d078-b24-mirt-cran-package",
                "d078-b24-mirt-reference", "d078-b24-mirt-dif-reference",
            },
            "route-graph:domain-item:d078-r-mirt-tool": {
                "d078-b24-irt-grm-r-tutorial", "d078-b24-noun-mirt-study",
                "d078-b24-mirt-dif-video", "d078-b24-mirt-cran-package",
                "d078-b24-mirt-reference", "d078-b24-mirt-dif-reference",
            },
            "route-graph:domain-item:d078-reliability-estimation-alpha-omega": {
                "d078-b24-reliability-flora-omega", "d078-b24-reliability-r-video",
                "d078-b24-nigeria-language-validation", "d078-b24-psych-reference-manual",
            },
            "route-graph:domain-item:d078-r-psych-tool": {
                "d078-b24-psych-cran-package", "d078-b24-psych-scoring-vignette",
                "d078-b24-psych-reference-manual",
            },
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, added_ids in expected_additions.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_05_batch24.json", bundle["bundle_sources"])
                self.assertTrue(added_ids.issubset({resource["id"] for resource in bundle["resources"]}))
                self.assertEqual(target["quality_review_status"], "closed")
                expected_reviewed_on = (
                    "2026-12-24" if target_id == "route-graph:domain-item:d078-item-response-theory"
                    else "2026-12-28" if target_id in {
                        "route-graph:domain-item:d078-r-mirt-tool",
                        "route-graph:domain-item:d078-r-psych-tool",
                    }
                    else "2026-12-05"
                )
                self.assertEqual(target["quality_reviewed_on"], expected_reviewed_on)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)
        for target_id in (
            "route-graph:domain-item:d078-item-response-theory",
            "route-graph:domain-item:d078-r-mirt-tool",
            "route-graph:domain-item:d078-reliability-estimation-alpha-omega",
        ):
            target = targets_by_id[target_id]
            self.assertTrue(any(resource.get("region") == "nigeria" for resource in target["existing_enrichment_ledger_bundle"]["resources"]))

    def test_batch_twenty_five_closes_ipa_and_process_tracing_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_additions = {
            "route-graph:domain-item:d078-interpretative-phenomenological-analysis": {
                "d078-b25-ipa-birkbeck-intro", "d078-b25-ipa-apa-webinar",
                "d078-b25-ipa-sample-chapter", "d078-b25-ipa-nigeria-case",
            },
            "route-graph:domain-item:d078-process-tracing": {
                "d078-b25-process-collier-article", "d078-b25-process-collier-exercises",
                "d078-b25-process-ricks-liu-guide", "d078-b25-process-ricks-liu-appendix",
                "d078-b25-process-gothenburg-video", "d078-b25-process-nigeria-thesis",
            },
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, added_ids in expected_additions.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_05_batch25.json", bundle["bundle_sources"])
                self.assertTrue(added_ids.issubset({resource["id"] for resource in bundle["resources"]}))
                self.assertEqual(target["quality_review_status"], "closed")
                expected_reviewed_on = "2026-12-28" if target_id == "route-graph:domain-item:d078-interpretative-phenomenological-analysis" else "2026-12-05"
                self.assertEqual(target["quality_reviewed_on"], expected_reviewed_on)
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)
                self.assertTrue(any(resource.get("region") == "nigeria" for resource in bundle["resources"]))

    def test_batch_twenty_six_closes_llm_nlp_and_quanteda_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_additions = {
            "route-graph:domain-item:d078-llm-assisted-text-construct-measurement": {
                "d078-b26-llm-scalar-paper", "d078-b26-llm-scalar-video",
                "d078-b26-llm-evaluation-primer", "d078-b26-llm-primer-replication",
                "d078-b26-codebook-llms-paper", "d078-b26-psychometric-nlp-evaluation",
                "d078-b26-naijasenti-paper", "d078-b26-naijasenti-data",
            },
            "route-graph:domain-item:d078-nlp-and-text-mining": {
                "d078-b26-text-mining-r-book", "d078-b26-text-analysis-basics-video",
                "d078-b26-sklearn-text-features", "d078-b26-hf-transformer-pipelines",
                "d078-b26-naijasenti-paper", "d078-b26-naijasenti-data",
            },
            "route-graph:domain-item:d078-quanteda-tool": {
                "d078-b26-quanteda-quickstart", "d078-b26-quanteda-cran",
                "d078-b26-quanteda-tutorials", "d078-b26-quanteda-qstep-guide",
                "d078-b26-quanteda-video", "d078-b26-quanteda-joss-paper",
                "d078-b26-naijasenti-data",
            },
        }
        self.assertEqual(inventory["counts"]["fixed_domain_target_total"], 115)
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, added_ids in expected_additions.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_05_batch26.json", bundle["bundle_sources"])
                self.assertTrue(added_ids.issubset({resource["id"] for resource in bundle["resources"]}))
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertEqual(target["quality_reviewed_on"], "2026-12-28")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in bundle["resources"]}), 2)
                self.assertTrue(any(resource.get("region") == "nigeria" for resource in bundle["resources"]))

    def test_batch_twenty_three_closes_seven_network_and_simulation_targets(self) -> None:
        inventory = MODULE.build_inventory()
        targets_by_id = {target["target_id"]: target for target in inventory["domain_learning_items"]}
        expected_resource_counts = {
            "route-graph:domain-knowledge:graph-theory-concepts-for-networks": 7,
            "route-graph:domain-method:network-analysis": 9,
            "route-graph:domain-method:social-network-analysis": 10,
            "route-graph:domain-item:d078-exponential-random-graph-models": 4,
            "route-graph:domain-item:d078-statnet-ergm-tool": 4,
            "route-graph:domain-item:d078-odd-agent-model-documentation": 2,
            "route-graph:domain-item:d078-scenario-analysis": 6,
        }
        self.assertEqual(inventory["counts"]["quality_closed_targets"], 115)
        self.assertEqual(inventory["counts"]["open_quality_targets"], 0)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles"], 113)
        self.assertEqual(inventory["counts"]["items_with_enrichment_ledger_bundles_open"], 0)
        self.assertEqual(inventory["counts"]["items_with_graph_resource_bundles_without_ledger"], 0)
        for target_id, expected_count in expected_resource_counts.items():
            with self.subTest(target_id=target_id):
                target = targets_by_id[target_id]
                bundle = target["existing_enrichment_ledger_bundle"]
                self.assertIn("d078_domain_methods_resource_enrichment_2026_12_04_batch23.json", bundle["bundle_sources"])
                self.assertGreaterEqual(len(bundle["resources"]), expected_count)
                self.assertEqual(target["quality_review_status"], "closed")
                self.assertGreaterEqual(target["quality_reviewed_on"], "2026-12-04")
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in bundle["resources"]))
                self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle["resources"]))
        sna_bundle = targets_by_id["route-graph:domain-method:social-network-analysis"]["existing_enrichment_ledger_bundle"]
        self.assertTrue(any(resource.get("region") == "nigeria" for resource in sna_bundle["resources"]))

    def test_current_batches_45_through_52_are_in_the_domain_inventory(self) -> None:
        inventory = MODULE.build_inventory()
        source_ledgers = inventory["source_ledgers"]
        for batch_number in range(45, 53):
            self.assertTrue(any(f"batch{batch_number}.json" in path for path in source_ledgers))
        reconciliation = inventory["scope"]["source_reconciliation"]
        self.assertEqual(reconciliation["non_domain_resource_bundles_in_shared_ledgers"], 9)
        self.assertTrue(all(
            node_id.startswith("area_")
            for node_id in reconciliation["non_domain_resource_bundle_node_ids"]
        ))
        target = next(
            row for row in inventory["domain_learning_items"]
            if "d078-dedoose-tool" in row["target_id"]
        )
        self.assertIn(
            "d078-b52-dedoose-platform-trial",
            target["existing_enrichment_ledger_bundle"]["resource_ids"],
        )
        maxqda_target = next(
            row for row in inventory["domain_learning_items"]
            if "d078-maxqda-tool" in row["target_id"]
        )
        self.assertIn(
            "d078-b52-maxqda-platform-trial",
            maxqda_target["existing_enrichment_ledger_bundle"]["resource_ids"],
        )


if __name__ == "__main__":
    unittest.main()

