from __future__ import annotations

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, apply_role_resource_enrichment
from build_d078_role_social_work_research_foundations_resource_batch_2026_12_29 import (
    OUTPUT_PATH,
    RESOURCE_ORDER_BY_TARGET,
    RESOURCE,
    TARGET_LINKS,
    build_batch,
)


def test_social_work_role_and_task_remain_in_the_original_closed_batch() -> None:
    ledger = build_batch()
    targets = {target["target_id"]: target for target in ledger["targets"]}

    assert ledger["target_count"] == 38
    assert set(TARGET_LINKS).issubset(targets)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    for target_id in TARGET_LINKS:
        assert sum(link["resource_id"] == RESOURCE["id"] for link in targets[target_id]["resource_links"]) == 1


def test_video_is_free_beginner_and_discloses_scope() -> None:
    assert RESOURCE["mediaType"] == "video"
    assert RESOURCE["learningLevel"] == "beginner"
    assert RESOURCE["accessType"] == "free"
    assert RESOURCE["url"] == "https://www.youtube.com/watch?v=kLJ8fz8b3Rw"
    assert "not social-work-specific or Nigerian" in TARGET_LINKS["role:D078:8:social-work-researcher"]
    assert "Nigerian" in RESOURCE["sourceProvenance"]["locator"]


def test_projection_keeps_the_video_direct_and_first() -> None:
    ledger = build_batch()
    assert _read_json(OUTPUT_PATH) == ledger
    projection = apply_role_resource_enrichment(_read_json(GRAPH_PATH), OUTPUT_PATH)
    nodes = {node["id"]: node for node in projection.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        video = next(resource for resource in resources if resource["id"] == RESOURCE["id"])
        assert video["url"] == RESOURCE["url"]
        assert video["mediaType"] == "video"
        assert video["learningLevel"] == "beginner"
        ordered_resources = [resource for resource in resources if resource["id"] in RESOURCE_ORDER_BY_TARGET[target_id]]
        assert [resource["sequenceOrder"] for resource in ordered_resources] == list(
            RESOURCE_ORDER_BY_TARGET[target_id].values()
        )
        level_rank = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}
        assert [level_rank[resource["learningLevel"]] for resource in ordered_resources] == sorted(
            level_rank[resource["learningLevel"]] for resource in ordered_resources
        )
        assert video["sequenceOrder"] == 10
        assert video["sequenceOrder"] < min(
            resource["sequenceOrder"] for resource in resources
            if resource["learningLevel"] == "intermediate"
        )
