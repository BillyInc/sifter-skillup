# D078 Graph Remediation → End-to-End Matrix: Closure Plan

**Updated:** 2026-12-01

**Purpose:** Close the verified graph, ordering and projection gaps in a fixed sequence, then produce a comprehensive click-by-click Sociology test matrix that can be used to check the live platform without guessing.

**Scope:** Local graph/source contracts, deterministic graph generation, UI projection, exhaustive contract tests and the manual end-to-end test packs. No SQL application, UI redesign, analytics work, broad re-enrichment, or student-facing approval is included.

## Current single-pass inventory and checkpoint — 2026-12-01

This checkpoint supersedes every earlier section below that describes the current artifact version, current test state, or current open gaps. Older checkpoints remain as history; they are not instructions to repeat completed work.

### Current verified state

- The canonical raw graph and compressed graph are synchronized byte-for-byte after decompression. Both are `2026-12-01.d078-method-area-role-route-graph.v15`; the graph has 1,899 nodes and 12,655 edges. SHA-256 of the raw graph is `232cc32f93fd9736d2e1766d357bcfe3e9d5f95d136efd942e2eb2126074f134`.
- The UI export was regenerated from that graph. Its `source_schema_version` matches v15 and it contains 1,537 projected nodes, 7,828 typed relationship edges, 117 single-method routes, 423 method-area-role routes, 31 named-combination area routes, 121 combination-area-role routes, and 95 role-tool routes.
- The graph contains 207 nine-stage progression plans: 117 single methods, 31 named designs, and 59 component variants. The graph's student-visible flag is true; browser acceptance and release approval remain separate and are not claimed here.
- One stale `approved_conditional_sequence` edge was found. It exactly duplicated the sourced Economics conditional prerequisite. The integrator now removes that stale row only when it matches the canonical reviewed pair, records the superseded edge and canonical ID, and fails closed for any unmatched legacy approval. The rebuilt graph has zero stale approval rows and records one reconciled duplicate.
- Focused local graph suites pass: 61 tests and 621 subtests across sequence, method/area/role routing, and task-family/role context. The exhaustive selection audit passes after checking all 8,388,607 method subsets, 117 single routes, 423 method-area-role rows, 630 route-local item contexts, and 12,696 route-item occurrences; no audit errors were reported. This is contract evidence, not a live database or browser test.
- The D078 role inventory contains 173 role-item records: 164 have an approved D078 student-display disposition and are projected only through reviewed role-task contexts; 9 are explicitly excluded with reasons (7 legacy-source-approved records fail D078 route/scope review, and 2 remain source-unapproved). There are zero unresolved role-owner/task joins and zero source-approved item-pair prerequisites. The absence of pairwise prerequisites does not hide approved role cards or remove the ordered method → area → task-family → role-task stages.
- Focused UI projection assertions passed: 7 passed and 44 skipped by the targeted test filter; this is not a full Jest-suite pass. The graph-exact matrix validator passes 14 tests after regenerating its menus from v15. The full rendered-browser acceptance remains a separate manual check.
- The manual matrix now has 39 independent student packages, covering all 23 method nodes, 9 named designs, 7 areas and 19 visible roles. Every package selects an area task family before its role; exact route menus, item/tool choices, role-task context, alternatives and expected final tray contents are checked against the graph. The generator is idempotent across consecutive runs (final matrix SHA-256 `242444f8788603614f0b2cf04522d6b72592262bfb69c40f7526bbc396e326e3`). This is a local test guide, not proof that a browser session or live SQL deployment passed.

### Remaining bounded inventories — do not rediscover them route by route

| Part | Current evidence | Closure work |
|---|---|---|
| Graph artifacts and stale flags | v15 raw/gzip synchronized; matching UI export; the exact stale approved sequence duplicate was reconciled. | Closed unless an input hash changes or a regression identifies a specific defect. |
| Supported route/selection coverage | Exhaustive method-subset audit and all 207 declared plans pass; unsupported method subsets remain gated. | Closed for graph-declared routes. Do not describe this as browser acceptance. |
| Item ordering and role dispositions | Ordered progression is explicit at route stages and reviewed task-family/task groups. The 164 D078-approved role items are selectable only in reviewed role-task contexts. No source-backed role item-pair prerequisites were established; do not invent them. Nine excluded role records have explicit, current reasons. | Closed for the declared graph and the matrix routes. Reopen only for a named route, item, or evidence record that fails validation; do not reopen solely because pairwise role prerequisites are zero. |
| Runtime projection | Targeted projection behavior tests pass; the entire Jest file and rendered authenticated browser journey have not been certified in this checkpoint. | Contract-level behavior is closed for the tested selection paths. Browser rendering remains the manual acceptance step, not a reason to redo graph work. |
| SQL dependency | No SQL regeneration or application was performed in this checkpoint. | Trace consumers of the canonical graph/export. Regenerate SQL only if a checked-in seed consumes changed graph fields; otherwise record “no dependent SQL seed.” |
| End-to-end manual packs | 39 packs regenerated from v15 and validated against the graph; all 23 methods, 9 named designs, 7 areas and 19 visible roles are represented. | The document is ready for the user's browser test. Record only concrete browser mismatches and reopen the specific failing contract; do not rerun the full graph audit without a changed input or failing test. |

### One-pass closure protocol

1. Freeze the current graph/export hashes and record the exact test baseline above.
2. Inventory all unique route groups and their items once, deduplicating the same group repeated across method routes. Keep separate inventory rows for different ownership, requirement lane, or selected upstream context.
3. Resolve each row using checked-in evidence first. For an unresolved relationship, name the exact order/alternative claim before searching an authoritative external source. Record a decision and evidence locator; unsupported order remains explicitly “no order claim,” not an implicit sequence and not a student blocker.
4. Implement each accepted decision at its source ledger/generator layer, with the route condition and requirement lane. Keep recommended learning skippable, alternatives comparable, and tools subordinate to the method/item/task they support.
5. Rebuild the graph and UI export once for the complete batch. Run the graph suites, exhaustive selection audit, and focused UI tests once. Collect all failures from a gate before changing code again; fix only the responsible source layer.
6. Freeze a passing graph checkpoint. Reopen it only for a changed input hash or a specific failing regression. Then audit/update the test packs against that frozen version and separately state browser/SQL limitations.

**Current stop point:** graph sequencing/disposition, route projection assertions, and the graph-exact 39-pack matrix are complete locally. The guide is ready for browser testing. Live Supabase state and rendered browser acceptance remain unverified; this checkpoint does not claim either.

**Historical-section guard:** Everything below “Historical execution checkpoint” is retained as audit history. Do not resume its old v14 inventories, gate sequence, or open-gap checklist unless a current v15 regression or changed input explicitly reopens a named issue.

This revision supersedes the earlier checklist in this file. It incorporates the latest artifact-state inspection, the missing Economics materializer call, and the distinction between stage ordering and item-level learning order. It is a plan, not a claim that the remaining work is already complete.

**Execution rule:** The matrix is pinned to graph v15 and validated against its current route contract. Update it only if the graph/export hash changes or a specific matrix assertion fails. Counts from earlier baselines are historical and must not be presented as current.

## Historical execution checkpoint — 2026-11-25 (superseded by 2026-12-01)

The statements in this historical checkpoint and its original closure checklist below are preserved for audit history only. Use the 2026-12-01 single-pass inventory at the top of this document for current state and next steps.

The graph is **not final or synchronized**, and the end-to-end matrix must not be treated as ready. Current artifact inspection found:

| Artifact | Current version | Nodes | Edges / route plans | Meaning |
|---|---:|---:|---:|---|
| Raw graph JSON | `2026-10-22...v6` | 1,573 | 13,079 / no progression plans | Current technique-enriched base input; not the integrated route graph. |
| Compressed graph | `2026-11-24...v14` | 1,887 | 12,361 / 207 plans | Historical last integrated output. |
| UI export | `2026-11-24...v14` | 1,500 | Export payload, not graph edge list | Historical projection; not synchronized to raw v6. |

These counts were read from the current files on 2026-11-25. The raw JSON, compressed graph and UI export do not describe one generation. The old v14 graph and its passing tests are useful comparison evidence only; they are not the current contract and cannot certify the matrix.

The active integrator filters `candidate-family-item:` edges, invokes the reviewed supplement-link materializer, then validates active routed families. The local-source-backed `materialize_reviewed_economic_task_item_links(...)` helper is now wired into `main()` after routed-family promotion. Its first run reached the helper but stopped at target validation:

```text
Economic family-item target is not a selectable same-area item: area_enrichment_item:d078-econ-time-series-analysis-and-forecasting
```

On the base graph, the time-series item is visible, selectable by default, and owned by the Economics area; routed-family promotion and the candidate disposition run before the helper. The next check must capture the post-mutation state of all three targets (including whether an upstream reconciliation changes or removes one) and report every failed predicate together. Do not weaken the ownership/visibility checks to silence this error. The local Economics enrichment source explicitly lists ECON-03 → ECON-M2 and ECON-04 → ECON-A1 then ECON-C2. ECON-04's construct→validate order is a **recommended, skippable workflow**, not a blocker for leaving or skipping the optional family.

Other prior findings remain batch-audit targets: Politics strategic foresight, the spatial random-forest extension, every active family affected by the candidate-edge filter, the ten approved tool-alternative relationships missing from the old UI export, and any domain/area/role group still falling back to insertion, alphabetical or unexplained “parallel” ordering. Recheck each against current canonical source records; do not assume old v14 candidate edges are sufficient evidence.

### Immediate next action — diagnose and inventory in one batch

1. Change the Economics reconciliation preflight to evaluate all three exact targets and return the full list of failed predicates (missing node, wrong kind/owner, hidden/unselectable node, disposition mismatch, source-ID mismatch or evidence gap). The helper is already wired; diagnose the current target state rather than rewiring it.
2. Build one inventory of **all** active task families whose item membership was removed by the candidate-edge filter, plus the known Politics foresight and spatial random-forest routes, ten v14 tool-alternative findings, and domain/area/role sequence fallbacks. Reconcile each against its exact local source, canonical target, route and current disposition. Search externally only for a named unresolved relationship.
3. For each supported relationship, emit a stable, source-cited, route-scoped applicability edge. Keep optional items skippable. Add a distinct recommended-order edge only when evidence supports it; do not conflate membership with order or prerequisite.
4. Retain audit reasons for unsupported/unapproved relationships and exclude them from student routes. If that leaves an active route empty, resolve or retire it explicitly; never add a placeholder to satisfy validation.
5. Add table-driven tests for the full inventory and make preflight report unresolved rows together. Do not rerun the full pipeline after each row or each first-failure message.

**Pass condition:** every active family has a source-backed route to its intended selectable area learning or an explicit justified exclusion; all family-item links are separate from ordering claims; the integrator succeeds; and rebuilding a second time yields no unexplained semantic diff.

### Batch inventory contract

Create one reconciliation table before rerunning the integrator. It must include every active family with a missing/filtered family→item edge and every previously detected tool or sequence projection issue. Required columns: source family/route ID; exact candidate item or tool IDs; upstream method/design and area; exact source artifact and locator; current review/disposition state; canonical target and owner; decision (`accept`, `exclude`, or `needs_evidence`); student visibility/selectability; ordering class (prerequisite, recommended/skippable, alternative, complementary, or independent choice); downstream effect; regression test ID. Do not add one row at a time after each build failure.

Resolve the whole table using local ledgers, current source contracts and generator code first. Browse only for rows marked `needs_evidence`, and record the exact claim the source supports, the locator/access date and the decision. A prior generated edge, matching title, route array, label or edge prefix is not proof of relationship.

For accepted rows, generate stable, route-scoped links from source contracts. Applicability/membership is separate from order; optional/useful items remain skippable and do not acquire a blocker by being linked. For rejected rows, retain the audit reason and omit them from student routes. If an active route would be empty, resolve it with evidence or retire it explicitly; never add a placeholder to satisfy validation.

**Batch gate:** the table accounts for every active route/link affected by the candidate-edge filter plus every known projection/order defect; no row remains unresolved; tests cover accepted, excluded and conditional rows; and the integrator reports all remaining errors together. Only then run the integrated build. The second build must have no unexplained semantic diff.

### Anti-loop execution protocol

Before changing route data, freeze input hashes and create the inventory in four parts: (1) graph generation and artifact synchronization; (2) source-backed membership, ownership and tool alternatives; (3) requirement/order semantics at domain, area/task-family and role/task levels; (4) UI projection and valid-selection behavior. For each row, assign one responsible source/generator/export/test layer, one decision, one evidence record and one regression. Close a part only when its complete inventory is covered—not when a sample passes. Then run downstream gates once in order. Reopen a closed row only if a source/input hash changes or a regression demonstrates a specific defect. If a batch gate fails, capture all failures in one diagnostic report before another rebuild; do not proceed by discovering one route at a time.

## Last successful integrated baseline (historical)

The last successfully integrated graph was `2026-11-24.d078-method-area-role-route-graph.v14` at `data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json`, with its matching UI projection at `src/data/d078MethodAwareUiData.json`. The current files are the mismatched v6/v14 artifacts documented above.

- 207 progression plans: 117 single-method routes, 31 named-design routes and 59 component variants.
- Route graph counts: 246 selected-domain-item → area-task links, 124 task-family → area-item links, 96 area-task → role paths, and 220 role-item context links.
- Legacy family reconciliation is complete: 7 links retargeted and 7 duplicate links excluded; no active route targets a retired family.
- The six-field Social Sciences domain-orientation/source contract is integrated in canonical graph generation.
- Network Analysis remains the broad method route; Social Network Analysis remains its optional specialist extension. This decision is settled.
- Stale Zotero/Tropy test assumptions and the stale alternative-note total have been reconciled against current local records. The graph has 43 structured alternative notes; the tests now inspect records rather than relying only on a former total of 42.
- Latest focused results: route-sequence suite 14/14 and method/area/role suite 19/19 pass. The task-family suite is 23/24: the remaining failure is that ten approved tool-alternative edges are absent from the exported UI graph.
- The sequence suite currently verifies route-stage completeness, but it does **not** prove that every item within every domain, area or role group has a meaningful recommended order.

These are facts from the last successful integrated artifact and its focused tests, not the current builder output. They are local-only and do not prove live SQL deployment, authenticated browser acceptance or student-facing approval. Keep this baseline labelled historical until the raw graph, compressed graph and UI projection have all regenerated successfully from the same source state.

## Historical v14 issues to revalidate against the next integrated graph

The following are known from the previous v14 graph/export and code audit. Treat them as targeted checks, not as assertions that each defect remains in the current v6 source graph. Recompute results on the next synchronized build and close each by evidence.

### A. Previously approved tool alternatives were not reachable in the v14 export

The v14 graph contained approved alternatives whose tool nodes were not named by the method/area/task route arrays scanned by the exporter. The ten relationships reported missing were:

- Behavioural-method tools: PsychoPy ↔ OpenSesame and PsychoPy ↔ PsyToolkit.
- Spatial tools: GeoDa ↔ PySAL esda.
- Quantitative analysis choices: R, Python, IBM SPSS Statistics and Stata have six reviewed pairwise alternative edges within their purpose group.
- Qualitative coding choices: NVivo ↔ Taguette.

The affected tools are currently not present in the exported `nodes_by_id`, and the progression plans refer to none of these endpoints. This is a route-construction/projection defect, not evidence that the alternatives are unsupported. Tool nodes must be attached to their exact reviewed area item/task-family context before the exporter includes them. Do not expose every orphan tool globally.

### B. “Ordered route stages” must not be confused with “ordered learning items”

The prior v14 graph had a coherent stage spine, but that did not supply a within-group order for every learning item. Its audit found only 15 explicit approved sequence/workflow edges overall, including 8 area-level sequence edges and no approved role-item prerequisite edges. Current code also contains fallback labels such as “reviewed sequence edges only; otherwise parallel choices.” Neither insertion order nor queue position proves a pedagogical sequence. Recompute the route-level dispositions and remove unsupported “parallel” claims in the regenerated contract.

The existing route-stage contract remains the intended backbone:

1. Compulsory domain foundations.
2. Optional Society and social-world orientation.
3. Selected method or named design.
4. Its method-linked domain learning choices and tools.
5. Supported area, carrying the selected domain context.
6. Any supported area foundation, then task-family choice(s) or the evidenced direct area route.
7. Family/route-owned area learning items, tools and alternatives.
8. Supported role(s), carrying selected domain and area context.
9. Role foundation or direct role-task context, then role-task-owned items, tools and alternatives.

The closure work must make the order *within* stages explicit without turning useful/recommended learning into a hard prerequisite. Each item must have one clear disposition: true prerequisite; recommended, skippable sequence position; a choice among alternatives; a parallel/complementary group; or an optional specialist extension. Every disposition needs route scope and evidence/decision provenance. A group may remain unordered only when the records explicitly justify a parallel or learner-choice group—not because order data is absent.

Role prerequisites require a separate evidence audit. Do not manufacture item-to-item blockers. If evidence supports task order but not a prerequisite, encode a recommended/skippable sequence. If no meaningful ordering is supported, make that an explicit choice/parallel decision and keep the role items attached to the selected upstream area/task-family/role context.

### C. Route-scoped tool ownership needs a context check

Keep EViews limited to a supported time-series context. Confirm its exact method, area item or task-family ownership before finalizing tool-route tests; do not widen it to every longitudinal/panel route simply to make an assertion pass.

## Fixed execution order

Each gate produces evidence consumed by the next. Do not draft or repair the end-to-end matrix while an earlier gate is open.

### Gate 0 — Freeze and record the baseline

Record graph version and hashes, route counts, approved/excluded relationship counts, export version, current test results and exact failing assertions. Preserve unrelated dirty-worktree changes. Do not regenerate first and then use the resulting state as its own baseline.

**Pass condition:** a concise baseline artifact identifies each unresolved assertion, the graph/source record it tests, and the responsible generator/export/test file.

### Gate 0.5 — Restore a successful integrated graph build

Complete the batch reconciliation above for all stripped active family→item memberships, not only the first currently failing route. Run this exact local dependency order from the repository root, stopping at the first nonzero child exit and preserving its output:

```powershell
& 'C:\Python314\python.exe' data/career-mapping/_audit/build_d078_method_area_role_routes_2026_10_19.py
& 'C:\Python314\python.exe' data/career-mapping/_audit/apply_d078_method_technique_resolution_2026_10_20.py
& 'C:\Python314\python.exe' data/career-mapping/_audit/integrate_d078_task_family_role_context_2026_10_29.py
& 'C:\Python314\python.exe' data/career-mapping/_audit/export_d078_method_aware_ui_data_2026_10_19.py
```

Confirm the integrator writes the integrated graph, then regenerate the compressed graph and UI export from that same integrated source. Record versions, input/output hashes, route totals, and accepted/excluded membership decisions. If validation reports unresolved routes, resolve the **full inventory** before rerunning this pipeline; do not suppress validation or seed a generic placeholder.

**Pass condition:** builder and integrator exit successfully; the raw, compressed and UI artifacts carry matching versions and synchronized content; there are no unresolved active method/area routes; and an immediate second generation produces no unexplained semantic diff. Only then may the tool-alternative audit use the new graph.

### Gate 1 — Repair exact tool-route ownership and alternative projection

1. Trace each of the ten missing alternatives back to its current local source edge, source locator and owning area learning item. Use the repository evidence first; browse only for a specifically named relationship whose local evidence is insufficient.
2. Add/repair the route-builder contract so each tool is owned by the correct area item and task family. Preserve area-stage ownership; do not duplicate the tool as a domain item or place a role-owned tool on an area card.
3. Populate the exact task-family and route contribution arrays from those reviewed links. Combined method/design routes must expose only the supported family-specific tools, not a union of unrelated component tools.
4. Preserve the ten approved comparison edges in the UI export. Each comparison must have two independently selectable targets, the shared purpose/context, and a distinct explanation. Alternatives are choices, not prerequisites.
5. Verify EViews remains time-series scoped and check comparable method, area and role tool links for the same orphan-projection defect.

**Pass condition:** all ten approved edges and their endpoints appear in the generated UI projection under the correct route; none appear as orphan/global choices; tests confirm selection, deselection and comparison. There are zero approved route-ready alternatives omitted from export and zero unsupported tool leaks.

### Gate 2 — Complete route-scoped item disposition and ordering

Build an inventory from the canonical graph, not from the UI’s current ordering. Cover every selectable item at domain-method, area/task-family and role/task levels, plus tools and alternatives. For each route/group, record:

- upstream selection context and the exact owner (domain, method/design, area, task family, role or role task);
- whether it is required before another item, recommended next but skippable, an alternative choice, complementary/parallel, or an optional extension;
- its stable position/group in the learner-facing sequence;
- evidence/source locator and rationale for the relationship or order;
- what downstream stage it reveals, affects, or explicitly does not affect.

Apply the same decision rules at all three levels:

- **Domain:** compulsory foundations first; optional Society/social-world orientation before methods; method/design learning items and tools before area choices. Multiple selected methods reveal only their evidence-backed named combination/component route and its own downstream.
- **Area:** carry the selected domain/method context; determine whether the supported path begins with an area foundation or directly with task-family choices; then show the chosen family’s learning items, alternatives and tools. Multiple families use a deduplicated, relationship-preserving sequence.
- **Role:** carry selected domain, area and task-family context; determine whether the role has a supported role foundation or continues directly into role task(s); show only items/tools attached to that role context. Cross-area and conditional roles retain their reviewed context. No D078 direct domain-to-role path is invented.

For true prerequisites, require direct evidence for the dependency. For recommended order, use reviewed curriculum/workflow or authoritative practice evidence and mark it skippable. For alternatives, present a comparison choice, not a linear “next” edge. For parallel groups, explain why learning together or in either order is reasonable. Where local records are insufficient, search authoritative external sources for that specific unresolved relationship and store source, locator, access date and decision; do not perform another broad search of already-covered tools or methods.

**Pass condition:** every selectable item belongs to a route-scoped group and has an explicit ordering/choice disposition. No item falls back to alphabetical, insertion or queue-position order. All true blockers are evidence-backed; recommended order remains skippable; alternatives remain independently selectable; parallel groups have an explicit rationale.

### Gate 3 — Regenerate graph, compressed graph and UI projection as one state

Run the canonical local graph scripts in their documented dependency order, then produce the compressed graph and UI export. Do not hand-edit generated graph/export JSON. Verify:

- a repeat generation has no unexplained semantic diff;
- the compressed graph decompresses byte-for-byte to the canonical raw graph;
- graph and UI schema/version identifiers match;
- every active route edge resolves to exactly the intended route context;
- every approved selectable node/alternative is exported and every excluded node stays excluded with a reason;
- counts are recomputed from IDs and route memberships, not copied from stale documentation.

**Pass condition:** raw graph, compressed graph, route audit and UI export are repeatable synchronized outputs of one generator state.

### Gate 4 — Upgrade and pass the graph/route tests

Run the existing focused suites, and extend them where necessary so the assertions verify semantics rather than merely generated totals:

```powershell
& 'C:\Python314\python.exe' data/career-mapping/_audit/test_d078_route_sequence_completeness_2026_11_05.py
& 'C:\Python314\python.exe' data/career-mapping/_audit/test_d078_method_area_role_routes_2026_10_19.py
& 'C:\Python314\python.exe' data/career-mapping/_audit/test_d078_task_family_role_context_2026_10_29.py
```

The tests must cover all declared single methods, named combinations, component variants, domain options, area/task-family selections, role contexts and tool alternatives. For each contract-valid selection, test include, skip, deselect, change-to-alternative and multi-select behavior. Confirm downstream results and ordering at domain, area and role. Confirm shared items are deduplicated without losing their distinct context explanations. Confirm saved selection restoration preserves the chosen route.

Enumerate every **contract-valid** subset/combination, including no optional selection, each optional alone, supported multi-selects and combinations with alternatives. Use the graph’s compatibility/choice constraints to prune invalid combinations; report invalid combinations as invalid rather than inventing routes. Record the enumerated state count and prove all valid states were visited. Do not claim exhaustive coverage from a handful of browser journeys.

**Pass condition:** all focused suites pass on the same final artifacts; the route enumerator reports no unvisited valid selection states, missing stages, wrong ordering, silently suppressed node, accidental union, or unsupported path.

### Gate 5 — Check seed dependency without starting a SQL run

Trace whether the regenerated graph feeds any checked-in SQL seed. If it does, regenerate and locally audit only the dependent seed(s), and update the SQL-only migration runbook/`CLAUDE.md` with the correct migration/seed dependency order. Do not put Python execution commands in the SQL migration runbook. If no SQL seed consumes this graph, record that no SQL regeneration is needed. Do not apply SQL or claim live deployment in this task.

**Pass condition:** a short dependency finding names the exact consumer seed(s), or explicitly records none; any changed SQL is locally validated and its run order is unambiguous.

### Gate 6 — Write the complete click-by-click test packs

Only after Gates 0–5 pass, update `docs/manual-review/SOCIOLOGY_END_TO_END_MANUAL_TEST_MATRIX_2026_10_26.md` against the final graph and UI export.

Each pack is one test student/account and one complete journey. Include exact, individually written O-level subjects and, for SS3/UTME routes, exact UTME subjects; the expected Sociology result; institution selection only after matcher results; programme page expectations; Social Sciences overview/foundations and optional Society choice; the exact method(s)/named design and every expected domain item/tool; each immediate screen change after selecting, skipping, deselecting or changing an alternative; supported area(s), task families and their ordered items/tools; roles under those areas and their ordered role tasks/items/tools; tray state; save/My World restoration; and final report/download/print expectations where the pack covers that flow.

Vary SS1/SS2, SS3/UTME and undergraduate paths; use multiple institutions actually linked to Sociology; cover single and combined methods, different task families and representative roles. Do not add narrative filler, shorthand, guessed requirements or unsupported routes. One pack must be executable from start to finish without the tester filling in expected results.

**Pass condition:** mechanically validate every named selection, edge, displayed item, order, alternative, skip and expected transition against the final exported contract. Every pack is internally consistent and collectively covers the route families and behavior classes required for manual testing.

## Stop rules and anti-loop controls

- Keep completed decisions closed: do not reopen Network Analysis/Social Network Analysis, the 14 legacy family resolutions, the six-field overview source contract, or already reconciled stale test IDs without a concrete regression.
- Do not repeat broad web searches. Search only a named gap after checking its local source ledger and graph evidence.
- Do not infer that `student_visible`, a sequence count, `queue_position`, or node insertion order proves readiness or instructional order.
- Do not turn “recommended” into a hard prerequisite. Do not turn an alternative into a sequence edge. Do not invent item-to-item prerequisites to make a path look ordered.
- Do not allow any selectable item to be unowned by a selected upstream route. D078 roles flow through areas; role items/tools must retain role/task context.
- Do not edit the end-to-end matrix until the graph, export, ordering inventory and contract-valid route enumeration pass.
- When a gate fails, fix the single responsible source/contract/builder/export/test layer, rerun that gate and its direct dependants, and record the outcome. Do not repeat completed audits unless input hashes changed or a regression is demonstrated.
- Keep SQL application, browser acceptance and student-facing approval separate from local graph/matrix readiness.

## Closure checklist

- [x] Legacy task-family links reconciled: 7 retargeted, 7 duplicate exclusions.
- [x] Overview-copy/source contract integrated into canonical graph generation.
- [x] Stale Zotero/Tropy test assumptions reconciled to current local graph records.
- [x] Alternative-note audit changed from stale aggregate-only count to record-level assertions.
- [ ] Revalidate the ten v14 tool-alternative findings; every still-approved, route-owned alternative and both selectable endpoints flow into the regenerated UI projection.
- [ ] Domain, area and role item groups have explicit evidence-backed order/choice dispositions; no insertion/queue fallback remains.
- [ ] EViews and other tools are scoped to their exact reviewed route/task contexts.
- [ ] Canonical graph, compressed graph and UI export regenerate repeatably and version-match.
- [ ] Latest builder/integrator failure is resolved from exact source evidence; no active method/area route is empty.
- [ ] All three focused suites pass on final artifacts with semantic route/order assertions.
- [ ] Every contract-valid selection state is enumerated and validated, including skips, alternatives, deselection and multi-select.
- [ ] SQL seed dependency is resolved; only dependent local seed/runbook changes are made if necessary.
- [ ] Click-by-click Sociology packs are written and mechanically checked against the final graph/export.

The end-to-end matrix is ready for the user’s manual platform testing only when all unchecked closure items pass. Until then, the work is not complete; however, the earlier completed items remain closed and are not to be redone without regression evidence.
