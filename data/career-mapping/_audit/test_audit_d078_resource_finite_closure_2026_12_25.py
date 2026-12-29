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

from audit_d078_resource_finite_closure_2026_12_25 import (
    JOURNEY_UI_ASSERTIONS,
    RESOURCE_UI_CHECKS,
    UNIT_UI_ASSERTIONS,
    _local_ui_acceptance,
    _missing_depth_levels,
    build_report,
)


class D078FiniteResourceClosureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.report = build_report()

    def test_frozen_total_and_stage_counts_are_exact(self) -> None:
        counts = self.report["counts"]
        self.assertEqual(counts["programme_targets"], 1)
        self.assertEqual(counts["theme_targets"], 14)
        self.assertEqual(counts["domain_targets"], 115)
        self.assertEqual(counts["area_targets"], 201)
        self.assertEqual(counts["role_targets"], 202)
        self.assertEqual(counts["resource_target_total"], 533)
        rows = self.report["target_audit_rows"]
        self.assertEqual(len(rows), 533)
        self.assertEqual(len({row["target_id"] for row in rows}), 533)
        self.assertTrue(all(row["quality_review_status"] == "closed" for row in rows))
        self.assertTrue(all(row["resource_count"] > 0 for row in rows))

    def test_all_layer_resource_gates_are_terminal(self) -> None:
        stages = self.report["stage_status"]
        self.assertEqual(stages["domain"]["quality_closed"], 115)
        self.assertEqual(stages["domain"]["open"], 0)
        self.assertEqual(stages["areas"]["quality_closed"], 201)
        self.assertEqual(stages["areas"]["open"], 0)
        self.assertEqual(stages["roles"]["quality_closed"], 202)
        self.assertEqual(stages["roles"]["open"], 0)
        self.assertEqual(stages["roles"]["route_contexts_complete"], 423)
        self.assertEqual(stages["roles"]["route_contexts_open"], 0)

    def test_every_target_has_multiple_types_and_an_instructional_resource(self) -> None:
        diversity = self.report["resource_detail_summary"]["media_type_diversity"]
        self.assertEqual(diversity["targets_with_two_or_more_distinct_media_types"], 533)
        self.assertEqual(diversity["targets_with_instructional_media_type"], 533)
        self.assertEqual(diversity["review_queue"], [])
        self.assertEqual(diversity["type_count_distribution"], {"2": 6, "3": 143, "4": 239, "5": 107, "6": 23, "7": 15})
        self.assertTrue(all(row["distinct_media_type_count"] >= 2 for row in self.report["target_audit_rows"]))
        self.assertTrue(all(row["has_instructional_media"] for row in self.report["target_audit_rows"]))

    def test_all_eleven_notes_resolve_to_existing_targets_and_links(self) -> None:
        entries = self.report["deferred_theme_crosswalk"]
        self.assertEqual(len(entries), 11)
        self.assertEqual(self.report["counts"]["deferred_theme_notes"], 11)
        for entry in entries:
            with self.subTest(theme_key=entry["theme_key"]):
                self.assertEqual(entry["terminal_result"], "deferred_non_blocking_crosswalked")
                self.assertGreaterEqual(len(entry["target_refs"]), 1)
                self.assertGreaterEqual(len(entry["evidence_resources"]), 1)
                self.assertEqual(entry["target_additions"], 0)
                self.assertEqual(entry["resource_additions"], 0)
                self.assertTrue(all(row["url"].startswith("https://") for row in entry["evidence_resources"]))

    def test_target_closure_is_distinct_from_resource_detail_and_product_acceptance(self) -> None:
        self.assertEqual(
            self.report["status"],
            "resource_detail_closed_product_acceptance_pending",
        )
        self.assertNotIn("finite depth/access queues", self.report["remaining_gate"])
        self.assertIn("UI acceptance evidence set", self.report["remaining_gate"])
        self.assertEqual(self.report["live_status"], "local_audit_artifacts_only_not_database_or_release_proof")

    def test_all_local_ui_evidence_closes_only_the_resource_product_gate(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            resource_path = temp_path / "resource-browser.json"
            role_path = temp_path / "role-browser.json"
            unit_path = temp_path / "resource-unit.json"
            journey_path = temp_path / "journey-unit.json"
            resource_path.write_text(json.dumps({
                "scope": "bounded resource-focused acceptance",
                "liveApiVerified": False,
                "fixtureMode": "isolated local browser fixture",
                "checklistSummary": {"status": "passed", "passed": 5, "expected": 5, "unmockedApiCallCount": 0},
                "checklist": [{"name": name, "result": "PASS"} for name in RESOURCE_UI_CHECKS],
            }), encoding="utf-8")
            role_path.write_text(json.dumps({
                "scope": "bounded role-introduction resource acceptance",
                "liveApiVerified": False,
                "fixtureMode": "isolated local browser fixture",
                "checklistSummary": {"status": "passed", "passed": 19, "expected": 19, "unmockedApiCallCount": 0},
                "checklist": [{
                    "name": "Role introduction explains the role with a directly openable video",
                    "result": "PASS",
                    "evidence": {"role": f"role-{index}", "mediaType": "video", "directOpenActionVisible": True},
                } for index in range(19)],
            }), encoding="utf-8")
            unit_path.write_text(json.dumps({
                "numFailedTestSuites": 0,
                "numFailedTests": 0,
                "numPassedTestSuites": 4,
                "numPassedTests": len(UNIT_UI_ASSERTIONS),
                "testResults": [{"assertionResults": [{"fullName": name, "status": "passed"} for name in UNIT_UI_ASSERTIONS]}],
            }), encoding="utf-8")
            journey_path.write_text(json.dumps({
                "numFailedTestSuites": 0,
                "numFailedTests": 0,
                "numPassedTestSuites": 1,
                "numPassedTests": len(JOURNEY_UI_ASSERTIONS),
                "testResults": [{"assertionResults": [{"fullName": name, "status": "passed"} for name in JOURNEY_UI_ASSERTIONS]}],
            }), encoding="utf-8")

            report = build_report(
                resource_acceptance_path=resource_path,
                role_acceptance_path=role_path,
                unit_acceptance_path=unit_path,
                journey_acceptance_path=journey_path,
            )

            self.assertEqual(report["status"], "resource_detail_closed_local_ui_acceptance_passed")
            self.assertEqual(report["local_ui_acceptance"]["status"], "passed")
            self.assertFalse(report["local_ui_acceptance"]["live_api_verified"])
            self.assertIn("No D078 learning-resource enrichment", report["remaining_gate"])

    def test_local_ui_acceptance_stays_open_for_partial_or_failed_evidence(self) -> None:
        partial = _local_ui_acceptance(Path("resource.json"), None, None, None)
        self.assertEqual(partial["status"], "incomplete")
        self.assertEqual(len(partial["missing_reports"]), 3)

    def test_link_placements_are_deduplicated_for_resource_review(self) -> None:
        detail = self.report["resource_detail_summary"]
        self.assertEqual(detail["target_link_placements"], 3402)
        self.assertEqual(detail["unique_linked_resource_ids"], 1385)
        self.assertEqual(detail["reused_placements_beyond_first_use"], 2017)
        self.assertEqual(detail["canonical_records_resolved"], 1385)
        self.assertEqual(detail["canonical_records_missing"], 0)

    def test_access_and_depth_queues_are_explicit_and_finite(self) -> None:
        detail = self.report["resource_detail_summary"]
        self.assertEqual(detail["access_type_counts_by_unique_resource"].get("paid", 0), 0)
        self.assertEqual(detail["open_access_resource_count"], 0)
        self.assertEqual(detail["access_type_counts_by_unique_resource"].get("dynamic", 0), 0)
        self.assertEqual(detail["access_type_counts_by_unique_resource"].get("free"), 1295)
        self.assertEqual(detail["access_type_counts_by_unique_resource"].get("mixed"), 90)
        self.assertEqual(detail["progression_review_target_count"], 0)
        self.assertEqual(detail["progression_review_target_count"], len(detail["progression_review_queue"]))
        self.assertEqual(detail["terminal_progression_disposition_count"], 2)
        self.assertEqual(detail["applied_sequence_complete_count"], 485)
        self.assertEqual(detail["orientation_range_complete_count"], 46)
        self.assertEqual(
            detail["applied_sequence_complete_count"]
            + detail["orientation_range_complete_count"]
            + detail["terminal_progression_disposition_count"],
            533,
        )
        self.assertEqual(len(detail["access_review_queue"]), 0)
        terminal_ids = {row["target_id"] for row in detail["terminal_progression_dispositions"]}
        self.assertEqual(terminal_ids, {
            "programme-theme:sociology:shared_nigerian_culture",
            "career-context:D078:d078-statistical-tool-choice",
        })
        self.assertFalse(any(row["target_layer"] == "domain" for row in detail["progression_review_queue"]))
        self.assertEqual(detail["applied_skill_target_count"], 486)
        self.assertEqual(detail["orientation_target_count"], 47)
        self.assertEqual(
            detail["applied_skill_target_count"] + detail["orientation_target_count"],
            self.report["counts"]["resource_target_total"],
        )
        self.assertTrue(all(row["missing_depth_levels"] for row in detail["progression_review_queue"]))
        self.assertTrue(all(
            not row["missing_depth_levels"] or row.get("progression_disposition") == "adequate_for_target_scope"
            for row in self.report["target_audit_rows"]
            if row["acceptance_result"] == "pass_resource_detail_gate"
        ))
        reviewed_nbs_ids = {
            "d078-area-econ-nbs-ghs-panel-data",
            "d078-area-econ-nbs-nlfs-data",
            "d078-b12-secondary-nbs-nlfs",
            "d078-b15-nbs-ghs-panel",
            "d078-b27-nbs-ghs-panel",
            "d078-b27-nbs-time-use",
            "d078-method-nbs-ghs-panel-sampling",
            "d078-method-nbs-time-use-catalog",
        }
        self.assertFalse(reviewed_nbs_ids.intersection(row["resource_id"] for row in detail["access_review_queue"]))
        self.assertEqual(
            sum(row["acceptance_result"] == "pass_resource_detail_gate" for row in self.report["target_audit_rows"]),
            533 - detail["progression_review_target_count"],
        )
        self.assertEqual(
            {key: value for key, value in detail["target_detail_status_counts"].items() if value},
            {
                "applied_sequence_present": 485,
                "orientation_range_present": detail["orientation_range_complete_count"],
                "progression_scope_closed": detail["terminal_progression_disposition_count"],
            },
        )

    def test_verified_policy_task_depth_gaps_are_closed(self) -> None:
        closed_ids = {
            "area-task:d078-politics-governance-public-policy-ai-supported-policy-evidence-synthesis",
            "area-task:d078-politics-governance-public-policy-evaluate-ai-enabled-public-interventions",
            "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis",
            "area-task:d078-politics-governance-public-policy-monitoring-evaluation",
            "area-task:d078-politics-governance-public-policy-political-survey-opinion",
            "area-task:d078-politics-governance-public-policy-responsible-ai-assisted-opinion-survey-workflow",
        }
        rows = {row["target_id"]: row for row in self.report["target_audit_rows"]}
        self.assertTrue(all(rows[target_id]["acceptance_result"] == "pass_resource_detail_gate" for target_id in closed_ids))
        open_ids = {row["target_id"] for row in self.report["resource_detail_summary"]["progression_review_queue"]}
        self.assertFalse(closed_ids.intersection(open_ids))

    def test_depth_gate_requires_explicit_staged_resources(self) -> None:
        self.assertEqual(
            _missing_depth_levels("area-task:example", ["beginner", "intermediate"]),
            ["advanced_or_expert"],
        )
        self.assertEqual(
            _missing_depth_levels("area-task:example", ["all_levels", "beginner", "intermediate"]),
            ["advanced_or_expert"],
        )
        self.assertEqual(
            _missing_depth_levels("area-task:example", ["beginner", "intermediate", "expert"]),
            [],
        )
        self.assertEqual(
            _missing_depth_levels("programme-theme:sociology:example", ["beginner"]),
            ["one_additional_level"],
        )
        self.assertEqual(
            _missing_depth_levels("programme-theme:sociology:example", ["beginner", "advanced"]),
            [],
        )

    def test_new_domain_resource_bundles_have_progression_and_multiple_media(self) -> None:
        expected = {
            "career-context:D078:d078-survey-data-collection-tool": {"beginner", "intermediate", "expert"},
            "career-context:D078:reference_and_literature_management": {"beginner", "intermediate", "advanced"},
            "route-graph:domain-item:d078-conversation-analysis": {"beginner", "intermediate", "advanced"},
            "route-graph:domain-item:d078-dedoose-tool": {"beginner", "advanced"},
            "route-graph:domain-item:d078-qualcoder-tool": {"beginner", "intermediate", "advanced"},
        }
        rows = {row["target_id"]: row for row in self.report["target_audit_rows"]}
        for target_id, levels in expected.items():
            with self.subTest(target_id=target_id):
                self.assertTrue(levels.issubset(set(rows[target_id]["resource_learning_levels"])))
                self.assertGreaterEqual(len(rows[target_id]["resource_media_types"]), 2)


if __name__ == "__main__":
    unittest.main()
