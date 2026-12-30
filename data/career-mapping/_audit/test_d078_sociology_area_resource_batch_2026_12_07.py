from __future__ import annotations

import unittest

from build_d078_sociology_area_resource_batch_2026_12_07 import (
    NEW_RESOURCES,
    TARGET_DEPTH_REVIEW_IDS,
    build_batch,
)


class D078SociologyAreaResourceBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ledger = build_batch()
        cls.targets = {target["target_id"]: target for target in cls.ledger["targets"]}
        cls.resources = {resource["id"]: resource for resource in cls.ledger["resources"]}

    def test_uses_the_frozen_sociology_area_denominator(self) -> None:
        self.assertEqual(self.ledger["target_count"], 34)
        self.assertEqual(len(self.targets), 34)
        self.assertEqual(self.ledger["content_scope"], "resource_links_only")
        self.assertEqual(self.ledger["status"], "locally_prepared_not_live")

    def test_each_remaining_depth_gap_gets_a_direct_relevant_resource(self) -> None:
        expected = {
            "area_enrichment_item:d078-soc-digital-trace-ethics": {
                "d078-area-soc-data-ethics-introduction-video": ("video", "beginner"),
                "d078-psych-digital-trace-introduction-video": ("video", "beginner"),
            },
            "area_enrichment_item:d078-soc-document-analysis": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area_enrichment_item:d078-soc-ethnographic-fieldwork": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area_enrichment_item:d078-soc-interview-focusgroup": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area_enrichment_item:d078-soc-secondary-qual-analysis": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
                "d078-psych-nvivo-advanced-open-access-book": ("book", "advanced"),
            },
            "area_enrichment_item:d078-soc-survey-analysis-r": {
                "d078-area-soc-r-for-data-science": ("book", "beginner"),
            },
            "area_enrichment_item:d078-soc-thematic-analysis": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
                "d078-psych-nvivo-advanced-open-access-book": ("book", "advanced"),
            },
            "area-task:d078-social-anthro-design-bounded-inquiry": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:d078-social-anthro-fieldwork-and-community-evidence": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:d078-social-anthro-secondary-and-documentary-research": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:d078-sociology-social-anthropology-core-task-family": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:d078-sociology-social-anthropology-interpret-social-evidence": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:d078-sociology-social-anthropology-qualitative-interview": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
            "area-task:soc-01": {
                "d078-area-soc-open-qualitative-research-practical-guide": ("book", "advanced"),
            },
        }
        self.assertEqual(set(expected), TARGET_DEPTH_REVIEW_IDS)
        for target_id, resource_map in expected.items():
            target = self.targets[target_id]
            linked_ids = {link["resource_id"] for link in target["resource_links"]}
            with self.subTest(target_id=target_id):
                for resource_id, media_level in resource_map.items():
                    self.assertIn(resource_id, linked_ids)
                    resource = self.resources[resource_id]
                    self.assertEqual((resource["mediaType"], resource["learningLevel"]), media_level)
                    self.assertTrue(resource["url"].startswith("https://"))
                    self.assertTrue(all(link["locator"].endswith(f"Target: {target['target_name']}.")
                                        for link in target["resource_links"]))

    def test_beginner_survey_analysis_sequence_uses_book_then_weighted_example(self) -> None:
        target = self.targets["area_enrichment_item:d078-soc-survey-analysis-r"]
        linked = {link["resource_id"] for link in target["resource_links"]}
        self.assertTrue({
            "d078-area-soc-r-for-data-science",
            "d078-area-soc-r-survey-weights-video",
        }.issubset(linked))
        self.assertEqual(self.resources["d078-area-soc-r-for-data-science"]["sequenceOrder"], 5)
        self.assertEqual(self.resources["d078-area-soc-r-survey-weights-video"]["sequenceOrder"], 50)

    def test_new_resources_are_free_direct_sources_with_scope_caveats(self) -> None:
        new_resources = {resource["id"]: resource for resource in NEW_RESOURCES}
        self.assertEqual(len(new_resources), len(NEW_RESOURCES))
        self.assertTrue(all(resource["accessType"] == "free" for resource in NEW_RESOURCES if resource["id"] in {
            "d078-area-soc-open-qualitative-research-practical-guide",
            "d078-area-soc-r-for-data-science",
            "d078-area-soc-r-survey-weights-video",
            "d078-area-soc-data-ethics-introduction-video",
        }))
        qualitative = new_resources["d078-area-soc-open-qualitative-research-practical-guide"]
        self.assertIn("CC BY-NC 4.0", qualitative["sourceProvenance"]["access_terms"])
        self.assertIn("health and social-care", qualitative["sourceProvenance"]["locator"])
        ethics = new_resources["d078-area-soc-data-ethics-introduction-video"]
        self.assertIn("apply Nigerian data-protection law", ethics["sourceProvenance"]["access_terms"])
        self.assertTrue(all(
            resource_id in {
                link["resource_id"]
                for target in self.ledger["targets"]
                for link in target["resource_links"]
            }
            for resource_id in new_resources
        ))

    def test_unverified_noun_video_is_replaced_by_free_ethnography_video(self) -> None:
        stale_id = "d078-area-noun-css132-ethnography-video"
        video_id = "d078-b21-observation-ethnography-uva-intro"
        target_ids = {
            "area-task:d078-social-anthro-fieldwork-and-community-evidence",
            "area-task:soc-01",
            "area_enrichment_item:d078-soc-ethnographic-fieldwork",
        }
        for target_id in target_ids:
            linked_ids = {link["resource_id"] for link in self.targets[target_id]["resource_links"]}
            self.assertNotIn(stale_id, linked_ids)
            self.assertIn(video_id, linked_ids)
        self.assertEqual(set(self.ledger["superseded_resource_ids_by_target"]), target_ids)
        self.assertNotIn(stale_id, self.resources)


if __name__ == "__main__":
    unittest.main()
