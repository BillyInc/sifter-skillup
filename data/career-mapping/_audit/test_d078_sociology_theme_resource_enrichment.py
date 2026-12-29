from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_sociology_theme_resource_enrichment import LEDGER_PATH, apply_sociology_theme_resource_enrichment


class SociologyThemeResourceProjectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ledger = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
        self.graph = {
            "nodes": [
                {
                    "id": f"programme-theme:sociology:{theme_key}",
                    "kind": "programme_theme",
                    "resources": [],
                    "learning_resource_ids": [],
                }
                for theme_key in self.ledger["theme_keys"]
            ]
        }

    def _project(self) -> dict:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "theme-resources.json"
            path.write_text(json.dumps(self.ledger), encoding="utf-8")
            return apply_sociology_theme_resource_enrichment(self.graph, path)

    def test_projects_approved_direct_resources_to_all_fourteen_themes(self) -> None:
        graph = self._project()
        themes = [node for node in graph["nodes"] if node["kind"] == "programme_theme"]
        self.assertEqual(len(themes), 14)
        self.assertTrue(all(node["resources"] for node in themes))
        for node in themes:
            for resource in node["resources"]:
                self.assertEqual(resource["ownershipScope"], "programme")
                self.assertEqual(resource["reviewStatus"], "approved_guidance_v1")
                self.assertEqual(resource["sourceProvenance"]["fit_status"], "direct")
                self.assertTrue(resource["url"].startswith("https://"))
                self.assertTrue(resource["sourceProvenance"]["locator"].strip())
                self.assertTrue(resource["mediaType"])
                self.assertTrue(resource["learningLevel"])
                self.assertIsInstance(resource["sequenceOrder"], int)
                self.assertGreater(resource["sequenceOrder"], 0)

    def test_preserves_resource_type_level_and_access_for_student_badges(self) -> None:
        graph = self._project()
        all_resources = [resource for node in graph["nodes"] for resource in node["resources"]]
        self.assertGreaterEqual(len(all_resources), 100)
        self.assertTrue(all(resource["mediaType"] in {"book", "document", "video", "course", "tutorial", "practice", "dataset"} for resource in all_resources))
        self.assertTrue(all(resource["learningLevel"] in {"beginner", "intermediate", "advanced", "expert"} for resource in all_resources))
        self.assertTrue(all(resource["accessType"] in {"free", "dynamic", "mixed"} for resource in all_resources))
        self.assertTrue(all(resource["sequenceOrder"] is not None for resource in all_resources))

    def test_does_not_project_review_only_candidates(self) -> None:
        graph = self._project()
        projected_ids = {
            resource["sourceProvenance"]["candidate_id"]
            for node in graph["nodes"] for resource in node["resources"]
        }
        review_only_ids = {
            resource["candidate_id"]
            for resource in self.ledger["resources"]
            if resource.get("review_status") != "approved_guidance_v1"
        }
        self.assertFalse(projected_ids & review_only_ids)

    def test_rejects_resource_without_positive_sequence_order(self) -> None:
        candidate = next(
            resource for resource in self.ledger["resources"]
            if resource.get("review_status") == "approved_guidance_v1"
            and any(mapping.get("fit_status") == "direct" for mapping in resource.get("mappings") or [])
        )
        candidate["sequence_order"] = None

        with self.assertRaisesRegex(ValueError, "positive sequence order"):
            self._project()


if __name__ == "__main__":
    unittest.main()
