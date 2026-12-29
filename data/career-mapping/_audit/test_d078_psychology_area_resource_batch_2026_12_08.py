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

from build_d078_psychology_area_resource_batch_2026_12_08 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    _domain_resource_catalog,
    apply_area_resource_enrichment,
)


class D078PsychologyAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.area_inventory = _read_json(AREA_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _graph(self) -> dict:
        return {
            "schema_version": self.area_inventory["source_graph"]["schema_version"],
            "nodes": [{
                "id": target["target_id"],
                "kind": target["source_node_kind"],
                "label": target["target_name"],
                "area_id": target["area_id"],
                "student_visible": target.get("student_visible"),
                "student_selectable": target.get("student_selectable"),
                "resources": [],
                "learning_resource_ids": [],
            } for target in self.area_inventory["targets"]],
        }

    def _apply_batch(self, graph: dict | None = None) -> dict:
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "psychology.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph or self._graph(),
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_45_area_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 45)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_every_target_has_located_media_variety_and_relevant_nigeria_context(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            resources = nodes[target["target_id"]]["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target["target_id"])
            if target["nigeria_context_required"]:
                self.assertTrue(any(item["region"] == "nigeria" for item in resources), target["target_id"])
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources))
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target["target_id"])
            self.assertEqual(nodes[target["target_id"]]["student_visible"], inventory_by_id[target["target_id"]]["student_visible"])
            self.assertEqual(nodes[target["target_id"]]["student_selectable"], inventory_by_id[target["target_id"]]["student_selectable"])

    def test_experimental_tool_bundles_keep_only_tool_specific_resources(self) -> None:
        by_target = {target["target_id"]: target for target in self.ledger["targets"]}
        expected = {
            "area_tool_option:d078-a04-tool-psytoolkit": {
                "d078-b51-psytoolkit-web-platform",
                "d078-b51-psytoolkit-experiment-library",
                "d078-b51-psytoolkit-online-survey-video",
                "d078-b51-psytoolkit-copy-experiment-video",
                "d078-psych-psytoolkit-experiment-scripting-reference",
                "d078-psych-psytoolkit-task-switching-source-code",
            },
            "area_tool_option:d078-a04-tool-opensesame": {
                "d078-b51-opensesame-download",
                "d078-psych-opensesame-beginner-tutorial",
                "d078-b51-opensesame-beginner-experiment-video",
                "d078-b51-opensesame-intermediate-python-tutorial",
                "d078-psych-opensesame-advanced-attentional-blink-tutorial",
            },
            "area_tool_option:d078-a04-tool-psychopy": {
                "d078-b51-psychopy-download",
                "d078-b51-psychopy-getting-started",
                "d078-b51-psychopy-stroop-video",
                "d078-b51-psychopy-python-course",
                "d078-b51-psychopy-builder-guide",
                "d078-b51-psychopy-learning-pathways",
                "d078-psych-psychopy-how-to-guides",
                "d078-psych-psychopy-advanced-online-workflows",
            },
        }
        unrelated = {
            "d078-b27-ncrm-abm-video",
            "d078-method-nbs-time-use-catalog",
            "d078-b27-nbs-ghs-panel",
            "d078-psych-noun-pad251-courseware",
            "d078-b14-measurement-questionnaire-course",
        }
        for target_id, expected_ids in expected.items():
            target = by_target[target_id]
            resource_ids = {link["resource_id"] for link in target["resource_links"]}
            with self.subTest(target_id=target_id):
                self.assertFalse(target["nigeria_context_required"])
                self.assertEqual(resource_ids, expected_ids)
                self.assertFalse(resource_ids.intersection(unrelated))
                self.assertGreaterEqual(len({resource["mediaType"] for resource in self.ledger["resources"] if resource["id"] in resource_ids}), 3)

    def test_reapplication_prunes_stale_area_links_but_preserves_domain_owned_links(self) -> None:
        graph = self._graph()
        target_id = "area_tool_option:d078-a04-tool-psytoolkit"
        target_node = next(node for node in graph["nodes"] if node["id"] == target_id)
        target_node["resources"] = [
            {
                "id": "stale-unrelated-nbs-dataset",
                "ownershipScope": "subgroup",
                "subgroupId": AREA_ID,
                "url": "https://example.org/stale-dataset",
            },
            {
                "id": "domain-owned-shared-resource",
                "ownershipScope": "domain",
                "url": "https://example.org/domain-resource",
            },
        ]
        target_node["learning_resource_ids"] = [
            "stale-unrelated-nbs-dataset",
            "domain-owned-shared-resource",
        ]

        updated = self._apply_batch(graph)
        updated_node = next(node for node in updated["nodes"] if node["id"] == target_id)
        resource_ids = {resource["id"] for resource in updated_node["resources"]}
        self.assertNotIn("stale-unrelated-nbs-dataset", resource_ids)
        self.assertIn("domain-owned-shared-resource", resource_ids)
        self.assertNotIn("stale-unrelated-nbs-dataset", updated_node["learning_resource_ids"])

    def test_new_sources_close_relevant_beginner_and_advanced_rungs(self) -> None:
        targets = {target["target_id"]: target for target in self.ledger["targets"]}
        catalog = _domain_resource_catalog(_read_json(DOMAIN_INVENTORY_PATH))
        catalog.update({resource["id"]: resource for resource in self.ledger["resources"]})
        expected = {
            "area-task:d078-psychology-social-behaviour-behavioural-insights-intervention": {
                "d078-psych-east-behavioural-insights-guide": "beginner",
            },
            "area-task:d078-psychology-social-behaviour-behavioural-research-design": {
                "d078-psych-experimentology-open-textbook": "advanced",
            },
            "area-task:d078-psychology-social-behaviour-core-task-family": {
                "d078-psych-experimentology-open-textbook": "advanced",
            },
            "area-task:d078-psychology-social-behaviour-qualitative-group-inquiry": {
                "d078-psych-nvivo-advanced-open-access-book": "advanced",
            },
            "area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research": {
                "d078-psych-digital-trace-introduction-video": "beginner",
            },
            "area_enrichment_item:d078-a04-competency-digital-data-provenance": {
                "d078-psych-digital-trace-introduction-video": "beginner",
            },
            "area_enrichment_item:d078-a04-method-qualitative-group-inquiry": {
                "d078-psych-nvivo-advanced-open-access-book": "advanced",
            },
            "area_enrichment_item:d078-a04-tool-nvivo-tagging": {
                "d078-b53-nvivo-matrix-query": "advanced",
                "d078-b53-taguette-advanced-coding-workflow": "advanced",
                "d078-psych-nvivo-advanced-open-access-book": "advanced",
            },
            "area_enrichment_item:d078-a04-tools-quantitative-alternatives": {
                "d078-b39-statsmodels-user-guide": "advanced",
                "d078-b31-probit-stata-manual": "advanced",
                "d078-b48-spss-probit-manual": "advanced",
                "d078-method3-psychometrics-open-book": "advanced",
            },
            "area_enrichment_item:d078-a34-a04-method-conflict-analysis": {
                "d078-psych-drc-conflict-analysis-guidelines": "intermediate",
            },
            "area_tool_option:d078-a04-tool-opensesame": {
                "d078-psych-opensesame-advanced-attentional-blink-tutorial": "advanced",
            },
            "area_tool_option:d078-a04-tool-psychopy": {
                "d078-psych-psychopy-advanced-online-workflows": "advanced",
            },
            "area_tool_option:d078-a04-tool-psytoolkit": {
                "d078-psych-psytoolkit-experiment-scripting-reference": "advanced",
                "d078-psych-psytoolkit-task-switching-source-code": "advanced",
            },
        }
        for target_id, resource_levels in expected.items():
            linked = {link["resource_id"] for link in targets[target_id]["resource_links"]}
            with self.subTest(target_id=target_id):
                for resource_id, level in resource_levels.items():
                    self.assertIn(resource_id, linked)
                    self.assertEqual(catalog[resource_id]["learningLevel"], level)

    def test_new_direct_resources_keep_access_scope_and_progression_order(self) -> None:
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        expected = {
            "d078-psych-digital-trace-introduction-video": ("video", "beginner", 5),
            "d078-psych-east-behavioural-insights-guide": ("document", "beginner", 5),
            "d078-psych-experimentology-open-textbook": ("book", "advanced", 85),
            "d078-psych-nvivo-advanced-open-access-book": ("book", "advanced", 85),
            "d078-psych-drc-conflict-analysis-guidelines": ("document", "intermediate", 55),
            "d078-psych-opensesame-advanced-attentional-blink-tutorial": ("tutorial", "advanced", 85),
            "d078-psych-psychopy-advanced-online-workflows": ("tutorial", "advanced", 85),
            "d078-psych-psytoolkit-experiment-scripting-reference": ("document", "advanced", 80),
            "d078-psych-psytoolkit-task-switching-source-code": ("tutorial", "advanced", 85),
        }
        for resource_id, (media_type, level, sequence) in expected.items():
            resource = resources[resource_id]
            with self.subTest(resource_id=resource_id):
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertEqual(resource["mediaType"], media_type)
                self.assertEqual(resource["learningLevel"], level)
                self.assertEqual(resource["sequenceOrder"], sequence)
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-29")

    def test_all_new_direct_sources_are_attached_and_limited_claims_are_recorded(self) -> None:
        by_id = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(len(by_id), len(NEW_RESOURCES))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in NEW_RESOURCES))
        attached_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        self.assertTrue(set(by_id).issubset(attached_ids))

        noun_video = by_id["d078-psych-noun-pad251-video-library"]
        self.assertEqual(noun_video["accessType"], "mixed")
        self.assertIn("not independently verified", noun_video["sourceProvenance"]["access_terms"])
        simulation = by_id["d078-psych-llm-social-simulation-validation-review"]
        self.assertIn("not a settled universal standard", simulation["sourceProvenance"]["access_terms"])
        conflict_data = by_id["d078-psych-nigeriawatch-database"]
        self.assertIn("not a complete census", conflict_data["sourceProvenance"]["access_terms"])
        sbcc = by_id["d078-psych-nigeria-health-swap-sbcc-manual"]
        self.assertIn("not a universal behaviour-change standard", sbcc["sourceProvenance"]["access_terms"])
        psychopy_advanced = by_id["d078-psych-psychopy-advanced-online-workflows"]
        self.assertIn("webcam use requires informed consent", psychopy_advanced["sourceProvenance"]["locator"])
        self.assertIn("separate terms, limits or fees", psychopy_advanced["sourceProvenance"]["access_terms"])
        psytoolkit_advanced = by_id["d078-psych-psytoolkit-task-switching-source-code"]
        self.assertIn("validated diagnostic", psytoolkit_advanced["sourceProvenance"]["locator"])

    def test_spss_tool_reuses_current_domain_procedure_references(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_tool_option:d078-a04-tool-spss")
        resource_ids = {link["resource_id"] for link in target["resource_links"]}
        self.assertTrue({"d078-b30-spss-chi-square-manual", "d078-b30-spss-ttest-reference"}.issubset(resource_ids))
        self.assertEqual(target["quality_reviewed_on"], "2026-12-19")

    def test_r_tool_reuses_current_manual_before_psych_specific_materials(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_tool_option:d078-a04-tool-r")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-b35-r-introduction-manual", links)
        self.assertIn("Chapter 11 presumes prior statistical methodology", links["d078-b35-r-introduction-manual"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-19")

    def test_python_tool_adds_official_tutorial_after_beginner_social_science_course(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_tool_option:d078-a04-tool-python")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        self.assertIn("d078-b36-python-official-tutorial", links)
        self.assertIn("assumes basic programming experience", links["d078-b36-python-official-tutorial"])
        self.assertIn("Data Carpentry", links["d078-b36-python-official-tutorial"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-20")

    def test_stata_tool_has_direct_beginner_panel_and_time_series_resources(self) -> None:
        target = next(row for row in self.ledger["targets"] if row["target_id"] == "area_tool_option:d078-a04-tool-stata")
        links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
        expected = {
            "d078-b45-stata-basics-tutorial",
            "d078-b45-stata-panel-webinar-video",
            "d078-b45-stata-arima-video",
            "d078-b45-stata-time-series-manual",
        }
        self.assertTrue(expected.issubset(links))
        self.assertIn("Nigeria GHS panel dataset", links["d078-b45-stata-basics-tutorial"])
        self.assertIn("Nigeria General Household Survey Panel Wave 5", links["d078-b45-stata-panel-webinar-video"])
        self.assertIn("Stata 19 manual", links["d078-b45-stata-arima-video"])
        self.assertEqual(target["quality_reviewed_on"], "2026-12-24")

    def test_hidden_core_task_stays_hidden_and_nonclinical_boundary_is_preserved(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        core_id = "area-task:d078-psychology-social-behaviour-core-task-family"
        source = next(target for target in self.area_inventory["targets"] if target["target_id"] == core_id)
        self.assertFalse(source["student_visible"])
        self.assertFalse(source["student_selectable"])
        self.assertFalse(nodes[core_id]["student_visible"])
        self.assertFalse(nodes[core_id]["student_selectable"])
        self.assertGreaterEqual(len(nodes[core_id]["resources"]), 3)
        self.assertIn("does not include clinical assessment", source["target_name"])
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")


if __name__ == "__main__":
    unittest.main()
