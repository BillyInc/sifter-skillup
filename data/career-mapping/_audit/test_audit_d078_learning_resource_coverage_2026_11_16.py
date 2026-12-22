import unittest

from audit_d078_learning_resource_coverage_2026_11_15 import (
    _domain_description_from_migration,
    _domain_introduction_resource_target,
    _programme_records,
)


class D078CanonicalResourceTargetTests(unittest.TestCase):
    def test_domain_introduction_has_only_definition_and_one_overview_target(self):
        description = _domain_description_from_migration(
            "UPDATE domains SET name = 'Social Sciences & Behavioural Research', "
            "description = 'A domain''s reviewed definition.';"
        )
        graph = {"nodes": [{
            "id": "domain:D078",
            "label": "Social Sciences & Behavioural Research",
            "overview": "A learner-facing domain overview.",
            "student_orientation": {
                "whatItStudies": "What the domain studies.",
                "questions": ["Question one.", "Question two."],
                "evidenceByField": {"whatItStudies": [{"url": "https://example.org/source"}]},
            },
            "learning_links": [{"url": "https://example.org/generic"}],
            "resources": [{"title": "Domain lesson", "url": "https://example.org/domain"}],
            "learningResourceBundles": [{
                "targetId": "D078:domain-definition:001",
                "resources": [{"title": "Domain lesson", "url": "https://example.org/domain"}],
            }],
        }]}

        target = _domain_introduction_resource_target(graph, description)

        self.assertEqual(target["target_id"], "D078:domain-introduction")
        self.assertEqual(target["target_count"], 2)
        self.assertEqual(target["closure_target_count"], 2)
        self.assertEqual(target["targets_without_bundle"], 1)
        self.assertEqual({item["target_id"] for item in target["targets"]}, {
            "D078:domain-definition:001",
            "D078:domain-overview:001",
        })
        self.assertEqual(target["resource_count"], 1)
        self.assertEqual(target["resources"][0]["url"], "https://example.org/domain")

    def test_extra_orientation_copy_does_not_add_closeout_targets(self):
        graph = {"nodes": [{
            "id": "domain:D078",
            "overview": "A learner-facing domain overview.",
            "student_orientation": {
                "whatItStudies": "A description.",
                "questions": ["Question one.", "Question two."],
            },
        }]}

        target = _domain_introduction_resource_target(graph, "Reviewed definition.")

        self.assertEqual(target["target_count"], 2)
        self.assertEqual({item["target_id"] for item in target["targets"]}, {
            "D078:domain-definition:001",
            "D078:domain-overview:001",
        })


class SociologyThemeCandidateCoverageTests(unittest.TestCase):
    def test_candidate_layer_is_audited_separately_from_live_resources(self):
        records, layer = _programme_records()
        theme_records = [record for record in records if record["item_type"] == "curriculum_theme_grouping"]

        self.assertEqual(len(theme_records), 14)
        self.assertGreaterEqual(layer["reviewed_candidate_resource_count"], 37)
        self.assertEqual(layer["coverage_state"], "theme_resource_audit_closed")
        self.assertEqual(layer["open_gap_count"], 0)
        self.assertEqual(layer["open_theme_gap_count"], 0)
        self.assertEqual(layer["terminal_disposition_count"], 4)
        self.assertEqual(layer["theme_closeout_target_count"], 14)
        self.assertEqual(layer["theme_bundle_closed_count"], 14)
        self.assertEqual(layer["theme_gap_terminal_count"], 3)
        self.assertEqual(layer["theme_gap_resolved_count"], 2)
        self.assertEqual(layer["theme_gap_dispositioned_count"], 1)
        self.assertEqual(layer["theme_gate_open_count"], 0)
        self.assertEqual(layer["deferred_enrichment_backlog_count"], 11)
        self.assertEqual(layer["overall_gate_status"], "resolved")
        self.assertTrue(all(record["fixed_bundle_gate_status"] == "pass" for record in theme_records))
        self.assertEqual(layer["live_runtime_resource_count"], 0)
        self.assertEqual(layer["candidate_reviewed_on"], "2026-11-18")
        self.assertNotIn("reviewed_on", layer)

        ideas = layer["theme_candidate_coverage"]["ideas"]
        self.assertEqual(ideas["open_gaps"], [])
        self.assertEqual(ideas["terminal_disposition"]["status"], "resolved")
        research = layer["theme_candidate_coverage"]["research"]
        self.assertEqual(research["open_gaps"], [])
        self.assertEqual(research["terminal_disposition"]["status"], "resolved")
        applied_practice = layer["theme_candidate_coverage"]["applied_practice"]
        self.assertEqual(applied_practice["open_gaps"], [])
        self.assertEqual(applied_practice["terminal_disposition"]["status"], "dispositioned")

    def test_communication_theme_lists_correct_candidate_media_and_levels(self):
        records, _ = _programme_records()
        communication = next(record for record in records if record.get("item_key") == "shared_communication")
        resources = {resource["title"]: resource for resource in communication["resources"]}

        gst101 = resources["Use of English and Communication Skills I (GST101; NOUN courseware)"]
        gst102 = resources["Use of English and Communication Skills II (GST102; NOUN courseware)"]
        report_course = resources["Essay and report writing skills: reports (OpenLearn)"]

        self.assertEqual((gst101["media_type"], gst101["learning_level"]), ("document", "beginner"))
        self.assertEqual((gst102["media_type"], gst102["learning_level"]), ("document", "intermediate"))
        self.assertEqual(report_course["media_type"], "course")
        self.assertEqual(gst101["mappings"][0]["fit_status"], "direct")


if __name__ == "__main__":
    unittest.main()
