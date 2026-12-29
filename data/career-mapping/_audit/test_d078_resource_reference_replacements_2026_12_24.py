from __future__ import annotations

import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
DISPOSITION_PATH = ROOT / "data/career-mapping/_audit/D078_RESOURCE_REFERENCE_DISPOSITIONS_2026_12_18.json"
PROJECTION_PATH = ROOT / "src/data/d078MethodAwareUiData.json"


class D078ResourceReferenceReplacementTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ledger = json.loads(DISPOSITION_PATH.read_text(encoding="utf-8"))
        cls.records = {row["candidate_id"]: row for row in cls.ledger["records"]}
        cls.projection = json.loads(PROJECTION_PATH.read_text(encoding="utf-8"))

    def test_cbn_storefront_is_replaced_by_attached_learning_materials(self) -> None:
        row = self.records["d078-legacy-resource-1cc4f92873fe7da4"]
        self.assertEqual(row["disposition"], "replaced_by_verified_resource")
        self.assertEqual(row["replacement_resource_ids"], [
            "d078-area-econ-nbs-labour-survey-video",
            "d078-area-econ-dime-handbook",
        ])
        node = self.projection["nodes_by_id"][row["node_id"]]
        attached_ids = {resource["id"] for resource in node["resources"]}
        self.assertTrue(set(row["replacement_resource_ids"]).issubset(attached_ids))
        self.assertIn("not instruction", row["disposition_reason"])

    def test_eviews_help_chapter_is_promoted_to_direct_typed_material(self) -> None:
        row = self.records["d078-legacy-resource-46da6eb13ee21369"]
        resource_id = "d078-area-econ-eviews-time-series-regression-guide"
        self.assertEqual(row["disposition"], "promoted_to_typed_resource")
        self.assertEqual(row["replacement_resource_ids"], [resource_id])
        node = self.projection["nodes_by_id"][row["node_id"]]
        resource = next(item for item in node["resources"] if item["id"] == resource_id)
        self.assertEqual(resource["url"], row["url"])
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "intermediate", 45))

    def test_no_reference_remains_excluded_and_counts_reconcile(self) -> None:
        self.assertFalse(any(row["disposition"] == "excluded_nonlearning_reference" for row in self.ledger["records"]))
        self.assertEqual((self.ledger["candidate_count"], self.ledger["reviewed_candidate_count"], self.ledger["open_candidate_count"]), (148, 148, 0))
        self.assertEqual((self.ledger["unique_url_count"], self.ledger["open_unique_url_count"]), (97, 0))

    def test_every_terminal_reference_has_attached_resource_evidence(self) -> None:
        terminal = {"promoted_to_typed_resource", "replaced_by_verified_resource", "duplicate_of_typed_resource"}
        open_rows = [row["candidate_id"] for row in self.ledger["records"] if row["disposition"] not in terminal]
        self.assertEqual(open_rows, [])
        for row in self.ledger["records"]:
            with self.subTest(candidate_id=row["candidate_id"]):
                self.assertTrue(row["replacement_resource_ids"])
                node = self.projection["nodes_by_id"][row["node_id"]]
                attached_ids = {resource["id"] for resource in node.get("resources", [])}
                self.assertTrue(set(row["replacement_resource_ids"]).issubset(attached_ids))

    def test_stata_feature_pages_are_replaced_by_attached_direct_learning_materials(self) -> None:
        expected = {
            "d078-legacy-resource-3eda015b6b6e63ef": [
                "d078-b45-stata-arima-video",
                "d078-b45-stata-time-series-manual",
            ],
            "d078-legacy-resource-84b36e53c44ab3ff": ["d078-b45-stata-basics-tutorial"],
            "d078-legacy-resource-4b39d92b91ae8c73": ["d078-b45-stata-panel-webinar-video"],
            "d078-legacy-resource-6c20e402621df1a2": ["d078-b45-stata-panel-webinar-video"],
            "d078-legacy-resource-8137e190a6e75016": [
                "d078-b45-stata-arima-video",
                "d078-b45-stata-time-series-manual",
            ],
            "d078-legacy-resource-8e1ab7158e45d5cd": [
                "d078-b45-stata-arima-video",
                "d078-b45-stata-time-series-manual",
            ],
        }
        for candidate_id, replacement_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertEqual(row["disposition"], "replaced_by_verified_resource")
                self.assertEqual(row["replacement_resource_ids"], replacement_ids)
                node = self.projection["nodes_by_id"][row["node_id"]]
                attached_ids = {resource["id"] for resource in node["resources"]}
                self.assertTrue(set(replacement_ids).issubset(attached_ids))

    def test_eviews_tutorial_and_arima_help_are_promoted_and_attached(self) -> None:
        expected = {
            "d078-legacy-resource-2b14a964df91da46": ["d078-b46-eviews-auto-arima-guide"],
            "d078-legacy-resource-5f8381c064c96dba": ["d078-b46-eviews-time-series-tutorial"],
            "d078-legacy-resource-d80bafb1486c8a6d": ["d078-b46-eviews-time-series-tutorial"],
        }
        for candidate_id, resource_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertEqual(row["disposition"], "promoted_to_typed_resource")
                self.assertEqual(row["replacement_resource_ids"], resource_ids)
                node = self.projection["nodes_by_id"][row["node_id"]]
                attached_ids = {resource["id"] for resource in node["resources"]}
                self.assertTrue(set(resource_ids).issubset(attached_ids))

    def test_r_method_references_are_replaced_with_current_target_specific_documents(self) -> None:
        expected = {
            "d078-legacy-resource-37d8efbc9dc3af18": ["d078-b47-r-negative-binomial-reference"],
            "d078-legacy-resource-518581174132bbae": ["d078-b47-r-friedman-reference"],
            "d078-legacy-resource-8654fe17b651eec8": ["d078-b47-r-ordinal-reference"],
            "d078-legacy-resource-94b5f4f84d8ce537": ["d078-b47-r-kruskal-reference"],
            "d078-legacy-resource-c4d4b6f976da8960": ["d078-b47-r-aov-reference"],
            "d078-legacy-resource-dd2fe21f60732d27": ["d078-b47-r-multinomial-reference"],
        }
        for candidate_id, resource_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertEqual(row["disposition"], "replaced_by_verified_resource")
                self.assertEqual(row["replacement_resource_ids"], resource_ids)
                node = self.projection["nodes_by_id"][row["node_id"]]
                attached_ids = {resource["id"] for resource in node["resources"]}
                self.assertTrue(set(resource_ids).issubset(attached_ids))

    def test_spss_and_fisher_references_are_terminally_typed_or_replaced(self) -> None:
        expected = {
            "d078-legacy-resource-0899357b57092332": ["d078-b47-r-aov-reference"],
            "d078-legacy-resource-0b91d0d48bb6655c": ["d078-b47-r-kruskal-reference"],
            "d078-legacy-resource-1c609bc40dc8e069": ["d078-b48-r-fisher-exact-reference"],
            "d078-legacy-resource-640072acbef7b36e": ["d078-b48-spss-friedman-reference"],
            "d078-legacy-resource-6c30ad2fd3c6957e": ["d078-b48-spss-probit-manual"],
            "d078-legacy-resource-c9bb28ef8a38422f": ["d078-b48-spss-wilcoxon-reference"],
        }
        for candidate_id, resource_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertIn(row["disposition"], {"replaced_by_verified_resource", "promoted_to_typed_resource"})
                self.assertEqual(row["replacement_resource_ids"], resource_ids)
                node = self.projection["nodes_by_id"][row["node_id"]]
                attached_ids = {resource["id"] for resource in node["resources"]}
                self.assertTrue(set(resource_ids).issubset(attached_ids))

    def test_spatial_reference_batch_is_terminal_and_attached_to_the_correct_targets(self) -> None:
        expected = {
            "d078-legacy-resource-1d69e8a16665307b": "d078-b49-geoda-glossary",
            "d078-legacy-resource-247212b492aa7e91": "d078-b49-geoda-spatial-exploration",
            "d078-legacy-resource-32953527377073ee": "d078-b49-grf-open-access-paper",
            "d078-legacy-resource-3d32d8979bf472e4": "d078-b49-pysal-global-moran",
            "d078-legacy-resource-66f9c9f84cf8bee1": "d078-b49-stata-moran",
            "d078-legacy-resource-67190e5fed142978": "d078-b49-arcgis-spatial-analyst-overview",
            "d078-legacy-resource-883d8056e6fc86f5": "d078-area-human-geography-pysal-esda-local-moran",
            "d078-legacy-resource-bb56367f32ac147d": "d078-b49-stata-spatial-regression",
            "d078-legacy-resource-bce57556e7c5389b": "d078-b49-grf-open-access-paper",
            "d078-legacy-resource-dd0748034a698fc9": "d078-b49-geopandas-geometries",
        }
        for candidate_id, resource_id in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertIn(row["disposition"], {"replaced_by_verified_resource", "promoted_to_typed_resource"})
                self.assertEqual(row["replacement_resource_ids"], [resource_id])
                attached_ids = {resource["id"] for resource in self.projection["nodes_by_id"][row["node_id"]]["resources"]}
                self.assertIn(resource_id, attached_ids)

    def test_batch50_references_are_terminal_and_attached_to_the_correct_targets(self) -> None:
        expected = {
            "d078-legacy-resource-22c4e605321b75a9": "d078-b50-atlasti-query-manual",
            "d078-legacy-resource-45268d48b32d980d": "d078-b50-hf-pipelines-reference",
            "d078-legacy-resource-5e34fa56c9478340": "d078-b50-sklearn-linear-models-guide",
            "d078-legacy-resource-5f17c6b49e3ab28b": "d078-b50-statsmodels-regression-diagnostics",
            "d078-legacy-resource-6ebbd9ea9cf88d18": "d078-b50-sklearn-linear-models-guide",
            "d078-legacy-resource-a8f225ad2ac513b8": "d078-b50-nbs-nlss-2018-19",
            "d078-legacy-resource-a9d177c1155bfaf7": "d078-b50-statsmodels-linear-regression",
            "d078-legacy-resource-d00fa2ccbdcbb23e": "d078-b50-sklearn-random-forest-reference",
        }
        for candidate_id, resource_id in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertIn(row["disposition"], {"replaced_by_verified_resource", "promoted_to_typed_resource"})
                self.assertEqual(row["replacement_resource_ids"], [resource_id])
                attached_ids = {resource["id"] for resource in self.projection["nodes_by_id"][row["node_id"]]["resources"]}
                self.assertIn(resource_id, attached_ids)

        ols_resources = {resource["id"] for resource in self.projection["nodes_by_id"]["domain-item:d078-linear-regression-ols"]["resources"]}
        self.assertIn("d078-b50-nbs-nlss-2018-19", ols_resources)

    def test_batch51_tool_references_resolve_to_direct_progressive_resources(self) -> None:
        expected = {
            "d078-legacy-resource-13b28308cec742d9": [
                "d078-b51-psytoolkit-web-platform",
                "d078-b51-psytoolkit-experiment-library",
                "d078-b51-psytoolkit-online-survey-video",
                "d078-b51-psytoolkit-copy-experiment-video",
            ],
            "d078-legacy-resource-25902e617693ed75": [
                "d078-psych-opensesame-beginner-tutorial",
                "d078-b51-opensesame-beginner-experiment-video",
                "d078-b51-opensesame-intermediate-python-tutorial",
            ],
            "d078-legacy-resource-7cbb9b40fe1cf1b6": ["d078-b51-psychopy-getting-started"],
            "d078-legacy-resource-b54bdb17b13de81d": [
                "d078-b51-psytoolkit-experiment-library",
                "d078-b51-psytoolkit-copy-experiment-video",
            ],
            "d078-legacy-resource-e35edc81e087d5de": [
                "d078-b51-psychopy-builder-guide",
                "d078-b51-psychopy-stroop-video",
            ],
        }
        for candidate_id, replacement_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertIn(row["disposition"], {"replaced_by_verified_resource", "promoted_to_typed_resource"})
                self.assertEqual(row["replacement_resource_ids"], replacement_ids)
                attached_ids = {resource["id"] for resource in self.projection["nodes_by_id"][row["node_id"]]["resources"]}
                self.assertTrue(set(replacement_ids).issubset(attached_ids))

    def test_networkx_qgis_and_quanteda_references_have_attached_learning_replacements(self) -> None:
        expected = {
            "d078-legacy-resource-a11210ef4845253a": [
                "d078-network-networkx-tutorial",
                "d078-network-networkx-pydata-video",
            ],
            "d078-legacy-resource-ebef301984b65cde": [
                "d078-b52-human-geography-qgis-user-guide-44",
                "d078-b52-human-geography-qgis-training-manual-44",
                "d078-b52-human-geography-qgis-network-analysis-44",
            ],
            "d078-legacy-resource-fa0b9f6fc85e94c4": [
                "d078-b26-quanteda-quickstart",
                "d078-b26-quanteda-cran",
                "d078-b26-quanteda-tutorials",
            ],
        }
        for candidate_id, replacement_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertEqual(row["disposition"], "replaced_by_verified_resource")
                self.assertEqual(row["replacement_resource_ids"], replacement_ids)
                attached_ids = {resource["id"] for resource in self.projection["nodes_by_id"][row["node_id"]]["resources"]}
                self.assertTrue(set(replacement_ids).issubset(attached_ids))

    def test_stale_fisher_quanteda_taguette_and_nvivo_ids_are_replaced(self) -> None:
        expected = {
            "d078-legacy-resource-119104210c3779be": ["d078-b48-r-fisher-exact-reference"],
            "d078-legacy-resource-7ca247131dd30ac9": [
                "d078-b26-quanteda-quickstart",
                "d078-b26-quanteda-cran",
                "d078-b26-quanteda-tutorials",
            ],
            "d078-legacy-resource-80ae3fb43309ae57": ["d078-b11-taguette-app"],
            "d078-legacy-resource-9e8443ef93034501": ["d078-b48-r-fisher-exact-reference"],
            "d078-legacy-resource-9e84f9a8a0d5c9df": ["d078-b11-taguette-app"],
            "d078-legacy-resource-ac0c3ea3ef8467d5": [
                "d078-b11-nvivo-learning-hub",
                "d078-b11-nvivo-coding-video",
            ],
            "d078-legacy-resource-b9238a97519bb7ff": ["d078-b11-taguette-app"],
            "d078-legacy-resource-bec982f7de90fccb": [
                "d078-b11-nvivo-learning-hub",
                "d078-b11-nvivo-coding-video",
            ],
            "d078-legacy-resource-c164af0815de8487": [
                "d078-b11-nvivo-learning-hub",
                "d078-b11-nvivo-coding-video",
            ],
            "d078-legacy-resource-c349b38495c0e4f8": ["d078-b11-taguette-app"],
            "d078-legacy-resource-ddfafe77dacb17b2": [
                "d078-b11-nvivo-learning-hub",
                "d078-b11-nvivo-coding-video",
            ],
        }
        for candidate_id, replacement_ids in expected.items():
            with self.subTest(candidate_id=candidate_id):
                row = self.records[candidate_id]
                self.assertEqual(row["disposition"], "replaced_by_verified_resource")
                self.assertEqual(row["replacement_resource_ids"], replacement_ids)
                attached_ids = {resource["id"] for resource in self.projection["nodes_by_id"][row["node_id"]]["resources"]}
                self.assertTrue(set(replacement_ids).issubset(attached_ids))


if __name__ == "__main__":
    unittest.main()
