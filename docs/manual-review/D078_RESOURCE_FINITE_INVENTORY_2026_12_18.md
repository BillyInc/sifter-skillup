# D078 Resource Finite Inventory and Gap Analysis

- **Snapshot:** 2026-12-26
- **Purpose:** Fix the D078 resource-enrichment denominator, reconcile stale progress labels, and account for every existing untyped resource reference without creating an open-ended search loop.

**Superseding final closeout (2026-12-29):** The authoritative terminal state is `docs/manual-review/D078_RESOURCE_FINITE_ACCEPTANCE_CLOSEOUT_2026_12_29.md` and the generated audit `data/career-mapping/_audit/D078_RESOURCE_FINITE_CLOSURE_AUDIT_2026_12_25.json`. The frozen 533-target denominator is 533/533 closed and the local UI acceptance gate passed against refreshed browser and unit reports in the `resource-final2` and `role-final2` artifact directories. The refreshed source classification is 1,295 free and 90 mixed resources. Intermediate counts and open-gate language below are historical checkpoints, not current work.

**Previous reconciliation (2026-12-25; superseded by the current status below):** The finite reference ledger was 147/147 terminal, and the projection snapshot held 3,068 typed resource records. Historical counts below are checkpoints, not current open work.

**Current finite status (2026-12-26):** The target denominator is fixed at **533**; all layer inventories remain closed. The resource audit resolves **3,193 target-resource placements** to **1,264 unique resource IDs**, with no unresolved IDs. After checking official NBS catalog terms, eight Nigerian GHS/NLFS/Time Use data records are accurately labeled mixed-access; **25 unique dynamic-access resources remain**, affecting **70 target rows**. Seven additional access records now have source-backed terminal classifications, including free TRREE training with account registration, the free NHREC PDF, a free PY4E course with optional account features, gated DHS microdata and SPSS free-trial/paid-plan terms. The five method/tool bundles previously flagged for progression now contain beginner-to-intermediate/advanced resources. The broad Nigerian-culture theme has a terminal, scope-bounded orientation disposition backed by its Nigerian document/video mix and deeper domain/area/role learning targets; the progression queue is now **0**. The paid-only ArcGIS link has been removed from both student bundles and replaced with the already-reviewed free QGIS software/manual records; the projection contains **0 paid-only resources** and its typed-resource gate reconciles at **3,071/3,071**. Product acceptance is still pending. See `data/career-mapping/_audit/D078_RESOURCE_FINITE_CLOSURE_AUDIT_2026_12_25.json` and `data/career-mapping/_audit/D078_RESOURCE_PROGRESSION_DISPOSITIONS_2026_12_26.json` for the current evidence and fixed exceptions.

## Fixed scope

The current target universe is **533 learning-resource bundles**. A bundle is attached to an existing canonical programme/theme, domain, area, or role target; multiple links and resource types belong inside that bundle and do not increase the target count.

| Layer | Fixed targets | Current source evidence |
|---|---:|---|
| Sociology programme orientation and its 14 themes | 15 | Programme ledger has 6 resources and `quality_review_status: closed`; the theme ledger covers exactly 14 keys and records 113 resources. |
| D078 domain | 115 | 2 domain-introduction targets and 113 canonical domain learning-item IDs; latest inventory reports 115/115 closed. |
| Specialization areas | 201 | 7 areas, 115 area learning items, 63 task families, 14 area tool options, and 2 foundations; latest coverage report says 201/201 closed. |
| Roles | 202 | 19 role bundles, 19 role task-family bundles, and 164 exposed role-item bundles; latest coverage report says 202/202 closed. |
| **Total** | **533** | Fixed target count; no route, course, outcome, alias, or duplicate representation adds another bundle. |

The role report separately records **423/423 route contexts** complete. Route contexts are a propagation/display check, not extra resource targets. Nine hidden or unexposed role candidates are excluded under the frozen role inventory.

## Separate legacy-reference ledger

The current export backlog is **147 target-specific attachments across 96 unique URLs and 87 nodes**. These are references already in the canonical graph, not 147 unique resources or 147 new learning targets. Their source-node counts are 98 `domain_learning_item`, 30 `area_enrichment_item`, and 19 `area_tool_option` attachments. Fifty-one attachments reuse a URL already assigned elsewhere, so verify each unique destination once and assess relevance/metadata separately for each owner.

The regenerated student projection confirms that **all 87 candidate nodes already have at least one typed student resource**. Therefore, the 147-row backlog is a finite quality/disposition review of extra raw references—not 147 empty bundles. Do not automatically add one resource per row. Review each destination once, then batch owner-specific decisions: promote direct instructional materials as learning resources; promote direct software access as a separately labelled software card; replace weak destinations where a stronger direct source exists; or mark duplicates/non-learning references with an exact reason and resource ID where applicable.

**Historical checkpoint (2026-12-14; superseded):** The disposition ledger then had 81/147 terminal decisions and 66 unresolved across 62 unique URLs. Later batches closed all 147 references. The detailed batch history that follows records how the remaining source-specific work was resolved; do not use its checkpoint counts as current blockers.

**Count reconciliation:** a prior chat message cited **151 URLs**, but no persisted 151-row URL list or source artifact is present in this checkout. The current canonical untyped-reference backlog is 147 target-specific attachments and 96 unique URLs; those counts measure different units. Use the persisted 147/96 ledger as the active finite reference-review denominator. Do not add four hypothetical rows or describe 151 as the verified URL count. If the original 151-item source list is later found, reconcile it against these 147 attachments by stable URL and owner before changing scope.

The projection audit finds:

- **111/147** attachments already have an exact same-node `learning_links` source pointer. That is useful provenance, but it does not supply the missing learner-resource type, level, sequence, access, and review metadata.
- **36/147** attachments have no matching same-node `learning_links` pointer; these are 24 unique URLs across 20 nodes and need direct-source review before promotion or terminal disposition.
- Every candidate must end with one evidence-based disposition: promote as a fully typed learner resource; repair/replace the destination; mark as a duplicate/already covered by an identified typed resource; or exclude from learner learning resources with a specific reason. No candidate remains `unreviewed` at closeout.

These references are currently withheld by the typed-resource export gate because they do not meet its learner-resource schema. Their backlog status is a real metadata/source-review task, not a learner-facing “open” state. Do not count a raw URL as coverage merely because another field contains it.

## Gap analysis

1. **Stale status text:** the aggregate local audit now emits one row for each of the 533 frozen programme/theme/domain/area/role targets and validates the underlying layer gates. It records 115/115 domain, 201/201 area, 202/202 role targets and 423/423 route contexts. Product rendering and learner actions remain a separate acceptance gate.
2. **Legacy references:** all 147 target-specific attachments have terminal dispositions and every replacement ID is attached to its own node. The preserved 143-reference/95-URL withheld baseline is not an open disposition count and does not reopen these rows.
3. **Theme backlog:** the source theme ledger has exactly 11 `deferred_non_blocking` breadth notes; its 14-theme closeout is already `closed`. All 11 are now crosswalked once to existing D078 area/role targets in `data/career-mapping/_audit/D078_THEME_DEFERRED_NOTE_CROSSWALK_2026_12_25.json`. They remain optional notes, not open theme targets; the crosswalk adds zero targets and resources.
4. **Bundle acceptance:** `data/career-mapping/_audit/D078_RESOURCE_FINITE_CLOSURE_AUDIT_2026_12_25.json` records 533/533 target rows passing their local layer gates, with 0 open. This does not claim UI rendering, My World save/reopen/remove behavior, or live deployment; only the product acceptance gate remains.
5. **Programme/outcome connection:** preserve the existing course/outcome-to-area evidence and show the connection inline with the relevant course/outcome. It is contextual display, not a separate mapping/selection route or extra resource target. Do not rewrite curriculum/outcome source text or invent unsupported explanations.
6. **Product proof:** run one bounded UI acceptance suite for ordered/type-labelled direct resources, inline programme/outcome-to-area connections, selection/save to the learning tray and My World, reopen/remove, and preserved ownership/review gates. This is one product gate, not another enrichment cycle.

The remaining work is finite and explicit: disposition **25 unique dynamic-access records**, then pass the bounded product acceptance suite. Progression is terminal: five bundles now have multiple learning levels, and the one single-level theme is documented as orientation-only with deeper learning evidenced downstream. The 533-row denominator and 11-row deferred-note crosswalk are recorded; the 147-reference ledger is closed. If a check finds a failure, fix only that named resource or product case and rerun its focused check plus global invariants. New optional links do not create rows or restart a completed layer.

## Finite Closure Contract — No-Loop Rule

**Frozen denominators:** 533 target bundles = 15 Sociology programme/theme targets + 115 D078 domain targets + 201 specialization-area targets + 202 role targets. The separate raw-reference ledger is 147 attachments / 96 unique URLs / 87 nodes. The deferred theme note list is exactly 11 rows. Route contexts are propagation evidence, not additional bundles. No course, outcome, alias, label, duplicate route representation, new search result, or repeated resource adds a target.

**One-pass acceptance sweep:** produce one row per stable target ID and assess the complete current bundle against the same checklist. Reuse stage evidence, but do not count a `closed` status as a pass unless the resources meet the learner-facing criteria below. Deduplicate source inspection by URL/provider; still verify every target-specific locator, ownership and fit. Record `pass`, `targeted_fix`, or `required_gap` per target. Optional media/level categories may be `not_applicable` only with a target-specific reason; absence of core instruction is a required gap, not a pass.

**Required bundle checks:** direct first-click destination and exact locator; material genuinely teaches or supports the named item; useful type variety (for example, book/document/video/tutorial/practice/software/data where appropriate); sensible beginner-to-advanced ordering where the material supports it; correct type label/icon; accurate free/semi-free, account, license, language and accessibility/caption details; Nigerian/African context where relevant. Do not impose resource counts or pad a bundle with weak links. A dataset or software homepage alone is not instruction.

**Eleven-note crosswalk:** process each existing deferred theme note once. The checked-in crosswalk and generated closure audit record stable note IDs, exact existing target IDs, resolved evidence resource IDs/URLs, and the truthful terminal result `deferred_non_blocking_crosswalked`. This result does not claim every optional breadth request is fully satisfied. Keep the 14-theme stage closed; add no targets or resources. If later evidence reveals a missing core resource, repair only its existing target row.

**Fast, evidence-preserving batching:** audit by canonical resource ID, not by every target placement. Current evidence has 3,193 placements but only 1,264 unique IDs; resolve each access/licence condition once, then propagate that disposition to its affected target rows. The remaining 25 dynamic resources affect 70 distinct targets. Progression is already terminal: five bundles have multi-level resources, while the single-level culture theme is explicitly limited to programme orientation and cross-referenced to deeper domain, area and role bundles. Group remaining source checks by provider/topic and inspect each destination once; then recheck target-specific fit/locator, ownership and ordering. Do not rerun successful searches or add optional links after a row passes. Reopen only for a broken link, material access change, changed canonical target/ownership, or credible new evidence that invalidates the accepted bundle.

**Product gate:** verify icons/types and ordering render in the learner UI; first click opens the actual resource; course/outcome-to-area relationships appear inline beside the relevant curriculum/outcome (not as another route or selection); learners can select/save an approved resource to the tray and My World, reopen it, and remove it; failure/locked states remain truthful; ownership/review/visibility gates remain enforced. Use a finite test matrix and report exact passed/failed cases. Local proof is not live deployment proof.

**Terminal close:** report `533/533` target rows with layer gates passed, all access-review records terminal, `0` open progression reviews with the single theme scope disposition retained, `11/11` deferred notes crosswalked, `147/147` raw-reference dispositions terminal, and the product gate passing with zero failed cases and zero stale open labels. If a required gap remains, keep only that exact resource ID or target ID open with evidence and blocker; do not declare global completion or restart completed layers. Do not claim live SQL/deployment without the separately authorized apply and verification.

## Evidence files

- `data/career-mapping/_audit/sociology_theme_resource_enrichment_2026_11_16.json`
- `data/career-mapping/_audit/d078_sociology_programme_resource_enrichment_2026_12_17.json`
- `data/career-mapping/_audit/D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json.gz`
- `data/career-mapping/_audit/D078_AREA_LEARNING_RESOURCE_INVENTORY_2026_12_07.json`
- `data/career-mapping/_audit/D078_AREA_LEARNING_RESOURCE_COVERAGE_2026_12_07.json`
- `data/career-mapping/_audit/D078_ROLE_LEARNING_RESOURCE_INVENTORY_2026_12_09.json`
- `data/career-mapping/_audit/D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json`
- `data/career-mapping/_audit/D078_UNTYPED_RESOURCE_METADATA_BACKLOG_2026_12_17.json`
