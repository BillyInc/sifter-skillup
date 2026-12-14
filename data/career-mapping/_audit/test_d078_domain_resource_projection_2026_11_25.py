from __future__ import annotations

import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
PROJECTION_PATH = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH_SIX_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_25_batch6.json"
BATCH_SEVEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_25_batch7.json"
BATCH_EIGHT_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_26_batch8.json"
BATCH_NINE_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch9.json"
BATCH_TEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch10.json"
BATCH_ELEVEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json"
BATCH_TWELVE_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch12.json"
BATCH_THIRTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch13.json"
BATCH_FOURTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch14.json"
BATCH_FIFTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch15.json"
BATCH_SIXTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch16.json"
BATCH_SEVENTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch17.json"
BATCH_EIGHTEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_03_batch18.json"
BATCH_NINETEEN_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_03_batch19.json"
BATCH_TWENTY_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch20.json"
BATCH_TWENTY_ONE_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch21.json"
BATCH_TWENTY_TWO_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch22.json"
BATCH_TWENTY_THREE_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch23.json"
BATCH_TWENTY_FOUR_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch24.json"
BATCH_TWENTY_FIVE_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch25.json"
BATCH_TWENTY_SIX_PATH = AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch26.json"


class D078DomainResourceProjectionTests(unittest.TestCase):
    def test_projection_keeps_all_canonical_domain_items_and_appends_batches_six_through_twenty_six_links(self):
        graph = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))
        projection = json.loads(PROJECTION_PATH.read_text(encoding="utf-8"))
        batches = [json.loads(path.read_text(encoding="utf-8")) for path in (
            BATCH_SIX_PATH, BATCH_SEVEN_PATH, BATCH_EIGHT_PATH, BATCH_NINE_PATH, BATCH_TEN_PATH, BATCH_ELEVEN_PATH, BATCH_TWELVE_PATH, BATCH_THIRTEEN_PATH, BATCH_FOURTEEN_PATH, BATCH_FIFTEEN_PATH, BATCH_SIXTEEN_PATH, BATCH_SEVENTEEN_PATH, BATCH_EIGHTEEN_PATH, BATCH_NINETEEN_PATH, BATCH_TWENTY_PATH, BATCH_TWENTY_ONE_PATH, BATCH_TWENTY_TWO_PATH, BATCH_TWENTY_THREE_PATH, BATCH_TWENTY_FOUR_PATH, BATCH_TWENTY_FIVE_PATH, BATCH_TWENTY_SIX_PATH,
        )]
        projected_nodes = projection["nodes_by_id"]
        merge_target_ids = {
            target["node_id"]
            for batch in batches
            if batch.get("merge_existing_resources") is True
            for target in batch["targets"]
        }
        domain_item_ids = {
            node["id"] for node in graph["nodes"]
            if node.get("kind") == "domain_learning_item"
        }

        self.assertEqual(len(domain_item_ids), 112)
        self.assertTrue(domain_item_ids.issubset(projected_nodes))

        for batch in batches:
            resources_by_id = {resource["id"]: resource for resource in batch["resources"]}
            for target in batch["targets"]:
                with self.subTest(batch=batch["batch_id"], target=target["node_id"]):
                    node = projected_nodes[target["node_id"]]
                    expected_ids = sorted(
                        target["resource_ids"],
                        key=lambda resource_id: (resources_by_id[resource_id]["sequenceOrder"], resource_id),
                    )
                    projected_ids = [resource["id"] for resource in node["resources"] if resource.get("id")]
                    merge_target = target["node_id"] in merge_target_ids
                    if batch["batch_id"] == "D078-DOMAIN-LINKS-10":
                        self.assertTrue(set(expected_ids).issubset(projected_ids))
                        self.assertGreater(len(projected_ids), len(expected_ids))
                    elif merge_target:
                        self.assertTrue(set(expected_ids).issubset(projected_ids))
                    else:
                        self.assertEqual(projected_ids, expected_ids)
                    checked_resources = (
                        [resource for resource in node["resources"] if resource.get("id") in set(expected_ids)]
                        if merge_target
                        else node["resources"]
                    )
                    self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in checked_resources))
                    self.assertTrue(all("description" not in resource for resource in checked_resources))
                    self.assertTrue(all("item_fit_evidence" not in resource["sourceProvenance"] for resource in checked_resources))
        self.assertTrue(all(batch["content_scope"] == "resource_links_only" for batch in batches[1:]))
        self.assertTrue(all(batch["quality_review_status"] == "not_audited" for batch in batches[1:3]))
        self.assertEqual(batches[3]["quality_review_status"], "closed")
        self.assertEqual(batches[4]["quality_review_status"], "closed")
        self.assertEqual(batches[5]["quality_review_status"], "closed")
        self.assertEqual(batches[6]["quality_review_status"], "closed")
        self.assertEqual(batches[7]["quality_review_status"], "closed")
        self.assertEqual(batches[8]["quality_review_status"], "closed")
        self.assertEqual(batches[9]["quality_review_status"], "closed")
        self.assertEqual(batches[10]["quality_review_status"], "closed")
        self.assertEqual(batches[11]["quality_review_status"], "closed")
        self.assertEqual(batches[12]["quality_review_status"], "closed")
        self.assertEqual(batches[13]["quality_review_status"], "closed")
        self.assertEqual(batches[14]["quality_review_status"], "closed")
        self.assertEqual(batches[15]["quality_review_status"], "closed")
        self.assertEqual(batches[16]["quality_review_status"], "closed")
        self.assertEqual(batches[17]["quality_review_status"], "closed")
        self.assertEqual(batches[18]["quality_review_status"], "closed")
        self.assertEqual(batches[19]["quality_review_status"], "closed")
        self.assertEqual(batches[19]["content_scope"], "resource_links_only")
        self.assertEqual(batches[20]["quality_review_status"], "closed")
        self.assertEqual(batches[20]["content_scope"], "resource_links_only")
        self.assertEqual(batches[18]["content_scope"], "resource_links_only")
        certification_resources = projected_nodes["domain-item:d078-certification-boundaries"]["resources"]
        certification_resource_ids = [resource["id"] for resource in certification_resources]
        self.assertIn("d078-cert-trree-module2", certification_resource_ids)
        self.assertIn("d078-cert-trree-module3", certification_resource_ids)
        self.assertNotIn("d078-cert-nhrec-trree-guidance", certification_resource_ids)
        self.assertIn(
            "runtime-item:domain:d078:d078-society-and-social-world-knowledge",
            projected_nodes,
        )
        software_targets = {target["node_id"]: target for target in batches[3]["targets"]}
        for node_id, target in software_targets.items():
            with self.subTest(batch="batch9", target=node_id):
                resources = projected_nodes[node_id]["resources"]
                self.assertEqual([resource["id"] for resource in resources], target["resource_ids"])
                self.assertTrue(all(resource["sourceProvenance"].get("locator") for resource in resources))
                self.assertTrue(all(resource["resourceType"] == "skill_learning" for resource in resources))
                self.assertTrue(all(resource["mediaType"] for resource in resources))
        self.assertEqual(set(software_targets), {
            "domain-item:d078-jamovi-tool",
            "domain-item:d078-matplotlib-tool",
            "domain-item:d078-mesa-tool",
            "domain-item:d078-pandas-tool",
            "domain-item:d078-jupyter",
            "domain-item:d078-scikit-learn",
        })


if __name__ == "__main__":
    unittest.main()
