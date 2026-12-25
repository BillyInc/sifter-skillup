# D078 Role-Task Context Copy Repair

**As of:** 2026-12-06
**Scope:** student-facing wording on existing role-owned learning items, keyed to existing reviewed role-task links.

## Result

- Added selected-role-task copy to **164** existing role-item nodes across **220** role/task/item contexts.
- Every context explanation names the role, item and task focus. Of the **220** contexts, **113** use role-specific reconciled outputs and **103** use item-level output fallbacks that still need a context-fit review.
- Removed internal provenance/audit wording from student-copy fields: **4** field values. Detailed source locators remain in audit fields and edge records.
- Preserved all **165** student-visible alternative/comparison relationships and IDs.
- No role fit, requirement lane, ownership, item selectability, task relationship, sequence or route field changed.
- Rewrote the pedigree-chart item with an NHGRI-bounded definition and replaced internal source-boundary wording on the local-representative item with learner-facing use and output copy.

## How the selected context is used

The canonical node holds `role_task_context_copy`, keyed by the existing role-task node ID. Shared item definitions may stay the same, but role application draws on the item's meaning and selected task focus. It uses a role-specific reconciled practice output when available; item-level fallbacks remain open for substantive fit review. The audit rejects identical item-use/task-focus/work-product signatures across distinct contexts; changing only role, area or task names does not pass. Duplicate source records for the same concept in the same role/task context may share copy.

Existing task-item edges supply the evidence IDs. The copy describes a bounded possible use and does not turn an optional/conditional item into a role requirement or job-readiness claim.

## Structural checks

- Node/edge IDs unchanged: **True**.
- Requirement lanes and role owners unchanged: **True**.
- Context records with evidence IDs: **220/220**.
- Context records using canonical area-of-specialization labels: **220/220**.
- Internal provenance text absent from updated student fields: **True**.
- Graph gzip was regenerated from the written graph JSON. Runtime role-item copy was updated in the same pass.

## Review limits

This validates structure, field coverage and context-specific wording against existing graph records. The 103 item-level output fallbacks still need a substantive fit review against their selected role tasks. It does not establish rendered acceptance, reader comprehension or new role/task fit. The relationship-panel component was not edited.

## Changed files

- `data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json` and `.json.gz`
- `src/data/d078MethodAwareUiData.json`
- `src/screens/careerIntelligence/D078MethodAwareJourney.tsx`
- `data/career-mapping/_audit/export_d078_method_aware_ui_data_2026_10_19.py`
- `data/career-mapping/_audit/apply_d078_role_task_context_copy_2026_12_05.py`
- this report and its JSON companion
