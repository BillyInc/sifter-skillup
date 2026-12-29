from __future__ import annotations

import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment, load_domain_methods_resource_ledger


BATCH_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch51.json"


class D078ExperimentalToolLearningBatch51Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = load_domain_methods_resource_ledger(BATCH_PATH)

    def test_three_tool_targets_receive_ten_direct_resources(self) -> None:
        self.assertEqual(self.ledger["target_count"], 3)
        self.assertEqual(len(self.ledger["resources"]), 13)
        for resource in self.ledger["resources"]:
            with self.subTest(resource_id=resource["id"]):
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertEqual(resource["url"], resource["sourceUrl"])
                self.assertEqual(resource["sourceProvenance"]["accessed_on"], "2026-12-25")
                self.assertTrue(resource["sourceProvenance"]["locator"])

    def test_psytoolkit_materials_cover_practice_and_account_boundaries(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        library = resources["d078-b51-psytoolkit-experiment-library"]
        self.assertEqual((library["mediaType"], library["learningLevel"], library["accessType"]), ("tutorial", "beginner", "free"))
        self.assertIn("no login", library["sourceProvenance"]["locator"])
        self.assertEqual(resources["d078-b51-psytoolkit-online-survey-video"]["mediaType"], "video")
        self.assertEqual(resources["d078-b51-psytoolkit-copy-experiment-video"]["learningLevel"], "intermediate")
        self.assertEqual(resources["d078-b51-psytoolkit-web-platform"]["mediaType"], "software")
        self.assertEqual(resources["d078-b51-psytoolkit-web-platform"]["accessType"], "mixed")

    def test_opensesame_materials_progress_to_python_with_osweb_caveat(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        beginner = resources["d078-b51-opensesame-beginner-experiment-video"]
        intermediate = resources["d078-b51-opensesame-intermediate-python-tutorial"]
        self.assertEqual((beginner["mediaType"], beginner["learningLevel"]), ("video", "beginner"))
        self.assertEqual((intermediate["mediaType"], intermediate["learningLevel"]), ("tutorial", "intermediate"))
        self.assertIn("JavaScript", intermediate["sourceProvenance"]["access_terms"])
        self.assertEqual(resources["d078-b51-opensesame-download"]["mediaType"], "software")

    def test_psychopy_materials_distinguish_old_video_from_current_docs_and_course(self) -> None:
        resources = {resource["id"]: resource for resource in self.ledger["resources"]}
        self.assertEqual(resources["d078-b51-psychopy-getting-started"]["learningLevel"], "beginner")
        self.assertEqual(resources["d078-b51-psychopy-python-course"]["mediaType"], "course")
        self.assertIn("programming concepts", resources["d078-b51-psychopy-python-course"]["sourceProvenance"]["access_terms"])
        self.assertIn("2012", resources["d078-b51-psychopy-stroop-video"]["sourceProvenance"]["access_terms"])
        self.assertEqual(resources["d078-b51-psychopy-learning-pathways"]["learningLevel"], "all_levels")
        self.assertEqual(resources["d078-b51-psychopy-download"]["mediaType"], "software")
        self.assertIn("Stable", resources["d078-b51-psychopy-download"]["sourceProvenance"]["locator"])

    def test_graph_merge_preserves_existing_resources_and_attaches_each_tool_sequence(self) -> None:
        graph = {
            "nodes": [
                {
                    "id": target["node_id"],
                    "item_key": target["item_key"],
                    "label": target["item_name"],
                    "resources": [{"id": "existing-resource"}],
                    "learning_resource_ids": [],
                }
                for target in self.ledger["targets"]
            ]
        }
        apply_domain_methods_resource_enrichment(graph, BATCH_PATH)
        for target in self.ledger["targets"]:
            node = next(row for row in graph["nodes"] if row["id"] == target["node_id"])
            attached = {resource["id"] for resource in node["resources"]}
            with self.subTest(node_id=target["node_id"]):
                self.assertIn("existing-resource", attached)
                self.assertTrue(set(target["resource_ids"]).issubset(attached))


if __name__ == "__main__":
    unittest.main()
