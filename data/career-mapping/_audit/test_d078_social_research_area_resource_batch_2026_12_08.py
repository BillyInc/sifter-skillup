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

from build_d078_social_research_area_resource_batch_2026_12_08 import AREA_ID, NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


class D078SocialResearchAreaResourceBatchTests(unittest.TestCase):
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
        graph = graph or self._graph()
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "social-research.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_area_resource_enrichment(
                graph,
                ledger_path,
                AREA_INVENTORY_PATH,
                DOMAIN_INVENTORY_PATH,
            )

    def test_closes_exactly_the_frozen_15_area_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.area_inventory["targets"]
            if target.get("area_id") == AREA_ID
        }
        self.assertEqual(len(expected), 15)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_each_target_has_varied_located_links_and_nigerian_evidence(self) -> None:
        graph = self._apply_batch()
        inventory_by_id = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            node = nodes[target["target_id"]]
            resources = node["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({item["mediaType"] for item in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({item["learningLevel"] for item in resources}), 2, target["target_id"])
            self.assertTrue(any(item["region"] == "nigeria" for item in resources), target["target_id"])
            self.assertTrue(all(item["ownershipScope"] == "subgroup" for item in resources))
            self.assertTrue(all(
                target["target_name"] in item["sourceProvenance"]["locator"]
                for item in resources
            ), target["target_id"])
            self.assertEqual(node["student_visible"], inventory_by_id[target["target_id"]]["student_visible"])
            self.assertEqual(node["student_selectable"], inventory_by_id[target["target_id"]]["student_selectable"])

    def test_new_direct_sources_are_used_and_keep_access_terms(self) -> None:
        linked_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        by_id = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(set(by_id), linked_ids.intersection(by_id))
        nigeria_report = by_id["d078-area-sre-unicef-nigeria-gep3-final-evaluation"]
        self.assertEqual(nigeria_report["region"], "nigeria")
        self.assertEqual(nigeria_report["mediaType"], "document")
        self.assertIn("theory of change", nigeria_report["sourceProvenance"]["locator"])
        spss = by_id["d078-area-sre-ibm-spss-official-learning-resources"]
        self.assertEqual(spss["mediaType"], "webpage")
        self.assertEqual(spss["accessType"], "mixed")
        self.assertIn("paid/student/faculty license", spss["sourceProvenance"]["access_terms"])

    def test_finite_depth_gaps_receive_fitted_beginner_and_advanced_resources(self) -> None:
        links_by_target = {
            target["target_id"]: {link["resource_id"] for link in target["resource_links"]}
            for target in self.ledger["targets"]
        }
        expected = {
            "area:d078-social-research-evaluation": {
                "d078-area-sre-openlearn-reading-evidence",
                "d078-area-sre-unicef-evaluation-fundamentals-videos",
            },
            "area-task:d078-social-research-evaluation-core-task-family": {
                "d078-area-sre-openlearn-reading-evidence",
                "d078-area-sre-unicef-evaluation-fundamentals-videos",
            },
            "area-task:d078-social-research-evaluation-programme-evaluation": {
                "d078-area-sre-unicef-evaluation-fundamentals-videos",
                "d078-area-sre-jpal-elements-randomized-evaluation",
            },
            "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": {
                "d078-area-sre-unicef-evaluation-fundamentals-videos",
                "d078-area-sre-jpal-elements-randomized-evaluation",
            },
            "area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic": {
                "d078-area-sre-jpal-elements-randomized-evaluation",
            },
            "area_enrichment_item:d078-social-research-evaluation-qualitative-coding-options": {
                "d078-b53-taguette-advanced-coding-workflow",
                "d078-b53-nvivo-matrix-query",
            },
            "area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting": {
                "d078-area-sre-unicef-evaluation-fundamentals-videos",
            },
        }
        for target_id, expected_ids in expected.items():
            self.assertTrue(expected_ids.issubset(links_by_target[target_id]), target_id)
            target = next(item for item in self.ledger["targets"] if item["target_id"] == target_id)
            self.assertEqual(target["quality_reviewed_on"], "2026-12-29")

        by_id = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(by_id["d078-area-sre-openlearn-reading-evidence"]["learningLevel"], "beginner")
        self.assertEqual(by_id["d078-area-sre-jpal-elements-randomized-evaluation"]["learningLevel"], "beginner")
        unicef = by_id["d078-area-sre-unicef-evaluation-fundamentals-videos"]
        self.assertEqual(unicef["learningLevel"], "beginner")
        self.assertEqual(unicef["accessType"], "mixed")
        self.assertIn("may require an Agora account", unicef["sourceProvenance"]["access_terms"])
        self.assertIn("not a universal template", by_id["d078-area-sre-jpal-elements-randomized-evaluation"]["sourceProvenance"]["locator"])

    def test_area_task_family_visibility_and_selection_gates_remain_unchanged(self) -> None:
        graph = self._apply_batch()
        inventory = {target["target_id"]: target for target in self.area_inventory["targets"]}
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            source = inventory[target["target_id"]]
            if source["source_node_kind"] == "area_task_family":
                self.assertEqual(nodes[target["target_id"]]["student_visible"], source["student_visible"])
                self.assertEqual(nodes[target["target_id"]]["student_selectable"], source["student_selectable"])

    def test_student_safe_display_label_does_not_block_stable_target_closure(self) -> None:
        graph = self._graph()
        target_id = "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence"
        node = next(item for item in graph["nodes"] if item["id"] == target_id)
        node["label"] = "Plan how to assess a programme"
        projected = self._apply_batch(graph)
        self.assertEqual(node["label"], "Plan how to assess a programme")
        self.assertGreaterEqual(len(next(item for item in projected["nodes"] if item["id"] == target_id)["resources"]), 3)

    def test_spss_quantitative_route_reuses_current_procedure_references(self) -> None:
        target = next(
            row for row in self.ledger["targets"]
            if row["target_id"] == "area_enrichment_item:d078-social-research-evaluation-spss-quantitative-tool"
        )
        resource_ids = {link["resource_id"] for link in target["resource_links"]}
        self.assertTrue({"d078-b30-spss-chi-square-manual", "d078-b30-spss-ttest-reference"}.issubset(resource_ids))
        self.assertEqual(target["quality_reviewed_on"], "2026-12-19")

    def test_area_ownership_mismatch_blocks_target_closure(self) -> None:
        graph = self._graph()
        target_id = "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence"
        node = next(item for item in graph["nodes"] if item["id"] == target_id)
        node["area_id"] = "D078:wrong-area"
        with self.assertRaisesRegex(ValueError, "target ownership changed"):
            self._apply_batch(graph)


if __name__ == "__main__":
    unittest.main()
