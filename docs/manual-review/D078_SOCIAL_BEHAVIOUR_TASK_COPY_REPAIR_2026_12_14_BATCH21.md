# D078 Social Behaviour Task Copy Repair — Batch 21

**As of:** 2026-12-14  
**Status:** Batch copy complete; graph/runtime parity and post-batch census passed. Overall D078 review remains open.

## Scope

Added plain labels, explanations and learner practice outputs to eight existing Social Behaviour and Interaction task families. Two checkpoint tasks lacked an explicit learner output; their artifacts are practice examples derived from the task descriptions and linked sources, not claims about every job. No route, ownership, requirement lane, relationship or sequence field changed.

| Task family | Student-facing label |
|---|---|
| `area-task:d078-psychology-social-behaviour-behavioural-insights-intervention` | Find what shapes a behaviour and design a response with affected people |
| `area-task:d078-psychology-social-behaviour-conflict-context-analysis` | Map why tensions arise and how a programme may affect them |
| `area-task:d078-psychology-social-behaviour-qualitative-group-inquiry` | Use interviews, group discussions, observation or documents to study interaction |
| `area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis` | Measure behaviour and describe or compare numerical patterns |
| `area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation` | Check whether a questionnaire or scale works in a new language and setting |
| `area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research` | Use online posts and interactions to study social behaviour |
| `area-task:d078-social-behaviour-interaction-human-in-the-loop-ai-qualitative-analysis` | Use computer-generated suggestions to organize research text, then check the source |
| `area-task:d078-social-behaviour-interaction-study-ai-mediated-social-behaviour-and-simulation` | Study how computer systems shape social interaction or simulate social processes |

## Source checks

Task scope and learner outputs come from the existing D078 checkpoint and emerging-task supplement attached to each graph node. External checks used [WHO behavioural-insights guidance](https://cdn.who.int/media/docs/default-source/documents/bi-tag-technical-note1_principles-and-steps.pdf), [UNDP conflict-analysis guidance](https://www.undp.org/publications/conducting-conflict-and-development-analysis), the [International Test Commission adaptation guideline](https://www.intestcom.org/files/guideline_test_adaptation_2ed.pdf), [AoIR Internet Research Ethics 3.0](https://aoir.org/reports/ethics3.pdf), the [Nigeria Data Protection Act](https://www.ndpc.gov.ng/ndp-act-2023/), [AAPOR responsible-AI guidance](https://aapor.org/announcements/task-force-on-responsible-ai-integration-in-survey-research-report/), [Stanford HAI on AI-agent simulation](https://hai.stanford.edu/policy/simulating-human-behavior-with-ai-agents), and an empirical [caution on using LLMs as human surrogates](https://pmc.ncbi.nlm.nih.gov/articles/PMC12184514/).

Two checkpoint tasks described work without specifying a learner output. Their artifacts are explicitly practice products derived from those task descriptions and sources, not universal occupational deliverables. The AI-simulation text distinguishes studying AI-shaped human interaction from using simulated agents; simulated responses alone are not treated as evidence about a wider population.

## Integrity and remaining checks

- Task families updated: 8; copy fields added: 24.
- Protected graph hash unchanged outside the eight task-copy records: `True`.
- Canonical graph JSON and gzip round-trip match.
- Census-driven copy refinements: 19 fields revised across the eight cards; all eight have zero current structural flags.
- Post-Batch 21 census: 7,528 audited units (5,869 graph-backed visible copy units, 1,064 static UI units, 11 top-level journey units and 584 relationship explanations); 6,115 candidate-term occurrences across 259 terms, of which 2,244 lack a verified visible-explanation candidate.
- Remaining heuristic flags: 19 role-task records without learner outputs, 17 long-copy units and three possible internal/audit-language units across 39 flagged nodes. These are review candidates, not proof of factual error.
- Human accuracy and route-specific first-use review remains open for all candidate terms; rendered and learner review remain pending.
- No tests or browser-rendered acceptance are claimed.

Machine-readable record: `data/career-mapping/_audit/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.json`

## Census-driven copy refinements

The first full census identified four explanations above the 70-word review threshold. The wording was shortened, and several outputs were clarified to replace terms such as ‘data dictionary’ or ‘sensitivity checks’ with plain descriptions. 17 fields were revised across 8 task cards; canonical graph/runtime parity and protected hashes were rechecked.

The refreshed census is pending. No rendered or learner-comprehension acceptance is claimed.

The second census flagged two additional explanations above 70 words. They were shortened while retaining the explanation of numerical analysis and the limits on culturally adapted measures. The refreshed census is needed to confirm the final flags.
