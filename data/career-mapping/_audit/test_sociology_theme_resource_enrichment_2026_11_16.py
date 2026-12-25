from __future__ import annotations

import copy
import unittest

from generate_sociology_theme_resource_enrichment_2026_11_16 import load_source, validate_source


class SociologyThemeResourceEnrichmentTests(unittest.TestCase):
    def test_candidate_ledger_closes_exactly_fourteen_themes_and_preserves_backlog(self) -> None:
        data = load_source()

        validate_source(data)

        self.assertEqual(data["coverage_state"], "theme_resource_audit_closed")
        self.assertEqual(data["open_gaps"], [])
        self.assertEqual(len(data["deferred_enrichment_backlog"]), 11)
        self.assertEqual(data["deferred_enrichment_backlog_count"], 11)
        self.assertTrue(all(item["status"] == "deferred_non_blocking" for item in data["deferred_enrichment_backlog"]))
        self.assertEqual(len(data["gap_dispositions"]), 4)
        self.assertEqual(data["theme_closeout_target_count"], 14)
        self.assertEqual(len(data["theme_keys"]), 14)
        self.assertIn("fixed closeout target of exactly 14", data["closure_rule"])
        self.assertIn("non-blocking deferred-enrichment backlog", data["closure_rule"])
        self.assertIn("reopen a closed theme only", data["closure_rule"].lower())
        self.assertIn("not a learner competency audit", data["closure_rule"])
        overall_disposition = next(item for item in data["gap_dispositions"] if item["theme_key"] == "all_themes")
        self.assertEqual(overall_disposition["status"], "resolved")
        self.assertIn("fixed 14-theme pass", overall_disposition["resolution_summary"])
        ideas_disposition = next(item for item in data["gap_dispositions"] if item["theme_key"] == "ideas")
        self.assertEqual(ideas_disposition["status"], "resolved")
        self.assertEqual(len(ideas_disposition["evidence_resource_ids"]), 2)

    def test_theme_closeout_target_cannot_expand(self) -> None:
        data = copy.deepcopy(load_source())
        data["theme_closeout_target_count"] = 15

        with self.assertRaisesRegex(ValueError, "fixed Sociology theme closeout target"):
            validate_source(data)

    def test_unverified_video_content_can_be_review_only_with_free_access(self) -> None:
        data = copy.deepcopy(load_source())
        video = next(item for item in data["resources"] if item["candidate_id"] == "applied-practice-budgit-nigeria-phc-community-engagement-video")

        self.assertEqual(video["access_type"], "free")
        self.assertEqual(video["review_status"], "review_only")
        self.assertEqual(video["metadata"]["playback_status"], "not independently tested")

        video["access_type"] = "dynamic"
        video["review_status"] = "approved_guidance_v1"
        with self.assertRaisesRegex(ValueError, "remain review-only"):
            validate_source(data)

    def test_document_practice_requires_evidence_of_exercises(self) -> None:
        data = copy.deepcopy(load_source())
        resource = next(item for item in data["resources"] if item["candidate_id"] == "communication-noun-gst101-courseware")
        resource["metadata"].pop("practice_evidence")

        with self.assertRaisesRegex(ValueError, "explicit exercise evidence"):
            validate_source(data)

    def test_theme_cannot_close_without_a_direct_approved_video(self) -> None:
        data = copy.deepcopy(load_source())
        for resource in data["resources"]:
            if resource["media_type"] == "video":
                for mapping in resource["mappings"]:
                    if mapping["theme_key"] == "people" and mapping["fit_status"] == "direct":
                        mapping["fit_status"] = "partial"
        with self.assertRaisesRegex(ValueError, "Theme lacks an approved direct video: people"):
            validate_source(data)

    def test_finite_closeout_can_reach_a_valid_closed_state(self) -> None:
        data = copy.deepcopy(load_source())
        dispositions = list(data["gap_dispositions"])
        resources_by_theme = {
            theme: next(
                resource for resource in data["resources"]
                if resource["review_status"] == "approved_guidance_v1"
                and any(mapping["theme_key"] == theme and mapping["fit_status"] == "direct" for mapping in resource["mappings"])
            )
            for theme in data["theme_keys"]
        }
        for gap in data["open_gaps"]:
            theme_key = gap["theme_key"]
            evidence = resources_by_theme[theme_key] if theme_key != "all_themes" else resources_by_theme[data["theme_keys"][0]]
            dispositions.append({
                "theme_key": theme_key,
                "status": "resolved",
                "gap": gap["gap"],
                "needed_evidence": gap["needed_evidence"],
                "resolution_summary": "Synthetic test fixture demonstrating the finite closeout path.",
                "evidence_resource_ids": [evidence["candidate_id"]],
                "searched_sources": ["test fixture"],
                "search_queries": ["test fixture"],
                "closed_on": "2026-11-18",
            })
        data["open_gaps"] = []
        data["gap_dispositions"] = dispositions
        data["coverage_state"] = "theme_resource_audit_closed"

        validate_source(data)

    def test_terminal_disposition_must_reference_known_theme_evidence(self) -> None:
        data = copy.deepcopy(load_source())
        ideas = next(item for item in data["gap_dispositions"] if item["theme_key"] == "ideas")
        ideas["evidence_resource_ids"] = ["missing-resource"]
        with self.assertRaisesRegex(ValueError, "unknown resource"):
            validate_source(data)

    def test_african_history_chapters_link_to_downloadable_books(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        production = resources["african-societies-aehn-production-systems"]
        urbanization = resources["african-societies-aehn-urbanization"]

        self.assertEqual(production["media_type"], "book")
        self.assertTrue(production["url"].endswith(".pdf"))
        self.assertEqual(production["mappings"][0]["fit_status"], "direct")
        self.assertEqual(urbanization["media_type"], "book")
        self.assertTrue(urbanization["url"].endswith(".pdf"))
        self.assertEqual({mapping["theme_key"] for mapping in urbanization["mappings"]}, {"african_societies", "people", "social_change"})

    def test_gelede_film_is_direct_and_scoped_to_two_relevant_themes(self) -> None:
        data = load_source()
        resource = next(item for item in data["resources"] if item["candidate_id"] == "african-societies-unesco-gelede-video")

        self.assertEqual(resource["media_type"], "video")
        self.assertEqual(resource["review_status"], "approved_guidance_v1")
        self.assertEqual(resource["url"], "https://www.youtube.com/watch?v=ycSMt0bjE1c")
        self.assertEqual(resource["metadata"]["source_checked_on"], "2026-11-17")
        self.assertEqual({mapping["theme_key"] for mapping in resource["mappings"]}, {"african_societies", "shared_nigerian_culture"})
        self.assertTrue(all("not representative" in mapping["limitation"].lower() or "not a current survey" in mapping["limitation"].lower() for mapping in resource["mappings"]))

    def test_research_path_adds_practice_local_docs_and_gated_microdata(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}

        self.assertEqual(resources["research-openlearn-qualitative-interviews-course"]["media_type"], "course")
        self.assertEqual(resources["research-nbs-nlfs-q2-2024-methodology-document"]["media_type"], "document")
        self.assertTrue(resources["research-nbs-nlfs-q2-2024-methodology-document"]["url"].endswith("/download/1111"))
        self.assertEqual(resources["research-nbs-nlfs-q2-2024-public-use-dataset"]["media_type"], "dataset")
        self.assertIn("free account", resources["research-nbs-nlfs-q2-2024-public-use-dataset"]["delivery"])
        self.assertEqual(resources["research-nhrec-ethics-training-guide"]["review_status"], "review_only")
        self.assertEqual(resources["research-nhrec-ethics-training-guide"]["access_type"], "dynamic")
        research_disposition = next(item for item in data["gap_dispositions"] if item["theme_key"] == "research")
        self.assertEqual(research_disposition["status"], "resolved")

    def test_research_gap_adds_coding_reproducibility_and_non_health_ethics_resources(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        ids = [
            "research-craft-sociological-research-qualitative-coding-chapter",
            "research-ukds-social-survey-r-analysis-guide",
            "research-tier-protocol-4-reproducible-analysis",
            "research-noun-research-ethics-policy-2024",
            "research-nigeria-data-protection-act-2023",
            "research-ndpc-gaid-2025",
            "research-nesh-social-science-ethics-guidelines-2024",
        ]
        bundle = [resources[resource_id] for resource_id in ids]

        self.assertEqual({resource["media_type"] for resource in bundle}, {"book", "tutorial", "document"})
        self.assertTrue(all(resource["access_type"] == "free" for resource in bundle))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle))
        self.assertEqual(sorted(resource["sequence_order"] for resource in bundle), [35, 45, 55, 55, 60, 65, 70])
        noun_policy = resources["research-noun-research-ethics-policy-2024"]
        self.assertIn("not a national code", noun_policy["metadata"]["scope_note"])
        self.assertIn("NDPR 2019", noun_policy["metadata"]["scope_note"])
        self.assertEqual(resources["research-ndpc-gaid-2025"]["metadata"]["effective_on"], "2025-09-19")
        self.assertEqual(len(next(item for item in data["gap_dispositions"] if item["theme_key"] == "research")["evidence_resource_ids"]), 8)

    def test_applied_practice_gap_closes_with_a_nigerian_video_and_handbook(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        video = resources["applied-practice-budgit-nigeria-phc-community-engagement-video"]
        handbook = resources["applied-practice-naca-community-engagement-training-manual"]
        disposition = next(item for item in data["gap_dispositions"] if item["theme_key"] == "applied_practice")

        self.assertEqual(disposition["status"], "dispositioned")
        self.assertEqual(len(disposition["evidence_resource_ids"]), 3)
        self.assertEqual((video["media_type"], video["region"], video["learning_level"]), ("video", "nigeria", "intermediate"))
        self.assertEqual(video["url"], "https://www.youtube.com/watch?v=BntIIKDPVz0")
        self.assertEqual(video["review_status"], "review_only")
        self.assertEqual(video["metadata"]["playback_status"], "not independently tested")
        self.assertIn("insufficient", disposition["reason"])
        self.assertIn("OpenLearn", disposition["best_available_alternative"])
        self.assertEqual((handbook["media_type"], handbook["region"], handbook["learning_level"]), ("document", "nigeria", "advanced"))
        self.assertIn("HIV/AIDS", handbook["metadata"]["scope_note"])
        self.assertEqual(handbook["sequence_order"], 50)

    def test_communication_path_has_course_video_book_and_nigerian_report(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        communication_resources = [
            resources["research-openlearn-qualitative-interviews-course"],
            resources["research-rutgers-qualitative-focus-groups-chapter"],
            resources["communication-openlearn-talk-the-talk-course"],
            resources["communication-adelaide-oral-academic-presentation-video"],
            resources["communication-nbs-nlfs-q2-2024-report-example"],
        ]

        self.assertEqual({resource["media_type"] for resource in communication_resources}, {"course", "book", "video", "document"})
        self.assertTrue(all(any(mapping["theme_key"] == "shared_communication" for mapping in resource["mappings"]) for resource in communication_resources))
        report = resources["communication-nbs-nlfs-q2-2024-report-example"]
        self.assertTrue(report["url"].endswith("/download/1109"))
        self.assertIn("Nigerian", report["description"])

    def test_thin_theme_bundles_add_direct_local_and_multimedia_resources(self) -> None:
        data = load_source()
        resources_by_theme = {
            theme: [
                resource
                for resource in data["resources"]
                if any(mapping["theme_key"] == theme for mapping in resource["mappings"])
            ]
            for theme in ("technology", "shared_enterprise", "shared_philosophy", "social_change")
        }

        self.assertEqual(len(data["resources"]), 113)
        self.assertTrue(all(any(resource["region"] == "nigeria" for resource in resources) for resources in resources_by_theme.values()))
        self.assertTrue(all(any(resource["media_type"] == "video" for resource in resources) for resources in resources_by_theme.values()))
        self.assertEqual(
            {resource["media_type"] for resource in resources_by_theme["technology"]},
            {"book", "course", "document", "practice", "video"},
        )

        la_net_video = next(
            resource
            for resource in data["resources"]
            if resource["candidate_id"] == "enterprise-lanet-sociocultural-entrepreneurship-video"
        )
        self.assertEqual(la_net_video["review_status"], "review_only")
        self.assertEqual(la_net_video["access_type"], "dynamic")

    def test_nigerian_culture_practice_governance_and_communication_batch(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}

        ethnography = resources["culture-noun-css132-ethnography-nigeria-document"]
        self.assertEqual(ethnography["media_type"], "document")
        self.assertEqual(ethnography["region"], "nigeria")
        self.assertTrue(ethnography["url"].endswith("CSS%20132%20Ethnography%20of%20Nigeria.pdf"))

        community_development = resources["practice-noun-nou303-introduction-community-development"]
        self.assertEqual(community_development["media_type"], "document")
        self.assertIn("practicum", community_development["metadata"]["practice_evidence"])

        governance = resources["governance-govote-good-governance-values-course"]
        data_organizing = resources["applied-practice-govote-data-driven-community-organizing-course"]
        communication = resources["communication-govote-strategic-communications-presentation-course"]
        for course in (governance, data_organizing, communication):
            self.assertEqual(course["access_type"], "free")
            self.assertTrue(course["metadata"]["account_required"])
            self.assertIn("account is required", course["delivery"])

        self.assertEqual(governance["mappings"][0]["theme_key"], "governance")
        self.assertEqual(data_organizing["mappings"][0]["theme_key"], "applied_practice")
        self.assertEqual(communication["mappings"][0]["theme_key"], "shared_communication")

    def test_people_and_applied_practice_batch_adds_direct_noun_and_ui_materials(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}

        demography = resources["people-noun-ehs319-introduction-demography-document"]
        social_psychology = resources["people-noun-pad251-introduction-social-psychology-document"]
        self.assertEqual(demography["media_type"], "document")
        self.assertEqual(demography["metadata"]["course_date"], "2022")
        self.assertEqual(social_psychology["media_type"], "document")
        self.assertEqual(social_psychology["metadata"]["course_units"], 25)

        people_videos = [
            resources["people-ui-psy368-group-processes-video-a"],
            resources["people-ui-psy368-group-processes-video-b"],
        ]
        practice_videos = [
            resources["practice-ui-sow101-social-work-practice-video-a"],
            resources["practice-ui-sow101-social-work-practice-video-b"],
        ]
        self.assertTrue(all(resource["media_type"] == "video" for resource in people_videos + practice_videos))
        self.assertTrue(all(resource["source_url"] == "https://oer.ui.edu.ng/lecture-videos" for resource in people_videos + practice_videos))
        self.assertTrue(all(resource["metadata"]["playback_status"] == "not independently tested" for resource in people_videos + practice_videos))
        self.assertTrue(all(resource["sequence_order"] < next_item["sequence_order"] for resource, next_item in zip(people_videos, people_videos[1:])))
        self.assertTrue(all(resource["sequence_order"] < next_item["sequence_order"] for resource, next_item in zip(practice_videos, practice_videos[1:])))

    def test_conflict_bundle_adds_current_nigerian_reports_and_tiv_documentary(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}

        tiv_documentary = resources["culture-unesco-kwagh-hir-tiv-documentary-video"]
        self.assertEqual(tiv_documentary["media_type"], "video")
        self.assertEqual(tiv_documentary["metadata"]["community"], "Tiv")
        self.assertIn("reuse rights are restricted", tiv_documentary["delivery"].lower())

        wanep_report = resources["peace-wanep-nigeria-human-security-outlook-2026-document"]
        ipcr_report = resources["peace-ipcr-national-conflict-watch-2024-report"]
        self.assertEqual(wanep_report["learning_level"], "advanced")
        self.assertEqual(ipcr_report["metadata"]["report_period"], "March-April 2024")
        self.assertIn("data limitations", wanep_report["mappings"][0]["locator"])
        self.assertIn("inter-coder reliability", ipcr_report["metadata"]["method_note"])

    def test_culture_bundle_includes_distinct_nigerian_regional_cases(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        cases = [
            resources["culture-unesco-ijele-masquerade-anambra-video"],
            resources["culture-unesco-durbar-kano-video"],
            resources["culture-unesco-argungu-fishing-festival-video"],
        ]

        self.assertTrue(all(resource["media_type"] == "video" for resource in cases))
        self.assertTrue(all(resource["region"] == "nigeria" for resource in cases))
        self.assertEqual(len({resource["url"] for resource in cases}), 3)
        self.assertTrue(all(any(mapping["theme_key"] == "shared_nigerian_culture" for mapping in resource["mappings"]) for resource in cases))
        argungu = resources["culture-unesco-argungu-fishing-festival-video"]
        peace_mapping = next(mapping for mapping in argungu["mappings"] if mapping["theme_key"] == "shared_peace_conflict")
        self.assertEqual(peace_mapping["fit_status"], "partial")
        self.assertIn("not a conflict-analysis", peace_mapping["limitation"])

    def test_philosophy_bundle_adds_levelled_direct_nigerian_and_global_resources(self) -> None:
        data = load_source()
        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        bundle = [
            resources["shared-philosophy-openstax-introduction-philosophy-reading-argument-book"],
            resources["shared-philosophy-noun-phl126-introduction-african-philosophy-document"],
            resources["shared-philosophy-noun-phl241-comparative-philosophy-document"],
            resources["shared-philosophy-noun-phl251-african-philosophy-document"],
            resources["shared-philosophy-ifra-sanya-osha-decolonial-philosophy-video"],
        ]

        self.assertEqual({resource["media_type"] for resource in bundle}, {"book", "document", "video"})
        self.assertTrue(all(resource["access_type"] == "free" for resource in bundle))
        self.assertTrue(all(resource["url"].startswith("https://") for resource in bundle))
        self.assertEqual([resource["sequence_order"] for resource in bundle], [20, 25, 40, 45, 50])
        self.assertEqual(bundle[1]["region"], "nigeria")
        self.assertEqual(bundle[2]["metadata"]["course_code"], "PHL 241")
        self.assertIn("all rights reserved", bundle[3]["delivery"].lower())
        self.assertIn("not settled consensus", bundle[3]["metadata"]["critical_use_note"])
        self.assertEqual(bundle[4]["learning_level"], "expert")
        self.assertEqual(bundle[4]["metadata"]["playback_status"], "official IFRA-Nigeria YouTube upload identified; playback not independently tested")
        self.assertIn("practice_evidence", bundle[0]["metadata"])
        ideas_disposition = next(item for item in data["gap_dispositions"] if item["theme_key"] == "ideas")
        philosophy_gap = next(item for item in data["deferred_enrichment_backlog"] if item["theme_key"] == "shared_philosophy")
        self.assertEqual(ideas_disposition["status"], "resolved")
        self.assertEqual(philosophy_gap["status"], "deferred_non_blocking")

    def test_ideas_gap_closes_with_two_nigerian_sociological_theory_sources(self) -> None:
        data = load_source()
        article = next(
            resource
            for resource in data["resources"]
            if resource["candidate_id"] == "ideas-ukah-2026-luckmann-invisible-religion-african-perspective-article"
        )

        self.assertEqual(article["media_type"], "document")
        self.assertEqual(article["learning_level"], "expert")
        self.assertEqual(article["access_type"], "free")
        self.assertEqual(article["metadata"]["license"], "Creative Commons Attribution 4.0 International")
        self.assertEqual(article["metadata"]["doi"], "10.1007/s10746-026-09842-4")
        self.assertIn("Southern African", article["metadata"]["scope_note"])
        self.assertEqual(article["mappings"][0]["theme_key"], "ideas")
        self.assertEqual(article["mappings"][0]["fit_status"], "direct")
        self.assertIn("Nigerian empirical study", article["mappings"][0]["limitation"])

        resources = {resource["candidate_id"]: resource for resource in data["resources"]}
        onwuzuruigbo = resources["ideas-onwuzuruigbo-2018-indigenising-nigerian-sociology-article"]
        adesina = resources["ideas-adesina-2002-sociology-yoruba-studies-article"]
        self.assertEqual({onwuzuruigbo["region"], adesina["region"]}, {"nigeria"})
        self.assertTrue(all(resource["media_type"] == "document" for resource in (onwuzuruigbo, adesina)))
        self.assertTrue(all(resource["mappings"][0]["theme_key"] == "ideas" for resource in (onwuzuruigbo, adesina)))
        self.assertEqual(next(item for item in data["gap_dispositions"] if item["theme_key"] == "ideas")["status"], "resolved")

    def test_each_theme_has_a_direct_approved_video_and_text_resource(self) -> None:
        data = load_source()

        for theme in data["theme_keys"]:
            direct_resources = [
                resource
                for resource in data["resources"]
                if resource["review_status"] == "approved_guidance_v1"
                and any(
                    mapping["theme_key"] == theme and mapping["fit_status"] == "direct"
                    for mapping in resource["mappings"]
                )
            ]

            with self.subTest(theme=theme):
                self.assertTrue(any(resource["media_type"] == "video" for resource in direct_resources))
                self.assertTrue(any(resource["media_type"] in {"book", "document"} for resource in direct_resources))


if __name__ == "__main__":
    unittest.main()
