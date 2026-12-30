from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path


AUDIT_DIR = Path(__file__).resolve().parent
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from build_d078_resource_reference_disposition_ledger import build_review_ledger
from export_d078_method_aware_ui_data_2026_10_19 import (
    _learning_resource_metadata_gate,
    _merge_resource_candidate_reviews,
    _student_projection_node,
)


class D078LearningResourceProjectionMetadataTests(unittest.TestCase):
    def test_projection_keeps_only_reviewed_typed_learning_resources(self) -> None:
        provenance = {
            "source_id": "official-source",
            "source_type": "official documentation",
            "locator": "Relevant section",
            "access_terms": "Public",
            "accessed_on": "2026-12-17",
            "verification_status": "opened_and_checked",
        }
        valid = {
            "id": "typed-resource",
            "url": "https://example.org/resource",
            "mediaType": "document",
            "learningLevel": "beginner",
            "sequenceOrder": 10,
            "reviewStatus": "approved_guidance_v1",
            "dataState": "source_backed",
            "sourceProvenance": provenance,
        }
        untyped = {"url": "https://example.org/untyped", "source": "official_or_primary_documentation"}
        invalid_sequence = {**valid, "id": "invalid-sequence", "sequenceOrder": 0}
        source_node = {"id": "domain-item:example", "resources": [valid, untyped, invalid_sequence]}
        original = copy.deepcopy(source_node)

        projected = _student_projection_node(source_node)

        self.assertEqual([resource["id"] for resource in projected["resources"]], ["typed-resource"])
        self.assertEqual(source_node, original)

    def test_candidate_backlog_closes_only_on_terminal_dispositions(self) -> None:
        source_candidates = [
            {"candidate_id": "kept", "node_id": "n1", "url": "https://example.org/kept"},
            {"candidate_id": "new", "node_id": "n2", "url": "https://example.org/new"},
        ]
        review_ledger = {
            "records": [
                {
                    "candidate_id": "kept",
                    "disposition": "promoted_to_typed_resource",
                    "disposition_reason": "Added as a reviewed learner resource.",
                },
                {
                    "candidate_id": "resolved-before-export",
                    "node_id": "n3",
                    "url": "https://example.org/resolved",
                    "disposition": "excluded_nonlearning_reference",
                },
            ]
        }

        records, counts = _merge_resource_candidate_reviews(source_candidates, review_ledger)

        self.assertEqual(counts, {
            "candidate_count": 3,
            "open_candidate_count": 1,
            "reviewed_candidate_count": 2,
            "untracked_candidate_count": 1,
            "unique_url_count": 3,
            "open_unique_url_count": 1,
        })
        self.assertEqual(
            {row["candidate_id"]: row["disposition"] for row in records},
            {
                "kept": "promoted_to_typed_resource",
                "new": "unreviewed",
                "resolved-before-export": "excluded_nonlearning_reference",
            },
        )

    def test_reviewed_withheld_references_do_not_keep_metadata_gate_open(self) -> None:
        gate = _learning_resource_metadata_gate(
            typed_student_resource_records=12,
            withheld_untyped_reference_count=2,
            withheld_unique_url_count=1,
            candidate_counts={
                "candidate_count": 2,
                "open_candidate_count": 0,
                "reviewed_candidate_count": 2,
                "untracked_candidate_count": 0,
            },
        )

        self.assertEqual(gate["status"], "closed_reviewed_untyped_references")
        self.assertEqual(gate["withheld_untyped_reference_count"], 2)
        self.assertEqual(gate["open_candidate_count"], 0)
        self.assertEqual(gate["reviewed_candidate_count"], 2)

    def test_reference_review_builder_preserves_dispositions_and_finds_source_pointers(self) -> None:
        backlog = {
            "source_schema_version": "test-graph",
            "records": [
                {"candidate_id": "with-pointer", "node_id": "n1", "url": "https://example.org/a"},
                {"candidate_id": "raw-only", "node_id": "n2", "url": "https://example.org/b"},
            ],
        }
        projection = {
            "nodes_by_id": {
                "n1": {"learning_links": [{"url": "https://example.org/a", "label": "Source A", "verified_on": "2026-12-17"}]},
                "n2": {"learning_links": []},
            }
        }
        existing = {
            "records": [{
                "candidate_id": "with-pointer",
                "disposition": "duplicate_of_typed_resource",
                "disposition_reason": "An exact typed resource already exists.",
                "replacement_resource_ids": ["typed-a"],
                "reviewed_on": "2026-12-18",
            }]
        }

        ledger = build_review_ledger(backlog, projection, existing)

        self.assertEqual(ledger["candidate_count"], 2)
        self.assertEqual(ledger["open_candidate_count"], 1)
        by_id = {row["candidate_id"]: row for row in ledger["records"]}
        self.assertEqual(by_id["with-pointer"]["reference_evidence"], "same_node_learning_link")
        self.assertEqual(by_id["with-pointer"]["source_pointer_title"], "Source A")
        self.assertEqual(by_id["with-pointer"]["disposition"], "duplicate_of_typed_resource")
        self.assertEqual(by_id["raw-only"]["reference_evidence"], "raw_graph_url_only")
        self.assertEqual(by_id["raw-only"]["disposition"], "unreviewed")


if __name__ == "__main__":
    unittest.main()
