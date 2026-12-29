from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

import apply_d078_resource_projection_delta as delta


class D078ResourceProjectionDeltaTests(unittest.TestCase):
    def test_area_target_reused_domain_resources_trigger_projection(self) -> None:
        resource_ids = delta._area_ledger_resource_ids({
            "resources": [],
            "targets": [{
                "resource_links": [
                    {"resource_id": "domain-resource-one", "locator": "Exact section"},
                    {"resource_id": "domain-resource-two", "locator": "Exact page"},
                ],
            }],
        })

        self.assertEqual(resource_ids, {"domain-resource-one", "domain-resource-two"})

    def test_new_area_only_resources_trigger_their_area_target_projection(self) -> None:
        target_id = "area_enrichment_item:projection-delta-test"
        hidden_target_id = "area-task:projection-delta-hidden-task"
        resources = [
            {
                "id": "projection-delta-document",
                "domainId": "D078",
                "ownershipScope": "domain",
                "reviewStatus": "approved_guidance_v1",
                "resourceType": "skill_learning",
                "targetName": "Direct methods document",
                "provider": "Test source",
                "region": "global",
                "accessType": "free",
                "mediaType": "document",
                "learningLevel": "advanced",
                "sequenceOrder": 30,
                "url": "https://example.org/document",
                "sourceUrl": "https://example.org/document",
                "sourceConfidence": "high",
                "dataState": "source_backed",
                "sourceProvenance": {
                    "source_id": "test-document",
                    "source_type": "official guide",
                    "locator": "Exact document section",
                    "access_terms": "Free public access",
                    "accessed_on": "2026-12-23",
                    "verification_status": "opened_and_checked",
                },
            },
            {
                "id": "projection-delta-video",
                "domainId": "D078",
                "ownershipScope": "domain",
                "reviewStatus": "approved_guidance_v1",
                "resourceType": "skill_learning",
                "targetName": "Direct methods video",
                "provider": "Test source",
                "region": "global",
                "accessType": "free",
                "mediaType": "video",
                "learningLevel": "beginner",
                "sequenceOrder": 10,
                "url": "https://example.org/video",
                "sourceUrl": "https://example.org/video",
                "sourceConfidence": "high",
                "dataState": "source_backed",
                "sourceProvenance": {
                    "source_id": "test-video",
                    "source_type": "official video",
                    "locator": "Full video",
                    "access_terms": "Free public access",
                    "accessed_on": "2026-12-23",
                    "verification_status": "opened_and_checked",
                },
            },
            {
                "id": "projection-delta-course",
                "domainId": "D078",
                "ownershipScope": "domain",
                "reviewStatus": "approved_guidance_v1",
                "resourceType": "skill_learning",
                "targetName": "Direct methods course",
                "provider": "Test source",
                "region": "global",
                "accessType": "free",
                "mediaType": "course",
                "learningLevel": "intermediate",
                "sequenceOrder": 20,
                "url": "https://example.org/course",
                "sourceUrl": "https://example.org/course",
                "sourceConfidence": "high",
                "dataState": "source_backed",
                "sourceProvenance": {
                    "source_id": "test-course",
                    "source_type": "official course",
                    "locator": "Course lessons",
                    "access_terms": "Free public access",
                    "accessed_on": "2026-12-23",
                    "verification_status": "opened_and_checked",
                },
            },
        ]
        projection = {
            "source_schema_version": "projection-delta-test-v1",
            "nodes_by_id": {
                "domain:D078": {
                    "id": "domain:D078",
                    "kind": "domain",
                    "label": "Sociology",
                    "resources": [],
                },
                hidden_target_id: {
                    "id": hidden_target_id,
                    "kind": "area_task_family",
                    "label": "Hidden task family",
                    "area_id": "D078:test-area",
                    "student_visible": False,
                    "resources": [{"id": "hidden-resource"}],
                },
            },
        }
        area_inventory = {
            "inventory_status": "frozen_target_denominator",
            "domain_gate": {"status": "closed_domain_resource_link_inventory"},
            "source_graph": {"schema_version": "projection-delta-test-v1"},
            "targets": [
                {
                    "target_id": target_id,
                    "target_name": "Projection delta target",
                    "source_node_kind": "area_enrichment_item",
                    "area_id": "D078:test-area",
                    "item_type": "method",
                    "student_visible": True,
                    "student_selectable": True,
                },
                {
                    "target_id": hidden_target_id,
                    "target_name": "Hidden task family",
                    "source_node_kind": "area_task_family",
                    "area_id": "D078:test-area",
                    "item_type": "task_family",
                    "student_visible": False,
                    "student_selectable": False,
                },
            ],
        }
        domain_inventory = {
            "status": "closed_domain_resource_link_inventory",
            "counts": {
                "quality_closed_targets": 1,
                "fixed_domain_target_total": 1,
                "open_quality_targets": 0,
            },
            "domain_learning_items": [],
        }
        area_ledger = {
            "schema_version": 1,
            "batch_id": "projection-delta-test",
            "content_scope": "resource_links_only",
            "area_id": "D078:test-area",
            "target_count": 1,
            "status": "locally_prepared_not_live",
            "merge_existing_resources": True,
            "resources": resources,
            "targets": [{
                "target_id": target_id,
                "target_name": "Projection delta target",
                "area_id": "D078:test-area",
                "quality_review_status": "closed",
                "quality_reviewed_on": "2026-12-23",
                "nigeria_context_required": False,
                "resource_links": [
                    {"resource_id": resource["id"], "locator": resource["sourceProvenance"]["locator"]}
                    for resource in resources
                ],
            }],
        }

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            area_inventory_path = root / "area-inventory.json"
            domain_inventory_path = root / "domain-inventory.json"
            area_ledger_path = root / "area-ledger.json"
            backlog_path = root / "backlog.json"
            review_path = root / "review.json"
            source_graph_path = root / "source-graph.json"
            for path, value in (
                (area_inventory_path, area_inventory),
                (domain_inventory_path, domain_inventory),
                (area_ledger_path, area_ledger),
                (backlog_path, {"records": []}),
                (review_path, {"records": []}),
            ):
                path.write_text(json.dumps(value), encoding="utf-8")
            source_graph_path.write_text(json.dumps({
                "schema_version": "projection-delta-test-v1",
                "nodes": [{
                    "id": target_id,
                    "kind": "area_enrichment_item",
                    "label": "Projection delta target",
                    "area_id": "D078:test-area",
                    "student_visible": True,
                    "student_selectable": True,
                    "resources": [],
                    "learning_resource_ids": [],
                }],
            }, indent=2), encoding="utf-8")

            with (
                patch.object(delta, "AREA_INVENTORY_PATH", area_inventory_path),
                patch.object(delta, "DOMAIN_INVENTORY_PATH", domain_inventory_path),
                patch.object(delta, "RESOURCE_BACKLOG_OUT", backlog_path),
                patch.object(delta, "RESOURCE_REVIEW_LEDGER", review_path),
                patch.object(delta, "SOURCE_GRAPH_PATH", source_graph_path),
            ):
                summary, _ = delta.apply_projection_delta(projection, [], [area_ledger_path])

        self.assertEqual(summary["domain_target_count"], 0)
        self.assertEqual(summary["area_target_count"], 1)
        self.assertEqual(summary["added_area_source_nodes"], 1)
        self.assertEqual(summary["typed_student_resource_records"], 3)
        self.assertNotIn(hidden_target_id, projection["nodes_by_id"])
        projected_resources = projection["nodes_by_id"][target_id]["resources"]
        self.assertEqual(
            {resource["id"] for resource in projected_resources},
            {resource["id"] for resource in resources},
        )


if __name__ == "__main__":
    unittest.main()
