# JAMB Open-Ended Subject Requirements: Batch Review Plan

**Updated:** 2026-12-13
**Scope:** National JAMB/IBASS and university-specific UTME and O'Level subject matching across every faculty.

## Purpose

Use this plan to resolve the remaining open-ended subject requirements in bounded, reviewable batches. The accompanying audit JSON files hold the row-level source text, programme identity, exam layer, institution codes, and current disposition. Update the source JSON or parser only after the row's evidence and expected matcher behavior are clear.

The objective is to structure every requirement that the authoritative sources define, while recording terminal `fix_not_found` dispositions where reviewed sources do not define an accepted pool. Rows that still need the brochure itself checked receive `manual_check_jamb_brochure` and move to a dedicated queue instead of looping through generic searches. A batch cannot close with an unexamined row, guessed subject pool, or a source rule attached to the wrong institution or JAMB programme.

## Current verified baseline

- JAMB's [2026 officials' training manual](https://jamb.gov.ng/PDFs/2026/2026%20TRAINING%20MANUAL%20%20final.pdf#page=98) lists 25 approved UTME subjects, including English Language, Computer Studies and Physical and Health Education. The current [IBASS Eligibility Checker](https://eligibility.jamb.gov.ng/) visibly offers only 22 electives with English preselected, omitting Computer Studies and Physical and Health Education. The national matcher follows JAMB's approved list; the checker mismatch remains explicitly tracked and must not silently narrow that list.
- The JAMB-approved Computer Studies (`CSC`) and Physical and Health Education (`PHE`) subjects already exist in the shared subject catalogue as O'Level choices. They now carry both `utme` and `olevel` exam membership; no duplicate subject identities were added. Computer Science (`CSCI`) remains a distinct O'Level-only subject.
- The official checker's subject API returns a 367-row combined catalogue, not 367 UTME electives. A 2026-12-12 Sociology submission returned the source text `English Language and any other three subjects from Arts, Science or Social Sciences`; the API marked the selected optional subjects failed while still returning `utme_subjects_result: Qualified`. Its pass/fail verdict is therefore not an oracle for open-ended category membership. Use its raw requirement text as corroborating evidence, then verify the subject pool from authoritative JAMB and institution sources.
- O'Level uses its own subject catalogue. O'Level-only subjects remain available to O'Level matching, and a combined requirement keeps the O'Level and UTME checks separate.
- Before adding any O'Level subject to the selectable list or matcher, compare it against both the existing selectable-subject list and the matcher/rule inventory. Reuse an existing canonical subject/code if it is present in either; create a new entry only when it is genuinely absent from both. Source evidence determines whether the subject is O'Level-only or also valid for UTME.
- Run that presence check by subject identity and canonical code, not by raw text alone: inspect aliases for collisions, and verify whether an authoritative source treats the names as separate choices. The Covenant 2026 prospectus lists Computer Science and Computer Studies separately in its O'Level subject pool; Integrated Science is also in that pool. JAMB's 2026 approved UTME list additionally makes Computer Studies a shared exam subject, while Computer Science and Integrated Science remain O'Level-only in this catalogue. Biology, Economics and Mathematics are also shared. Reuse existing codes; do not create duplicate O'Level choices. [Covenant 2026 Undergraduate Prospectus](https://storage.covenantuniversity.edu.ng/wp-content/uploads/2026/05/2026-Undergraduate-Prospectus-May-19.pdf)
- Current local parser coverage: 420 JAMB identities; 374 UTME layers parse; 298 O'Level layers parse; 102 identities have at least one non-empty layer marked `needs_review`; two identities have no national requirement text in either subject layer.
- The refreshed open-pool inventory contains 67 programme/exam rows and 48 distinct source-text variants. The scoped-source audit reports 69 input rows total, 5 scoped-exact rows, 64 residual rows and zero scoped conflicts. These are source-review counts, not parser-failure counts.
- Of the 67 open-pool rows, the durable disposition ledger now routes 38 for source resolution/repair, 26 to a one-time manual JAMB brochure check, and closes 3 as `fix_not_found` after the official brochure cells and institution sources were checked. Regeneration reports zero stale dispositions, so these rows do not re-enter the generic loop.
- The source-rule audit contains 1,260 exam layers. It preserved 991 exact and 1,710 inherited/shared source variants; 120 layers have no source candidate and 6 remain blank or missing. Multiple source variants are retained rather than selecting one by proximity.
- The 2026-12-12 source replay classified all 1,260 layers: 390 have one primary source candidate, 200 have multiple candidates, 535 have a source row with an empty primary cell, 120 have no located source row, and 15 have a manual confirmation (3 exact, 3 blank, 3 missing, 6 inherited/shared). These are extraction-review states, not claims that every empty or missing cell is an error. The extraction-integrity batch below must distinguish genuine source blanks from truncated, misplaced, or otherwise incomplete extraction.
- The regenerated seed contains 8,116 university offerings, 3,922 university requirement exceptions, 1,822 parsed university subject options, and 17,281 university subject option items.

These are local audit and seed counts. They do not claim that Supabase has been updated.

## Completed first slice: University of Ibadan

Source-backed full UTME rules are now scoped to the Ibadan offering and exact JAMB identity for:

- Arts: Arabic Studies, Anthropology, Archaeology, Classics (JAMB `Classical Studies`), Philosophy.
- Social Sciences: Political Science, Psychology, Sociology.
- Sciences: Archaeology (`ARCHEAOLOGY`), Anthropology (`ANTHROPOLOGY`), Zoology.
- Agriculture and Forestry: Eco-Tourism and Wildlife Management.

The source record distinguishes the Arts and Science Archaeology/Anthropology identities. Rules cite the Ibadan course table or regulation and carry a programme-row locator. The same UI selectors are tested against the national JAMB-approved UTME subject set. No Ibadan O'Level rule was promoted in this slice where a one/two-sitting condition would be hidden by the current subject-only matcher.

**Revalidated 2026-12-12:** each rule is a full parsed UTME option; it is generated under the `IBADAN` school ID and the corresponding JAMB programme ID. After the national subject-universe correction, the focused suite passed 122 tests and the exhaustive audit passed 370 positive cases and 273 negative mutations with zero false-positive oracle mismatches. This validates the matcher slice, but does not close the broader open-ended phrase queue.

## Completed source correction: Efik-Ibibio O'Level

The Arts & Humanities brochure's `EFIK-IBIBIO` O'Level cell (printed p. 248; local PDF p. 119) requires five SSC credits including English Language and Efik. The extracted cell was incomplete. The source ledger now retains the original and corrected text, reason, locator, source URL and access date. WAEC identifies Efik and Ibibio as distinct examination subjects; only Efik is required by this row. `EFIK` was absent from both the selectable O'Level catalogue and matcher inventory, so it was added as a canonical O'Level-only subject and parser code; it is not a UTME choice. The rule now matches only the `Efik-Ibibio` JAMB identity and has positive and negative matcher cases. This correction reduced the parser-review identity count from 103 to 102. It is local seed/source data and has not been applied to Supabase.

## Batch sequence and closure gates

### Batch 0 â€” Brochure extraction and identity integrity across all programmes

This is a corpus-wide source-quality pass, separate from the 67-row open-ended wording inventory. Review all 1,260 programme/exam layers across the 420 canonical JAMB identities, including rows that currently parse successfully. Compare the extracted requirement and course identity against the official brochure PDF itself; inspect the rendered table/page whenever text extraction, row boundaries, merged cells, or PDF reading order is uncertain.

Use the public IBASS brochure/API pages as a discovery and cross-check route when the checker UI or downloadable source fails. On 2026-12-12, the checker API responded and exposed raw programme requirements, but its eligibility verdict did not reliably validate open-ended choices. JAMB also reported in late November 2026 that half of universities had not updated their IBASS requirements and extended the update deadline to 27 November. Treat live institution rows as potentially stale: confirm each university exception against a dated institutional source or a source-specific JAMB row before replacing current records. [JAMB report on IBASS requirement updates](https://www.jamb.gov.ng/uploads/bulletins/acda093c-80ff-4de6-b5d9-0eb7377325dd.pdf#page=6), [IBASS brochure by institution](https://ibass.jamb.gov.ng/brochure-by-institution).

For every layer, confirm the exact programme heading/identity, faculty or section, exam column (UTME, O'Level, or Direct Entry), institution scope, requirement text, continuation/shared-cell relationship, source file, PDF page and table-row locator. Specifically check for clipped words or list tails, text joined from adjacent columns or rows, heading fragments inserted into requirements, broken slash/alternative punctuation, misplaced university exceptions, false `same as` references, and sitting/credit/pass conditions lost during extraction. A blank cell is confirmed blank only after visual review of the source; a missing source row is not filled from a neighbouring programme.

Repair the raw extracted ledger or its source-confirmation record, not just the parser's output. Keep the original extracted text, corrected transcription, source locator, correction reason, and access date together. Preserve conflicting exact variants for review instead of choosing one by proximity. Mark each reviewed layer `exact`, `inherited_shared`, `source_blank_confirmed`, `source_missing_confirmed`, or `source_repair_needed`; every repair must identify the corresponding canonical JAMB identity and exam layer. Rebuild the source-rule ledger, typed records, and seeds after repairs, then verify that no repaired text moved to a different programme or university.

**Current status: IN PROGRESS â€” 2026-12-12.** The source replay and variant builder have been rerun, but their counts do not establish that the 200 multi-candidate, 535 blank-cell, or 120 unlocated cases have all been visually reviewed. No corpus-wide extraction batch is closed yet.

**Source-correction checkpoint (2026-12-12):** the `Criminology and Security Studies` occurrence in `social_management_offerings.json` had AAUA and FED-DUTSE waiver clauses copied into its national UTME field and AAUA/FED-OYE EKITI/FED-DUTSE exceptions copied into its national O'Level field. Both national cells are now blank, with the original extracted prose, corrected value, reason, access date and official brochure locators retained in `requirement_extraction_corrections`. The exact institution-specific clauses are retained as local waiver records. AAUA and FED-OYE O'Level rules parse as full five-credit requirements; FED-DUTSE's five-credit groups parse with `at not more than two sittings` preserved as a partial rule. FED-DUTSE's UTME rule parses as a full university-specific rule. The generated seed and tests confirm the options stay on the `Criminology and Security Studies` JAMB ID and the named university IDs. Official searchable PDF text confirms the clauses on printed pp. 615, 617 and 622-623; rendered-page inspection remains part of the open corpus visual review.

**Close when:** all 1,260 layers have a source-grounded disposition; every confirmed extraction defect is corrected in the source ledger with its locator and reason; genuine blanks and unavailable source rows remain explicit; no altered row is supported only by a neighbouring programme; regeneration preserves all 420 programme identities and all programme/university links; and parser, seed, typed-rule, and exhaustive matcher audits pass.

### Batch 1 â€” Phrase grammar and subject universes

Cover these phrase forms across all faculties: `any other subjects`, explicit counts such as `any three`, fixed O'Level totals with open remaining credits, `any one/two of [list]`, named alternatives (`A or B`), `A in lieu of B`, and explicit Arts/Science/Social Science/Commercial groups.

**Close when:**

1. Every phrase form has positive and negative parser examples, including duplicate-subject, English-preselected, credit/pass, and exact-count cases.
2. UTME groups are drawn from JAMB's approved UTME subject universe, with English handled separately. Any checker dropdown mismatch is documented and must not silently redefine the approved universe.
3. O'Level groups are drawn from the O'Level catalogue, including O'Level-only subjects; combined rules retain both layers independently.
4. Each proposed O'Level subject has a recorded identity/code presence check against both selectable subjects and the matcher/rule inventory, including alias collisions and exam-layer membership; no duplicate catalogue or matcher entry is generated.
5. Fixed totals and required subjects account for the exact remaining slots; no subject is double-counted.
6. The exhaustive matcher audit reports zero false-positive oracle mismatches and all negative mutation cases pass.

**Status: IN PROGRESS - 2026-12-13.** The parser uses the JAMB-approved 25-subject UTME set and 83 O'Level codes. The relevant focused suite passed 104 tests; the subject-option seed audit passed 672 options and 2,631 represented slots/groups; the exhaustive audit passed 393 selection cases and 291 negative mutations with zero oracle mismatches. Efik-Ibibio now has a source-correct O'Level-only `EFIK` requirement, added only after checking that it was absent from the selectable list and matcher inventory. Three genuinely undefined rows are closed as `fix_not_found`; 26 others are routed to the manual JAMB brochure queue. The broader open-ended phrase and corpus extraction batches remain in progress.

### Batch 2 â€” Explicit categories and open slots by source family

The current 67-row queue is grouped by official brochure family below. Each row must be reconciled to an exact source cell before it becomes a national rule. If the phrase is institution-specific, split it into exact university-scoped rules instead.

| Source family | Rows | Programme/exam identities |
|---|---:|---|
| Arts | 14 | Arabic Language and Literature Studies (O'Level); Arabic Studies (O'Level); Christian Religious (O'Level); Communication Arts (O'Level); Drama/Dramatic Arts/Performing Arts (UTME); Fine Art/Fine and Applied Arts (UTME); International Studies and (O'Level); Linguistics/Edo (UTME, O'Level); Modern Language and Translation (UTME, O'Level); Philosophy (O'Level); Psychology (O'Level); Theology (UTME) |
| Brochure by programme | 35 | Actuarial Science; Aviation Security; Christian Studies; Classical Studies; Crop Protection; Eco-Tourism and Wildlife Management; Employment and Human Resource Management; Environmental Standards (UTME, O'Level); Film and Video Studies (UTME, O'Level); History and International Relations; History and International Studies; Home Science & Management; Human Resources Management; Industrial Relations / Industrial and Labour Relations; Industrial Relations and Human Resources Management; Industrial Relations and Personnel Management; International Relations; International Relations and Diplomacy; International Relations and Diplomatic Studies; International Relations and Strategic Studies; International Relationship & Strategic Studies; International Studies; International and Comparative Politics; Islamic Studies; Marketing; Marketing and Consumer Studies; Peace Studies; Personnel Management; Policy and Strategic Studies; Public Administration and Local Govt; Public Administration and Policy Studies; Securities and Investment (UTME); Social Justice |
| Education | 4 | Business Education; Home Economics and Hotel Management; Library Science; Vocational Education (all O'Level) |
| Engineering | 2 | Agricultural Engineering; Industrial Design (both O'Level) |
| Sciences | 10 | `ANTHROPOLOGY` (O'Level); `ARCHEAOLOGY` (UTME, O'Level); ELECTRONICS AND COMMUNICATIONS (UTME); ELECTRONICS AND COMPUTER SYSTEMS (UTME); ELECTRONICS AND COMPUTER TECHNOLOGY (UTME); FORENSIC SCIENCE (O'Level); Mathematics and Economics / Mathematics with Economics (O'Level); Mathematics with Statistics / Mathematics/Statistics / Mathematics and Statistics (O'Level); Science Laboratory Technology (UTME) |
| Social Sciences | 2 | Industrial Relations and Personnel Management / Industrial Relations and Human Resource Management (O'Level); Sociology and Anthropology (UTME) |

**Close each source-family batch when:** all rows have an exact JAMB identity, exam layer, brochure URL/page/table locator, current institution list, and a disposition of `national_matchable`, `institution_scoped_matchable`, `fix_not_found`, `manual_check_jamb_brochure`, or `source_repair_needed`. `manual_check_jamb_brochure` rows remain open in that dedicated queue; `fix_not_found` is terminal for the current source version and records the exact searches and ambiguity. Any matchable disposition must have an exact accepted subject set and positive/negative matcher cases. No row may inherit a neighboring cell's subjects.

### Batch 3 â€” â€œRelevantâ€, â€œsuitableâ€, and equivalent qualifiers

Review all rows that say `relevant`, `suitable`, `appropriate`, `related`, `cognate`, or similar. Search the exact JAMB cell, the named institution's current admission page/prospectus, and other primary institutional materials. Record the exact allowed pool and programme mapping when a source lists it.

**Close each row when:**

- A current primary source explicitly enumerates or defines the accepted subjects and the rule is attached to the exact programme and university; or
- The exact JAMB brochure cell is manually checked, the relevant institution sources are recorded, and none defines a finite course-specific pool; mark the row `fix_not_found` with the precise remaining ambiguity and access date.

A named category by itself may resolve the pool only when the source defines the category without a relevance qualifier or supplies an exact institutional definition. Do not silently erase â€œrelevantâ€ and expand it to every catalogue subject. If the exact brochure page has not been checked, use `manual_check_jamb_brochure`; do not prematurely label it `fix_not_found`.

**Source-search and manual brochure checkpoint (2026-12-13):** the three rows below were checked against the named institution's official material and the exact JAMB brochure page. The brochure cells are visually confirmed and provide no finite accepted pool. They now have the terminal disposition `fix_not_found` and will stay out of the generic search loop unless a newer source defines the pool or a later source review finds an extraction error.

| Programme / layer / institution | Official evidence checked | Finding and disposition |
|---|---|---|
| Linguistics/Edo / UTME / BENIN | [Arts & Humanities brochure, printed p. 156](https://ibass.jamb.gov.ng/assets/uploads/brochure-degree-arts.pdf#page=27); [University of Benin admission requirements, p.18](https://waeup.uniben.edu/documents/admb2014/file.pdf#page=18) | The exact BENIN UTME cell says two relevant Arts subjects and any other subject; the university source repeats the wording without enumerating the relevant Arts pool. Disposition: `fix_not_found`; keep the two relevant slots unmatchable until a finite pool is officially defined. |
| International Relations and Strategic Studies / O'Level / NOVENA | [Administration brochure, printed p. 78](https://ibass.jamb.gov.ng/assets/uploads/brochure-degree-administration.pdf#page=35); [Novena's current programme list](https://novenauniversity.edu.ng/academics.html); [2026/2027 Novena admissions page](https://novenauniversity.edu.ng/admissions.html) | The NOVENA cell requires English, Government and Mathematics plus two relevant subjects; the brochure does not define the last two, and Novena's current pages inspected do not add a finite list. Disposition: `fix_not_found`. |
| Peace Studies / O'Level / LASU | [Arts & Humanities brochure, printed p. 229](https://ibass.jamb.gov.ng/assets/uploads/brochure-degree-arts.pdf#page=100); [LASU's 2026/2027 screening notice](https://lasu.edu.ng/home/news/read.php?id=642); [LASU course-requirements selector](https://services.lidc.lasu.edu.ng/admissionscreening/courserequirement/index.php/1000) | The exact LASU cell requires English Language and four relevant subjects. The current selector exposes no static course-specific subject list, and the screening notice directs candidates to JAMB. The Arts/Social Science choice in the [2022 LASU Foundation/JUPEB notice](https://lasu.edu.ng/home/news_file/ADVERTISEMENT%20FOR%20ADMISSION%20INTO%20LASU%20FOUNDATION%20%28JUPEB%29%20PROGRAMME%20FOR%2020222023%20CALENDAR%20YEAR_1657187291.pdf#page=1) belongs to a different route. Disposition: `fix_not_found` for the current regular O'Level source. |

The remaining 26 qualifying rows are explicitly routed to `manual_check_jamb_brochure` in the disposition ledger. That terminal routing status keeps them out of the generic search loop; after each page-level check, either implement a source-defined rule or record `fix_not_found` with the manual evidence. Other residual non-relevant wording rows remain in source resolution/repair.

### Batch 4 â€” Source extraction and compound-cell repairs

Reconcile the current 64 scoped-audit residual rows: 30 flagged with non-exact source status, 7 contaminated/compound, 14 without an exact source variant, one with no matched institution codes, two with mixed-exam/Direct Entry text, one compound-title identity, and 10 whose exact source cell is not yet executable. These review flags can overlap. Split text into exam layers only when the original table clearly separates those columns. Preserve combined or inherited wording as review evidence until its source identity is proven.

**Close when:** the corrected source ledger retains the original source cell and locator, the exact course identity and institution set are verified, conflicting variants remain visible, and regeneration leaves no unsupported national promotion.

### Batch 5 â€” University-specific alternatives and substitutions

Review local waivers for alternatives and `in lieu of` wording. Confirm whether the institution substitutes one subject, adds a condition, or publishes a complete combination. Keep the university rule tied to that university's actual offering.

**Current evidence inventory (2026-12-12):** the latest scoped audit reports 97 parsed local-waiver rows across 22 programme/exam identities; one row has an exact requirement-text/institution-scope source link, two rows have exact PDF text/page evidence, 22 are course-cell-only and unverified, and 74 have no exact source link. One exact layered waiver candidate was identified, with zero exam-layer mismatches. These evidence flags can overlap and require row-by-row source review; parsing alone does not close this batch.

**Close when:** the rule identifies the exam layer, baseline and substitution/alternative precisely; the parser composes it only with the correct programme baseline; and tests prove the allowed substitute passes while the omitted baseline subject without an allowed substitute fails.

### Batch 6 â€” Programme, university, and combined-path verification

For each matchable rule, verify both national and university-specific paths. Run representative positive and negative selections through the matcher for the exact programme and selected university. Include a national-only offering, an institution with a stricter pool, a university waiver, O'Level-only, UTME-only, and combined O'Level/UTME cases.

**Close when:** the correct JAMB programme ID and school ID are returned; an institution-specific full rule is enforced for that selected university; O'Level and UTME choices cannot satisfy each other's pools; source evidence is returned with the rule; and no adjacent programme or university receives the rule.

### Batch 7 â€” Final JAMB-to-CCMAS, curriculum/domain, and cross-domain mapping audit

This batch starts only after the JAMB-side work is complete: brochure extraction and identity review, open-ended phrase dispositions, institution-specific exceptions, and matcher-path checks. Complete the steps in order:

1. Reconcile all 420 canonical JAMB identities with their university offerings and the correct CCMAS programme identity where an anchor exists. Correct wrong or partial crosswalks with source evidence; record the 11 known anchor-absent identities explicitly and do not infer that they are unavailable.
2. For every linked CCMAS package, follow the complete existing chain: JAMB identity â†’ canonical CCMAS programme/component scope â†’ source-backed curriculum and taught-course evidence, together with the relevant CCMAS course learning outcomes â†’ existing domain names and IDs. The first-layer mapping is supported by what the programme teaches and the course outcomes; it is not an outcomes-only mapping. Re-run its audit after any JAMB-to-CCMAS or curriculum/outcome correction, and remap only where the combined evidence changes the supported domain relationship. Keep the current direct, functional, and adjacent classifications as the first mapping layer.
3. Check readiness of each target domain before approving a cross-domain association: verify its canonical ID and identity, source-backed definition/foundation, and the relevant downstream domain data (such as subgroups, roles, and learner-facing guidance). Enrich gaps that would leave a linked domain empty or uninterpretable. Candidate associations may be recorded while this work is underway, but remain `review_only` until the target domain is ready. This readiness gate applies to the target domains used by the new layer; it does not require unrelated domain content to be rebuilt first.
4. Search the repository for the existing design document for the separate cross-domain layer, review its proposal against the current domain and programme-mapping contracts, and record the strengths, gaps, and recommended design before implementing. Check that it distinguishes the existing CCMAS curriculum/course-learning-outcome chain from the projected cross-programme layer based on task outcomes. If no document is found, record the search and prepare a design from the evidence and contracts in this plan.
5. Implement the projected cross-programme layer as separately stored and separately audited cross-domain associations for evidence-backed ties such as an Arts programme connecting to Science or Engineering domains. Use task-outcome evidence for this projection as specified by its design; do not silently substitute CCMAS curriculum or student learning outcomes for work/task outcomes, or use work/task outcomes to replace the existing CCMAS mapping. If an additional outcomes-based signal is useful, add it as a separately named and traceable evidence layer after review. Do not encode projected associations as direct, functional, or adjacent; do not let them overwrite or weaken first-layer mappings. Each association must name the programme and target domain ID, cite its task-outcome source and locator, carry its own relationship definition and review status, and remain out of student-facing guidance until it passes its own evidence and approval gate. A degree title or general claim of interdisciplinarity is not sufficient evidence.

The latest local course/JAMB audit reports 420 JAMB identities, 237 CCMAS packages, 1,343 active programme-domain links, 64 active links failing the numeric gate, and one active link needing semantic review. These are open findings for this final audit, not passing results. Resolve each affected mapping with source evidence; keep unsupported cases review-only and excluded from student guidance. The second-layer cross-domain work must have its own inventory and audit counts, separate from the direct/functional/adjacent totals.

**Close when:** all JAMB identities have a verified offering and CCMAS-anchor disposition; every available anchor is correct and the combined curriculum/taught-course plus CCMAS course-learning-outcome evidence has a source trace to the existing domain IDs; the existing mapping has zero active numeric-gate failures and no unresolved semantic-review findings; required remaps preserve correct domain names and IDs; each target domain passes the readiness gate; the existing cross-domain design document has been reviewed (or its absence and the replacement design are recorded); and the separate task-outcome projection layer has its own schema/data contract, reviewed evidence, positive/negative audit cases, and no effect on first-layer labels. Record the 11 no-anchor cases and any source-undefined or target-unready cross-domain proposals as explicit review-only outcomes.

### Batch 8 â€” Final reproducible refresh

Run the canonical source audit, source-rule builder, seed generator, subject parser, typed-rule generator, course/JAMB mapping audit, subject-option seed audit, exhaustive matcher audit, and the focused parser/matcher tests.

**Close when:** all required commands finish successfully; the exhaustive audit reports zero oracle mismatches; all 67 base inventory rows and all 69 scoped-source audit inputs have a final row-level disposition; all 102 non-empty parser-review identities and both national-text-empty identities are either resolved or linked to a row-level source-review disposition; every generated option is traceable to an exact national or university source; and Batch 7's crosswalk, curriculum/domain, and separate cross-domain mapping gates pass.

## Shared completion rules

1. **Evidence first:** use official JAMB/IBASS or the offering institution's current admissions source. Record URL, access date, programme row, exam column, and institution code.
2. **Do not infer a pool from a degree title, faculty label, neighboring row, legacy course combination, or generic study convention.**
3. **Keep national and university-specific rules separate.** A local exception must not widen another institution's rule or overwrite the national source.
4. **Represent counts exactly.** UTME English is preselected by IBASS; optional counts apply to electives. For O'Level, credit minimum, required subjects, alternatives, pass-only requirements, and sitting conditions must not be conflated.
5. **Do not duplicate O'Level subjects.** Check the existing selectable-subject set and matcher/rule inventory before adding a subject. Reuse its canonical entry when present in either; add only when absent from both, then record whether source evidence supports O'Level alone or both O'Level and UTME.
6. **Do not call a row resolved because it parses.** It must also have source identity, valid subject codes, correct programme/university linkage, and a passing negative-case test.
7. **When evidence runs out, close with a review disposition, not an invented accepted list.** Include the source searches and the exact unresolved ambiguity so the next review can resume without repeating work.

## Row-level audit files

- [Open-ended wording inventory](../../data/career-mapping/_audit/jamb_unresolved_subject_pools_2026_10_08.json)
- [Fix-not-found and manual JAMB brochure dispositions](../../data/career-mapping/_audit/jamb_subject_pool_manual_dispositions_2026_12_13.json)
- [Institution-scoped source resolution audit](../../data/career-mapping/_audit/jamb_subject_scoped_resolution_2026_10_08.json)
- [Official brochure source-rule ledger](../../data/career-mapping/_audit/jamb_brochure_source_rules_2026-08-19.json)
- [Current scoped rules](../../data/career-mapping/jamb/brochure_subject_overrides.json)

