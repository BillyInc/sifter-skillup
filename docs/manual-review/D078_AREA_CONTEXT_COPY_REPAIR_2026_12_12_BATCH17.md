# D078 Area Context Copy Repair - Batch 17

**As of:** 2026-12-12  
**Status:** Copy and evidence refinements, guarded runtime projection, and post-census wording refinements are complete; the full D078 review remains open.

## Scope and changes

Rewrote four existing optional/conditional items: creating economic measures from text or records; checking computer-generated economic measures; matching economic conclusions to evidence; and agent-based modelling of social mechanisms. Added contextual-use explanations that tell learners when each item fits, what output it supports, when an alternative is clearer, and what the item cannot establish.

Replaced four task/item explanations and conditions, updated four embedded task contexts and four existing relationship notes. The Economics explanation now distinguishes a new measure from the research design needed for a cause-and-effect conclusion. Validation copy distinguishes direct comparison against reviewed cases from statistical methods that account for generated-measure error when extensive validation data are unavailable. Agent-based modelling copy distinguishes theory exploration from evidence-backed claims and prediction; it does not claim every model has the same validation procedure.

No requirement lane, ownership, selectability, route link, relation type, alternative membership, sequence topology or blocker changed.

## External sources checked

- [AEA, Text as Data in Economic Analysis](https://www.aeaweb.org/articles?id=10.1257/jep.20231365) - economic applications of company reports, transcripts, patents and job postings; text-derived measures add information but depend on the collected texts and measurement choices.
- [AEA, Performing Valid Inference with AI/ML-Generated Covariates](https://www.aeaweb.org/articles?id=10.1257/pandp.20261020) - generated variables can carry measurement error; some methods can account for it without extensive validation data, under method-specific assumptions.
- [NBER, Measuring the Measurement Error](https://www.nber.org/papers/w21447) - one field-study example of using qualitative evidence to check survey measures; its findings are bounded to its setting.
- [JASSS, Methods That Support the Validation of Agent-Based Models](https://doi.org/10.18564/jasss.5258) - validation depends on the model's intended purpose and no single method applies universally.
- [JASSS, THEMP approach to social simulation](https://doi.org/10.18564/jasss.6211) - integrates theory and empirical evidence across model design, testing and exploration, while distinguishing model purposes.
- Existing [ODD protocol](https://doi.org/10.18564/jasss.4259), Mesa and Casevo evidence remains attached in the graph; ODD supports transparent description, not proof of validity.

## Validation and remaining work

- Rewrote 4 items, 43 copy fields, 4 task/item links and conditions, 4 embedded contexts, 4 item relationship notes, and added 5 source records.
- Protected graph hash matched: `True`; graph JSON/gzip round-trip passed; route and requirement changes: `0`.
- The preceding census recorded 7,435 audited copy units, 6,120 candidate term occurrences and 2,276 occurrences without a verified visible-explanation candidate. After the post-census refinement, the refreshed census recorded 7,468 audited units, 6,087 candidate term occurrences and 2,272 occurrences without a verified visible-explanation candidate; all candidate occurrences still require human accuracy and first-use review.
- The guarded runtime projection completed: 4 items, 43 copy fields, 4 task/item explanations and conditions, 4 relationship annotations, and 5 source records. Its protected hash matched. The scoped sync did not replace the standard exporter and does not establish rendered acceptance.
- No tests, browser-rendered review, desktop/mobile inspection, non-expert review or learner-comprehension check is claimed.

Before/after text and source records: `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.json`.
