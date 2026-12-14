# D078 Economics Task Copy Repair — Batch 19

**As of:** 2026-12-13  
**Status:** This batch's copy is in the canonical graph and runtime payload; refreshed census passed its scoped heuristic checks. The full D078 review remains open.

## Scope

Added plain labels, student-facing task explanations, and useful learner outputs to seven existing Economics task families. The outputs are study artifacts, not job-qualification promises. No ownership, route, requirement lane, relationship or sequence field changed.

| Task family | Student-facing label |
|---|---|
| `area-task:d078-econ-computational-economic-scenarios` | Explore how economic rules shape results in a computer model |
| `area-task:d078-econ-construct-and-analyze-data` | Prepare economic information and explain the results |
| `area-task:d078-econ-distribution-development-and-welfare` | Compare income, poverty, work, and development across groups |
| `area-task:d078-econ-official-statistics-sector-and-policy-analysis` | Use official figures to explain production, work, and government budgets |
| `area-task:d078-econ-policy-and-program-evaluation` | Assess the results of an economic or public programme |
| `area-task:econ-03` | Estimate an economic measure for now or a future period |
| `area-task:econ-04` | Use computer tools to create and check economic measures from records |

## Source basis

The source task records already attached to each graph node provide the primary task/output basis. The copy was checked against [AEA's text-as-data overview](https://www.aeaweb.org/articles?id=10.1257/jep.20231365), [AEA guidance on AI/ML-generated economic variables](https://www.aeaweb.org/articles?id=10.1257/pandp.20261020), and [AAPOR survey research guidance](https://aapor.org/standards-and-ethics/best-practices/) where a task uses survey measures. These sources support relevant methods and caveats; they do not validate a specific dataset or estimate.

## Integrity and remaining checks

- Task families updated: 7; copy fields added: 21.
- Protected graph hash unchanged outside the seven copy records: `True`.
- Canonical graph JSON and gzip round-trip match.
- Runtime copy matches the canonical graph for all 21 fields; its protected hash matched.
- The census flagged four long descriptions; they were shortened while retaining definitions, limitations and task fit. The final census reports 7,494 audited copy units: 5,835 graph-backed units, 1,064 static UI units, 11 top-level journey units and 584 relationship explanations. It detects 6,084 candidate-term occurrences across 259 terms; 2,254 occurrences lack a verified visible-explanation candidate. Accuracy and first-use review remains open for all 6,084 occurrences.
- Remaining whole-inventory heuristic flags: 36 task families without supported outputs and 17 copy units over 70 words, plus 3 possible internal/audit-language units, across 56 nodes. The seven Batch 19 records have zero current structural flags and zero term occurrences without a visible-explanation candidate under this heuristic.
- Human term accuracy/first-use review and rendered review remain open; heuristic absence does not prove correctness or comprehension.
- No tests or browser-rendered acceptance are claimed.

Machine-readable record: `data/career-mapping/_audit/D078_ECONOMICS_TASK_COPY_REPAIR_2026_12_13_BATCH19.json`
