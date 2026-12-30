from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from build_d078_economics_area_resource_batch_2026_12_07 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078EconomicsAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _apply_batch(self) -> dict:
        nodes = [{
            "id": target["target_id"],
            "kind": target["source_node_kind"],
            "label": target["target_name"],
            "area_id": target["area_id"],
            "student_visible": target.get("student_visible"),
            "student_selectable": target.get("student_selectable"),
            "resources": [],
            "learning_resource_ids": [],
        } for target in self.area_inventory["targets"]]
        graph = {
            "schema_version": self.area_inventory["source_graph"]["schema_version"],
            "nodes": nodes,
        }
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "economics.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph,
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_33_economics_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        actual = {target["target_id"] for target in self.ledger["targets"]}
        self.assertEqual(len(expected), 33)
        self.assertEqual(actual, expected)
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")

    def test_every_target_has_located_varied_links_and_nigerian_evidence(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            target_id = target["target_id"]
            node = nodes[target_id]
            resources = node["resources"]
            self.assertGreaterEqual(len(resources), 3, target_id)
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target_id)
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target_id)
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target_id)
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources), target_id)
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target_id)
            self.assertEqual(node["student_visible"], inventory_by_id[target_id]["student_visible"])
            self.assertEqual(node["student_selectable"], inventory_by_id[target_id]["student_selectable"])

    def test_new_source_links_are_direct_and_access_limits_are_retained(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        used_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        self.assertTrue({resource["id"] for resource in NEW_RESOURCES}.issubset(used_ids))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in NEW_RESOURCES))
        self.assertEqual(resources["d078-area-econ-nbs-nlfs-data"]["accessType"], "mixed")
        self.assertEqual(resources["d078-area-econ-nbs-ghs-panel-data"]["accessType"], "mixed")
        self.assertEqual(resources["d078-area-econ-cbn-statistics"]["accessType"], "mixed")
        self.assertIn("confidentiality", resources["d078-area-econ-nbs-ghs-panel-data"]["sourceProvenance"]["access_terms"])
        self.assertIn("update is in progress", resources["d078-area-econ-imf-gfsm-manual"]["sourceProvenance"]["access_terms"])
        nbs_video = resources["d078-area-econ-nbs-gdp-rebasing-video"]
        self.assertEqual((nbs_video["mediaType"], nbs_video["learningLevel"], nbs_video["region"]), ("video", "intermediate", "nigeria"))
        self.assertEqual(nbs_video["accessType"], "free")
        self.assertEqual(nbs_video["url"], "https://www.youtube.com/watch?v=_t3uK-YK4fY")
        self.assertIn("playback and captions depend on YouTube", nbs_video["sourceProvenance"]["access_terms"])

    def test_national_accounts_video_has_a_direct_official_nbs_source(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-national-accounts-measurement")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-area-econ-nbs-gdp-rebasing-video", links)
        self.assertNotIn("d078-area-econ-noun-national-income-video", links)
        self.assertNotIn("d078-area-econ-noun-measurement-video", links)

    def test_hidden_task_families_remain_hidden(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            inventory_target = next(
                item for item in self.area_inventory["targets"]
                if item["target_id"] == target["target_id"]
            )
            if inventory_target["source_node_kind"] == "area_task_family" and inventory_target.get("student_visible") is False:
                self.assertFalse(nodes[target["target_id"]]["student_visible"])

    def test_python_tutorial_is_linked_only_to_the_r_python_workflow_target(self) -> None:
        ledger = build_batch()
        target = next(row for row in ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-r-python-analysis")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-b36-python-official-tutorial", links)
        self.assertIn("assumes prior programming knowledge", links["d078-b36-python-official-tutorial"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-20")

    def test_statsmodels_forecasting_notebook_is_added_after_economics_foundations(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-b39-statsmodels-forecasting-notebook", links)
        self.assertIn("AR(1)-SARIMAX", links["d078-b39-statsmodels-forecasting-notebook"])
        self.assertIn("Nigerian application", links["d078-b39-statsmodels-forecasting-notebook"])
        self.assertIn("d078-area-econ-cbn-statistics", links)
        domain_resource_ids = {
            resource["id"]
            for domain_target in self.domain_inventory["domain_learning_items"]
            for resource in domain_target.get("existing_enrichment_ledger_bundle", {}).get("resources", [])
        }
        self.assertIn("d078-b39-statsmodels-forecasting-notebook", domain_resource_ids)
        self.assertEqual(target["quality_reviewed_on"], "2026-12-24")

    def test_official_eviews_time_series_help_is_added_as_direct_learning_material(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting")
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        resource_id = "d078-area-econ-eviews-time-series-regression-guide"
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        resource = resources[resource_id]
        self.assertEqual(resource["url"], "https://help.eviews.com/content/timeser-Time_Series_Regression.html")
        self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), ("document", "intermediate", 45))
        self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-24")
        self.assertIn("ARMA, ARIMA and ARFIMA", links[resource_id])
        self.assertIn("licence", links[resource_id])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-24")

    def test_stata_time_series_video_and_manual_follow_eviews_foundations(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-b45-stata-arima-video", links)
        self.assertIn("d078-b45-stata-time-series-manual", links)
        self.assertIn("2013", links["d078-b45-stata-arima-video"])
        self.assertIn("current Stata 19 manual", links["d078-b45-stata-arima-video"])
        self.assertIn("ARIMA/ARMAX", links["d078-b45-stata-time-series-manual"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-24")

    def test_eviews_time_series_tutorial_and_advanced_arima_guide_are_ordered(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        expected = {
            "d078-b46-eviews-time-series-tutorial": ("tutorial", "intermediate", 25),
            "d078-b46-eviews-auto-arima-guide": ("document", "advanced", 55),
        }
        self.assertTrue(set(expected).issubset(links))
        for resource_id, metadata in expected.items():
            with self.subTest(resource_id=resource_id):
                resource = resources[resource_id]
                self.assertEqual((resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]), metadata)
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-24")
                self.assertIn("licensed EViews", resource["sourceProvenance"]["access_terms"])
                self.assertTrue(links[resource_id])
        self.assertIn("Parts A-D", links["d078-b46-eviews-time-series-tutorial"])
        self.assertIn("England/Wales", links["d078-b46-eviews-auto-arima-guide"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-24")

    def test_policy_evaluation_tasks_have_ordered_advanced_methods_and_nigerian_case(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        expected = {
            "d078-area-econ-effect-causal-inference": ("book", "advanced", 42),
            "d078-area-econ-dime-did-guide": ("webpage", "advanced", 44),
            "d078-area-econ-nship-impact-evaluation-report": ("document", "advanced", 46),
        }
        for resource_id, metadata in expected.items():
            with self.subTest(resource_id=resource_id):
                resource = resources[resource_id]
                self.assertEqual(
                    (resource["mediaType"], resource["learningLevel"], resource["sequenceOrder"]),
                    metadata,
                )
                self.assertEqual(resource["accessType"], "free")
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-29")
                self.assertTrue(resource["url"].startswith("https://"))

        for target_id in (
            "area-task:d078-econ-policy-and-program-evaluation",
            "area-task:d078-economics-applied-analysis-policy-evaluation",
        ):
            target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
            links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
            with self.subTest(target_id=target_id):
                self.assertTrue(set(expected).issubset(links))
                self.assertIn("NBS labour survey alone does not create", links["d078-area-econ-effect-causal-inference"])
                self.assertIn("parallel-trends", links["d078-area-econ-dime-did-guide"])
                self.assertIn("randomized PBF-versus-DFF", links["d078-area-econ-nship-impact-evaluation-report"])
                self.assertIn("matched-control-state", links["d078-area-econ-nship-impact-evaluation-report"])
                self.assertEqual(target["quality_reviewed_on"], "2026-12-29")

    def test_verified_economics_resources_close_the_open_depth_rungs(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        expected = {
            "area-task:d078-econ-computational-economic-scenarios": ("d078-area-econ-core-inflation-simulator", "intermediate"),
            "area-task:d078-econ-frame-economic-question": ("d078-area-econ-mit-applied-econometrics", "expert"),
            "area-task:d078-econ-official-statistics-sector-and-policy-analysis": ("d078-area-econ-nbs-gdp-rebasing-faq", "beginner"),
            "area-task:d078-economics-applied-analysis-core-task-family": ("d078-area-econ-openeconometrics-research-report", "intermediate"),
            "area-task:econ-01": ("d078-area-econ-nbs-gdp-rebasing-faq", "beginner"),
            "area-task:econ-02": ("d078-area-econ-mit-applied-econometrics", "expert"),
            "area_enrichment_item:d078-econ-agent-based-modeling": ("d078-area-econ-mesa-data-collection", "intermediate"),
            "area_enrichment_item:d078-econ-applied-econometrics": ("d078-area-econ-mit-applied-econometrics", "expert"),
            "area_enrichment_item:d078-econ-causal-evaluation": ("d078-area-econ-mit-applied-econometrics", "expert"),
            "area_enrichment_item:d078-econ-labour-statistics": ("d078-area-econ-ilo-lfs-variable-derivation", "advanced"),
            "area_enrichment_item:d078-econ-public-finance-statistics": ("d078-area-econ-imf-gfs-statements-video", "intermediate"),
            "area_enrichment_item:econ-a1": ("d078-area-econ-text-as-data-review", "advanced"),
            "area_enrichment_item:econ-c1": ("d078-area-econ-mit-applied-econometrics", "expert"),
        }
        batch_targets = {target["target_id"]: target for target in self.ledger["targets"]}
        for target_id, (resource_id, level) in expected.items():
            with self.subTest(target_id=target_id):
                target = batch_targets[target_id]
                self.assertIn(resource_id, {link["resource_id"] for link in target["resource_links"]})
                self.assertEqual(resources[resource_id]["learningLevel"], level)
                self.assertEqual(resources[resource_id]["accessType"], "free")
                self.assertTrue(resources[resource_id]["url"].startswith("https://"))
                self.assertEqual(resources[resource_id]["sourceProvenance"]["accessed_on"], "2026-12-29")

        self.assertEqual(resources["d078-area-econ-nbs-gdp-rebasing-faq"]["mediaType"], "document")
        self.assertEqual(resources["d078-area-econ-nbs-nlfs-q2-2024"]["mediaType"], "document")
        self.assertEqual(resources["d078-area-econ-imf-gfs-statements-video"]["mediaType"], "video")
        self.assertEqual(resources["d078-area-econ-mesa-data-collection"]["mediaType"], "tutorial")
        self.assertEqual(resources["d078-area-econ-text-as-data-review"]["mediaType"], "document")
        self.assertIn("2024 Q2", resources["d078-area-econ-nbs-nlfs-q2-2024"]["sourceProvenance"]["locator"])
        self.assertIn("not current-period estimates", resources["d078-area-econ-nbs-nlfs-q2-2024"]["sourceProvenance"]["access_terms"])

        nodes = {node["id"]: node for node in self._apply_batch()["nodes"]}
        for target_id, (resource_id, _) in expected.items():
            with self.subTest(target_id=target_id, resource_id=resource_id):
                projected = {resource["id"]: resource for resource in nodes[target_id]["resources"]}
                self.assertIn(resource_id, projected)
                self.assertEqual(projected[resource_id]["learningLevel"], resources[resource_id]["learningLevel"])


if __name__ == "__main__":
    unittest.main()
