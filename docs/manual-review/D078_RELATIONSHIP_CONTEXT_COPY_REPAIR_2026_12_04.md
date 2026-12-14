# D078 Relationship Context and Copy Repair

**As of:** 2026-12-04  
**Scope:** student-visible D078 relationship records and their graph/runtime explanation copy.  
**Status:** completed bounded copy/direction repair; subject-matter and rendered-panel acceptance remain separate.

## What changed

- Reviewed all 593 student-visible typed relationships before the repair.
- Updated 540 relationship records with pair-specific explanations using the actual endpoints and, for role-tool comparisons, the role-specific tool-use records.
- Corrected 45 backwards `builds_on` relationships and 6 backwards `specialist_extension_of` relationships so the advanced/specialist item is the source and its foundation is the target.
- Reclassified 1 computational-text/CDA link as an optional complement, because text processing can help locate material but does not provide the interpretive foundation for critical discourse analysis.
- Excluded 8 false experiment/survey-tool links from the student relationship projection for observation/ethnography or evidence synthesis. The tool items remain available on appropriate survey and experiment routes.
- Retired 1 exact duplicate relationship record(s) from the student projection while retaining the canonical edge and audit record.
- Preserved every `alternative_to`, `alternative_tool_option`, and `tool_alternative_for_role_task` edge and its selectability.
- Mirrored explanation, corrected direction/type, and exclusion changes into the runtime relationship projection; regenerated the compressed graph.

## Counts

| Relationship | Before visible | After visible |
|---|---:|---:|
| `alternative_to` | 43 | 43 |
| `alternative_tool_option` | 18 | 18 |
| `builds_on` | 61 | 59 |
| `complements` | 87 | 88 |
| `prerequisite_for` | 3 | 3 |
| `specialist_extension_of` | 15 | 15 |
| `supports` | 3 | 3 |
| `tool_alternative_for_role_task` | 104 | 104 |
| `tool_for` | 259 | 251 |

Role-tool alternatives: **104 records; 104 distinct role-specific explanations, 49–69 words each**.
Context check: **104/104** explanations include the owned area(s), canonical role task, both tools' role-specific uses and both work products; **104 distinct area/task/use/output contexts**.
Alternative/comparison edges: **165 before and after; IDs preserved: True**.
Runtime typed relationships: **7828 before; 7819 after** (8 false tool-for links and 1 duplicate relationship removed from projection).

## Source checks for scope corrections

- [Rayyan official getting-started guide](https://help.rayyan.ai/hc/en-us/articles/22697630697617-Getting-Started-with-Rayyan): reference importing and screening workflow for reviews.
- [PsychoPy official documentation](https://psychopy.org/documentation.html): experiment Builder/Coder, stimuli, responses and data output.
- [OpenSesame official tutorial](https://osdoc.cogsci.nl/4.1/tutorials/beginner/): building and running behavioral experiments with recorded responses.
- [PsyToolkit experiment library](https://www.psytoolkit.org/library/) and [survey library](https://www.psytoolkit.org/survey-library/): separate survey and experiment workflows, with experiments embeddable in questionnaires.

## Excluded false tool-for links

- `d078-method-resolution:11862` — **LimeSurvey → Observation and ethnographic approaches**: LimeSurvey can collect survey or experimental responses, but it is not a general tool for observation and ethnographic approaches. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11865` — **LimeSurvey → Evidence synthesis: systematic reviews and scoping reviews**: LimeSurvey can collect survey or experimental responses, but it is not a general tool for evidence synthesis: systematic reviews and scoping reviews. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11873` — **OpenSesame → Observation and ethnographic approaches**: OpenSesame can collect survey or experimental responses, but it is not a general tool for observation and ethnographic approaches. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11876` — **OpenSesame → Evidence synthesis: systematic reviews and scoping reviews**: OpenSesame can collect survey or experimental responses, but it is not a general tool for evidence synthesis: systematic reviews and scoping reviews. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11878` — **PsychoPy → Observation and ethnographic approaches**: PsychoPy can collect survey or experimental responses, but it is not a general tool for observation and ethnographic approaches. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11881` — **PsychoPy → Evidence synthesis: systematic reviews and scoping reviews**: PsychoPy can collect survey or experimental responses, but it is not a general tool for evidence synthesis: systematic reviews and scoping reviews. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11883` — **PsyToolkit → Observation and ethnographic approaches**: PsyToolkit can collect survey or experimental responses, but it is not a general tool for observation and ethnographic approaches. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.
- `d078-method-resolution:11886` — **PsyToolkit → Evidence synthesis: systematic reviews and scoping reviews**: PsyToolkit can collect survey or experimental responses, but it is not a general tool for evidence synthesis: systematic reviews and scoping reviews. Keep this tool selectable through its relevant survey/experiment route; do not present it as a tool for this method.

## Duplicate relationship retired from the display

- `d078-method-resolution:11789` duplicates `d078-method-resolution:11749`: Duplicate display edge with identical endpoints, type and evidence; retained one student-facing relationship.

## Validation

- Graph nodes: 1899; graph edges: 12655 (all edge records retained).
- Every typed relationship endpoint resolves: True.
- All visible relationship explanations are nonempty and all three sequence explanations are learner-facing: True.
- Alternatives/comparisons remain selectable and unchanged in count: True.
- Runtime update count matches the eight scope exclusions and duplicate retirement: True.
- Compressed graph decompresses byte-for-byte to the graph JSON.
- No UI component, route selection state, requirement disposition, role fit, SQL or migration was edited.

## Presentation boundary

The graph explanation now names both connected items and their use condition. The separate relationship panel still adds generic relation-type guidance such as ‘Builds on’ or ‘Specialist extension’; that component is outside this data-copy repair. It should be checked in rendered review so its generic sentence does not conflict with the direction-specific explanation.

The JSON report records per-edge IDs, duplicate-explanation counts, exclusions, and the direction corrections. This pass does not claim that every D078 item description has passed a novice-reader review or that the panel has passed rendered acceptance.
