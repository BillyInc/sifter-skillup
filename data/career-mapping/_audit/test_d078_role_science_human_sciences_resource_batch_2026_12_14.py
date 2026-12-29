from __future__ import annotations

from build_d078_role_science_human_sciences_resource_batch_2026_12_14 import (
    ARCHAEOLOGY_IDS,
    APPLIED_ZOOLOGY_IDS,
    BEHAVIOUR_BIOLOGY_IDS,
    BIOLOGY_IDS,
    GENOMICS_IDS,
    GEOLOGY_IDS,
    GROUPS,
    OUTPUT_PATH,
    PSYCHOLOGY_IDS,
    RESOURCES,
    REVIEWED_TODAY_IDS,
    THANATOLOGY_BIOLOGY_IDS,
    build_batch,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, ROLE_INVENTORY_PATH, apply_role_resource_enrichment
from sync_d078_role_resource_batch_to_ui_projection import project_role_resource_batch


def test_batch_closes_only_fifteen_frozen_open_role_items() -> None:
    ledger = build_batch()

    expected_ids = {*GENOMICS_IDS, *PSYCHOLOGY_IDS, *ARCHAEOLOGY_IDS, *GEOLOGY_IDS, *BIOLOGY_IDS}
    assert ledger["target_count"] == 15
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 15}
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert {target["target_id"] for target in ledger["targets"]} == expected_ids
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])
    assert all(
        target["quality_reviewed_on"] == ("2026-12-15" if target["target_id"] in REVIEWED_TODAY_IDS else "2026-12-14")
        for target in ledger["targets"]
    )
    assert all(target["nigeria_context_required"] for target in ledger["targets"])


def test_each_bundle_is_multiformat_multilevel_and_located() -> None:
    ledger = build_batch()
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert len(RESOURCES) == 70
    for target_ids, _, resource_ids in GROUPS.values():
        assert len(target_ids) > 0
        assert len(resource_ids) == 10

    for target in ledger["targets"]:
        links = target["resource_links"]
        attached = [resources[link["resource_id"]] for link in links]
        assert len(links) == 10
        assert len({link["resource_id"] for link in links}) == 10
        assert len({resource["mediaType"] for resource in attached}) >= 4
        assert {"beginner", "intermediate", "advanced", "expert"} <= {
            resource["learningLevel"] for resource in attached
        }
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert [resource["sequenceOrder"] for resource in attached] == sorted(
            resource["sequenceOrder"] for resource in attached
        )
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_sensitive_specialist_and_access_boundaries_are_explicit() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    genomic_terms = resources["d078-science-genomics-igsr-data"]["sourceProvenance"]["access_terms"].lower()
    assert "not a proxy for all nigerians" in genomic_terms
    assert "consent" in resources["d078-science-genomics-h3africa-consent"]["sourceProvenance"]["access_terms"].lower()
    forensic_terms = resources["d078-science-psych-forensic-curriculum"]["sourceProvenance"]["access_terms"].lower()
    assert "not as an undergraduate qualification" in forensic_terms
    assert "not a substitute for nigerian review rules" in resources[
        "d078-science-psych-openstax-ethics"
    ]["sourceProvenance"]["access_terms"].lower()
    conservation_terms = resources["d078-science-arch-iccrom-conservation"]["sourceProvenance"]["access_terms"].lower()
    assert "selective" in conservation_terms and "experienced heritage professionals" in conservation_terms
    geology_terms = resources["d078-science-geology-mit-video"]["sourceProvenance"]["access_terms"].lower()
    assert "incorrect pyramids date" in geology_terms and "ics chart" in geology_terms
    animal_terms = resources["d078-science-biology-aza-methods"]["sourceProvenance"]["access_terms"].lower()
    assert "ethics approval" in animal_terms and "appropriate expertise" in animal_terms
    genetics_terms = resources["d078-socialbiology-human-genetics"]["sourceProvenance"]["access_terms"].lower()
    assert "genetic determinism" in genetics_terms and "stereotyping" in genetics_terms
    assert "medical responsibility" in resources["d078-thanatology-biology-who-cause-death"]["sourceProvenance"]["access_terms"].lower()
    assert "historical estimates through 2022" in resources["d078-thanatology-biology-nbs-bulletin"]["sourceProvenance"]["access_terms"].lower()
    assert "marked draft" in resources["d078-thanatology-biology-who-icd-guide"]["sourceProvenance"]["access_terms"].lower()


def test_conditional_biology_bundles_match_the_role_context() -> None:
    ledger = build_batch()
    targets = {target["target_id"]: target for target in ledger["targets"]}

    animal_resource_ids = {resource["id"] for resource in RESOURCES[40:50]}
    behaviour_resource_ids = {resource["id"] for resource in RESOURCES[50:60]}
    thanatology_resource_ids = {resource["id"] for resource in RESOURCES[60:70]}
    assert {target["target_id"] for target in ledger["targets"] if target["target_id"] in APPLIED_ZOOLOGY_IDS} == set(APPLIED_ZOOLOGY_IDS)
    assert {target["target_id"] for target in ledger["targets"] if target["target_id"] in BEHAVIOUR_BIOLOGY_IDS} == set(BEHAVIOUR_BIOLOGY_IDS)
    assert {target["target_id"] for target in ledger["targets"] if target["target_id"] in THANATOLOGY_BIOLOGY_IDS} == set(THANATOLOGY_BIOLOGY_IDS)

    attached = {
        target_id: {link["resource_id"] for link in targets[target_id]["resource_links"]}
        for target_id in BIOLOGY_IDS
    }
    assert attached[APPLIED_ZOOLOGY_IDS[0]] == animal_resource_ids
    assert attached[BEHAVIOUR_BIOLOGY_IDS[0]] == behaviour_resource_ids
    assert attached[THANATOLOGY_BIOLOGY_IDS[0]] == thanatology_resource_ids
    assert "conditional" in targets[BEHAVIOUR_BIOLOGY_IDS[0]]["resource_links"][0]["locator"].lower()
    assert "conditional" in targets[THANATOLOGY_BIOLOGY_IDS[0]]["resource_links"][0]["locator"].lower()
    assert {
        target_id: set(resource_ids)
        for target_id, resource_ids in ledger["superseded_resource_ids_by_target"].items()
    } == {
        BEHAVIOUR_BIOLOGY_IDS[0]: animal_resource_ids,
        THANATOLOGY_BIOLOGY_IDS[0]: animal_resource_ids | {"d078-thanatology-biology-wh-anacod"},
    }


def test_graph_projection_assigns_resources_to_each_target_role() -> None:
    graph = _read_json(GRAPH_PATH)
    inventory = _read_json(ROLE_INVENTORY_PATH)
    projected = apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in projected.get("nodes") or [] if node.get("id")}
    inventory_by_id = {row["target_id"]: row for row in inventory["targets"]}
    resources = {resource["id"]: resource for resource in RESOURCES}
    superseded = {resource["id"] for resource in RESOURCES[40:50]}

    for target in build_batch()["targets"]:
        target_id = target["target_id"]
        node = nodes[target_id]
        projected_resources = {resource["id"]: resource for resource in node.get("resources") or []}
        for link in target["resource_links"]:
            resource_id = link["resource_id"]
            assert resource_id in projected_resources
            projected_resource = projected_resources[resource_id]
            expected_role_ids = inventory_by_id[target_id]["role_ids"]
            expected_role_id = expected_role_ids[0] if len(expected_role_ids) == 1 else None
            assert projected_resource["ownershipScope"] == "role"
            assert projected_resource["roleId"] == expected_role_id
            assert projected_resource["mediaType"] == resources[resource_id]["mediaType"]
        if target_id in REVIEWED_TODAY_IDS:
            assert not superseded & {resource["id"] for resource in node["resources"]}


def test_ui_projection_contains_typed_ordered_resources_for_all_targets() -> None:
    ui_projection = _read_json(OUTPUT_PATH.parents[3] / "src" / "data" / "d078MethodAwareUiData.json")
    graph = _read_json(GRAPH_PATH)
    projected = project_role_resource_batch(ui_projection, graph, OUTPUT_PATH)
    ui_nodes = projected["nodes_by_id"]
    resources = {resource["id"]: resource for resource in RESOURCES}
    superseded = {resource["id"] for resource in RESOURCES[40:50]}

    for target in build_batch()["targets"]:
        ui_node = ui_nodes[target["target_id"]]
        projected_resources = {resource["id"]: resource for resource in ui_node["resources"]}
        attached = [projected_resources[link["resource_id"]] for link in target["resource_links"]]
        assert len(attached) == 10
        assert all(resource["ownershipScope"] == "role" for resource in attached)
        assert [(resource["sequenceOrder"], resource["id"]) for resource in attached] == sorted(
            (resource["sequenceOrder"], resource["id"]) for resource in attached
        )
        assert len({resource["mediaType"] for resource in attached}) >= 4
        assert len(ui_node["learning_resource_ids"]) >= 10
        assert all(resource["url"] == resources[resource["id"]]["url"] for resource in attached)
        if target["target_id"] in REVIEWED_TODAY_IDS:
            assert not superseded & {resource["id"] for resource in ui_node["resources"]}
