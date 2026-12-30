from __future__ import annotations

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, apply_role_resource_enrichment
from build_d078_role_demographer_foundations_resource_batch_2026_12_29 import (
    OUTPUT_PATH,
    RESOURCE_ORDER_BY_TARGET,
    RESOURCE,
    TARGET_LINKS,
    build_batch,
)


def test_batch_adds_only_the_two_open_demographer_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 38
    targets = {target["target_id"]: target for target in ledger["targets"]}
    assert set(TARGET_LINKS).issubset(targets)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    for target_id in TARGET_LINKS:
        assert sum(link["resource_id"] == RESOURCE["id"] for link in targets[target_id]["resource_links"]) == 1


def test_video_is_free_beginner_material_with_regional_caveat() -> None:
    assert RESOURCE["mediaType"] == "video"
    assert RESOURCE["learningLevel"] == "beginner"
    assert RESOURCE["accessType"] == "free"
    assert RESOURCE["url"] == "https://www.youtube.com/watch?v=JaTSCDxnnEY"
    assert "India-specific examples" in RESOURCE["sourceProvenance"]["locator"]
    assert "free audit access" in RESOURCE["sourceProvenance"]["access_terms"]
    assert all(locator.strip() for locator in TARGET_LINKS.values())


def test_role_projection_keeps_video_first_and_direct() -> None:
    ledger = build_batch()
    assert _read_json(OUTPUT_PATH) == ledger
    projection = apply_role_resource_enrichment(_read_json(GRAPH_PATH), OUTPUT_PATH)
    nodes = {node["id"]: node for node in projection.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        linked = next(resource for resource in resources if resource["id"] == RESOURCE["id"])
        assert linked["url"] == RESOURCE["url"]
        assert linked["mediaType"] == "video"
        assert linked["learningLevel"] == "beginner"
        assert resources == sorted(resources, key=lambda resource: (resource.get("sequenceOrder", 0), resource.get("id", "")))
        ordered_resources = [resource for resource in resources if resource["id"] in RESOURCE_ORDER_BY_TARGET[target_id]]
        assert [resource["sequenceOrder"] for resource in ordered_resources] == list(
            RESOURCE_ORDER_BY_TARGET[target_id].values()
        )
        level_rank = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}
        assert [level_rank[resource["learningLevel"]] for resource in ordered_resources] == sorted(
            level_rank[resource["learningLevel"]] for resource in ordered_resources
        )
        assert linked["sequenceOrder"] == 10
        assert linked["sequenceOrder"] < min(
            resource["sequenceOrder"] for resource in resources
            if resource["learningLevel"] == "intermediate"
        )
