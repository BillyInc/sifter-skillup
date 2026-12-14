# D078 Area Context Copy Repair — Batch 6

**As of:** 2026-12-09  
**Status:** Applied copy-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote four selectable Computational and Digital Social Science items: agent-based modelling, computational question formulation, computer-assisted text classification, and data provenance/digital-research ethics. Technical terms are explained in the same flow. The item copy distinguishes a simulation from observations of real people, software from a method, and data traceability from legal or ethical approval.

Replaced four generic task-item edge explanations and synchronized the four embedded task contexts. The ABM explanation states the narrow condition under which a simulation fits the existing dataset-workflow task and says when to skip it; no route or edge membership was changed. Item lanes, ownership, visibility, selectability, route links and sequence remain unchanged.

## Sources checked

- [ODD protocol update](https://doi.org/10.18564/jasss.4259) — model description, assumptions, design rationale, evaluation and limits; a protocol is not proof of validity.
- [Mesa first-model documentation](https://mesa.readthedocs.io/stable/tutorials/0_first_model.html) — software implementation of agents, rules, repeated runs and outputs; not evidence that a model represents society correctly.
- [scikit-learn User Guide](https://scikit-learn.org/stable/user_guide.html) — text features, classification and model evaluation; not construct validity, representativeness or ethical permission.
- [Nigeria Data Protection Act, 2023](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf) — relevant personal-data principles and risk review; no individual legal conclusion or blanket consent claim is made.

## Validation

- 4 item nodes, 4 task edges and 4 embedded task contexts updated.
- Protected-field hash matched before and after; IDs, ownership, requirement lanes, visibility, selectability, route links and sequence were preserved.
- Canonical graph JSON and compressed graph round-trip matched.
- Runtime projection and rendered desktop/mobile review remain open.

Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH6.json`.
