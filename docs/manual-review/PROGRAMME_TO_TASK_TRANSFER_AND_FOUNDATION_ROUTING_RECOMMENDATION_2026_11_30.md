# Programme-to-task transfer and foundation routing recommendation

**Date:** 2026-11-30  
**Status:** Design recommendation; not an approved graph, schema, UI, or route change.

## Decision

Keep the current programme-to-domain Direct / Functional / Adjacent (D/F/A) channel for curriculum-supported relationships to a domain as a whole. D/F/A labels describe the programme-to-domain evidence relationship; none of them certifies the learner for every role in that domain. Role readiness and formal eligibility depend on the specific role path, its learning requirements, and any experience, licensing, or other entry gates. Add a separate, task-specific route channel for evidence-backed work outputs that a programme may support inside an area, including cases where the programme has no defensible D/F/A relationship to the whole domain.

Use one shared evidence graph for both channels and for the Skills Matcher. A programme, a person's stated skills, and a domain learning route are different entry points into the same reviewed learning items, area task families, dependencies, alternatives, and role examples. Do not create art-specific rules, a separate art taxonomy, or a direct programme-to-role shortcut.

## Why two channels are needed

D/F/A currently expresses a curriculum relationship to a domain. In particular, Adjacent means a possible pivot supported by relevant transferable competencies and at least one domain-relevant conceptual prerequisite; the learner may still need a substantial bridge before specializing. It should not be stretched to mean “there is one task in this industry where a graduate could contribute.” For example, an Art programme with no curriculum basis for Engineering should not receive an Engineering “Adjacent” label merely because one engineering-area task uses visual communication. That would make the badge hard to interpret and could imply broader preparation than the evidence supports.

The task channel answers the narrower question: “Which specific kinds of work in which area could this programme help prepare someone to learn or contribute to?” Its destination is an **area-owned task family**, described by a work output and context. A role title can be shown only when an independently supported role-to-task relationship exists. If the role catalogue has no suitable title, retain the task family; do not invent a role to make the route look complete.

### What each channel opens for the learner

- **Direct / Functional / Adjacent:** the label says how the programme's curriculum relates to the domain as a whole. Opening the domain takes the learner into that domain's learning guide: shared foundations, the next domain-level learning and branches, then area and role routes as they choose to continue. Functional or Adjacent does not mean the learner is already proficient; the bridge from their programme into the domain may be larger. This is a broad domain entry, not automatic eligibility for every downstream role.
- **Programme-to-task route:** the evidence identifies a specific work output in an area of another domain that uses one or more items supported by the programme. Opening it still begins at the domain stage and follows the relevant domain sequence into that area/task and any supported role extension. It can be much narrower than the domain guide: an Art programme might support one source-verified visualization task without supporting engineering design or other engineering roles. Show it as a focused route to build toward, with any role-specific learning and entry gates; do not call the learner eligible based on the programme match.

This distinction is generic. Apply the same two channels to every programme and domain with adequate evidence. A programme can have a broad D/F/A relationship, a narrow task route, both, or neither; the evidence determines which results appear.

This structure is supported by the way external occupational frameworks separate jobs' tasks and duties from worker requirements. ILO defines a job through its tasks and duties; O*NET separately models worker requirements, work activities, occupation-specific tasks, and labor-market information; ESCO links occupational profiles to relevant knowledge, skills, and competences. These are useful design precedents, not replacements for Sifter's own area, programme, Nigerian, professional, or specialist evidence.

## What the current repository supports—and what it does not

- The programme-domain ledger stores one D/F/A relationship per programme/domain and has evidence fields for course anchors and transferable evidence. Its current job is whole-domain curriculum mapping.
- Curriculum outcomes are represented at course level in the curriculum contract. That is useful evidence, but the current programme mapper does **not** yet normalize every outcome into canonical item IDs and then connect those items to area task families.
- D078 provides a detailed, method-aware domain route with area/task-family context and learning-item dependencies. It is a strong example of a domain-specific design; it does not imply that every domain must branch by research method.
- The current Skills Matcher implementation is not yet a general task-family matcher. Its existing matching behavior uses text/aggregate domain, area, and role information; it does not yet run a reviewed programme-item-to-task-family join.

Therefore the recommended task route is a target architecture, not a claim that every programme-to-task connection is already present or resolved in the data.

## Student display: small first view, useful detail on demand

Do not show a student the entire programme profile, every task family, every tool, and every possible route at once. Use progressive disclosure and make the reason for each suggestion visible.

### Programme page

Show two clearly distinguished sections:

1. **Domain matches from your programme** — the existing D/F/A channel, with its course evidence and normal domain route.
2. **Other work your programme may help you explore** — only reviewed, task-specific matches. Group results by domain, then area. Each compact result names the work output, says which programme evidence supports the connection, and gives the first relevant learning bridge. Avoid implying that the programme alone qualifies the learner for the work.

Initially show a small, ranked set of strong matches. A “See more supported work paths” action can reveal additional matches. Do not fill the page with weak semantic suggestions. If evidence is insufficient, say that no supported task route is available yet; do not present this as proof that no possible connection exists.

An illustrative result shape—not a pre-approved Art-to-Engineering mapping—could be:

> **Engineering visualization · [canonical area]**  
> Your programme includes **[specific, sourced visual-design outcome]**, which is also used in **[supported task family/output]**.  
> **Learning route:** [domain foundation and relevant next domain items] → [the supported area sequence] → [role-specific learning/gates, if applicable].  
> **Role examples:** shown only if the role-to-task evidence and any entry gates are verified.

### Domain and task route

The task channel should enter through the **domain** too. Keep the sequence legible as **programme → domain → area → role**. A task match tells the route which downstream work output to illuminate; it does not teleport the learner past domain learning or require them to choose an area before they understand the domain. At the domain page, explain the field, show its shared compulsory foundation in order, and then show the next domain-level items/branches that lead toward areas. When the programme match has a supported task destination, mark the domain items that feed that destination and show how they continue into the relevant area and (if evidenced) role. A learner who wants domain learning without choosing an area can continue along the domain route.

The programme they selected must not, by itself, change which items are truly compulsory. Everyone on the domain route sees the domain's evidenced shared foundation. Beyond it, show only domain items that are part of the selected path as required; explain other useful branches as optional or let the learner explore them separately. A task-specific route includes the real domain prerequisites and shared foundations that its path depends on, then continues into the relevant area/role sequence. Programme evidence can explain “you may have encountered this in your course”; it cannot mark that item complete. This avoids both forcing unrelated domain content on a transfer learner and assuming that every graduate of a programme has mastered the same material.

Within the resulting path, use a short summary first: **what the work produces**, **what the learner's programme appears to cover**, and **what they still need to learn or verify**. Show a clear ordered sequence such as **Domain: start here → Domain: next → Area: build this → Role: add this if needed**. Each choice should show its own next item(s), so the learner can follow the sequence without guessing. At the current step, foreground the next required item and a brief preview of the following step; keep the full route visible as a compact outline. Expand item details (what it is, why it matters here, what it builds on, alternatives, resources) only when requested. Show optional useful items separately from progression blockers. Keep role titles and degree/licence/safety gates subordinate to the work route, but visible whenever they affect access.

This is enough context for the learner to understand the suggestion without turning the programme screen into a full report card. Opening it enters the domain route and keeps the **domain → area → role** order; the matched task highlights the relevant downstream branch. The full evidence and relationship detail remains available on expansion for people who want it.

## Foundation policy: one full graph, derived focused routes

Keep a canonical, full learning graph for each domain and area. Do not author a second “short course” graph for transfer students, and do not present a task result as a shortcut that bypasses the domain sequence. Generate a goal-focused projection of the same graph: begin with the domain items required by the selected path, preserve their order, then continue through its area items and any role-specific extension. This is a relevant path through the full graph, not a second curriculum.

- **Normal domain entry:** show the domain's evidenced shared compulsory foundation, then its correctly ordered next items and branches. This is the full domain-learning route.
- **Programme-linked task entry:** enter at the domain stage, show the domain's supported shared foundation and the relevant next domain items in order, then continue to the selected task's area sequence and any supported role extension. Include only genuine prerequisites and shared foundations required by that path; do not force unrelated domain branches into it.
- **Optional and useful edges:** keep them skippable and explain the area/task/role context in which they help. They must not block progress unless an evidenced dependency makes them compulsory for the selected route.
- **Alternatives:** represent OR choices as alternatives and AND dependencies as combined requirements. Selecting one alternative must not falsely mark the others as selected or completed.
- **Prior learning:** curriculum evidence means “covered in this programme,” not “the learner has mastered it.” Present it as context, not automatic completion. Let learners say they have practised an item or have work they can show. Use a suitable knowledge/skill check or evidence step before treating that claim as route credit. A programme-to-item link alone must never skip an item for a person.
- **Hard entry gates:** licenses, regulated qualifications, supervised practice, and other legally or professionally required conditions stay explicit. A transfer route or demonstrated art skill cannot waive them.

Thus the product has a full canonical route and a focused, task-derived view of that route—not a universal long track that every learner must complete, and not a specially shortened art track. The learner sees the requirements for the work they selected, while the complete graph remains available for broader learning.

## Do not make every Art technique—or every programme item—universal

Learning-item relevance belongs to the supported task and its dependencies, not to the learner's programme label. Perspective drawing, line drawing, value/shadow, anatomy, CAD, 3D modelling, or any other item should appear only where a sourced work output actually uses it or depends on it.

For example, a future source review might find that a particular visualization task needs perspective and a 3D tool, while another technical illustration task needs line conventions and CAD. Anatomy could matter for a human-form visualization task and be irrelevant to a vehicle-system diagram. These are questions for the sources and task context to resolve, not rules to encode for all Art students. An item can be optional for one task, compulsory for another, an alternative to a different tool, or absent from a third.

The same rule applies to every programme and domain. A Mathematics programme may connect to a finance model-validation task without claiming it prepares the student for all finance roles. A health programme may connect to a data-quality task in a technology area without claiming broad software-engineering preparation. Those are examples of the general matching rule, not asserted mappings.

## Make it work across the whole programme catalogue

Use a uniform process over **every canonical programme with available curriculum evidence** and every sourced area task family. Do not hand-author special transfer rules for Arts.

1. **Build programme evidence profiles.** Extract course content, learning outcomes, assessed abilities where available, and programme-level outcomes. Split compound text into specific claims, preserve exact source text/locator, and map supported claims to canonical knowledge, skills, competencies, methods, tools, certifications, or other typed learning items. Keep programme provenance and distinguish expected curriculum from personal attainment.
2. **Build task-family requirements in each area.** Source recurring outputs, inputs, context, workflow, responsibility, constraints, and the items used or required. Retain task-level AND/OR structure, conditional use, alternatives, role examples, and professional/legal gates. Do not derive the area inventory only from the current role list.
3. **Generate candidate paths using shared item IDs.** Join programme evidence items to task-family items using reviewed relations and evidence. A candidate can be supported by one specific item or a combination; broad generic items such as communication must not produce hundreds of weak cross-domain routes. Record the path: programme source claim → canonical item(s) → area task family → optional supported role example.
4. **Review claims, not just similarity scores.** Text embeddings or aliases can find candidates and reconcile wording; they cannot approve an edge. For every surfaced path, verify that the programme evidence really supports the item, the task really uses or requires it, and the item has the correct type and owner. Mark missing evidence as `not_established` or `not_assessed`, not as a positive link or a definitive no-match.
5. **Audit coverage globally.** Report the canonical-programme denominator, how many have a usable source-backed item profile, the task-family denominator by domain/area, candidates generated/reviewed/approved/rejected, and the reasons for unmatched/incomplete records. Check every eligible programme against the task-family index; use an inverted item index to avoid manually reviewing every Cartesian pair. Do not silently omit programmes because they are not Arts or because a mapping is not already in D/F/A.
6. **Counter-search and update only affected paths.** Apply the existing bounded area/item-family/maturity/task-track and counter-search rules. A new relevant source reopens only the affected claim, item, task, or route; it does not restart all programme mappings.

If a programme lacks a usable curriculum contract, show its D/F/A data only to the extent already supported and leave task routes unassessed. Do not infer the profile from a programme title, a graduate's presumed capability, or adjacent programmes.

## Shared data needed for Programme Matcher and Skills Matcher

The same canonical items and area task families should support both entry points. At minimum, preserve:

| Record | Key information |
|---|---|
| Programme evidence claim | Programme/course IDs; exact source wording and locator; evidence type (content, learning outcome, assessed outcome); mapped item IDs; confidence, geography, version, and review state |
| Canonical learning item | Stable ID; type; plain-language meaning; aliases; owner; maturity; source; prerequisites and alternatives |
| Area task family | Canonical domain/area IDs; student-readable output; source task statements and locators; inputs/context; typical workflow; applicable conditions; maturity/geography; supported role examples |
| Task-item relation | Item and task IDs; relation/use (required, used, supports, works with, prerequisite, alternative, conditional); learning lane (compulsory for this route, useful, optional); explanation, evidence, and review state |
| Programme-task route projection | Programme evidence path; matched task family; required bridge closure; prior curriculum exposure; confidence and review state; access/qualification gates; route version |

Do not store an invented “programme owns this skill” assertion when the evidence says only that the skill appears in a course. Do not make a role the matching anchor. Work mode and market claims (freelance, paid, demand) need separate, time- and geography-specific evidence; task fit alone is not proof of work availability or pay.

For “I can draw,” the Skills Matcher first resolves the phrase to reviewed concepts and offers familiar choices if it is ambiguous (for example, sketching, technical drawing, digital illustration, or 3D asset creation). The user can select more than one or choose “show me examples.” The system then searches the same task families and shows: where that capability is used; what output it contributes to; what else the task needs; and a route for learning the missing items. It should not advertise a role solely because the search word overlaps a role description.

## Review of the pasted proposal

**Keep:** task families as the bridge to work; a shared graph for programme and skill entry; explicit prerequisites/outputs/role context; distinguish programme evidence from individual skill claims; preserve hard role-entry gates; and use a focused route for a selected work target.

**Refine:** “programme → skill → task” should preserve typed, evidence-backed item links and can require multiple items. “Compute it the same way for every programme” is right as a coverage and candidate-generation rule, but the resulting routes still need claim-level review and must not be generated from semantic similarity alone. A task-family match should not be described as employability, qualification, or market demand.

**Do not adopt:** changing D/F/A to encode a narrow task route; showing all the programme's techniques or all possible task routes at once; treating a degree as proof of personal mastery; automatically skipping learning based on curriculum; forcing irrelevant domain foundations into every cross-domain task route; or making any Art-specific exception.

## Rollout and acceptance gates

1. Keep the current D/F/A contract unchanged and write its existing semantics into the integrated product contract.
2. Complete one cross-domain proof slice with source-backed programme claims, task families, route dependencies, and role gates. Use Art as a test case only if the source records actually support a particular Art programme-to-task path. Include a contrasting programme and a no-match/incomplete case to test that the algorithm is not hard-coded for Arts.
3. Define the canonical task-family and typed item relation contract, including required/useful lanes, dependency semantics, provenance, and statuses for unassessed/no-match.
4. Run candidate generation and coverage reporting over the full current programme catalogue and all eligible sourced task families; review false positives and missed candidates before any student UI rollout.
5. Validate that the programme page remains compact; the task route projects only relevant required dependencies; useful edges remain skippable; prior-study labels do not claim mastery; role/legal gates remain visible; and the same item/task evidence powers “I can draw” and other skills searches.

Do not claim universal coverage until the eligible-programme and task-family denominators, profile gaps, and reviewed route counts are reported. No student route should be inferred for a programme/task pair whose source chain is incomplete.

## Sources and repository records reviewed

### Repository records

- `backend/migration_career_intelligence.sql` — current D/F/A programme-domain relationship shape.
- `backend/migration_programme_domain_evidence_2026-09-17.sql` and `data/career-mapping/_build_programme_domain_evidence.py` — course-anchor and transferable-evidence contract and current D/F/A generation.
- `backend/migration_sociology_curriculum_contract_2026-09-17.sql` — course-level curriculum outcome records and programme abilities.
- `docs/CAREER_GUIDANCE_PROGRAMME_TO_ROLE_IMPLEMENTATION_PLAN.md` — current D/F/A definitions and evidence rules.
- `docs/manual-review/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.md` and `docs/manual-review/D078_ROUTE_ORDERING_SCOPE_CONTRACT_2026_11_14.md` — D078's domain-specific method/task/learning route and dependency behavior.
- `src/components/careerIntelligence/SkillDiscoveryPanel.tsx` and `backend/routes/career_routes.py` — current Skills Matcher implementation boundary reviewed for this proposal.
- `docs/manual-review/DOMAIN_FIRST_ENRICHMENT_SCALING_PLAN_2026_10_12.md` and `docs/manual-review/SKILLS_MATCHER_SHARED_EVIDENCE_AND_UI_RECOMMENDATION_2026_11_04.md` — existing finite sourcing and shared-evidence recommendations.

### External sources

- [ILO, ISCO definitions and framework](https://ilostat.ilo.org/methods/concepts-and-definitions/classification-occupation/) — defines a job around tasks and duties and an occupation as similar jobs; a useful task-centered occupational model.
- [O*NET Content Model](https://www.onetcenter.org/content.html) — separates worker requirements, occupational work activities, occupation-specific tasks, and market information.
- [O*NET overview](https://www.onetcenter.org/overview.html) — describes its hierarchical links between detailed tasks and work activities.
- [European Commission, ESCO classification](https://esco.ec.europa.eu/en/classification) and [ESCO FAQ](https://esco.ec.europa.eu/en/about-esco/faq) — distinguishes knowledge from skills/competences and cautions against indiscriminate occupation links for transversal skills.

These sources justify the task-centered modeling pattern, not any specific Art-to-science relationship. Specific routes still require the repository's own programme, area/task, and local/professional source evidence.
