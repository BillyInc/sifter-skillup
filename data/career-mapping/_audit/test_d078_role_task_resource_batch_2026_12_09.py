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

from build_d078_role_task_resource_batch_2026_12_09 import NEW_RESOURCES, build_batch
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import ROLE_INVENTORY_PATH, apply_role_resource_enrichment


LEDGER_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"


class D078RoleTaskResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.inventory = _read_json(ROLE_INVENTORY_PATH)
        cls.ledger = build_batch()

    def _graph(self) -> dict:
        return {
            "schema_version": self.inventory["source_graph"]["schema_version"],
            "nodes": [
                {
                    "id": target["target_id"],
                    "kind": target["source_node_kind"],
                    "label": target["target_name"],
                    "role_id": target["role_id"],
                    "resources": [],
                    "learning_resource_ids": [],
                }
                for target in self.inventory["targets"]
                if target["source_node_kind"] in {"role", "role_task_family"}
            ],
        }

    def _apply_batch(self, graph: dict | None = None) -> dict:
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "role-task.json"
            ledger_path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_role_resource_enrichment(graph or self._graph(), ledger_path)

    def test_closes_exactly_the_frozen_role_and_task_family_targets(self) -> None:
        expected = {
            target["target_id"] for target in self.inventory["targets"]
            if target["source_node_kind"] in {"role", "role_task_family"}
        }
        self.assertEqual(len(expected), 38)
        self.assertEqual({target["target_id"] for target in self.ledger["targets"]}, expected)
        self.assertEqual(self.ledger["target_count_by_source_node_kind"], {"role": 19, "role_task_family": 19})
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_every_target_has_varied_located_links_and_a_nigerian_source(self) -> None:
        graph = self._apply_batch()
        nodes = {node["id"]: node for node in graph["nodes"]}
        for target in self.ledger["targets"]:
            resources = nodes[target["target_id"]]["resources"]
            self.assertGreaterEqual(len(resources), 3, target["target_id"])
            self.assertGreaterEqual(len({resource["mediaType"] for resource in resources}), 3, target["target_id"])
            self.assertGreaterEqual(len({resource["learningLevel"] for resource in resources}), 2, target["target_id"])
            self.assertTrue(any(resource["region"] == "nigeria" for resource in resources), target["target_id"])
            self.assertTrue(all(resource["ownershipScope"] == "role" for resource in resources))
            self.assertTrue(all(resource["roleId"] == target["role_ids"][0] for resource in resources))
            self.assertTrue(all(resource["sourceProvenance"]["locator"] for resource in resources))

    def test_anthropologist_bundles_exclude_unverified_video_and_keep_free_method_video(self) -> None:
        stale_id = "d078-area-noun-css132-ethnography-video"
        free_video_id = "d078-b21-observation-ethnography-uva-intro"
        for target_id in ("role-task:d078:anthropologist", "role:D078:19:anthropologist"):
            target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
            linked_ids = {link["resource_id"] for link in target["resource_links"]}
            self.assertNotIn(stale_id, linked_ids)
            self.assertIn(free_video_id, linked_ids)
        self.assertEqual(set(self.ledger["superseded_resource_ids_by_target"]), {
            "role-task:d078:anthropologist",
            "role:D078:19:anthropologist",
        })

    def test_genealogist_task_has_free_advanced_evidence_and_archival_resources(self) -> None:
        target_id = "role-task:d078:genealogist"
        target = next(row for row in self.ledger["targets"] if row["target_id"] == target_id)
        linked_ids = {link["resource_id"] for link in target["resource_links"]}
        resources = {resource["id"]: resource for resource in NEW_RESOURCES}

        expected = {
            "d078-role-bcg-genealogical-proof-standard": ("webpage", "advanced"),
            "d078-role-archives-primary-sources-handbook": ("book", "advanced"),
        }
        for resource_id, expected_detail in expected.items():
            self.assertIn(resource_id, linked_ids)
            resource = resources[resource_id]
            self.assertEqual((resource["mediaType"], resource["learningLevel"]), expected_detail)
            self.assertEqual(resource["accessType"], "free")
            self.assertTrue(resource["url"].startswith("https://"))

        projected = self._apply_batch()
        projected_target = next(node for node in projected["nodes"] if node["id"] == target_id)
        self.assertEqual(
            {resource["learningLevel"] for resource in projected_target["resources"]},
            {"beginner", "intermediate", "advanced"},
        )

    def test_new_direct_sources_are_all_attached(self) -> None:
        attached_ids = {
            link["resource_id"]
            for target in self.ledger["targets"]
            for link in target["resource_links"]
        }
        self.assertTrue({resource["id"] for resource in NEW_RESOURCES}.issubset(attached_ids))
        self.assertIn("https://videos.nou.edu.ng/product/108", {resource["url"] for resource in NEW_RESOURCES})
        self.assertIn("https://nationalarchives.gov.ng/", {resource["url"] for resource in NEW_RESOURCES})

    def test_rejects_resource_bundle_with_a_missing_target_locator(self) -> None:
        ledger = json.loads(json.dumps(self.ledger))
        ledger["targets"][0]["resource_links"][0]["locator"] = " "
        with tempfile.TemporaryDirectory() as directory:
            ledger_path = Path(directory) / "invalid.json"
            ledger_path.write_text(json.dumps(ledger), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "source locator"):
                apply_role_resource_enrichment(self._graph(), ledger_path)

    def test_batch_has_no_out_of_scope_explanations_or_curriculum_fields(self) -> None:
        forbidden = {"description", "explanation", "rationale", "curriculum", "outcome"}
        for target in self.ledger["targets"]:
            self.assertTrue(forbidden.isdisjoint(target))
            for link in target["resource_links"]:
                self.assertEqual(set(link), {"resource_id", "locator"})


if __name__ == "__main__":
    unittest.main()
