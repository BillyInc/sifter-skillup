# Sociology click-by-click end-to-end test packages

**Purpose:** Run each package independently from its named test account, through the saved route, and into report printing or download. One package equals one student account; never carry selections from another package forward. Each package names the exact programme, institution, subject combination, method/design, area, task focus, role, items and tools to select. The generated route inventory states what should appear immediately after each selection.

**Last regenerated:** 2026-12-01 from graph `2026-12-01.d078-method-area-role-route-graph.v15` (SHA-256 `232cc32f93fd9736d2e1766d357bcfe3e9d5f95d136efd942e2eb2126074f134`) using `data/career-mapping/_audit/build_sociology_e2e_route_inventory_2026_11_07.py`. All 39 pack menus were regenerated from that graph; the matrix contract suite passed 14 tests. The builder was verified idempotent across consecutive runs. This is local artifact validation, not a rendered-browser or live-Supabase pass.

## Click-by-click checks required in every package

Follow these steps in order. Each package below gives that student's exact subjects, institution, method/design, area, item, tool and role choices.

1. **Match the programme.** Select the package's student stage and enter every subject written in that package by its full displayed name. Do not substitute a generic “other subject” or carry a subject over from another package. SS1/SS2 use the stated school stream and O-level subject choices only; do not enter UTME. SS3 uses the exact O-level and UTME subjects listed in that package. Confirm the exact programme title **Sociology**—not Sociology and Social Anthropology or another programme. A selected subject is not proof of a grade; use the grade written in that package where the matcher asks for results.
2. **Complete the subject match before choosing a university.** For SS1, SS2, SS3 and UTME packages, first select the named subjects and submit them. The result list must show the exact **Sociology** programme before any university is named or selected. Open/select **Sociology**; only then choose the institution named in that package from the programme's university choices and inspect that institution's own requirement panel. Do not transfer another university's exception. The institution written in each package is the expected later choice, not a prefilled subject-matcher context. Undergraduate packages are the exception: choose university context in undergraduate setup and do not use the O-level/UTME matcher.
3. **Programme page.** The checkmark is on the same row as “Sociology”, at the far right. Tap it once: it becomes selected and the pinned tray immediately gains the programme and that package's institution context. Confirm the programme page shows themes with their own outcomes and attached resources; do not expect a duplicate outcome list or a placeholder resource button. Its Sociology-to-domain explanation distinguishes course learning from additional D078 learning and does not claim the degree teaches every domain item.
4. **Domain overview and pre-method foundations.** Open **Social Sciences & Behavioural Research**. Verify the overview and all three automatically selected compulsory foundations. Before touching a method, make a separate choice about **Society and the social world: relationships, cultures, communities and institutions**: each package must explicitly say whether to select it or leave it unselected. If selected, verify its tray row appears immediately; if skipped, verify it remains absent. It is useful, skippable field orientation—not a fourth compulsory foundation. The remaining method-dependent Layer 2 and Layer 3 choices must wait until a method/design is selected. The methods grid follows the foundations and orientation; there is no Continue button or acknowledgement gate.
5. **Select method(s) and combination design.** Only after completing the pre-method foundation choice, select the package's method or methods. After selecting one method, use **Add another method** only when the package asks for a combined route; compatible choices appear then, not before. For ordinary combinations, select the exact named design after selecting all its component methods. For participatory inquiry, select **Participatory and action research**, add the package's evidence method, then select the exact named design **Choose evidence methods with participants**. That design replaces the separate method cards and shows evidence-method choices inside it; any additional evidence method is selected there. The named design's selected component methods—not an automatic union of their separate routes—determine downstream choices. A participatory frame by itself is not a completed route.
6. **Method-owned domain learning before area learning.** After choosing the method or named combination, show its Layer 2/Layer 3 choices and the other items, alternatives, and tools owned by that method/design before the area stage. Each package names (a) exact route-linked domain choices to select, (b) a visible choice to skip, and (c) any exact alternative pair to compare. If a named item is absent from that route's menu, stop and record a mismatch; do not substitute an item from another route. Expand the named cards, review their route explanations, and verify each tap updates the tray immediately. This is an ordered display/review stage, not a demand to select every optional item or a blocker: perform the package's select/skip/compare actions, then continue to an area. The area must not appear before the method-owned learning stage, but skipping its optional choices must still allow the supported area route.
7. **Area foundation, task-family focus, then area-owned learning before roles.** In the selected area, show its optional foundation (when the graph has one), task-family or baseline choice, family-specific preparation (when present), then the area-owned items, alternatives, and tools linked to that context. Each pack says which choices to select, skip, or compare. Selecting no task family preserves the supported baseline route; selecting one or more focuses reveals only their reviewed additions. These choices are not universal blockers: after checking the displayed sequence and completing the pack's select/skip/compare actions, continue to a supported role even when optional area choices were skipped. Do not promote task-family membership into a prerequisite or treat tools as qualifications. The role stage must not be shown ahead of the area learning stage; a skipped optional area item must not suppress the supported role route.
8. **Check explanations and tools at each stage.** For domain, area, and role items, expand each named card with **See more**. Verify the explanation, why it matters in this context, how it relates to the chosen route, any output/limits, relationship details, and learning-link rationale are separated and understandable. Add only the named item; verify its tray row appears immediately. Select the named tool, inspect its purpose and route context, and inspect the named alternative without adding it. If replacing one tool with another, verify the old choice is removed. Tools are optional choices, not blockers or qualifications.
9. **Area-to-role transition and role items/tools.** In **Roles in this area for your selected methods**, verify the named role appears and open it from this area. The role page must retain the programme, institution, foundations, method/design, area, and earlier item/tool selections. Expand **From your route** and confirm it distinguishes selected domain learning from selected area learning before role-owned additions. Confirm role-owned learning items and **Tools by purpose** are separately selectable from area-owned items/tools. Add the exact role item and role tool named in this package. If a tool name also appeared in the area, verify its distinct role-specific explanation. Do not call a general role task “method-specific” unless the graph explicitly does so.
10. **Tray and saved route.** Verify the fixed tray updates at each selection without waiting for save and remains available while navigating the logged-in account until closed. A selected Society/social-world foundation or area foundation must appear in the tray; a skipped one must not. Confirm the window-style controls cycle collapsed → mid → large → mid, and minimize returns to collapsed. Delete a selected item only after the in-tray confirmation; cancel once to verify it remains, then confirm a deletion and verify it disappears. Save, open **My World**, and verify the saved route has this student's programme, institution context, Social Sciences, methods/design, selected areas, selected roles and only selected items/tools. Return to the route and verify unselected alternatives, methods, areas, roles, foundations and items are absent.
11. **Print/download.** Open this student's saved route and use **Print / download**. Confirm the output identifies the student's name and username, the attached university, the exact Sociology programme, Social Sciences, the selected method(s) and named design, selected area(s), task focus(es), role(s), and only the items/tools selected in this package. Use that package's **Tray / My World** line as the exact content checklist. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of a university affiliation; if the export reports a missing institution, stop and record the attachment issue instead of substituting another university.

**Exact programme:** Sociology (not Sociology and Social Anthropology). The downstream field is Social Sciences, D078. Test identities below are synthetic; create separate local test accounts as needed.

**Matcher evidence:** The current checked-in Sociology offering record lists **94 exact institutions**. Its national O-level rule is five credits including English Language and Government or History, plus three other subjects; Mathematics is a separate pass-only condition in that national rule. Its national UTME rule is three Arts or Social Science subjects (in addition to the fixed Use of English paper). Every package below names its actual subjects; a subject is never supplied by a vague “other subject” placeholder. Institution-specific requirements must be read from the selected Sociology institution’s own panel. Do not borrow a requirement from another university or another programme. These local seed/source records establish expected local data only; they do not prove that the same seed is live in Supabase.

## Coverage and expected common results

The 39 manual packages cover all 23 graph method nodes, all nine named combined designs, all seven canonical areas, and all 19 student-visible roles, including one multi-area package. They include selected/skipped optional foundations, method-item, area-item and role-item choices; tool choices; graph-recorded alternatives; deselection/restoration; and report checks. The graph's declared route plans are checked by local route-completeness tests; this document is the rendered click-through set, not a claim that a person must manually replay every mathematically possible optional-checkbox subset.

For every package:

1. The exact **Sociology** programme result is available for the stated subject set and stage. SS1/SS2 use O-level subjects only; SS3 uses O-level plus UTME. The result is guidance, not an admission decision.
2. For admission-subject packages, do not enter, display, or select the package's institution before the subject results and exact Sociology programme have appeared. Select Sociology first, then select the package's named institution from the offering list. It must be one of the 94 exact Sociology offerings in the checked-in record. The university's own requirement is reviewed after that selection; it is not a filter or label shown ahead of the subject results. Undergraduate packages carry their university context in the undergraduate setup without running the O-level/UTME matcher. Never substitute one institution’s rules for another.
3. The Sociology programme page shows the programme themes, each theme’s own outcomes and its attached resources where seeded. It then explains the reviewed Sociology-to-Social-Sciences connection; it must not claim the degree taught every D078 item.
4. Selecting **Social Sciences (D078)** shows its overview and compulsory foundations. Before a method is selected, method-dependent items/areas/roles are not presented as if chosen. After a method/design is selected, only graph-supported routes and choices are shown.
5. The tray starts with the programme and selected institution context, then adds D078, method/design, selected area, role, and only the individual items/tools selected. Each tap updates selection immediately; deselection removes that choice. Save and reopen through **My World**.
6. My World shows this student’s saved choices only, in programme → institution context → field → method/design → area → role → selected items/tools order. It does not add unselected alternatives.

## Route, requirement and skip rules for every pack

- The sequence is **programme and university context → domain overview → three compulsory foundations plus the explicit select/skip choice for the optional Society/social-world foundation → method or methods → exact named combination (when applicable) → method/design-linked domain items and tools → area overview and its own optional foundation (when one exists) → task-family choice(s) → linked area items/tools → role choice within that area → role-task-linked items/tools**. A package that omits a selection/skip action at one of these stages, or sends the student downstream before checking the prior stage, is incomplete and must not be used for acceptance testing.
- The graph does **not** create a different method/area/role route for every optional-item checkbox combination. The selected method (or exact named design) determines its domain-item choices and recommended areas; the chosen area then determines area items/tools and area-owned roles. Within those stages, selected items are a separate set of choices; adding or skipping a useful item must not change which graph-supported areas or roles are available unless an explicit dependency says so.
- The three domain foundations are the compulsory starting spine and remain carried into the selected area/role route. The society and social-world section follows them; the methods grid is already visible below it. There is no Continue button, review acknowledgement, or mastery gate before methods. Other useful, optional, or conditional items never block progression just because they were skipped.
- A route item marked **Needed** is scoped to the selected method/task. A **Conditional** item applies only when its stated condition applies. **Useful/Optional** items are skippable. The graph's current policy is non-blocking for these items unless a specific approved dependency explicitly says otherwise. Do not make every item a prerequisite or require every option in the tray.
- Test skipping: at the **domain-item stage**, select the package's named core/relevant item, explicitly leave its named useful/optional item unselected, and only then continue to the same graph-supported area and role. Repeat this at the area-item stage where the package names a skippable item. Test conditional items by recording the stated condition; do not add them when it does not apply. If a task makes a condition applicable, confirm the item is identified as needed for that task, but do not claim a completion blocker exists unless the UI actually implements a reviewed prerequisite and completion state.
- Test alternatives: compare the exact alternative pair named by that pack. Comparison alone must not change the tray. If the UI offers **Use this instead**, confirm the replacement and verify the prior choice is removed and the replacement is present. If the UI instead permits both to remain, record that as a selection-contract defect; do not describe the two as mutually exclusive unless the graph defines them as a choose-one group.
- After each tap, verify the immediate state: selected card/checkmark, tray row added or removed, route unchanged for an item-only change, and no unrelated items auto-added. In a multi-method pack, selecting methods alone is not enough: choose the exact named design before judging its areas, roles, items or tools.

## Exact subject-entry instructions

Enter the full names written in each package in the subject picker, not codes. The following are reference lists only; each SS3 package repeats its own complete choices and grades so it can be tested independently.

- **O-level fixture, Government route:** English Language (credit); Government (credit); Mathematics (pass); Economics (credit); Christian Religious Studies (credit); Biology (credit). The five credits are English Language, Government and the three named additional subjects; Mathematics is a separate pass in the national rule.
- **O-level fixture, History route:** English Language (credit); History (credit); Mathematics (pass); Geography (credit); Literature in English (credit); Commerce (credit). The five credits are English Language, History and the three named additional subjects; Mathematics is a separate pass in the national rule.
- **SS1 Art subjects:** English Language; Mathematics; Government; Christian Religious Studies; Literature in English; Economics. These are the exact choices for Package 01; Biology is not part of this student's Art-stream choices.
- **SS2 Commercial subjects:** English Language; Mathematics; Government; Economics; Commerce; Geography. These are the exact choices for Package 02; History and Literature in English are not part of this student's Commercial-stream choices.
- **UTME fixture, Government route:** Use of English (fixed); Government; Economics; History. The three selected UTME subjects are Government, Economics and History.
- **UTME fixture, Arts route:** Use of English (fixed); Literature in English; Geography; Christian Religious Studies. The three selected UTME subjects are Literature in English, Geography and Christian Religious Studies.

For SS1/SS2, each pack lists the exact stream-specific subjects; do not add UTME or infer grades. These are matcher-preview journeys, not claims that the student already holds O-level results. For SS3, enter the exact O-level and UTME subjects repeated in that pack, with its stated grades. The two UTME fixtures each contain three named Arts/Social Science subjects plus the fixed Use of English paper.

## Package 01 — SS1, O-level only, quantitative route

- **Student / account:** Amina Okafor — `d078-ss1-quant-01`.
- **Start:** Subject matcher → SS1 → Art stream. Do not show or choose a university yet.
- **Select in this order:** English Language; Mathematics; Government; Christian Religious Studies; Literature in English; Economics. Submit the subjects and confirm **Sociology** appears in the results. Open/select that Sociology result. On its programme page, choose **University of Ilorin** from the available institutions and inspect its requirement panel. This is an SS1 preview, not a grade claim; when the university requirement panel states a credit requirement, show that required grade separately rather than treating the selected subject as a credit.
- **D078 click path:** Use only **Pack 1** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 02 — SS2, O-level only, interviews route

- **Student / account:** Tobi Adeyemi — `d078-ss2-interviews-02`.
- **Start:** Subject matcher → SS2 → Commercial stream. Do not show or choose a university yet.
- **Select in this order:** English Language; Mathematics; Government; Economics; Commerce; Geography. Submit the subjects and confirm exact **Sociology** appears in the results. Open/select Sociology. On its programme page, choose **Lagos State University** from the available institutions and inspect its requirement panel. This is an SS2 preview, not a grade claim; show any institution-specific grade requirement separately.
- **D078 click path:** Use only **Pack 2** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 03 — SS3, O-level + UTME, survey route

- **Student / account:** Ife Nwosu — `d078-ss3-survey-03`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); Government (C6); Mathematics (P8); Economics (C6); Christian Religious Studies (C6); Biology (C6). UTME: Use of English (fixed); Government; Economics; History. Submit both subject groups and confirm exact **Sociology** appears in the results. Open/select Sociology; on its programme page choose **Landmark University** and inspect its own Sociology requirement panel. The selected subjects match the national Sociology rule; check the institution-specific result before proceeding.
- **D078 click path:** Use only **Pack 3** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 04 — SS3, O-level + UTME, qualitative route

- **Student / account:** Musa Bello — `d078-ss3-qual-04`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); History (C6); Mathematics (P8); Geography (C6); Literature in English (C6); Commerce (C6). UTME: Use of English (fixed); Literature in English; Geography; Christian Religious Studies. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **University of Abuja** on the programme page and read its Sociology requirement panel; do not infer a university exception from another institution.
- **D078 click path:** Use only **Pack 4** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 05 — SS3, two methods, explanatory sequential design

- **Student / account:** Zainab Yusuf — `d078-ss3-explanatory-05`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); Government (C6); Mathematics (P8); Economics (C6); Christian Religious Studies (C6); Biology (C6). UTME: Use of English (fixed); Government; Economics; History. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **Covenant University** on the programme page. Read its Sociology requirement panel and confirm that the three selected UTME subjects satisfy the displayed Government/History-plus-two rule if that institution-specific rule is shown.
- **D078 click path:** Use only **Pack 5** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 06 — SS3, two methods, convergent design

- **Student / account:** Daniel Eze — `d078-ss3-convergent-06`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); History (C6); Mathematics (P8); Geography (C6); Literature in English (C6); Commerce (C6). UTME: Use of English (fixed); Literature in English; Geography; Christian Religious Studies. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **Evangel University** on the programme page. Read its own Sociology requirement panel and compare it only with this university's displayed rule.
- **D078 click path:** Use only **Pack 6** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 07 — SS3, interviews + observation combination

- **Student / account:** Kemi Afolayan — `d078-ss3-interview-observation-07`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); Government (C6); Mathematics (P8); Economics (C6); Christian Religious Studies (C6); Biology (C6). UTME: Use of English (fixed); Government; Economics; History. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **Ahmadu Bello University** on the programme page. Inspect its own Sociology rule; do not apply the separate Direct Entry waiver as an O-level/UTME rule.
- **D078 click path:** Use only **Pack 7** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 08 — SS3, participatory inquiry with a selected method

- **Student / account:** Chidi Okeke — `d078-ss3-participatory-08`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); History (C6); Mathematics (P8); Geography (C6); Literature in English (C6); Commerce (C6). UTME: Use of English (fixed); Literature in English; Geography; Christian Religious Studies. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **Ambrose Alli University** on the programme page. Inspect its own Sociology rule; do not treat an A-level waiver as an O-level/UTME exception.
- **D078 click path:** Use only **Pack 8** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 09 — Undergraduate Sociology, University of Lagos

- **Student / account:** Ayo Balogun — `d078-ug-unilag-09`.
- **Start:** Undergraduate journey. Select **University of Lagos** and the exact undergraduate programme **Sociology**. Do not go through SS1/SS2/SS3 subject matching and do not require a university-selection step after the programme; the student has already supplied university context.
- **D078 click path:** Use only **Pack 9** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 10 — Undergraduate Sociology, University of Ibadan

- **Student / account:** Efe Nwankwo — `d078-ug-ibadan-10`.
- **Start:** Undergraduate journey. Select **University of Ibadan** and exact programme **Sociology**. This route does not use O-level/UTME matching.
- **D078 click path:** Use only **Pack 10** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 11 — SS3, supported spatial route and area transition

- **Student / account:** Sade Bello — `d078-ss3-spatial-11`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); Government (C6); Mathematics (P8); Economics (C6); Christian Religious Studies (C6); Biology (C6). UTME: Use of English (fixed); Government; Economics; History. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **Bayero University Kano** on the programme page. Inspect its own Sociology rule before accepting the match.
- **D078 click path:** Use only **Pack 11** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Package 12 — SS3, causal inference through Social Research and Evaluation

- **Student / account:** Nneka James — `d078-ss3-causal-12`.
- **Start:** Subject matcher → SS3. Do not show or choose a university yet.
- **Select:** O-level: English Language (C6); History (C6); Mathematics (P8); Geography (C6); Literature in English (C6); Commerce (C6). UTME: Use of English (fixed); Literature in English; Geography; Christian Religious Studies. Submit both subject groups and confirm exact **Sociology** appears. Open/select Sociology, then choose **University of Calabar** on the programme page. Inspect its own Sociology rule and confirm the displayed result uses it or the national rule as appropriate.
- **D078 click path:** Use only **Pack 12** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

## Additional single-method packages — one independent student account each

Each package below is a separate SS3 account. Use the exact subjects and university written on that package's own account line; do not inherit University of Calabar or another package's subject choices. Select the exact Sociology result, inspect the Sociology themes/outcomes/resources and D078 transition, then follow only that package's method/design. Do not reuse a prior package's account or saved route.

### Package 13 — Focus groups and workshops

- **Student/account:** Lara Ibrahim — `d078-ss3-focus-13`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Delta State University.

- **D078 click path:** Use only **Pack 13** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 14 — Observation and ethnographic approaches

- **Student/account:** Nura Abdullahi — `d078-ss3-observation-14`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Ekiti State University.

- **D078 click path:** Use only **Pack 14** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 15 — Document and content analysis

- **Student/account:** Bisi Akin — `d078-ss3-documents-15`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Imo State University.

- **D078 click path:** Use only **Pack 15** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 16 — Discourse and conversation analysis

- **Student/account:** Femi Cole — `d078-ss3-discourse-16`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: University of Jos.

- **D078 click path:** Use only **Pack 16** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 17 — Case-study and comparative-case design

- **Student/account:** Adaeze Nnamdi — `d078-ss3-case-study-17`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Kaduna State University.

- **D078 click path:** Use only **Pack 17** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 18 — Archival and historical research

- **Student/account:** Ibrahim Danjuma — `d078-ss3-archival-18`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Kwara State University.

- **D078 click path:** Use only **Pack 18** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 19 — Agent-based modelling through an economic-adviser route

- **Student/account:** Maryam Sani — `d078-ss3-abm-economic-adviser-19`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Lagos State University.

- **D078 click path:** Use only **Pack 19** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 20 — Evidence synthesis

- **Student/account:** Peter Ojo — `d078-ss3-synthesis-20`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Nasarawa State University.

- **D078 click path:** Use only **Pack 20** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 21 — Programme evaluation and theory of change

- **Student/account:** Salma Yusuf — `d078-ss3-evaluation-21`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Olabisi Onabanjo University.

- **D078 click path:** Use only **Pack 21** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 22 — Psychometrics and scale construction

- **Student/account:** Chika Eze — `d078-ss3-psychometrics-22`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: University of Port Harcourt.

- **D078 click path:** Use only **Pack 22** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 23 — Longitudinal, panel and multilevel data

- **Student/account:** Samuel Obi — `d078-ss3-longitudinal-23`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Rivers State University.

- **D078 click path:** Use only **Pack 23** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 24 — Network analysis

- **Student/account:** Hauwa Bello — `d078-ss3-network-24`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Usmanu Danfodiyo University.

- **D078 click path:** Use only **Pack 24** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 25 — Computational and digital social-research methods

- **Student/account:** Emeka Nwosu — `d078-ss3-computational-25`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Nnamdi Azikiwe University.

- **D078 click path:** Use only **Pack 25** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 26 — Participatory and action research with one selected evidence method

- **Student/account:** Ruth Garba — `d078-ss3-participatory-single-26`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Yobe State University.

## Additional named-combination packages

Every package below uses its own SS3 test identity, repeats its full O-level and UTME choices, names its Sociology institution, and follows the complete programme-to-saved-route sequence. Each starts with a cleared route. Select the named design explicitly after selecting its component methods; never infer it from their presence.

- **D078 click path:** Use only **Pack 26** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 27 — Exploratory sequential

- **Student/account:** Gbenga Adebayo — `d078-ss3-exploratory-27`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Afe Babalola University.

- **D078 click path:** Use only **Pack 27** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 28 — Focus-group-to-survey instrument development

- **Student/account:** Esther Okafor — `d078-ss3-focus-survey-28`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Bingham University.

- **D078 click path:** Use only **Pack 28** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 29 — Survey followed by focus-group explanation

- **Student/account:** Josephine Lawal — `d078-ss3-survey-focus-29`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Bowen University.

- **D078 click path:** Use only **Pack 29** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 30 — Case study with multiple sources

- **Student/account:** Abdullahi Musa — `d078-ss3-case-multi-30`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Cross River University of Technology.

- **D078 click path:** Use only **Pack 30** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 31 — Document elicitation + interview

- **Student/account:** Blessing Chukwu — `d078-ss3-document-interview-31`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Federal University Dutsin-Ma.

- **D078 click path:** Use only **Pack 31** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 32 — Participatory inquiry with focus groups

- **Student/account:** Boma Ekanem — `d078-ss3-participatory-focus-32`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Federal University Gashua.

- **D078 click path:** Use only **Pack 32** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 33 — Participatory inquiry with surveys

- **Student/account:** Toyin Bakare — `d078-ss3-participatory-survey-33`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Federal University Gusau.

- **D078 click path:** Use only **Pack 33** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 34 — Participatory inquiry with observation

- **Student/account:** Ogechi Nwankwo — `d078-ss3-participatory-observation-34`. **Matcher selections:** SS3; O-level: English Language, Government, Mathematics, Economics, Christian Religious Studies, Biology; UTME: Use of English, Government, Economics, History; programme result: Sociology; after opening it, select university: Federal University Lokoja.

- **D078 click path:** Use only **Pack 34** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 35 — Scenario analysis to political-science work

- **Student/account:** Ifeoma Eze — `d078-ss3-scenario-analysis-35`. **Matcher selections:** Senior Secondary Three; O-level: English Language (credit), Government (credit), Mathematics (pass), Economics (credit), Christian Religious Studies (credit), Biology (credit); Unified Tertiary Matriculation Examination: Use of English, Government, Economics, History; programme result: Sociology; after opening Sociology, select University of Ibadan.

- **D078 click path:** Use only **Pack 35** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 36 — Case-study route to criminology

- **Student/account:** Sani Bello — `d078-ss3-case-study-criminology-36`. **Matcher selections:** Senior Secondary Three; O-level: English Language (credit), History (credit), Mathematics (pass), Geography (credit), Literature in English (credit), Commerce (credit); Unified Tertiary Matriculation Examination: Use of English, Literature in English, Geography, Christian Religious Studies; programme result: Sociology; after opening Sociology, select Federal University Oye-Ekiti.

- **D078 click path:** Use only **Pack 36** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 37 — Qualitative inquiry to thanatology research

- **Student/account:** Maryam Yusuf — `d078-ss3-qualitative-thanatology-37`. **Matcher selections:** Senior Secondary Three; O-level: English Language (credit), Government (credit), Mathematics (pass), Economics (credit), Christian Religious Studies (credit), Biology (credit); Unified Tertiary Matriculation Examination: Use of English, Government, Economics, History; programme result: Sociology; after opening Sociology, select University of Ilesa.

- **D078 click path:** Use only **Pack 37** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.
### Package 38 — One combined design, two areas and two roles

- **Student/account:** Chidinma Okafor — `d078-undergraduate-case-study-two-areas-38`. **Undergraduate setup:** Select Federal University Birnin Kebbi as the university context and **Sociology** as the programme. Do not use the O-level or Unified Tertiary Matriculation Examination matcher. The route opens directly to the undergraduate Sociology programme with its university context.
- **D078 click path:** Use only **Pack 38** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

### Package 39 — Mixed methods through social research and evaluation

- **Student/account:** Madu Eze — `d078-ss3-mixed-social-research-39`. **Matcher selections:** SS3; O-level: English Language (C6); Government (C6); Mathematics (P8); Economics (C6); Christian Religious Studies (C6); Biology (C6). UTME: Use of English (fixed); Government; Economics; History. Submit both subject groups and confirm the exact **Sociology** result. Open Sociology, then select **University of Calabar** from its Sociology offerings.
- **D078 click path:** Use only **Pack 39** in the graph-exact inventory below for every D078 action. Follow the listed order: three already-selected compulsory foundations → select or skip the optional Society choice → method/design → its linked domain items and tools → area foundation → task-family choice → linked area items and tools → role in that area → role-task-linked items and tools → tray, save, My World, and print.

<!-- GENERATED GRAPH-EXACT ROUTE INVENTORY START -->
## Graph-exact expected menus for every student pack

The package sections above identify the student and give the exact matcher/account setup. This generated section is the sole authority for D078 click actions; it replaces older D078 prose so no pack can send the student downstream early. The graph contract is validated for every route before this document is written. Required screen order: three already-selected compulsory domain foundations → the optional Society and the social world choice (select or skip) → method or methods → the exact named design when supported → that route's domain learning and tools → selected area and its optional foundation → task-family choice(s) → only the selected focus's area learning and attached tools → role within that area → only reviewed role-task-linked learning/tools → tray, save, My World and print. Optional choices stay optional. Within a stage, follow reviewed sequence edges and requirement lanes. Where no pairwise order is recorded, keep choices in their graph-defined stage and group; do not infer a prerequisite, sequence, or parallel relationship.

### Pack 1: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-quantitative-approach:economics-applied-analysis`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 1 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Quantitative methods (working with numbers)
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Quantitative methods (working with numbers).
- **Route context:** Turning ideas into observable measures is linked to Quantitative methods (working with numbers).
- **Route context:** Finding and organising research sources is linked to Quantitative methods (working with numbers).
- **Route context:** Checking reliability, validity and uncertainty is linked to Quantitative methods (working with numbers).
- **Route context:** Sampling and knowing what evidence represents is linked to Quantitative methods (working with numbers).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Quantitative methods (working with numbers).
- **Route context:** Organise and protect research information when a project uses data is linked to Quantitative methods (working with numbers).
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Quantitative methods (working with numbers).
- **Route context:** Keeping a clear, repeatable research record is linked to Quantitative methods (working with numbers).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Quantitative methods (working with numbers):**
_Useful and optional:_
- Sensitivity and robustness analysis for quantitative findings — useful edge; condition: Use sensitivity or robustness checks when a quantitative result depends on uncertain inputs, modelling choices or assumptions that could materially change the conclusion.
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Longitudinal, panel and multilevel data — useful and optional
- ANOVA: group, factorial and repeated-measures comparisons — useful and optional
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Exponential-family random graph models (ERGMs) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Friedman rank test for matched or blocked groups — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Logistic regression for binary outcomes — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Regularized linear regression: ridge, LASSO and elastic net — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Spatial autocorrelation: Moran's I and local indicators (LISA) — useful and optional
- Spatial regression: spatial lag and spatial error models — useful and optional
- Spearman rank correlation — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
- Quantitative methods (working with numbers) — use only when its stated condition applies; condition: Choose this approach when a question needs numerical measurement, counting, comparison or a statistical summary; it is an option, not a requirement for every route.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Excel for organizing and summarising structured data
- EViews for econometric time-series analysis
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- Pandas for cleaning and combining tabular research data
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statnet ergm for social network models
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 1 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 1 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 1 action — method_contribution:domain-item:d078-quantitative-approach:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Sensitivity and robustness analysis for quantitative findings**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Economics and Applied Economic Analysis**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand economic choices, institutions and outcomes
**Pack 1 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Build and analyze economic evidence
- Build a forecast or nowcast with uncertainty
- Use AI/ML to construct or enrich an economic measure, then validate inference
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Build and analyze economic evidence**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Longitudinal, panel and multilevel data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Python
- Statsmodels
- Jupyter
- Checking reliability, validity and uncertainty
- Keeping a clear, repeatable research record
- SPSS for statistical analysis when the project calls for it
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Applied econometric analysis with assumptions and diagnostics
- Reproducible economic data analysis (R or Python; select a workflow)
- Reproducible research workflow and data documentation
- Economic inference and policy-claim discipline
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Business economics researcher** — Research economic conditions, organisations, markets or strategy; analyse relevant evidence to explain a business/economic position and communicate implications.
- **Economic adviser** — Interpret economic conditions and evidence for an organisation or decision-maker and explain possible implications, scenarios or options.
- **Economist** — Research economic issues, analyse economic/statistical data or models and explain economic patterns, forecasts or policy implications.
**Exact area-stage menu for selected focus: Build and analyze economic evidence**
Requirement lane `useful_optional` — these are the area items for this focus:
- Applied econometric analysis with assumptions and diagnostics — use only when its stated condition applies; condition: Optional applied-economics method for estimating and checking economic relationships with observed data. Introduce only for a relevant economic question; regression alone does not establish causality. The linked CORE Econ material is a worked-data learning route, not a complete econometrics qualification.
- Reproducible research workflow and data documentation — useful and optional
- Economic inference and policy-claim discipline — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- Reproducible economic data analysis (R or Python; select a workflow)
**Pack 1 action — Build and analyze economic evidence:**
Select this pack's exact choice(s): **Applied econometric analysis with assumptions and diagnostics**, **Reproducible economic data analysis (R or Python; select a workflow)**.
Leave this exact visible choice unchecked for the skip test: **Reproducible research workflow and data documentation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Economic adviser
- Economist
- Economic development coordinator
- Tax policy analyst
- Business economics researcher
- Economic policy officer
After the area-learning check, open **Economist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Economist: Research economic issues, analyse economic/statistical data or models and explain economic patterns, forecasts or policy implications.**
**Role learning group 1: role_task:role-task:d078:economist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Project management
- Mathematical modelling
- Business management principles
- Environmental economics
- Financial forecasting
- Mathematical economics
- Tax legislation
- Spatial planning
- Commercial law
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- Pandas for cleaning and combining tabular research data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Microsoft Power BI
**Pack 1 role action — role_task:role-task:d078:economist:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Project management**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Mathematical modelling**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Kruskal–Wallis rank test for independent groups** with **ANOVA: group, factorial and repeated-measures comparisons**: For independent groups, a rank-based overall alternative may fit when the inferential target is a distribution/location contrast rather than group means. Use a design-matched model when covariates or complex structure matter.
- Compare **Friedman rank test for matched or blocked groups** with **ANOVA: group, factorial and repeated-measures comparisons**: For complete matched blocks with one observation per condition, a rank-based repeated comparison can be an alternative to an appropriate repeated-measures ANOVA. It does not handle every unbalanced or incomplete design.
- Compare **Probit regression for binary outcomes** with **Logistic regression for binary outcomes**: Probit and logit are alternative link functions for a binomial model of a binary outcome. Compare fit and predicted probabilities/marginal effects rather than raw coefficient scales.
- Compare **Tree-ensemble machine learning for prediction and classification** with **Logistic regression for binary outcomes**: For a prediction/classification goal, tree ensembles can compete with logistic regression as predictive models. Logistic regression remains a distinct inferential GLM and neither model establishes a causal effect.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Regularized linear regression: ridge, LASSO and elastic net** with **Simple and multiple linear regression (ordinary least squares)**: For high-dimensional or prediction-focused work with collinearity, penalized regression can stabilize or select coefficients relative to OLS. Shrinkage changes estimation and interpretation, so this is a conditional specialist extension rather than a default replacement.
- Compare **Tree-ensemble machine learning for prediction and classification** with **Simple and multiple linear regression (ordinary least squares)**: For continuous-outcome prediction, compare nonlinear tree ensembles with a linear baseline on kept-back test data data. The choice is goal- and validation-dependent and neither model is causal by itself.
- Compare **Count regression: Poisson and negative binomial models** with **Supervised machine learning for social-research prediction and classification**: Count regression provides an outcome-distribution-based inferential model; ML regressors may be compared for prediction but are not direct substitutes for its rate interpretation or inferential the result you set out to estimate.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Quantitative methods (working with numbers) → Applied econometric analysis with assumptions and diagnostics (conditional_prerequisite; Check existing knowledge; do not force repetition or require a particular software package.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Quantitative methods (working with numbers)
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- Economics and Applied Economic Analysis
- Understand economic choices, institutions and outcomes
- Build and analyze economic evidence
- Applied econometric analysis with assumptions and diagnostics
- Reproducible economic data analysis (R or Python; select a workflow)
- Stata for quantitative social-science workflows
- Project management
- Economist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 2: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-interviews:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 2 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Interviews
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Interviews.
- **Route context:** Turning ideas into observable measures is linked to Interviews.
- **Route context:** Finding and organising research sources is linked to Interviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Interviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Interviews.
- **Route context:** Organise and protect research information when a project uses data is linked to Interviews.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Interviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- Jamovi for introductory quantitative social-science analysis
- Jupyter
- MAXQDA for qualitative and mixed-methods analysis
- Python
- QualCoder for open-source qualitative analysis
- Scikit-learn
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 2 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 2 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 2 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Archival and historical research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Focus groups and workshops
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- NetworkX for analysing relationship data as a graph
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- Choose between surveys, interviews, focus groups and document methods
- Protect participants and handle research data responsibly
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Choose between surveys, interviews, focus groups and document methods — choose one alternative; condition: Choose among surveys, interviews, focus groups or documents according to the question; these are alternatives, not a cumulative checklist.
- Protect participants and handle research data responsibly — use only when its stated condition applies; condition: Apply safeguards when a project involves people or sensitive/identifiable data; follow Nigerian law and institutional review where applicable.
- Turn a social question into a feasible study design — useful and optional
- Sampling, measurement and representativeness — use only when its stated condition applies; condition: Use when selecting people/cases or measuring a concept; state who or what the evidence can represent.
Tools in this selected focus group, with their item relationship shown above:
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Pack 2 action — Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.:**
Select this pack's exact choice(s): **Turn a social question into a feasible study design**, **Sampling, measurement and representativeness**, **KoboToolbox for electronic form collection**.
Follow this exact graph-reviewed order: **Turn a social question into a feasible study design** → **Sampling, measurement and representativeness**.
Leave this exact visible choice unchecked for the skip test: **Choose between surveys, interviews, focus groups and document methods**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 2 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Interviews
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Social Research and Evaluation
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- KoboToolbox for electronic form collection
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 3: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-survey-method:human-geography-population`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 3 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Surveys and questionnaire design
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Surveys and questionnaire design.
- **Route context:** Turning ideas into observable measures is linked to Surveys and questionnaire design.
- **Route context:** Finding and organising research sources is linked to Surveys and questionnaire design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Surveys and questionnaire design.
- **Route context:** Sampling and knowing what evidence represents is linked to Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Surveys and questionnaire design.
- **Route context:** Organise and protect research information when a project uses data is linked to Surveys and questionnaire design.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Surveys and questionnaire design.
- **Route context:** Keeping a clear, repeatable research record is linked to Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 3 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 3 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 3 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Human Geography and Population Studies**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Spatial patterns, place and scale
**Pack 3 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Appraise census, survey and administrative population data
- Population measures and demographic change
- Interpret migration and urbanisation patterns
- Population estimation and projection with uncertainty
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Genealogist** — Trace family relationships and life events across records, evaluate conflicts in sources and present a documented lineage or narrative.
- **Demographer** — Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.
**Exact area-stage menu for selected focus: Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Appraise census, survey and administrative population data — useful and optional
- Population estimation and projection with uncertainty — useful and optional
- Population measures and demographic change — use only when its stated condition applies; condition: Use when the question needs population counts, rates or change measures; define denominator and reference period.
- Interpret migration and urbanisation patterns — use only when its stated condition applies; condition: Use when migration or settlement change is relevant; describe the population, period and source limits.
**Pack 3 action — Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.:**
Select this pack's exact choice(s): **Appraise census, survey and administrative population data**, **Population measures and demographic change**, **Interpret migration and urbanisation patterns**.
Follow this exact graph-reviewed order: **Appraise census, survey and administrative population data** → **Population measures and demographic change** → **Interpret migration and urbanisation patterns**.
Leave this exact visible choice unchecked for the skip test: **Population estimation and projection with uncertainty**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Geographer
- Demographer
After the area-learning check, open **Demographer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Demographer: Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.**
**Role learning group 1: role_task:role-task:d078:demographer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Quantitative analysis
- Urban planning
- Use data processing techniques
- Write research proposals
- Sociology
- Spatial planning
- Multidisciplinary research
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- QGIS
**Pack 3 role action — role_task:role-task:d078:demographer:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Quantitative analysis**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Urban planning**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- Follow these reviewed route order relationships:
- Population measures and demographic change → Interpret migration and urbanisation patterns (workflow; Use this order for demographic questions where measures are needed to interpret migration, urbanisation or population change; it is not required for every human-geography task.)
- Appraise census, survey and administrative population data → Population measures and demographic change (workflow; When deriving a population measure from a census, survey, or administrative source, first check how that source was collected, defined, and covered. This is a task workflow, not a requirement to take a separate course first.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Surveys and questionnaire design
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- Human Geography and Population Studies
- Spatial patterns, place and scale
- Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.
- Appraise census, survey and administrative population data
- Population measures and demographic change
- Interpret migration and urbanisation patterns
- Stata for quantitative social-science workflows
- Quantitative analysis
- Demographer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 4: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-qualitative-approach:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 4 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Qualitative methods (working with words, observations and meaning)
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Turning ideas into observable measures is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Finding and organising research sources is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Checking reliability, validity and uncertainty is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Sampling and knowing what evidence represents is linked to Qualitative methods (working with words, observations and meaning).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Organise and protect research information when a project uses data is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Keeping a clear, repeatable research record is linked to Qualitative methods (working with words, observations and meaning).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Qualitative methods (working with words, observations and meaning):**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Critical discourse analysis (CDA) — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 4 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 4 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 4 action — method_contribution:domain-item:d078-qualitative-approach:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 4 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Use interviews, observation or documents to understand interaction
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Use interviews, observation or documents to understand interaction**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Discourse and conversation analysis
- Participatory and action research
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Qualitative interview, observation and document inquiry
- NVivo or Taguette for qualitative coding
**Tools attached to Qualitative interview, observation and document inquiry (optional choices for this item):**
- NVivo
- Taguette
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Use interviews, observation or documents to understand interaction**
Requirement lane `useful_optional` — these are the area items for this focus:
- Qualitative interview, observation and document inquiry — use only when its stated condition applies; condition: Plan and conduct ethical interviews/observation/document analysis, preserve context, code material and report evidence-backed themes and counterexamples.
Tools in this selected focus group, with their item relationship shown above:
- NVivo or Taguette for qualitative coding
- NVivo
- Taguette
**Pack 4 action — Use interviews, observation or documents to understand interaction:**
Select this pack's exact choice(s): **NVivo**, **Qualitative interview, observation and document inquiry**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **NVivo or Taguette for qualitative coding**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Qualitative interview, observation and document inquiry — compare and choose within this item context:**
- NVivo
- Taguette
**Pack 4 action — Tools attached to Qualitative interview, observation and document inquiry:**
Select this pack's exact choice(s): **NVivo**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **Taguette**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 4 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **NVivo** with **Taguette**: Both support qualitative coding, but their workflows differ: Taguette focuses on highlighting and tagging text documents, while NVivo provides a broader set of coding workflows, including manual and automatic coding into thematic nodes. Choose by the material you need to handle, project scale, collaboration needs, access and licensing; neither tool decides what a code means or replaces interpretation.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Qualitative methods (working with words, observations and meaning)
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Social Behaviour and Interaction
- Use interviews, observation or documents to understand interaction
- NVivo
- Qualitative interview, observation and document inquiry
- PsychoPy
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 5: exact screen-by-screen route and selections

**Route key:** `combo:explanatory-sequential:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 5 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Surveys and questionnaire design
- Interviews
After those components are selected, choose **Measure a pattern, then explain it** (`combo:explanatory-sequential`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Finding and organising research sources is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Surveys and questionnaire design, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Surveys and questionnaire design, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Scikit-learn
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Surveys and questionnaire design:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Statsmodels
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Find and assess existing social data — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 5 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 5 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 5 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Archival and historical research**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 5 action — method_contribution:domain-item:d078-interviews+domain-item:d078-survey-method:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **Statsmodels**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 5 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 5 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
- Design or interpret a political-opinion survey by defining the target population, question wording, sampling and mode, and explaining how nonresponse and measurement affect conclusions.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Archival and historical research
- Experiments, quasi-experiments and causal inference
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- Keeping a clear, repeatable research record
- Finding and organising research sources
- NVivo for organizing and coding substantial qualitative material
- Statsmodels
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Policy evidence review and options appraisal
- Policy brief and evidence communication
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Economic policy officer** — Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.
- **Political scientist** — Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.
- **Tax policy analyst** — Analyse tax rules, fiscal data or policy proposals and estimate or explain possible revenue, distributional and administrative implications.
**Exact area-stage menu for selected focus: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Policy evidence review and options appraisal — use only when its stated condition applies; condition: Summarize what is known, assess source quality and applicability, identify evidence gaps, and compare feasible options without presenting the review as a complete systematic review unless its protocol warrants that label.
- Policy brief and evidence communication — use only when its stated condition applies; condition: Turn an evidence review into a short brief with issue, evidence, options, trade-offs, recommendation conditions and references.
**Pack 5 action — Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.:**
Select this pack's exact choice(s): **Policy evidence review and options appraisal**.
Leave this exact visible choice unchecked for the skip test: **Policy brief and evidence communication**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic development coordinator
- Tax policy analyst
- Economic policy officer
After the area-learning check, open **Economic Policy Officer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Economic Policy Officer: Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.**
**Role learning group 1: role_task:role-task:d078:economic-policy-officer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Project management
- International commercial transactions rules
- International tariffs
- International trade
- Monitor national economy
- Consider economic criteria in decision making
- Develop economic policies
- International business
- Maintain relations with local representatives
- Maintain relationships with government agencies
- Policy analysis
- Scientific research methodology
- Advise legislators
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- Pandas for cleaning and combining tabular research data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Microsoft Power BI
**Pack 5 role action — role_task:role-task:d078:economic-policy-officer:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Project management**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **International commercial transactions rules**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Interviews**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Surveys and questionnaire design
- Interviews
- Measure a pattern, then explain it
- Finding and organising research sources
- Keeping a clear, repeatable research record
- MAXQDA for qualitative and mixed-methods analysis
- Archival and historical research
- AI-assisted annotation of social-research text, with human validation
- Statsmodels
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- Politics, Governance and Public Policy
- Political institutions, public authority and policy process
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
- Policy evidence review and options appraisal
- Stata for quantitative social-science workflows
- Project management
- Economic policy officer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 6: exact screen-by-screen route and selections

**Route key:** `combo:convergent-survey-interview:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 6 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Surveys and questionnaire design
- Interviews
After those components are selected, choose **Compare survey and interview evidence** (`combo:convergent-survey-interview`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Finding and organising research sources is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Surveys and questionnaire design, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Surveys and questionnaire design, Interviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Surveys and questionnaire design, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Surveys and questionnaire design:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Experiments, quasi-experiments and causal inference — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Find and assess existing social data — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 6 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 6 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 6 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Discourse and conversation analysis**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Focus groups and workshops**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 6 action — method_contribution:domain-item:d078-interviews+domain-item:d078-survey-method:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 6 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 6 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.
- Use interviews, observation or documents to understand interaction
- Analyse behavioural data when the question requires measurement
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Experiments, quasi-experiments and causal inference
- Evidence synthesis: systematic reviews and scoping reviews
- Keeping a clear, repeatable research record
- Finding and organising research sources
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Behavioural research design and measurement
- Ethical, cultural and reflexive judgement
**Tools attached to Behavioural research design and measurement (optional choices for this item):**
- LimeSurvey
- PsyToolkit
- PsychoPy
- OpenSesame
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
**Selected task family: Use interviews, observation or documents to understand interaction**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Discourse and conversation analysis
- Participatory and action research
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Qualitative interview, observation and document inquiry
- NVivo or Taguette for qualitative coding
**Tools attached to Qualitative interview, observation and document inquiry (optional choices for this item):**
- NVivo
- Taguette
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Ethical, cultural and reflexive judgement — use only when its stated condition applies; condition: Identify power, cultural assumptions, potential harm, consent/privacy needs and how researcher position may affect questions and interpretation.
- Behavioural research design and measurement — use only when its stated condition applies; condition: Specify question, population, constructs, design, measures, analysis, ethics and what conclusions the design permits.
Tools in this selected focus group, with their item relationship shown above:
- LimeSurvey
- OpenSesame
- PsychoPy
- PsyToolkit
**Pack 6 action — Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.:**
Select this pack's exact choice(s): **PsychoPy**, **Ethical, cultural and reflexive judgement**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Behavioural research design and measurement**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Exact area-stage menu for selected focus: Use interviews, observation or documents to understand interaction**
Requirement lane `useful_optional` — these are the area items for this focus:
- Qualitative interview, observation and document inquiry — use only when its stated condition applies; condition: Plan and conduct ethical interviews/observation/document analysis, preserve context, code material and report evidence-backed themes and counterexamples.
Tools in this selected focus group, with their item relationship shown above:
- NVivo or Taguette for qualitative coding
- NVivo
- Taguette
**Pack 6 action — Use interviews, observation or documents to understand interaction:**
Select this pack's exact choice(s): **NVivo**, **Qualitative interview, observation and document inquiry**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **NVivo or Taguette for qualitative coding**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Behavioural research design and measurement — compare and choose within this item context:**
- LimeSurvey
- PsyToolkit
- PsychoPy
- OpenSesame
**Pack 6 action — Tools attached to Behavioural research design and measurement:**
Select this pack's exact choice(s): **PsychoPy**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **LimeSurvey**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Qualitative interview, observation and document inquiry — compare and choose within this item context:**
- NVivo
- Taguette
**Pack 6 action — Tools attached to Qualitative interview, observation and document inquiry:**
Select this pack's exact choice(s): **NVivo**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **Taguette**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 6 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 6 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **LimeSurvey** with **Qualtrics for online survey design and response management**: Both can implement online surveys; deployment, respondent management, privacy and institutional access affect fit.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Interviews**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- Compare **NVivo** with **Taguette**: Both support qualitative coding, but their workflows differ: Taguette focuses on highlighting and tagging text documents, while NVivo provides a broader set of coding workflows, including manual and automatic coding into thematic nodes. Choose by the material you need to handle, project scale, collaboration needs, access and licensing; neither tool decides what a code means or replaces interpretation.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Surveys and questionnaire design
- Interviews
- Compare survey and interview evidence
- Finding and organising research sources
- Keeping a clear, repeatable research record
- MAXQDA for qualitative and mixed-methods analysis
- Discourse and conversation analysis
- AI-assisted annotation of social-research text, with human validation
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- Social Behaviour and Interaction
- Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.
- Use interviews, observation or documents to understand interaction
- PsychoPy
- Ethical, cultural and reflexive judgement
- NVivo
- Qualitative interview, observation and document inquiry
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 7: exact screen-by-screen route and selections

**Route key:** `combo:interview-and-observation:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 7 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Interviews
- Observation and ethnographic approaches
After those components are selected, choose **Compare what people say with situated observation** (`combo:interview-and-observation`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Interviews, Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Interviews, Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Interviews, Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Interviews, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Interviews, Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Interviews, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Dedoose for collaborative qualitative and mixed-methods analysis
- Jamovi for introductory quantitative social-science analysis
- MAXQDA for qualitative and mixed-methods analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Observation and ethnographic approaches:**
_Useful and optional:_
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Jupyter
- Python
- QualCoder for open-source qualitative analysis
- Scikit-learn
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 7 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 7 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 7 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **Dedoose for collaborative qualitative and mixed-methods analysis**.
Leave this exact visible choice unchecked for the skip test: **Programme evaluation and theory of change**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 7 action — method_contribution:domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **QualCoder for open-source qualitative analysis**, **Archival and historical research**.
Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**; for this pack select **QualCoder for open-source qualitative analysis** and leave **Taguette for highlighting and coding documents** unselected.
Leave this exact visible choice unchecked for the skip test: **Case-study and comparative-case design**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Focus groups and workshops
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- NetworkX for analysing relationship data as a graph
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- Choose between surveys, interviews, focus groups and document methods
- Protect participants and handle research data responsibly
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Choose between surveys, interviews, focus groups and document methods — choose one alternative; condition: Choose among surveys, interviews, focus groups or documents according to the question; these are alternatives, not a cumulative checklist.
- Protect participants and handle research data responsibly — use only when its stated condition applies; condition: Apply safeguards when a project involves people or sensitive/identifiable data; follow Nigerian law and institutional review where applicable.
- Turn a social question into a feasible study design — useful and optional
- Sampling, measurement and representativeness — use only when its stated condition applies; condition: Use when selecting people/cases or measuring a concept; state who or what the evidence can represent.
Tools in this selected focus group, with their item relationship shown above:
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Pack 7 action — Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.:**
Select this pack's exact choice(s): **Turn a social question into a feasible study design**, **Sampling, measurement and representativeness**, **KoboToolbox for electronic form collection**.
Follow this exact graph-reviewed order: **Turn a social question into a feasible study design** → **Sampling, measurement and representativeness**.
Leave this exact visible choice unchecked for the skip test: **Choose between surveys, interviews, focus groups and document methods**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Statistician** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Statistician: Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.**
**Role learning group 1: role_task:role-task:d078:statistician**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Market research
- Marketing analytics
- Mathematical modelling
- Social network analysis
- Algorithms
- Biometrics
- Computer simulation
- Multidisciplinary research
Role-task tools for this exact context:
- Pandas for cleaning and combining tabular research data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Jupyter Notebook
**Pack 7 role action — role_task:role-task:d078:statistician:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Market research**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Marketing analytics**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Observation and ethnographic approaches** with **Interviews**: Observation, surveys and interviews answer questions with different evidence. They are comparison choices, not mutually exclusive requirements; combine them only when the research design explains how they work together.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Interviews
- Observation and ethnographic approaches
- Compare what people say with situated observation
- Finding and organising research sources
- Keeping a clear, repeatable research record
- AI-assisted annotation of social-research text, with human validation
- Dedoose for collaborative qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Archival and historical research
- Social Research and Evaluation
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- Market research
- Statistician
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 8: exact screen-by-screen route and selections

**Route key:** `participatory-component-route:d078-interviews:area:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 8 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Participatory and action research
- Interviews
After those components are selected, choose **Choose evidence methods with participants** (`combo:participatory-method-choice`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Participatory and action research, Interviews.
- **Route context:** Finding and organising research sources is linked to Participatory and action research, Interviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Participatory and action research, Interviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Participatory and action research, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Participatory and action research, Interviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Participatory and action research, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- MAXQDA for qualitative and mixed-methods analysis
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Participatory and action research:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- KoboToolbox for electronic form collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Participatory and action research:**
_Useful and optional:_
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ODK for offline-capable field data collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 8 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 8 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 8 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Piloting questions before fieldwork**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **AI-assisted annotation of social-research text, with human validation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 8 action — method_contribution:domain-item:d078-interviews+domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Focus groups and workshops**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 8 action — method_contribution:domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Investigate how AI systems affect people, groups and institutions**, **ODK for offline-capable field data collection**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 8 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Gather situated evidence through fieldwork
- Interpret qualitative and mixed-method evidence
- Plan and conduct a qualitative interview to understand how people describe an experience, relationship or institution; record consent and context, then preserve a traceable account for analysis.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Gather situated evidence through fieldwork**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Participatory and action research
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Ethnographic fieldwork and participant observation
- Qualitative interviewing and focus-group facilitation
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Anthropologist** — Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.
**Exact area-stage menu for selected focus: Gather situated evidence through fieldwork**
Requirement lane `useful_optional` — these are the area items for this focus:
- Ethnographic fieldwork and participant observation — useful and optional
- Qualitative interviewing and focus-group facilitation — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
**Pack 8 action — Gather situated evidence through fieldwork:**
Select this pack's exact choice(s): **Ethnographic fieldwork and participant observation**, **Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)**.
Leave this exact visible choice unchecked for the skip test: **Qualitative interviewing and focus-group facilitation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Anthropologist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Anthropologist: Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.**
**Role learning group 1: role_task:role-task:d078:anthropologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Religious studies
- Archaeology
- History
- Osteology
- Paleography
- Politics
- Interview techniques
- Sanskrit
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- KoboToolbox for electronic form collection
- Tropy
- Zotero
**Pack 8 role action — role_task:role-task:d078:anthropologist:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Religious studies**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Archaeology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Tropy** with **Zotero**: For this role task, Zotero is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Participatory and action research
- Interviews
- Choose evidence methods with participants
- Finding and organising research sources
- Keeping a clear, repeatable research record
- MAXQDA for qualitative and mixed-methods analysis
- Piloting questions before fieldwork
- Taguette for highlighting and coding documents
- Focus groups and workshops
- Investigate how AI systems affect people, groups and institutions
- ODK for offline-capable field data collection
- Sociology and Social Anthropology
- Gather situated evidence through fieldwork
- Ethnographic fieldwork and participant observation
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
- Religious studies
- Anthropologist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 9: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-agent-based-modeling:computational-digital-social-science`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 9 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Agent-based modelling of social processes
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Agent-based modelling of social processes.
- **Route context:** Turning ideas into observable measures is linked to Agent-based modelling of social processes.
- **Route context:** Finding and organising research sources is linked to Agent-based modelling of social processes.
- **Route context:** Checking reliability, validity and uncertainty is linked to Agent-based modelling of social processes.
- **Route context:** Sampling and knowing what evidence represents is linked to Agent-based modelling of social processes.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Agent-based modelling of social processes.
- **Route context:** Organise and protect research information when a project uses data is linked to Agent-based modelling of social processes.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Agent-based modelling of social processes.
- **Route context:** Keeping a clear, repeatable research record is linked to Agent-based modelling of social processes.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Agent-based modelling of social processes:**
_Useful and optional:_
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Critically test AI-generated social responses or agents in exploratory simulations — optional; condition: Experimental simulation option for an explicit agent-based modelling question. Synthetic outputs are not human participants, representative survey responses, or evidence of actual population behaviour.
- Agent-based modelling of social processes — use only when its stated condition applies; condition: Use agent-based modelling when a stated theory or mechanism can be represented as interacting agents and a simulation can help explore possible patterns; simulation output is not evidence that real people will behave that way.
- Experiments, quasi-experiments and causal inference — useful and optional
- ODD protocol for documenting agent-based models — useful and optional
- Scenario analysis across plausible futures — useful edge; condition: Use scenario analysis when the question is about how a policy, programme or social system could respond to several plausible future conditions, rather than predicting one certain future.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- NetLogo for agent-based social simulation
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 9 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 9 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 9 action — method_contribution:domain-item:d078-agent-based-modeling:**
Select this pack's exact choice(s): **Critically test AI-generated social responses or agents in exploratory simulations**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Critically test AI-generated social responses or agents in exploratory simulations** with **Scenario analysis across plausible futures**; for this pack select **Critically test AI-generated social responses or agents in exploratory simulations** and leave **Scenario analysis across plausible futures** unselected.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Social Behaviour and Interaction
- Sociology and Social Anthropology
Open **Computational and Digital Social Science**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Translate a social question into a computational task
**Pack 9 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Experiments, quasi-experiments and causal inference
- Ethics for AI-assisted and digital-trace research
- Casevo for cognitive-agent social-simulation experiments
- Mesa for building agent-based social simulations in Python
- Agent-based modelling of social processes
- NetworkX for analysing relationship data as a graph
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Mesa for building agent-based social simulations in Python
- Casevo for cognitive-agent social-simulation experiments
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.**
Tools in this selected focus group, with their item relationship shown above:
- Mesa for building agent-based social simulations in Python
- Casevo for cognitive-agent social-simulation experiments
**Pack 9 action — Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.:**
Select this pack's exact choice(s): **Mesa for building agent-based social simulations in Python**.
Leave this exact visible choice unchecked for the skip test: **Casevo for cognitive-agent social-simulation experiments**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
After the area-learning check, open **Statistician** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Statistician: Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.**
**Role learning group 1: role_task:role-task:d078:statistician**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Market research
- Marketing analytics
- Mathematical modelling
- Social network analysis
- Algorithms
- Biometrics
- Computer simulation
- Multidisciplinary research
Role-task tools for this exact context:
- Pandas for cleaning and combining tabular research data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Jupyter Notebook
**Pack 9 role action — role_task:role-task:d078:statistician:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Market research**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Marketing analytics**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Critically test AI-generated social responses or agents in exploratory simulations** with **Scenario analysis across plausible futures**: Both are optional ways to explore a question, but they do different work. Scenario analysis compares plausible future conditions; synthetic respondents generate model-produced answers or agents for an experimental simulation. Choose by the question, label generated material as synthetic, and do not treat it as evidence of what real people think or do.
- Compare **Mesa for building agent-based social simulations in Python** with **NetLogo for agent-based social simulation**: Mesa and NetLogo are different agent-based modelling environments. Choose one according to the model, programming workflow and learning goal.
- Compare **Casevo for cognitive-agent social-simulation experiments** with **NetLogo for agent-based social simulation**: NetLogo is a general-purpose multi-agent modelling environment; Casevo is a narrower cognitive-agent workflow.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Agent-based modelling of social processes
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Critically test AI-generated social responses or agents in exploratory simulations
- Power BI for social-research reporting and interactive dashboards
- Computational and Digital Social Science
- Translate a social question into a computational task
- Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.
- Mesa for building agent-based social simulations in Python
- Stata for quantitative social-science workflows
- Market research
- Statistician
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 10: exact screen-by-screen route and selections

**Route key:** `method-area-route:social-network-analysis:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 10 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Social network analysis
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Social network analysis.
- **Route context:** Turning ideas into observable measures is linked to Social network analysis.
- **Route context:** Finding and organising research sources is linked to Social network analysis.
- **Route context:** Checking reliability, validity and uncertainty is linked to Social network analysis.
- **Route context:** Sampling and knowing what evidence represents is linked to Social network analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Social network analysis.
- **Route context:** Organise and protect research information when a project uses data is linked to Social network analysis.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Social network analysis.
- **Route context:** Keeping a clear, repeatable research record is linked to Social network analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Social network analysis:**
_Useful and optional:_
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Agent-based modelling of social processes — use only when its stated condition applies; condition: Use agent-based modelling when a stated theory or mechanism can be represented as interacting agents and a simulation can help explore possible patterns; simulation output is not evidence that real people will behave that way.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Exponential-family random graph models (ERGMs) — useful and optional
- Graph concepts for network data — useful edge; condition: Show this optional preparation only after a learner chooses Network Analysis or Social Network Analysis, when graph concepts are needed to understand the chosen measure.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- R/igraph for social network analysis
- Statnet ergm for social network models
- Gephi for visualising relationship data
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 10 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 10 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 10 action — method_contribution:domain-method:social-network-analysis:**
Select this pack's exact choice(s): **Gephi for visualising relationship data**, **Validate and document AI use in a research workflow**.
Compare **Gephi for visualising relationship data** with **R/igraph for social network analysis**; for this pack select **Gephi for visualising relationship data** and leave **R/igraph for social network analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Agent-based modelling of social processes**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 10 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Study digitally mediated social patterns with computational methods
- Explore social mechanisms with agent-based simulation
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Study digitally mediated social patterns with computational methods**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Ethics for AI-assisted and digital-trace research
- Python
- Scikit-learn
- NetworkX for analysing relationship data as a graph
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Digital trace data provenance, access, and ethics
- Social network analysis (Gephi or R/Python alternatives)
- Quantitative text analysis in R (quanteda) or Python (NLTK/spaCy alternatives)
- LLM-generated synthetic respondents for pilot testing (not human evidence)
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Sociologist** — Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.
- **Media scientist** — Study how media forms, institutions and use relate to society; document media practices or audience responses and interpret their social significance.
- **Anthropologist** — Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.
**Exact area-stage menu for selected focus: Study digitally mediated social patterns with computational methods**
Requirement lane `useful_optional` — these are the area items for this focus:
- Digital trace data provenance, access, and ethics — use only when its stated condition applies; condition: Write a data-source and access log covering platform, collection time, inclusion/exclusion, API or terms, personal-data risk, consent/expectation, and known coverage gaps.
- Social network analysis (Gephi or R/Python alternatives) — use only when its stated condition applies; condition: Create a documented node/edge table, define what counts as a tie, calculate question-appropriate network measures, and make a readable graph with interpretation cautions.
- LLM-generated synthetic respondents for pilot testing (not human evidence) — use only when its stated condition applies; condition: A clearly labelled pilot artifact listing prompts, model/version, generated variation, failure cases, and revisions to test with actual people or established pretesting methods.
Tools in this selected focus group, with their item relationship shown above:
- Quantitative text analysis in R (quanteda) or Python (NLTK/spaCy alternatives)
**Pack 10 action — Study digitally mediated social patterns with computational methods:**
Select this pack's exact choice(s): **Digital trace data provenance, access, and ethics**, **Quantitative text analysis in R (quanteda) or Python (NLTK/spaCy alternatives)**.
Leave this exact visible choice unchecked for the skip test: **Social network analysis (Gephi or R/Python alternatives)**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Sociologist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Sociologist: Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.**
**Role learning group 1: role_task:role-task:d078:sociologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Religious studies
- Interpret current data
- Legal studies
- History
- European integration
- Gather data
- Political science
- Interview techniques
- Social network analysis
- Spatial planning
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
**Pack 10 role action — role_task:role-task:d078:sociologist:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Religious studies**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Interpret current data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Gephi for visualising relationship data** with **R/igraph for social network analysis**: Gephi and R/igraph are distinct network analysis/visualisation workflows. Choose according to the analysis and communication task.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Social network analysis
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Gephi for visualising relationship data
- Validate and document AI use in a research workflow
- Sociology and Social Anthropology
- Study digitally mediated social patterns with computational methods
- Digital trace data provenance, access, and ethics
- Quantitative text analysis in R (quanteda) or Python (NLTK/spaCy alternatives)
- Taguette for highlighting and coding documents
- Religious studies
- Sociologist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 11: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-spatial-social-analysis:human-geography-population`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 11 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Spatial analysis and mapping with suitable social data
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Turning ideas into observable measures is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Finding and organising research sources is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Checking reliability, validity and uncertainty is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Sampling and knowing what evidence represents is linked to Spatial analysis and mapping with suitable social data.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Organise and protect research information when a project uses data is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Spatial analysis and mapping with suitable social data.
- **Route context:** Keeping a clear, repeatable research record is linked to Spatial analysis and mapping with suitable social data.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Spatial analysis and mapping with suitable social data:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Spatial autocorrelation: Moran's I and local indicators (LISA) — useful and optional
- Spatial regression: spatial lag and spatial error models — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- Jupyter
- Python
- Scikit-learn
- Statsmodels
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 11 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 11 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 11 action — method_contribution:domain-item:d078-spatial-social-analysis:**
Select this pack's exact choice(s): **Use AI cautiously to assist cross-source social-data harmonisation**, **Power BI for social-research reporting and interactive dashboards**.
Leave this exact visible choice unchecked for the skip test: **Use AI to draft or improve research-data metadata, then curate and verify it**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Human Geography and Population Studies
Open **Human Geography and Population Studies**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Spatial patterns, place and scale
**Pack 11 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- R for statistical computing and data analysis
- Ethics for AI-assisted and digital-trace research
- Python
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- QGIS for a human-geography spatial workflow
- Explain spatial patterns without overclaiming
- Geographical random forest for spatially varying prediction
**Tools attached to Spatial analysis and map-based comparison (optional choices for this item):**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Geographer** — Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.
- **Demographer** — Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.
**Exact area-stage menu for selected focus: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Spatial data provenance, geographic units and scale — use only when its stated condition applies; condition: Use when geographic units, coverage, reference period or map scale affect interpretation; inspect data access and anonymisation.
- Spatial analysis and map-based comparison — use only when its stated condition applies; condition: Optional method for questions where spatial pattern or distance is relevant; maps do not establish causation.
- Explain spatial patterns without overclaiming — use only when its stated condition applies; condition: Use when explaining a mapped pattern; state data, scale and uncertainty limits and avoid causal overclaiming.
- Geographical random forest for spatially varying prediction — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- QGIS for a human-geography spatial workflow
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
**Pack 11 action — Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.:**
Select this pack's exact choice(s): **Spatial data provenance, geographic units and scale**, **Spatial analysis and map-based comparison**, **GeoDa**.
Follow this exact graph-reviewed order: **Spatial data provenance, geographic units and scale** → **Spatial analysis and map-based comparison**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Explain spatial patterns without overclaiming**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Spatial analysis and map-based comparison — compare and choose within this item context:**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Pack 11 action — Tools attached to Spatial analysis and map-based comparison:**
Select this pack's exact choice(s): **GeoDa**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **GeoPandas**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Geographer
- Demographer
After the area-learning check, open **Geographer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Geographer: Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.**
**Role learning group 1: role_task:role-task:d078:geographer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Geographic information systems
- Geology
- Scientific modelling
- Surveying
- Urban planning
- Spatial planning
- Cartography
Role-task tools for this exact context:
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
- QGIS
**Pack 11 role action — role_task:role-task:d078:geographer:**
Select this pack's exact choice(s): **GeoDa**, **Geographic information systems**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Geology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **GeoDa** with **PySAL esda**: Both support exploratory spatial statistics such as spatial autocorrelation; compare interface, workflow and analytic needs.
- Compare **QGIS** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **QGIS** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoDa** with **GeoPandas**: For this role task, Python with GeoPandas is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **QGIS**: For this role task, QGIS is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **ArcGIS Spatial Analyst** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Population measures and demographic change → Interpret migration and urbanisation patterns (workflow; Use this order for demographic questions where measures are needed to interpret migration, urbanisation or population change; it is not required for every human-geography task.)
- Appraise census, survey and administrative population data → Population measures and demographic change (workflow; When deriving a population measure from a census, survey, or administrative source, first check how that source was collected, defined, and covered. This is a task workflow, not a requirement to take a separate course first.)
- Spatial data provenance, geographic units and scale → Spatial analysis and map-based comparison (workflow; When the chosen task uses mapped or spatially aggregated data, check the source, geographic unit, and scale before interpreting the spatial analysis. You may learn the concepts together.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Spatial analysis and mapping with suitable social data
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Use AI cautiously to assist cross-source social-data harmonisation
- Power BI for social-research reporting and interactive dashboards
- Human Geography and Population Studies
- Spatial patterns, place and scale
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- GeoDa
- Geographic information systems
- Geographer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 12: exact screen-by-screen route and selections

**Route key:** `method-area-route:experiments-quasi-experiments-and-causal-inference:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 12 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Experiments, quasi-experiments and causal inference
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Turning ideas into observable measures is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Finding and organising research sources is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Checking reliability, validity and uncertainty is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Sampling and knowing what evidence represents is linked to Experiments, quasi-experiments and causal inference.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Organise and protect research information when a project uses data is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Experiments, quasi-experiments and causal inference.
- **Route context:** Keeping a clear, repeatable research record is linked to Experiments, quasi-experiments and causal inference.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Experiments, quasi-experiments and causal inference:**
_Useful and optional:_
- Sensitivity and robustness analysis for quantitative findings — useful edge; condition: Use sensitivity or robustness checks when a quantitative result depends on uncertain inputs, modelling choices or assumptions that could materially change the conclusion.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- ANOVA: group, factorial and repeated-measures comparisons — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Friedman rank test for matched or blocked groups — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Logistic regression for binary outcomes — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Probit regression for binary outcomes — useful and optional
- Process tracing for within-case causal mechanisms — useful and optional
- Regularized linear regression: ridge, LASSO and elastic net — useful and optional
- Spatial regression: spatial lag and spatial error models — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- EViews for econometric time-series analysis
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- Python
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 12 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 12 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 12 action — method_contribution:domain-item:experiments-quasi-experiments-and-causal-inference:**
Select this pack's exact choice(s): **Wilcoxon rank-sum and signed-rank tests**, **EViews for econometric time-series analysis**.
Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**; for this pack select **Wilcoxon rank-sum and signed-rank tests** and leave **One-sample, independent-samples and paired t-tests** unselected.
Leave this exact visible choice unchecked for the skip test: **Sensitivity and robustness analysis for quantitative findings**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Focus groups and workshops
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- NetworkX for analysing relationship data as a graph
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- Choose between surveys, interviews, focus groups and document methods
- Protect participants and handle research data responsibly
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Choose between surveys, interviews, focus groups and document methods — choose one alternative; condition: Choose among surveys, interviews, focus groups or documents according to the question; these are alternatives, not a cumulative checklist.
- Protect participants and handle research data responsibly — use only when its stated condition applies; condition: Apply safeguards when a project involves people or sensitive/identifiable data; follow Nigerian law and institutional review where applicable.
- Turn a social question into a feasible study design — useful and optional
- Sampling, measurement and representativeness — use only when its stated condition applies; condition: Use when selecting people/cases or measuring a concept; state who or what the evidence can represent.
Tools in this selected focus group, with their item relationship shown above:
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Pack 12 action — Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.:**
Select this pack's exact choice(s): **Turn a social question into a feasible study design**, **Sampling, measurement and representativeness**, **KoboToolbox for electronic form collection**.
Follow this exact graph-reviewed order: **Turn a social question into a feasible study design** → **Sampling, measurement and representativeness**.
Leave this exact visible choice unchecked for the skip test: **Choose between surveys, interviews, focus groups and document methods**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Statistician** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Statistician: Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.**
**Role learning group 1: role_task:role-task:d078:statistician**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Market research
- Marketing analytics
- Mathematical modelling
- Social network analysis
- Algorithms
- Biometrics
- Computer simulation
- Multidisciplinary research
Role-task tools for this exact context:
- Pandas for cleaning and combining tabular research data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Jupyter Notebook
**Pack 12 role action — role_task:role-task:d078:statistician:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Market research**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Marketing analytics**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Kruskal–Wallis rank test for independent groups** with **ANOVA: group, factorial and repeated-measures comparisons**: For independent groups, a rank-based overall alternative may fit when the inferential target is a distribution/location contrast rather than group means. Use a design-matched model when covariates or complex structure matter.
- Compare **Friedman rank test for matched or blocked groups** with **ANOVA: group, factorial and repeated-measures comparisons**: For complete matched blocks with one observation per condition, a rank-based repeated comparison can be an alternative to an appropriate repeated-measures ANOVA. It does not handle every unbalanced or incomplete design.
- Compare **Probit regression for binary outcomes** with **Logistic regression for binary outcomes**: Probit and logit are alternative link functions for a binomial model of a binary outcome. Compare fit and predicted probabilities/marginal effects rather than raw coefficient scales.
- Compare **Regularized linear regression: ridge, LASSO and elastic net** with **Simple and multiple linear regression (ordinary least squares)**: For high-dimensional or prediction-focused work with collinearity, penalized regression can stabilize or select coefficients relative to OLS. Shrinkage changes estimation and interpretation, so this is a conditional specialist extension rather than a default replacement.
- Compare **Count regression: Poisson and negative binomial models** with **Supervised machine learning for social-research prediction and classification**: Count regression provides an outcome-distribution-based inferential model; ML regressors may be compared for prediction but are not direct substitutes for its rate interpretation or inferential the result you set out to estimate.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Experiments, quasi-experiments and causal inference
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Wilcoxon rank-sum and signed-rank tests
- EViews for econometric time-series analysis
- Social Research and Evaluation
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- Market research
- Statistician
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 13: exact screen-by-screen route and selections

**Route key:** `method-area-route:focus-groups-and-workshops:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 13 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Focus groups and workshops
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Focus groups and workshops.
- **Route context:** Turning ideas into observable measures is linked to Focus groups and workshops.
- **Route context:** Finding and organising research sources is linked to Focus groups and workshops.
- **Route context:** Checking reliability, validity and uncertainty is linked to Focus groups and workshops.
- **Route context:** Sampling and knowing what evidence represents is linked to Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Focus groups and workshops.
- **Route context:** Organise and protect research information when a project uses data is linked to Focus groups and workshops.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Focus groups and workshops.
- **Route context:** Keeping a clear, repeatable research record is linked to Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Focus groups and workshops:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 13 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 13 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 13 action — method_contribution:domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Case-study and comparative-case design**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 13 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Examine how identity, group membership, social context or institutions relate to attitudes and participation, comparing appropriate evidence and alternative explanations.
- Use interviews, observation or documents to understand interaction
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Use interviews, observation or documents to understand interaction**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Discourse and conversation analysis
- Participatory and action research
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Qualitative interview, observation and document inquiry
- NVivo or Taguette for qualitative coding
**Tools attached to Qualitative interview, observation and document inquiry (optional choices for this item):**
- NVivo
- Taguette
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Use interviews, observation or documents to understand interaction**
Requirement lane `useful_optional` — these are the area items for this focus:
- Qualitative interview, observation and document inquiry — use only when its stated condition applies; condition: Plan and conduct ethical interviews/observation/document analysis, preserve context, code material and report evidence-backed themes and counterexamples.
Tools in this selected focus group, with their item relationship shown above:
- NVivo or Taguette for qualitative coding
- NVivo
- Taguette
**Pack 13 action — Use interviews, observation or documents to understand interaction:**
Select this pack's exact choice(s): **NVivo**, **Qualitative interview, observation and document inquiry**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **NVivo or Taguette for qualitative coding**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Qualitative interview, observation and document inquiry — compare and choose within this item context:**
- NVivo
- Taguette
**Pack 13 action — Tools attached to Qualitative interview, observation and document inquiry:**
Select this pack's exact choice(s): **NVivo**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **Taguette**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 13 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **NVivo** with **Taguette**: Both support qualitative coding, but their workflows differ: Taguette focuses on highlighting and tagging text documents, while NVivo provides a broader set of coding workflows, including manual and automatic coding into thematic nodes. Choose by the material you need to handle, project scale, collaboration needs, access and licensing; neither tool decides what a code means or replaces interpretation.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Focus groups and workshops
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Social Behaviour and Interaction
- Social-behavioural concepts and construct meaning
- Use interviews, observation or documents to understand interaction
- NVivo
- Qualitative interview, observation and document inquiry
- PsychoPy
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 14: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-observation-ethnography:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 14 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Observation and ethnographic approaches
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Observation and ethnographic approaches.
- **Route context:** Turning ideas into observable measures is linked to Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Observation and ethnographic approaches.
- **Route context:** Organise and protect research information when a project uses data is linked to Observation and ethnographic approaches.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Observation and ethnographic approaches:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- QualCoder for open-source qualitative analysis
- KoboToolbox for electronic form collection
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 14 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 14 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 14 action — method_contribution:domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **QualCoder for open-source qualitative analysis**, **Focus groups and workshops**.
Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**; for this pack select **QualCoder for open-source qualitative analysis** and leave **Taguette for highlighting and coding documents** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 14 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Gather situated evidence through fieldwork
- Interpret qualitative and mixed-method evidence
- Plan and conduct a qualitative interview to understand how people describe an experience, relationship or institution; record consent and context, then preserve a traceable account for analysis.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Gather situated evidence through fieldwork**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Participatory and action research
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Ethnographic fieldwork and participant observation
- Qualitative interviewing and focus-group facilitation
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Anthropologist** — Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.
**Exact area-stage menu for selected focus: Gather situated evidence through fieldwork**
Requirement lane `useful_optional` — these are the area items for this focus:
- Ethnographic fieldwork and participant observation — useful and optional
- Qualitative interviewing and focus-group facilitation — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
**Pack 14 action — Gather situated evidence through fieldwork:**
Select this pack's exact choice(s): **Ethnographic fieldwork and participant observation**, **Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)**.
Leave this exact visible choice unchecked for the skip test: **Qualitative interviewing and focus-group facilitation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Anthropologist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Anthropologist: Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.**
**Role learning group 1: role_task:role-task:d078:anthropologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Religious studies
- Archaeology
- History
- Osteology
- Paleography
- Politics
- Interview techniques
- Sanskrit
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- KoboToolbox for electronic form collection
- Tropy
- Zotero
**Pack 14 role action — role_task:role-task:d078:anthropologist:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Religious studies**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Archaeology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Tropy** with **Zotero**: For this role task, Zotero is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Observation and ethnographic approaches
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- QualCoder for open-source qualitative analysis
- Focus groups and workshops
- Sociology and Social Anthropology
- Gather situated evidence through fieldwork
- Ethnographic fieldwork and participant observation
- Digital field-survey collection (KoboToolbox / KoboCollect or alternatives)
- Taguette for highlighting and coding documents
- Religious studies
- Anthropologist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 15: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-document-analysis:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 15 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Document and content analysis
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Document and content analysis.
- **Route context:** Turning ideas into observable measures is linked to Document and content analysis.
- **Route context:** Finding and organising research sources is linked to Document and content analysis.
- **Route context:** Checking reliability, validity and uncertainty is linked to Document and content analysis.
- **Route context:** Sampling and knowing what evidence represents is linked to Document and content analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Document and content analysis.
- **Route context:** Organise and protect research information when a project uses data is linked to Document and content analysis.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Document and content analysis.
- **Route context:** Keeping a clear, repeatable research record is linked to Document and content analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Critical discourse analysis (CDA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Hugging Face Transformers for pretrained NLP models
- Jupyter
- MAXQDA for qualitative and mixed-methods analysis
- NLTK for teaching and prototyping language-data analysis
- Python
- QualCoder for open-source qualitative analysis
- Quanteda for quantitative text analysis in R
- Scikit-learn
- SpaCy for natural-language processing
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 15 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 15 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 15 action — method_contribution:domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Use AI cautiously to assist cross-source social-data harmonisation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **AI-assisted annotation of social-research text, with human validation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Focus groups and workshops
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- NetworkX for analysing relationship data as a graph
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- Choose between surveys, interviews, focus groups and document methods
- Protect participants and handle research data responsibly
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Choose between surveys, interviews, focus groups and document methods — choose one alternative; condition: Choose among surveys, interviews, focus groups or documents according to the question; these are alternatives, not a cumulative checklist.
- Protect participants and handle research data responsibly — use only when its stated condition applies; condition: Apply safeguards when a project involves people or sensitive/identifiable data; follow Nigerian law and institutional review where applicable.
- Turn a social question into a feasible study design — useful and optional
- Sampling, measurement and representativeness — use only when its stated condition applies; condition: Use when selecting people/cases or measuring a concept; state who or what the evidence can represent.
Tools in this selected focus group, with their item relationship shown above:
- KoboToolbox for electronic form collection
- NVivo or Taguette for documented qualitative coding
**Pack 15 action — Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.:**
Select this pack's exact choice(s): **Turn a social question into a feasible study design**, **Sampling, measurement and representativeness**, **KoboToolbox for electronic form collection**.
Follow this exact graph-reviewed order: **Turn a social question into a feasible study design** → **Sampling, measurement and representativeness**.
Leave this exact visible choice unchecked for the skip test: **Choose between surveys, interviews, focus groups and document methods**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Statistician** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Statistician: Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.**
**Role learning group 1: role_task:role-task:d078:statistician**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Market research
- Marketing analytics
- Mathematical modelling
- Social network analysis
- Algorithms
- Biometrics
- Computer simulation
- Multidisciplinary research
Role-task tools for this exact context:
- Pandas for cleaning and combining tabular research data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Jupyter Notebook
**Pack 15 role action — role_task:role-task:d078:statistician:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Market research**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Marketing analytics**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Document and content analysis
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- Use AI cautiously to assist cross-source social-data harmonisation
- Social Research and Evaluation
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Turn a social question into a feasible study design
- Sampling, measurement and representativeness
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- Market research
- Statistician
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 16: exact screen-by-screen route and selections

**Route key:** `method-area-route:discourse-and-conversation-analysis:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 16 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Discourse and conversation analysis
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Discourse and conversation analysis.
- **Route context:** Turning ideas into observable measures is linked to Discourse and conversation analysis.
- **Route context:** Finding and organising research sources is linked to Discourse and conversation analysis.
- **Route context:** Checking reliability, validity and uncertainty is linked to Discourse and conversation analysis.
- **Route context:** Sampling and knowing what evidence represents is linked to Discourse and conversation analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Discourse and conversation analysis.
- **Route context:** Organise and protect research information when a project uses data is linked to Discourse and conversation analysis.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Discourse and conversation analysis.
- **Route context:** Keeping a clear, repeatable research record is linked to Discourse and conversation analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Discourse and conversation analysis:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Critical discourse analysis (CDA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Hugging Face Transformers for pretrained NLP models
- Jupyter
- MAXQDA for qualitative and mixed-methods analysis
- NLTK for teaching and prototyping language-data analysis
- Python
- QualCoder for open-source qualitative analysis
- Quanteda for quantitative text analysis in R
- Scikit-learn
- SpaCy for natural-language processing
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 16 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 16 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 16 action — method_contribution:domain-item:discourse-and-conversation-analysis:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Archival and historical research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 16 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Analyse policy and political text as data when the question warrants it
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Archival and historical research
- Experiments, quasi-experiments and causal inference
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- Keeping a clear, repeatable research record
- Finding and organising research sources
- NVivo for organizing and coding substantial qualitative material
- Statsmodels
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Policy evidence review and options appraisal
- Policy brief and evidence communication
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Economic policy officer** — Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.
- **Political scientist** — Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.
- **Tax policy analyst** — Analyse tax rules, fiscal data or policy proposals and estimate or explain possible revenue, distributional and administrative implications.
**Exact area-stage menu for selected focus: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Policy evidence review and options appraisal — use only when its stated condition applies; condition: Summarize what is known, assess source quality and applicability, identify evidence gaps, and compare feasible options without presenting the review as a complete systematic review unless its protocol warrants that label.
- Policy brief and evidence communication — use only when its stated condition applies; condition: Turn an evidence review into a short brief with issue, evidence, options, trade-offs, recommendation conditions and references.
**Pack 16 action — Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.:**
Select this pack's exact choice(s): **Policy evidence review and options appraisal**.
Leave this exact visible choice unchecked for the skip test: **Policy brief and evidence communication**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic development coordinator
- Tax policy analyst
- Economic policy officer
After the area-learning check, open **Political Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Political Scientist: Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.**
**Role learning group 1: role_task:role-task:d078:political-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- European political studies
- Foreign affairs
- Good governance
- Government policy
- European integration
- Social network analysis
- Political campaigning
- Good governance
- European political studies
- Politics
Role-task tools for this exact context:
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- QGIS
**Pack 16 role action — role_task:role-task:d078:political-scientist:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **European political studies**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Foreign affairs**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Discourse and conversation analysis
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Politics, Governance and Public Policy
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
- Policy evidence review and options appraisal
- Stata for quantitative social-science workflows
- European political studies
- Political scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 17: exact screen-by-screen route and selections

**Route key:** `method-area-route:case-study-and-comparative-case-design:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 17 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Case-study and comparative-case design
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Case-study and comparative-case design.
- **Route context:** Turning ideas into observable measures is linked to Case-study and comparative-case design.
- **Route context:** Finding and organising research sources is linked to Case-study and comparative-case design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Case-study and comparative-case design.
- **Route context:** Sampling and knowing what evidence represents is linked to Case-study and comparative-case design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Case-study and comparative-case design.
- **Route context:** Organise and protect research information when a project uses data is linked to Case-study and comparative-case design.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Case-study and comparative-case design.
- **Route context:** Keeping a clear, repeatable research record is linked to Case-study and comparative-case design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design:**
_Useful and optional:_
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Process tracing for within-case causal mechanisms — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Python
- Scikit-learn
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 17 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 17 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 17 action — method_contribution:domain-item:case-study-and-comparative-case-design:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Investigate how AI systems affect people, groups and institutions**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Archival and historical research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 17 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Analyze existing qualitative, documentary, and archival evidence
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Analyze existing qualitative, documentary, and archival evidence**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Case-study and comparative-case design
- Archival and historical research
- Evidence synthesis: systematic reviews and scoping reviews
- Finding and organising research sources
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Secondary qualitative-data analysis and provenance assessment
- Systematic document and media analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Archaeologist** — Survey or excavate material traces, record context and provenance, analyse finds and interpret past human activity; site protection and permissions constrain the work.
- **Genealogist** — Trace family relationships and life events across records, evaluate conflicts in sources and present a documented lineage or narrative.
- **Anthropologist** — Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.
**Exact area-stage menu for selected focus: Analyze existing qualitative, documentary, and archival evidence**
Requirement lane `useful_optional` — these are the area items for this focus:
- Systematic document and media analysis — useful and optional
- Secondary qualitative-data analysis and provenance assessment — useful and optional
**Pack 17 action — Analyze existing qualitative, documentary, and archival evidence:**
Select this pack's exact choice(s): **Systematic document and media analysis**.
Leave this exact visible choice unchecked for the skip test: **Secondary qualitative-data analysis and provenance assessment**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Archaeologist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Archaeologist: Survey or excavate material traces, record context and provenance, analyse finds and interpret past human activity; site protection and permissions constrain the work.**
**Role learning group 1: role_task:role-task:d078:archaeologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Excavation techniques
- Geographic information systems
- Geological time scale
- History
- Osteology
- Paleography
- Sanskrit
- Scientific modelling
- Surveying
- Archaeology
- Art history
- Conservation techniques
Role-task tools for this exact context:
- OpenDroneMap
- QGIS
- Transkribus
- Tropy
- Zotero
**Pack 17 role action — role_task:role-task:d078:archaeologist:**
Select this pack's exact choice(s): **OpenDroneMap**, **Excavation techniques**.
Compare **OpenDroneMap** with **QGIS**; for this pack select **OpenDroneMap** and leave **QGIS** unselected.
Leave this exact visible choice unchecked for the skip test: **Geographic information systems**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **OpenDroneMap** with **QGIS**: For this role task, QGIS is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Tropy** with **Zotero**: For this role task, Zotero is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Case-study and comparative-case design
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Taguette for highlighting and coding documents
- Investigate how AI systems affect people, groups and institutions
- Sociology and Social Anthropology
- Understand social structures, culture and social change
- Analyze existing qualitative, documentary, and archival evidence
- Systematic document and media analysis
- OpenDroneMap
- Excavation techniques
- Archaeologist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 18: exact screen-by-screen route and selections

**Route key:** `method-area-route:archival-and-historical-research:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 18 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Archival and historical research
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Archival and historical research.
- **Route context:** Turning ideas into observable measures is linked to Archival and historical research.
- **Route context:** Finding and organising research sources is linked to Archival and historical research.
- **Route context:** Checking reliability, validity and uncertainty is linked to Archival and historical research.
- **Route context:** Sampling and knowing what evidence represents is linked to Archival and historical research.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Archival and historical research.
- **Route context:** Organise and protect research information when a project uses data is linked to Archival and historical research.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Archival and historical research.
- **Route context:** Keeping a clear, repeatable research record is linked to Archival and historical research.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Archival and historical research:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Process tracing for within-case causal mechanisms — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Python
- Scikit-learn
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 18 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 18 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 18 action — method_contribution:domain-item:archival-and-historical-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Use AI cautiously to assist cross-source social-data harmonisation**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI to draft or improve research-data metadata, then curate and verify it**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 18 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Analyze existing qualitative, documentary, and archival evidence
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Analyze existing qualitative, documentary, and archival evidence**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Case-study and comparative-case design
- Archival and historical research
- Evidence synthesis: systematic reviews and scoping reviews
- Finding and organising research sources
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Secondary qualitative-data analysis and provenance assessment
- Systematic document and media analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Archaeologist** — Survey or excavate material traces, record context and provenance, analyse finds and interpret past human activity; site protection and permissions constrain the work.
- **Genealogist** — Trace family relationships and life events across records, evaluate conflicts in sources and present a documented lineage or narrative.
- **Anthropologist** — Study human life, culture, language, social organisation or change using contextual evidence, comparative interpretation and appropriate field or documentary methods.
**Exact area-stage menu for selected focus: Analyze existing qualitative, documentary, and archival evidence**
Requirement lane `useful_optional` — these are the area items for this focus:
- Systematic document and media analysis — useful and optional
- Secondary qualitative-data analysis and provenance assessment — useful and optional
**Pack 18 action — Analyze existing qualitative, documentary, and archival evidence:**
Select this pack's exact choice(s): **Systematic document and media analysis**.
Leave this exact visible choice unchecked for the skip test: **Secondary qualitative-data analysis and provenance assessment**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Genealogist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Genealogist: Trace family relationships and life events across records, evaluate conflicts in sources and present a documented lineage or narrative.**
**Role learning group 1: role_task:role-task:d078:genealogist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Genomics
- Genealogy
- Consult information sources
- Conduct research interview
- Write work-related reports
- Inspect data
- Research family histories
- Conduct qualitative research
- Interpret pedigree charts
- Family law
- Transcription methods
- Copyright legislation
- Suggest revision of manuscripts
- Family law
- Genealogy
- Genomics
- Inspect data
- Interpret pedigree charts
- History
- Interview techniques
- Research design
- Social sciences
- Analyse legislation
- Analyse recorded sources
- Conduct qualitative research
- Conduct research interview
Role-task tools for this exact context:
- FamilySearch Catalog
- Gramps
- Transkribus
- Tropy
- Zotero
**Pack 18 role action — role_task:role-task:d078:genealogist:**
Select this pack's exact choice(s): **Tropy**, **Genomics**.
Compare **Tropy** with **Zotero**; for this pack select **Tropy** and leave **Zotero** unselected.
Leave this exact visible choice unchecked for the skip test: **Genealogy**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Tropy** with **Zotero**: For this role task, Zotero is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Archival and historical research
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Taguette for highlighting and coding documents
- Use AI cautiously to assist cross-source social-data harmonisation
- Sociology and Social Anthropology
- Analyze existing qualitative, documentary, and archival evidence
- Systematic document and media analysis
- Tropy
- Genomics
- Genealogist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 19: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-agent-based-modeling:economics-applied-analysis`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 19 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Agent-based modelling of social processes
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Agent-based modelling of social processes.
- **Route context:** Turning ideas into observable measures is linked to Agent-based modelling of social processes.
- **Route context:** Finding and organising research sources is linked to Agent-based modelling of social processes.
- **Route context:** Checking reliability, validity and uncertainty is linked to Agent-based modelling of social processes.
- **Route context:** Sampling and knowing what evidence represents is linked to Agent-based modelling of social processes.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Agent-based modelling of social processes.
- **Route context:** Organise and protect research information when a project uses data is linked to Agent-based modelling of social processes.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Agent-based modelling of social processes.
- **Route context:** Keeping a clear, repeatable research record is linked to Agent-based modelling of social processes.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Agent-based modelling of social processes:**
_Useful and optional:_
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Critically test AI-generated social responses or agents in exploratory simulations — optional; condition: Experimental simulation option for an explicit agent-based modelling question. Synthetic outputs are not human participants, representative survey responses, or evidence of actual population behaviour.
- Agent-based modelling of social processes — use only when its stated condition applies; condition: Use agent-based modelling when a stated theory or mechanism can be represented as interacting agents and a simulation can help explore possible patterns; simulation output is not evidence that real people will behave that way.
- ODD protocol for documenting agent-based models — useful and optional
- Scenario analysis across plausible futures — useful edge; condition: Use scenario analysis when the question is about how a policy, programme or social system could respond to several plausible future conditions, rather than predicting one certain future.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- NetLogo for agent-based social simulation
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 19 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 19 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 19 action — method_contribution:domain-item:d078-agent-based-modeling:**
Select this pack's exact choice(s): **Critically test AI-generated social responses or agents in exploratory simulations**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Critically test AI-generated social responses or agents in exploratory simulations** with **Scenario analysis across plausible futures**; for this pack select **Critically test AI-generated social responses or agents in exploratory simulations** and leave **Scenario analysis across plausible futures** unselected.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Social Behaviour and Interaction
- Sociology and Social Anthropology
Open **Economics and Applied Economic Analysis**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand economic choices, institutions and outcomes
**Pack 19 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Explore economic mechanisms with computational and simulation models
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Explore economic mechanisms with computational and simulation models**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Casevo for cognitive-agent social-simulation experiments
- Mesa for building agent-based social simulations in Python
- Agent-based modelling of social processes
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Agent-based economic modelling (Python/Mesa or another justified platform)
- Casevo for cognitive-agent social-simulation experiments
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Business economics researcher** — Research economic conditions, organisations, markets or strategy; analyse relevant evidence to explain a business/economic position and communicate implications.
- **Economic policy officer** — Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.
- **Economic adviser** — Interpret economic conditions and evidence for an organisation or decision-maker and explain possible implications, scenarios or options.
- **Economist** — Research economic issues, analyse economic/statistical data or models and explain economic patterns, forecasts or policy implications.
- **Economic development coordinator** — Coordinate evidence-informed economic-development initiatives by analysing local conditions, convening partners and tracking implementation or outcomes.
- **Tax policy analyst** — Analyse tax rules, fiscal data or policy proposals and estimate or explain possible revenue, distributional and administrative implications.
**Exact area-stage menu for selected focus: Explore economic mechanisms with computational and simulation models**
Requirement lane `useful_optional` — these are the area items for this focus:
- Agent-based economic modelling (Python/Mesa or another justified platform) — use only when its stated condition applies; condition: Optional specialist method for studying how stated economic actors, rules and interactions may generate broader patterns. A simulation is a model under assumptions, not an empirical forecast or proof about real people.
Tools in this selected focus group, with their item relationship shown above:
- Casevo for cognitive-agent social-simulation experiments
**Pack 19 action — Explore economic mechanisms with computational and simulation models:**
Select this pack's exact choice(s): **Agent-based economic modelling (Python/Mesa or another justified platform)**, **Casevo for cognitive-agent social-simulation experiments**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Economic adviser
- Economist
- Economic development coordinator
- Tax policy analyst
- Business economics researcher
- Economic policy officer
After the area-learning check, open **Economic Adviser** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Economic Adviser: Interpret economic conditions and evidence for an organisation or decision-maker and explain possible implications, scenarios or options.**
**Role learning group 1: role_task:role-task:d078:economic-adviser**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Maintain relations with local representatives
- Liaise with local authorities
- Financial forecasting
- Government policy implementation
- Analyse market financial trends
- Inspect government expenditures
- Liaise with local authorities
- Apply statistical analysis techniques
- Maintain relations with local representatives
- Market analysis
- Business analysis
- Company policies
- Develop organisational policies
- Environmental economics
- Organisational policies
- Scientific research methodology
- Strategic planning
- Civil law
- Financial forecasting
- Business analysis
- Market analysis
- Company policies
- Develop organisational policies
- Environmental economics
- Government policy implementation
- Public finance
- Civil law
- Inspect government expenditures
- Politics
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- Pandas for cleaning and combining tabular research data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Microsoft Power BI
**Pack 19 role action — role_task:role-task:d078:economic-adviser:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Maintain relations with local representatives**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Liaise with local authorities**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Critically test AI-generated social responses or agents in exploratory simulations** with **Scenario analysis across plausible futures**: Both are optional ways to explore a question, but they do different work. Scenario analysis compares plausible future conditions; synthetic respondents generate model-produced answers or agents for an experimental simulation. Choose by the question, label generated material as synthetic, and do not treat it as evidence of what real people think or do.
- Compare **Casevo for cognitive-agent social-simulation experiments** with **NetLogo for agent-based social simulation**: NetLogo is a general-purpose multi-agent modelling environment; Casevo is a narrower cognitive-agent workflow.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Agent-based economic modelling (Python/Mesa or another justified platform) → Casevo for cognitive-agent social-simulation experiments (conditional_prerequisite; Apply only to the CASEVO/ABM route; do not treat agent-based modelling as a prerequisite for every LLM simulation.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Agent-based modelling of social processes
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Critically test AI-generated social responses or agents in exploratory simulations
- Power BI for social-research reporting and interactive dashboards
- Economics and Applied Economic Analysis
- Understand economic choices, institutions and outcomes
- Explore economic mechanisms with computational and simulation models
- Agent-based economic modelling (Python/Mesa or another justified platform)
- Casevo for cognitive-agent social-simulation experiments
- Stata for quantitative social-science workflows
- Maintain relations with local representatives
- Economic adviser
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 20: exact screen-by-screen route and selections

**Route key:** `method-area-route:systematic-and-scoping-evidence-synthesis:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 20 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Evidence synthesis: systematic reviews and scoping reviews
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Turning ideas into observable measures is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Finding and organising research sources is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Evidence synthesis: systematic reviews and scoping reviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Organise and protect research information when a project uses data is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Evidence synthesis: systematic reviews and scoping reviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Evidence synthesis: systematic reviews and scoping reviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Evidence synthesis: systematic reviews and scoping reviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jamovi for introductory quantitative social-science analysis
- Jupyter
- MAXQDA for qualitative and mixed-methods analysis
- Python
- Scikit-learn
- Statsmodels
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 20 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 20 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 20 action — method_contribution:domain-item:systematic-and-scoping-evidence-synthesis:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **Jamovi for introductory quantitative social-science analysis**.
Leave this exact visible choice unchecked for the skip test: **Case-study and comparative-case design**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Focus groups and workshops
- Case-study and comparative-case design
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Programme evaluation and theory of change
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Turn findings into usable, transparent recommendations
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
**Exact area-stage menu for selected focus: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Describe how a programme is expected to produce change — useful and optional
- Select evaluation questions, design and credible evidence — useful and optional
- Use a quantitative analysis workflow only when the design supports it — use only when its stated condition applies; condition: Optional analysis path only when measurement, sample and design support quantitative analysis; qualitative or descriptive alternatives may fit better.
- Turn findings into usable, transparent recommendations — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- IBM SPSS for a justified social-data analysis
**Pack 20 action — Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.:**
Select this pack's exact choice(s): **Describe how a programme is expected to produce change**, **Select evaluation questions, design and credible evidence**, **Use a quantitative analysis workflow only when the design supports it**, **IBM SPSS for a justified social-data analysis**.
Follow this exact graph-reviewed order: **Describe how a programme is expected to produce change** → **Select evaluation questions, design and credible evidence** → **Use a quantitative analysis workflow only when the design supports it**.
Leave this exact visible choice unchecked for the skip test: **Turn findings into usable, transparent recommendations**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 20 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Evidence synthesis: systematic reviews and scoping reviews
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- AI-assisted annotation of social-research text, with human validation
- Jamovi for introductory quantitative social-science analysis
- Social Research and Evaluation
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 21: exact screen-by-screen route and selections

**Route key:** `method-area-route:programme-evaluation-and-theory-of-change:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 21 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Programme evaluation and theory of change
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Programme evaluation and theory of change.
- **Route context:** Turning ideas into observable measures is linked to Programme evaluation and theory of change.
- **Route context:** Finding and organising research sources is linked to Programme evaluation and theory of change.
- **Route context:** Checking reliability, validity and uncertainty is linked to Programme evaluation and theory of change.
- **Route context:** Sampling and knowing what evidence represents is linked to Programme evaluation and theory of change.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Programme evaluation and theory of change.
- **Route context:** Organise and protect research information when a project uses data is linked to Programme evaluation and theory of change.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Programme evaluation and theory of change.
- **Route context:** Keeping a clear, repeatable research record is linked to Programme evaluation and theory of change.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Programme evaluation and theory of change:**
_Useful and optional:_
- Sensitivity and robustness analysis for quantitative findings — useful edge; condition: Use sensitivity or robustness checks when a quantitative result depends on uncertain inputs, modelling choices or assumptions that could materially change the conclusion.
- Scenario analysis across plausible futures — useful edge; condition: Use scenario analysis when the question is about how a policy, programme or social system could respond to several plausible future conditions, rather than predicting one certain future.
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Count regression: Poisson and negative binomial models — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Logistic regression for binary outcomes — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Probit regression for binary outcomes — useful and optional
- Process tracing for within-case causal mechanisms — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Dedoose for collaborative qualitative and mixed-methods analysis
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- Scikit-learn
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 21 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 21 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 21 action — method_contribution:domain-item:programme-evaluation-and-theory-of-change:**
Select this pack's exact choice(s): **Probit regression for binary outcomes**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Probit regression for binary outcomes** with **Logistic regression for binary outcomes**; for this pack select **Probit regression for binary outcomes** and leave **Logistic regression for binary outcomes** unselected.
Leave this exact visible choice unchecked for the skip test: **Sensitivity and robustness analysis for quantitative findings**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Focus groups and workshops
- Case-study and comparative-case design
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Programme evaluation and theory of change
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Turn findings into usable, transparent recommendations
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
**Exact area-stage menu for selected focus: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Describe how a programme is expected to produce change — useful and optional
- Select evaluation questions, design and credible evidence — useful and optional
- Use a quantitative analysis workflow only when the design supports it — use only when its stated condition applies; condition: Optional analysis path only when measurement, sample and design support quantitative analysis; qualitative or descriptive alternatives may fit better.
- Turn findings into usable, transparent recommendations — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- IBM SPSS for a justified social-data analysis
**Pack 21 action — Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.:**
Select this pack's exact choice(s): **Describe how a programme is expected to produce change**, **Select evaluation questions, design and credible evidence**, **Use a quantitative analysis workflow only when the design supports it**, **IBM SPSS for a justified social-data analysis**.
Follow this exact graph-reviewed order: **Describe how a programme is expected to produce change** → **Select evaluation questions, design and credible evidence** → **Use a quantitative analysis workflow only when the design supports it**.
Leave this exact visible choice unchecked for the skip test: **Turn findings into usable, transparent recommendations**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 21 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Probit regression for binary outcomes** with **Logistic regression for binary outcomes**: Probit and logit are alternative link functions for a binomial model of a binary outcome. Compare fit and predicted probabilities/marginal effects rather than raw coefficient scales.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Programme evaluation and theory of change
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Probit regression for binary outcomes
- Power BI for social-research reporting and interactive dashboards
- Social Research and Evaluation
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 22: exact screen-by-screen route and selections

**Route key:** `method-area-route:psychometrics-and-scale-construction:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 22 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Psychometrics and scale construction
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Psychometrics and scale construction.
- **Route context:** Turning ideas into observable measures is linked to Psychometrics and scale construction.
- **Route context:** Finding and organising research sources is linked to Psychometrics and scale construction.
- **Route context:** Checking reliability, validity and uncertainty is linked to Psychometrics and scale construction.
- **Route context:** Sampling and knowing what evidence represents is linked to Psychometrics and scale construction.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Psychometrics and scale construction.
- **Route context:** Organise and protect research information when a project uses data is linked to Psychometrics and scale construction.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Psychometrics and scale construction.
- **Route context:** Keeping a clear, repeatable research record is linked to Psychometrics and scale construction.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Psychometrics and scale construction:**
_Useful and optional:_
- Longitudinal, panel and multilevel data — useful and optional
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- ANOVA: group, factorial and repeated-measures comparisons — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Logistic regression for binary outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Spearman rank correlation — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- Python
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 22 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 22 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 22 action — method_contribution:domain-item:psychometrics-and-scale-construction:**
Select this pack's exact choice(s): **Spearman rank correlation**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Spearman rank correlation** with **Pearson product-moment correlation**; for this pack select **Spearman rank correlation** and leave **Pearson product-moment correlation** unselected.
Leave this exact visible choice unchecked for the skip test: **Longitudinal, panel and multilevel data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 22 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Analyse behavioural data when the question requires measurement
- Adapt and check social-behaviour measures across cultural or language groups
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Analyse behavioural data when the question requires measurement**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Checking reliability, validity and uncertainty
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Operationalise, analyse and communicate behavioural measures
- R, Python, SPSS or Stata as analysis alternatives
**Tools attached to Operationalise, analyse and communicate behavioural measures (optional choices for this item):**
- R
- SPSS
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
**Exact area-stage menu for selected focus: Analyse behavioural data when the question requires measurement**
Requirement lane `useful_optional` — these are the area items for this focus:
- Operationalise, analyse and communicate behavioural measures — use only when its stated condition applies; condition: Operationalise a construct, check measure quality, analyse data using an appropriate method and explain results and limitations.
- R, Python, SPSS or Stata as analysis alternatives — use only when its stated condition applies; condition: Import a permitted dataset, clean/code variables, produce descriptive or inferential analysis and document reproducible steps in a selected tool.
Tools in this selected focus group, with their item relationship shown above:
- R
- SPSS
**Pack 22 action — Analyse behavioural data when the question requires measurement:**
Select this pack's exact choice(s): **R**, **Operationalise, analyse and communicate behavioural measures**.
Compare **R** with **SPSS**; for this pack select **R** and leave **SPSS** unselected.
Leave this exact visible choice unchecked for the skip test: **R, Python, SPSS or Stata as analysis alternatives**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Operationalise, analyse and communicate behavioural measures — compare and choose within this item context:**
- R
- SPSS
**Pack 22 action — Tools attached to Operationalise, analyse and communicate behavioural measures:**
Select this pack's exact choice(s): **R**.
Compare **R** with **SPSS**; for this pack select **R** and leave **SPSS** unselected.
Leave this exact visible choice unchecked for the skip test: **SPSS**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 22 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **R** with **SPSS**: R, Python, SPSS and Stata can each support suitable quantitative analyses, but they do not have identical procedures or workflows. Choose based on the analysis, data design, reproducibility, institutional access and the learner's goal; learning all four is not required.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Psychometrics and scale construction
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Spearman rank correlation
- Power BI for social-research reporting and interactive dashboards
- Social Behaviour and Interaction
- Analyse behavioural data when the question requires measurement
- R
- Operationalise, analyse and communicate behavioural measures
- PsychoPy
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 23: exact screen-by-screen route and selections

**Route key:** `method-area-route:longitudinal-panel-and-multilevel-data:economics-applied-analysis`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 23 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Longitudinal, panel and multilevel data
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Longitudinal, panel and multilevel data.
- **Route context:** Turning ideas into observable measures is linked to Longitudinal, panel and multilevel data.
- **Route context:** Finding and organising research sources is linked to Longitudinal, panel and multilevel data.
- **Route context:** Checking reliability, validity and uncertainty is linked to Longitudinal, panel and multilevel data.
- **Route context:** Sampling and knowing what evidence represents is linked to Longitudinal, panel and multilevel data.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Longitudinal, panel and multilevel data.
- **Route context:** Organise and protect research information when a project uses data is linked to Longitudinal, panel and multilevel data.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Longitudinal, panel and multilevel data.
- **Route context:** Keeping a clear, repeatable research record is linked to Longitudinal, panel and multilevel data.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Longitudinal, panel and multilevel data:**
_Useful and optional:_
- Sensitivity and robustness analysis for quantitative findings — useful edge; condition: Use sensitivity or robustness checks when a quantitative result depends on uncertain inputs, modelling choices or assumptions that could materially change the conclusion.
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Longitudinal, panel and multilevel data — useful and optional
- ANOVA: group, factorial and repeated-measures comparisons — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Friedman rank test for matched or blocked groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Spatial autocorrelation: Moran's I and local indicators (LISA) — useful and optional
- Spatial regression: spatial lag and spatial error models — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
- Quantitative methods (working with numbers) — use only when its stated condition applies; condition: Choose this approach when a question needs numerical measurement, counting, comparison or a statistical summary; it is an option, not a requirement for every route.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- EViews for econometric time-series analysis
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- Python
- SAS/STAT for statistical modelling and survey analysis
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 23 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 23 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 23 action — method_contribution:domain-item:longitudinal-panel-and-multilevel-data:**
Select this pack's exact choice(s): **Friedman rank test for matched or blocked groups**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Friedman rank test for matched or blocked groups** with **ANOVA: group, factorial and repeated-measures comparisons**; for this pack select **Friedman rank test for matched or blocked groups** and leave **ANOVA: group, factorial and repeated-measures comparisons** unselected.
Leave this exact visible choice unchecked for the skip test: **Sensitivity and robustness analysis for quantitative findings**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Economics and Applied Economic Analysis**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand economic choices, institutions and outcomes
**Pack 23 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Build and analyze economic evidence
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Build and analyze economic evidence**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Longitudinal, panel and multilevel data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Python
- Statsmodels
- Jupyter
- Checking reliability, validity and uncertainty
- Keeping a clear, repeatable research record
- SPSS for statistical analysis when the project calls for it
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Applied econometric analysis with assumptions and diagnostics
- Reproducible economic data analysis (R or Python; select a workflow)
- Reproducible research workflow and data documentation
- Economic inference and policy-claim discipline
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Business economics researcher** — Research economic conditions, organisations, markets or strategy; analyse relevant evidence to explain a business/economic position and communicate implications.
- **Economic adviser** — Interpret economic conditions and evidence for an organisation or decision-maker and explain possible implications, scenarios or options.
- **Economist** — Research economic issues, analyse economic/statistical data or models and explain economic patterns, forecasts or policy implications.
**Exact area-stage menu for selected focus: Build and analyze economic evidence**
Requirement lane `useful_optional` — these are the area items for this focus:
- Applied econometric analysis with assumptions and diagnostics — use only when its stated condition applies; condition: Optional applied-economics method for estimating and checking economic relationships with observed data. Introduce only for a relevant economic question; regression alone does not establish causality. The linked CORE Econ material is a worked-data learning route, not a complete econometrics qualification.
- Reproducible research workflow and data documentation — useful and optional
- Economic inference and policy-claim discipline — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- Reproducible economic data analysis (R or Python; select a workflow)
**Pack 23 action — Build and analyze economic evidence:**
Select this pack's exact choice(s): **Applied econometric analysis with assumptions and diagnostics**, **Reproducible economic data analysis (R or Python; select a workflow)**.
Leave this exact visible choice unchecked for the skip test: **Reproducible research workflow and data documentation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Economic adviser
- Economist
- Economic development coordinator
- Tax policy analyst
- Business economics researcher
- Economic policy officer
After the area-learning check, open **Business Economics Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Business Economics Researcher: Research economic conditions, organisations, markets or strategy; analyse relevant evidence to explain a business/economic position and communicate implications.**
**Role learning group 1: role_task:role-task:d078:business-economics-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Execute analytical mathematical calculations
- Financial analysis
- Financial markets
- Statistics
- Fundamental analysis
- Analyse market financial trends
- International business
- Apply statistical analysis techniques
- Management consulting
- Mathematics
- Business management principles
- Financial forecasting
- Mathematical economics
- Business analytics
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- Pandas for cleaning and combining tabular research data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Microsoft Power BI
**Pack 23 role action — role_task:role-task:d078:business-economics-researcher:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Execute analytical mathematical calculations**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Financial analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Friedman rank test for matched or blocked groups** with **ANOVA: group, factorial and repeated-measures comparisons**: For complete matched blocks with one observation per condition, a rank-based repeated comparison can be an alternative to an appropriate repeated-measures ANOVA. It does not handle every unbalanced or incomplete design.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Quantitative methods (working with numbers) → Applied econometric analysis with assumptions and diagnostics (conditional_prerequisite; Check existing knowledge; do not force repetition or require a particular software package.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Longitudinal, panel and multilevel data
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Friedman rank test for matched or blocked groups
- Power BI for social-research reporting and interactive dashboards
- Economics and Applied Economic Analysis
- Understand economic choices, institutions and outcomes
- Build and analyze economic evidence
- Applied econometric analysis with assumptions and diagnostics
- Reproducible economic data analysis (R or Python; select a workflow)
- Stata for quantitative social-science workflows
- Execute analytical mathematical calculations
- Business economics researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 24: exact screen-by-screen route and selections

**Route key:** `method-area-route:network-analysis:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 24 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Network analysis
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Network analysis.
- **Route context:** Turning ideas into observable measures is linked to Network analysis.
- **Route context:** Finding and organising research sources is linked to Network analysis.
- **Route context:** Checking reliability, validity and uncertainty is linked to Network analysis.
- **Route context:** Sampling and knowing what evidence represents is linked to Network analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Network analysis.
- **Route context:** Organise and protect research information when a project uses data is linked to Network analysis.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Network analysis.
- **Route context:** Keeping a clear, repeatable research record is linked to Network analysis.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Network analysis:**
_Useful and optional:_
- Social network analysis — useful edge; condition: Choose Social Network Analysis when the question is specifically about social ties or relationship patterns among people, groups or organisations.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Exponential-family random graph models (ERGMs) — useful and optional
- Graph concepts for network data — useful edge; condition: Show this optional preparation only after a learner chooses Network Analysis or Social Network Analysis, when graph concepts are needed to understand the chosen measure.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- R/igraph for social network analysis
- Statnet ergm for social network models
- Gephi for visualising relationship data
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 24 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 24 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 24 action — method_contribution:domain-method:network-analysis:**
Select this pack's exact choice(s): **Gephi for visualising relationship data**, **Social network analysis**.
Compare **Gephi for visualising relationship data** with **R/igraph for social network analysis**; for this pack select **Gephi for visualising relationship data** and leave **R/igraph for social network analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 24 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Understand institutions, authority and policy processes
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Understand institutions, authority and policy processes**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Case-study and comparative-case design
- Archival and historical research
- NetworkX for analysing relationship data as a graph
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Stakeholder and affected-group mapping
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Political scientist** — Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.
**Exact area-stage menu for selected focus: Understand institutions, authority and policy processes**
Requirement lane `useful_optional` — these are the area items for this focus:
- Stakeholder and affected-group mapping — use only when its stated condition applies; condition: Prepare an actor map naming interests, influence, likely effects, missing voices and engagement routes for a bounded policy question.
**Pack 24 action — Understand institutions, authority and policy processes:**
Select this pack's exact choice(s): **Stakeholder and affected-group mapping**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic development coordinator
- Tax policy analyst
- Economic policy officer
After the area-learning check, open **Political Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Political Scientist: Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.**
**Role learning group 1: role_task:role-task:d078:political-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- European political studies
- Foreign affairs
- Good governance
- Government policy
- European integration
- Social network analysis
- Political campaigning
- Good governance
- European political studies
- Politics
Role-task tools for this exact context:
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- QGIS
**Pack 24 role action — role_task:role-task:d078:political-scientist:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **European political studies**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Foreign affairs**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Gephi for visualising relationship data** with **R/igraph for social network analysis**: Gephi and R/igraph are distinct network analysis/visualisation workflows. Choose according to the analysis and communication task.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Network analysis
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Gephi for visualising relationship data
- Social network analysis
- Politics, Governance and Public Policy
- Understand institutions, authority and policy processes
- Stakeholder and affected-group mapping
- Stata for quantitative social-science workflows
- European political studies
- Political scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 25: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-computational-social-research:computational-digital-social-science`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 25 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Computational and digital social-research methods
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Computational and digital social-research methods.
- **Route context:** Turning ideas into observable measures is linked to Computational and digital social-research methods.
- **Route context:** Finding and organising research sources is linked to Computational and digital social-research methods.
- **Route context:** Checking reliability, validity and uncertainty is linked to Computational and digital social-research methods.
- **Route context:** Sampling and knowing what evidence represents is linked to Computational and digital social-research methods.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Computational and digital social-research methods.
- **Route context:** Organise and protect research information when a project uses data is linked to Computational and digital social-research methods.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Computational and digital social-research methods.
- **Route context:** Keeping a clear, repeatable research record is linked to Computational and digital social-research methods.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Computational and digital social-research methods:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Agent-based modelling of social processes — use only when its stated condition applies; condition: Use agent-based modelling when a stated theory or mechanism can be represented as interacting agents and a simulation can help explore possible patterns; simulation output is not evidence that real people will behave that way.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Critical discourse analysis (CDA) — useful and optional
- Exponential-family random graph models (ERGMs) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Natural language processing and computational text mining — useful and optional
- ODD protocol for documenting agent-based models — useful and optional
- Regularized linear regression: ridge, LASSO and elastic net — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Excel for organizing and summarising structured data
- Hugging Face Transformers for pretrained NLP models
- Jupyter
- Matplotlib for creating Python charts
- NLTK for teaching and prototyping language-data analysis
- Pandas for cleaning and combining tabular research data
- Python
- Quanteda for quantitative text analysis in R
- Scikit-learn
- SpaCy for natural-language processing
- Statnet ergm for social network models
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 25 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 25 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 25 action — method_contribution:domain-item:d078-computational-social-research:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Use AI cautiously to assist cross-source social-data harmonisation**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI to draft or improve research-data metadata, then curate and verify it**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Sociology and Social Anthropology
Open **Computational and Digital Social Science**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Translate a social question into a computational task
**Pack 25 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Use computational, digital-trace and data-intensive approaches to investigate social processes, digital technology and society, while applying social theory, research design and ethical interpretation.
- Analyse digital text or trace data only after defining the construct, platform/population scope, collection permissions and sampling limits; validate coding or model results against human-reviewed examples.
- Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Programme evaluation and theory of change
- Psychometrics and scale construction
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Finding and organising research sources
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Python
- Statsmodels
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Track data provenance, permissions and digital-research risk
- Clean and document a social-science dataset reproducibly
- Python for a social-science data workflow
- R for social-science data analysis
- Jupyter for an explained, repeatable workflow
- Pandas for cleaning and combining tabular research data
- Interpretable statistical modelling when the question and design justify it
- Agent-based modelling for a stated social mechanism
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Statistician** — Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.
**Exact area-stage menu for selected focus: Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Agent-based modelling for a stated social mechanism — useful and optional
- Track data provenance, permissions and digital-research risk — useful and optional
- Clean and document a social-science dataset reproducibly — useful and optional
- Interpretable statistical modelling when the question and design justify it — use only when its stated condition applies; condition: Optional quantitative route; requires suitable design, assumptions, diagnostics and interpretation, not code alone.
Tools in this selected focus group, with their item relationship shown above:
- Python for a social-science data workflow
- R for social-science data analysis
- Jupyter for an explained, repeatable workflow
- Pandas for cleaning and combining tabular research data
**Pack 25 action — Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits.:**
Select this pack's exact choice(s): **Clean and document a social-science dataset reproducibly**, **Interpretable statistical modelling when the question and design justify it**, **R for social-science data analysis**.
Follow this exact graph-reviewed order: **Clean and document a social-science dataset reproducibly** → **Interpretable statistical modelling when the question and design justify it**.
Compare **R for social-science data analysis** with **Python for a social-science data workflow**; for this pack select **R for social-science data analysis** and leave **Python for a social-science data workflow** unselected.
Leave this exact visible choice unchecked for the skip test: **Agent-based modelling for a stated social mechanism**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
After the area-learning check, open **Statistician** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Statistician: Plan or apply statistical methods to collect, organise, analyse and interpret numerical data, then explain what estimates and uncertainty support.**
**Role learning group 1: role_task:role-task:d078:statistician**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Market research
- Marketing analytics
- Mathematical modelling
- Social network analysis
- Algorithms
- Biometrics
- Computer simulation
- Multidisciplinary research
Role-task tools for this exact context:
- Pandas for cleaning and combining tabular research data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Jupyter Notebook
**Pack 25 role action — role_task:role-task:d078:statistician:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Market research**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Marketing analytics**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **R for social-science data analysis** with **Python for a social-science data workflow**: R and Python are two programming workflows that can support social-science data analysis. Choose the one that fits the task, available skills and reproducibility needs; learning both is optional, not a required sequence.
- Follow these reviewed route order relationships:
- Clean and document a social-science dataset reproducibly → Interpretable statistical modelling when the question and design justify it (workflow; Use this order when the selected route fits a statistical model to a dataset; cleaning and model interpretation can be taught together.)
- Translate a social question into a computational task → Track data provenance, permissions and digital-research risk (workflow; Before accessing, collecting, or reusing digital data for a computational question, check where it came from, whether the planned use is permitted, and what privacy or harm risks apply. This safeguard is specific to the project.)
- Define the construct, platform scope and sampling limits of digital traces → Analyse digital text with human validation and error reporting (workflow; For a digital-text classification task, define what the text represents, which platform or records are in scope, and how the sample was selected before making classification claims. Keep a human or non-computational alternative available when classification is not suitable.)
- Define the construct, platform scope and sampling limits of digital traces → Analyse relationships as networks when ties are the evidence (workflow; When using network analysis, define what counts as a node and a relationship, and which records are included, before interpreting network measures. You may learn the design and analysis concepts together.)
- Define the construct, platform scope and sampling limits of digital traces → Predict text only for a defined social question, with validation (workflow; For predictive text work, define the target and the records in scope before fitting a model, then validate it on data that did not train the model. Skip prediction when the question does not call for it.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Computational and digital social-research methods
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Stata for quantitative social-science workflows
- Use AI cautiously to assist cross-source social-data harmonisation
- Computational and Digital Social Science
- Translate a social question into a computational task
- Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits.
- Clean and document a social-science dataset reproducibly
- Interpretable statistical modelling when the question and design justify it
- R for social-science data analysis
- Market research
- Statistician
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 26: exact screen-by-screen route and selections

**Route key:** `participatory-component-route:d078-observation-ethnography:area:human-geography-population`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 26 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Participatory and action research
- Observation and ethnographic approaches
After those components are selected, choose **Choose evidence methods with participants** (`combo:participatory-method-choice`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Participatory and action research, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Participatory and action research, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Observation and ethnographic approaches:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Observation and ethnographic approaches, Participatory and action research:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Participatory and action research:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ODK for offline-capable field data collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 26 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 26 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 26 action — method_contribution:domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **ATLAS.ti for qualitative data coding and retrieval**.
Leave this exact visible choice unchecked for the skip test: **QualCoder for open-source qualitative analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 26 action — method_contribution:domain-item:d078-observation-ethnography+domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Focus groups and workshops**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 26 action — method_contribution:domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **ODK for offline-capable field data collection**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Human Geography and Population Studies**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Spatial patterns, place and scale
**Pack 26 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- R for statistical computing and data analysis
- Ethics for AI-assisted and digital-trace research
- Python
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- QGIS for a human-geography spatial workflow
- Explain spatial patterns without overclaiming
- Geographical random forest for spatially varying prediction
**Tools attached to Spatial analysis and map-based comparison (optional choices for this item):**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Geographer** — Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.
- **Demographer** — Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.
**Exact area-stage menu for selected focus: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Spatial data provenance, geographic units and scale — use only when its stated condition applies; condition: Use when geographic units, coverage, reference period or map scale affect interpretation; inspect data access and anonymisation.
- Spatial analysis and map-based comparison — use only when its stated condition applies; condition: Optional method for questions where spatial pattern or distance is relevant; maps do not establish causation.
- Explain spatial patterns without overclaiming — use only when its stated condition applies; condition: Use when explaining a mapped pattern; state data, scale and uncertainty limits and avoid causal overclaiming.
- Geographical random forest for spatially varying prediction — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- QGIS for a human-geography spatial workflow
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
**Pack 26 action — Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.:**
Select this pack's exact choice(s): **Spatial data provenance, geographic units and scale**, **Spatial analysis and map-based comparison**, **GeoDa**.
Follow this exact graph-reviewed order: **Spatial data provenance, geographic units and scale** → **Spatial analysis and map-based comparison**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Explain spatial patterns without overclaiming**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Spatial analysis and map-based comparison — compare and choose within this item context:**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Pack 26 action — Tools attached to Spatial analysis and map-based comparison:**
Select this pack's exact choice(s): **GeoDa**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **GeoPandas**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Geographer
- Demographer
After the area-learning check, open **Geographer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Geographer: Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.**
**Role learning group 1: role_task:role-task:d078:geographer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Geographic information systems
- Geology
- Scientific modelling
- Surveying
- Urban planning
- Spatial planning
- Cartography
Role-task tools for this exact context:
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
- QGIS
**Pack 26 role action — role_task:role-task:d078:geographer:**
Select this pack's exact choice(s): **GeoDa**, **Geographic information systems**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Geology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **GeoDa** with **PySAL esda**: Both support exploratory spatial statistics such as spatial autocorrelation; compare interface, workflow and analytic needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **QGIS** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **QGIS** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoDa** with **GeoPandas**: For this role task, Python with GeoPandas is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **QGIS**: For this role task, QGIS is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **ArcGIS Spatial Analyst** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Spatial data provenance, geographic units and scale → Spatial analysis and map-based comparison (workflow; When the chosen task uses mapped or spatially aggregated data, check the source, geographic unit, and scale before interpreting the spatial analysis. You may learn the concepts together.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Participatory and action research
- Observation and ethnographic approaches
- Choose evidence methods with participants
- Finding and organising research sources
- Keeping a clear, repeatable research record
- ATLAS.ti for qualitative data coding and retrieval
- Taguette for highlighting and coding documents
- Focus groups and workshops
- ODK for offline-capable field data collection
- Human Geography and Population Studies
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- GeoDa
- Geographic information systems
- Geographer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 27: exact screen-by-screen route and selections

**Route key:** `combo:exploratory-sequential:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 27 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Qualitative methods (working with words, observations and meaning)
- Surveys and questionnaire design
After those components are selected, choose **Explore first, measure next** (`combo:exploratory-sequential`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- **Route context:** Finding and organising research sources is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- **Route context:** Sampling and knowing what evidence represents is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- **Route context:** Keeping a clear, repeatable research record is linked to Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Qualitative methods (working with words, observations and meaning):**
_Useful and optional:_
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Critical discourse analysis (CDA) — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Scikit-learn
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Qualitative methods (working with words, observations and meaning), Surveys and questionnaire design:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Find and assess existing social data — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Statsmodels
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 27 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 27 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 27 action — method_contribution:domain-item:d078-qualitative-approach:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Archival and historical research**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 27 action — method_contribution:domain-item:d078-qualitative-approach+domain-item:d078-survey-method:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **Statsmodels**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 27 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 27 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
- Design or interpret a political-opinion survey by defining the target population, question wording, sampling and mode, and explaining how nonresponse and measurement affect conclusions.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Archival and historical research
- Experiments, quasi-experiments and causal inference
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- Keeping a clear, repeatable research record
- Finding and organising research sources
- NVivo for organizing and coding substantial qualitative material
- Statsmodels
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Policy evidence review and options appraisal
- Policy brief and evidence communication
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Economic policy officer** — Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.
- **Political scientist** — Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.
- **Tax policy analyst** — Analyse tax rules, fiscal data or policy proposals and estimate or explain possible revenue, distributional and administrative implications.
**Exact area-stage menu for selected focus: Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Policy evidence review and options appraisal — use only when its stated condition applies; condition: Summarize what is known, assess source quality and applicability, identify evidence gaps, and compare feasible options without presenting the review as a complete systematic review unless its protocol warrants that label.
- Policy brief and evidence communication — use only when its stated condition applies; condition: Turn an evidence review into a short brief with issue, evidence, options, trade-offs, recommendation conditions and references.
**Pack 27 action — Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.:**
Select this pack's exact choice(s): **Policy evidence review and options appraisal**.
Leave this exact visible choice unchecked for the skip test: **Policy brief and evidence communication**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic development coordinator
- Tax policy analyst
- Economic policy officer
After the area-learning check, open **Tax Policy Analyst** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Tax Policy Analyst: Analyse tax rules, fiscal data or policy proposals and estimate or explain possible revenue, distributional and administrative implications.**
**Role learning group 1: role_task:role-task:d078:tax-policy-analyst**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Fraud detection
- Business analysis
- Company policies
- Develop organisational policies
- International business
- Financial forecasting
- Organisational policies
- Public finance
- Strategic planning
- Tax legislation
- Accounting techniques
- Audit techniques
- Bookkeeping regulations
- Budgetary principles
- Cadastral taxation
- Politics
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- Pandas for cleaning and combining tabular research data
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Microsoft Power BI
**Pack 27 role action — role_task:role-task:d078:tax-policy-analyst:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **Fraud detection**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Business analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **Stata for quantitative social-science workflows**: For this role task, Stata is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Pandas for cleaning and combining tabular research data** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Qualitative methods (working with words, observations and meaning)
- Surveys and questionnaire design
- Explore first, measure next
- Finding and organising research sources
- Keeping a clear, repeatable research record
- MAXQDA for qualitative and mixed-methods analysis
- Archival and historical research
- AI-assisted annotation of social-research text, with human validation
- Statsmodels
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- Politics, Governance and Public Policy
- Political institutions, public authority and policy process
- Turn a governance or public-policy question into a bounded evidence review: identify institutions and affected groups, compare evidence and options, then state a reasoned finding with uncertainty and trade-offs.
- Policy evidence review and options appraisal
- Stata for quantitative social-science workflows
- Fraud detection
- Tax policy analyst
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 28: exact screen-by-screen route and selections

**Route key:** `combo:focus-group-to-survey:human-geography-population`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 28 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Focus groups and workshops
- Surveys and questionnaire design
After those components are selected, choose **Use group discussion to shape a survey** (`combo:focus-group-to-survey`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Focus groups and workshops, Surveys and questionnaire design.
- **Route context:** Finding and organising research sources is linked to Focus groups and workshops, Surveys and questionnaire design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Focus groups and workshops, Surveys and questionnaire design.
- **Route context:** Sampling and knowing what evidence represents is linked to Focus groups and workshops, Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Focus groups and workshops, Surveys and questionnaire design.
- **Route context:** Keeping a clear, repeatable research record is linked to Focus groups and workshops, Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Find and assess existing social data — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design, Focus groups and workshops:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Focus groups and workshops:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 28 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 28 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 28 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 28 action — method_contribution:domain-item:d078-survey-method+domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 28 action — method_contribution:domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Focus groups and workshops**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Human Geography and Population Studies**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Spatial patterns, place and scale
**Pack 28 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Measure and explain population change using fertility, mortality and migration concepts, checking source coverage and assumptions before comparing estimates or projections.
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- R for statistical computing and data analysis
- Ethics for AI-assisted and digital-trace research
- Python
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- QGIS for a human-geography spatial workflow
- Explain spatial patterns without overclaiming
- Geographical random forest for spatially varying prediction
**Tools attached to Spatial analysis and map-based comparison (optional choices for this item):**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Geographer** — Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.
- **Demographer** — Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.
**Exact area-stage menu for selected focus: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Spatial data provenance, geographic units and scale — use only when its stated condition applies; condition: Use when geographic units, coverage, reference period or map scale affect interpretation; inspect data access and anonymisation.
- Spatial analysis and map-based comparison — use only when its stated condition applies; condition: Optional method for questions where spatial pattern or distance is relevant; maps do not establish causation.
- Explain spatial patterns without overclaiming — use only when its stated condition applies; condition: Use when explaining a mapped pattern; state data, scale and uncertainty limits and avoid causal overclaiming.
- Geographical random forest for spatially varying prediction — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- QGIS for a human-geography spatial workflow
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
**Pack 28 action — Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.:**
Select this pack's exact choice(s): **Spatial data provenance, geographic units and scale**, **Spatial analysis and map-based comparison**, **GeoDa**.
Follow this exact graph-reviewed order: **Spatial data provenance, geographic units and scale** → **Spatial analysis and map-based comparison**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Explain spatial patterns without overclaiming**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Spatial analysis and map-based comparison — compare and choose within this item context:**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Pack 28 action — Tools attached to Spatial analysis and map-based comparison:**
Select this pack's exact choice(s): **GeoDa**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **GeoPandas**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Geographer
- Demographer
After the area-learning check, open **Geographer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Geographer: Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.**
**Role learning group 1: role_task:role-task:d078:geographer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Geographic information systems
- Geology
- Scientific modelling
- Surveying
- Urban planning
- Spatial planning
- Cartography
Role-task tools for this exact context:
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
- QGIS
**Pack 28 role action — role_task:role-task:d078:geographer:**
Select this pack's exact choice(s): **GeoDa**, **Geographic information systems**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Geology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **GeoDa** with **PySAL esda**: Both support exploratory spatial statistics such as spatial autocorrelation; compare interface, workflow and analytic needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **QGIS** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **QGIS** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoDa** with **GeoPandas**: For this role task, Python with GeoPandas is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **QGIS**: For this role task, QGIS is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **ArcGIS Spatial Analyst** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- Follow these reviewed route order relationships:
- Population measures and demographic change → Interpret migration and urbanisation patterns (workflow; Use this order for demographic questions where measures are needed to interpret migration, urbanisation or population change; it is not required for every human-geography task.)
- Appraise census, survey and administrative population data → Population measures and demographic change (workflow; When deriving a population measure from a census, survey, or administrative source, first check how that source was collected, defined, and covered. This is a task workflow, not a requirement to take a separate course first.)
- Spatial data provenance, geographic units and scale → Spatial analysis and map-based comparison (workflow; When the chosen task uses mapped or spatially aggregated data, check the source, geographic unit, and scale before interpreting the spatial analysis. You may learn the concepts together.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Focus groups and workshops
- Surveys and questionnaire design
- Use group discussion to shape a survey
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- AI-assisted annotation of social-research text, with human validation
- MAXQDA for qualitative and mixed-methods analysis
- Human Geography and Population Studies
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- GeoDa
- Geographic information systems
- Geographer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 29: exact screen-by-screen route and selections

**Route key:** `combo:survey-followup-focus-group:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 29 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Surveys and questionnaire design
- Focus groups and workshops
After those components are selected, choose **Use group discussion to interpret survey findings** (`combo:survey-followup-focus-group`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Surveys and questionnaire design, Focus groups and workshops.
- **Route context:** Finding and organising research sources is linked to Surveys and questionnaire design, Focus groups and workshops.
- **Route context:** Checking reliability, validity and uncertainty is linked to Surveys and questionnaire design, Focus groups and workshops.
- **Route context:** Sampling and knowing what evidence represents is linked to Surveys and questionnaire design, Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Surveys and questionnaire design, Focus groups and workshops.
- **Route context:** Keeping a clear, repeatable research record is linked to Surveys and questionnaire design, Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Experiments, quasi-experiments and causal inference — useful and optional
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Find and assess existing social data — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- Jamovi for introductory quantitative social-science analysis
- JASP for graphical statistical analysis
- Jupyter
- ODK for offline-capable field data collection
- Python
- Qualtrics for online survey design and response management
- R mirt package for item response theory
- R psych package for reliability and factor analysis
- SAS/STAT for statistical modelling and survey analysis
- Scikit-learn
- Statsmodels
- KoboToolbox for electronic form collection
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design, Focus groups and workshops:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Longitudinal, panel and multilevel data — useful and optional
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Focus groups and workshops:**
_Useful and optional:_
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 29 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 29 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 29 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Power BI for social-research reporting and interactive dashboards**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Use AI cautiously to assist cross-source social-data harmonisation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 29 action — method_contribution:domain-item:d078-survey-method+domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**.
Leave this exact visible choice unchecked for the skip test: **Longitudinal, panel and multilevel data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 29 action — method_contribution:domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **Case-study and comparative-case design**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 29 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.
- Examine how identity, group membership, social context or institutions relate to attitudes and participation, comparing appropriate evidence and alternative explanations.
- Use interviews, observation or documents to understand interaction
- Analyse behavioural data when the question requires measurement
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Piloting questions before fieldwork
- Experiments, quasi-experiments and causal inference
- Evidence synthesis: systematic reviews and scoping reviews
- Keeping a clear, repeatable research record
- Finding and organising research sources
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Behavioural research design and measurement
- Ethical, cultural and reflexive judgement
**Tools attached to Behavioural research design and measurement (optional choices for this item):**
- LimeSurvey
- PsyToolkit
- PsychoPy
- OpenSesame
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
**Exact area-stage menu for selected focus: Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Ethical, cultural and reflexive judgement — use only when its stated condition applies; condition: Identify power, cultural assumptions, potential harm, consent/privacy needs and how researcher position may affect questions and interpretation.
- Behavioural research design and measurement — use only when its stated condition applies; condition: Specify question, population, constructs, design, measures, analysis, ethics and what conclusions the design permits.
Tools in this selected focus group, with their item relationship shown above:
- LimeSurvey
- OpenSesame
- PsychoPy
- PsyToolkit
**Pack 29 action — Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.:**
Select this pack's exact choice(s): **PsychoPy**, **Ethical, cultural and reflexive judgement**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Behavioural research design and measurement**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Behavioural research design and measurement — compare and choose within this item context:**
- LimeSurvey
- PsyToolkit
- PsychoPy
- OpenSesame
**Pack 29 action — Tools attached to Behavioural research design and measurement:**
Select this pack's exact choice(s): **PsychoPy**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **LimeSurvey**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 29 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **LimeSurvey** with **Qualtrics for online survey design and response management**: Both can implement online surveys; deployment, respondent management, privacy and institutional access affect fit.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Surveys and questionnaire design
- Focus groups and workshops
- Use group discussion to interpret survey findings
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Fisher's exact test for categorical counts
- Power BI for social-research reporting and interactive dashboards
- AI-assisted annotation of social-research text, with human validation
- MAXQDA for qualitative and mixed-methods analysis
- Case-study and comparative-case design
- Social Behaviour and Interaction
- Social-behavioural concepts and construct meaning
- Study a defined behaviour or social-psychological process by selecting suitable measures and an observational, survey, interview or experimental design; evaluate reliability, validity and ethical limits.
- PsychoPy
- Ethical, cultural and reflexive judgement
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 30: exact screen-by-screen route and selections

**Route key:** `combo:case-study-multiple-sources:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 30 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Case-study and comparative-case design
- Interviews
- Document and content analysis
- Observation and ethnographic approaches
After those components are selected, choose **Build a case study from complementary evidence sources** (`combo:case-study-multiple-sources`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design:**
_Useful and optional:_
- Process tracing for within-case causal mechanisms — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Document and content analysis:**
_Useful and optional:_
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Find and assess existing social data — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Document and content analysis, Interviews, Observation and ethnographic approaches:**
_Useful and optional:_
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jupyter
- Python
- Scikit-learn
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Interviews:**
_Useful and optional:_
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jamovi for introductory quantitative social-science analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Critical discourse analysis (CDA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Hugging Face Transformers for pretrained NLP models
- NLTK for teaching and prototyping language-data analysis
- Quanteda for quantitative text analysis in R
- SpaCy for natural-language processing
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis, Interviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- MAXQDA for qualitative and mixed-methods analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis, Interviews, Observation and ethnographic approaches:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Dedoose for collaborative qualitative and mixed-methods analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Observation and ethnographic approaches:**
_Useful and optional:_
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 30 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:case-study-and-comparative-case-design:**
Select this pack's exact choice(s): **Process tracing for within-case causal mechanisms**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **Investigate how AI systems affect people, groups and institutions**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-document-analysis+domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Archival and historical research**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Case-study and comparative-case design**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-interviews:**
Select this pack's exact choice(s): **Programme evaluation and theory of change**, **Jamovi for introductory quantitative social-science analysis**.
Leave this exact visible choice unchecked for the skip test: **Evidence synthesis: systematic reviews and scoping reviews**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **Use AI cautiously to assist cross-source social-data harmonisation**, **Hugging Face Transformers for pretrained NLP models**.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:d078-document-analysis+domain-item:d078-interviews:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **MAXQDA for qualitative and mixed-methods analysis**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:d078-document-analysis+domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **ATLAS.ti for qualitative data coding and retrieval**.
Leave this exact visible choice unchecked for the skip test: **QualCoder for open-source qualitative analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **Interpretative phenomenological analysis (IPA)**, **Dedoose for collaborative qualitative and mixed-methods analysis**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 30 action — method_contribution:domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **Conversation analysis (CA) of talk-in-interaction**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Focus groups and workshops
- Case-study and comparative-case design
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Programme evaluation and theory of change
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Turn findings into usable, transparent recommendations
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
**Exact area-stage menu for selected focus: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Describe how a programme is expected to produce change — useful and optional
- Select evaluation questions, design and credible evidence — useful and optional
- Use a quantitative analysis workflow only when the design supports it — use only when its stated condition applies; condition: Optional analysis path only when measurement, sample and design support quantitative analysis; qualitative or descriptive alternatives may fit better.
- Turn findings into usable, transparent recommendations — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- IBM SPSS for a justified social-data analysis
**Pack 30 action — Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.:**
Select this pack's exact choice(s): **Describe how a programme is expected to produce change**, **Select evaluation questions, design and credible evidence**, **Use a quantitative analysis workflow only when the design supports it**, **IBM SPSS for a justified social-data analysis**.
Follow this exact graph-reviewed order: **Describe how a programme is expected to produce change** → **Select evaluation questions, design and credible evidence** → **Use a quantitative analysis workflow only when the design supports it**.
Leave this exact visible choice unchecked for the skip test: **Turn findings into usable, transparent recommendations**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 30 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Document and content analysis** with **Interviews**: Documents, interviews, surveys and observation provide different kinds of evidence. A learner can compare them as possible routes, or combine them when the question and design justify using more than one.
- Compare **Document and content analysis** with **Observation and ethnographic approaches**: Documents, interviews, surveys and observation provide different kinds of evidence. A learner can compare them as possible routes, or combine them when the question and design justify using more than one.
- Compare **Observation and ethnographic approaches** with **Interviews**: Observation, surveys and interviews answer questions with different evidence. They are comparison choices, not mutually exclusive requirements; combine them only when the research design explains how they work together.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Case-study and comparative-case design
- Interviews
- Document and content analysis
- Observation and ethnographic approaches
- Build a case study from complementary evidence sources
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Process tracing for within-case causal mechanisms
- Investigate how AI systems affect people, groups and institutions
- Taguette for highlighting and coding documents
- Archival and historical research
- Programme evaluation and theory of change
- Jamovi for introductory quantitative social-science analysis
- Use AI cautiously to assist cross-source social-data harmonisation
- Hugging Face Transformers for pretrained NLP models
- AI-assisted annotation of social-research text, with human validation
- MAXQDA for qualitative and mixed-methods analysis
- ATLAS.ti for qualitative data coding and retrieval
- Interpretative phenomenological analysis (IPA)
- Dedoose for collaborative qualitative and mixed-methods analysis
- Conversation analysis (CA) of talk-in-interaction
- Social Research and Evaluation
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 31: exact screen-by-screen route and selections

**Route key:** `combo:document-and-interview-elicitation:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 31 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Document and content analysis
- Interviews
After those components are selected, choose **Use documents to support an interview** (`combo:document-and-interview-elicitation`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Document and content analysis, Interviews.
- **Route context:** Finding and organising research sources is linked to Document and content analysis, Interviews.
- **Route context:** Checking reliability, validity and uncertainty is linked to Document and content analysis, Interviews.
- **Route context:** Sampling and knowing what evidence represents is linked to Document and content analysis, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Document and content analysis, Interviews.
- **Route context:** Keeping a clear, repeatable research record is linked to Document and content analysis, Interviews.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Critical discourse analysis (CDA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
- Find and assess existing social data — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Hugging Face Transformers for pretrained NLP models
- NLTK for teaching and prototyping language-data analysis
- Python
- Quanteda for quantitative text analysis in R
- Scikit-learn
- SpaCy for natural-language processing
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis, Interviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Dedoose for collaborative qualitative and mixed-methods analysis
- KoboToolbox for electronic form collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 31 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 31 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 31 action — method_contribution:domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **Use AI cautiously to assist cross-source social-data harmonisation**, **Hugging Face Transformers for pretrained NLP models**.
Leave this exact visible choice unchecked for the skip test: **Investigate how AI systems affect people, groups and institutions**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 31 action — method_contribution:domain-item:d078-document-analysis+domain-item:d078-interviews:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 31 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **Focus groups and workshops**, **Dedoose for collaborative qualitative and mixed-methods analysis**.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 31 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Gather situated evidence through fieldwork
- Interpret qualitative and mixed-method evidence
- Analyze existing qualitative, documentary, and archival evidence
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
- Plan and conduct a qualitative interview to understand how people describe an experience, relationship or institution; record consent and context, then preserve a traceable account for analysis.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Python
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Thematic/framework analysis with an auditable codebook
- Reflexive, auditable interpretation
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Criminologist** — Investigate social and psychological conditions related to crime and justice; compare evidence about patterns and possible responses without inferring individual guilt or clinical diagnosis.
- **Sociologist** — Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.
- **Media scientist** — Study how media forms, institutions and use relate to society; document media practices or audience responses and interpret their social significance.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Thematic/framework analysis with an auditable codebook — useful and optional
- Reflexive, auditable interpretation — useful and optional
**Pack 31 action — Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.:**
Select this pack's exact choice(s): **Thematic/framework analysis with an auditable codebook**.
Leave this exact visible choice unchecked for the skip test: **Reflexive, auditable interpretation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Media Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Media Scientist: Study how media forms, institutions and use relate to society; document media practices or audience responses and interpret their social significance.**
**Role learning group 1: role_task:role-task:d078:media-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Project management
- History of literature
- Literature
- Communication studies
- History
- Media law
- Media studies
- Interview techniques
- Types of media
- Journalism
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- R for statistical computing and data analysis
- Media Cloud
- YouTube Data API
**Pack 31 role action — role_task:role-task:d078:media-scientist:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Project management**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **History of literature**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Document and content analysis** with **Interviews**: Documents, interviews, surveys and observation provide different kinds of evidence. A learner can compare them as possible routes, or combine them when the question and design justify using more than one.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Document and content analysis
- Interviews
- Use documents to support an interview
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Use AI cautiously to assist cross-source social-data harmonisation
- Hugging Face Transformers for pretrained NLP models
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Focus groups and workshops
- Dedoose for collaborative qualitative and mixed-methods analysis
- Sociology and Social Anthropology
- Understand social structures, culture and social change
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
- Thematic/framework analysis with an auditable codebook
- Taguette for highlighting and coding documents
- Project management
- Media scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 32: exact screen-by-screen route and selections

**Route key:** `participatory-component-route:focus-groups-and-workshops:area:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 32 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Participatory and action research
- Focus groups and workshops
After those components are selected, choose **Choose evidence methods with participants** (`combo:participatory-method-choice`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Participatory and action research, Focus groups and workshops.
- **Route context:** Finding and organising research sources is linked to Participatory and action research, Focus groups and workshops.
- **Route context:** Checking reliability, validity and uncertainty is linked to Participatory and action research, Focus groups and workshops.
- **Route context:** Sampling and knowing what evidence represents is linked to Participatory and action research, Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Participatory and action research, Focus groups and workshops.
- **Route context:** Keeping a clear, repeatable research record is linked to Participatory and action research, Focus groups and workshops.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Focus groups and workshops:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- MAXQDA for qualitative and mixed-methods analysis
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Focus groups and workshops, Participatory and action research:**
_Useful and optional:_
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Participatory and action research:**
_Useful and optional:_
- Experiments, quasi-experiments and causal inference — useful and optional
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ODK for offline-capable field data collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 32 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 32 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 32 action — method_contribution:domain-item:focus-groups-and-workshops:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Interpretative phenomenological analysis (IPA)**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 32 action — method_contribution:domain-item:focus-groups-and-workshops+domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Case-study and comparative-case design**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 32 action — method_contribution:domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Experiments, quasi-experiments and causal inference**, **ODK for offline-capable field data collection**.
Leave this exact visible choice unchecked for the skip test: **Programme evaluation and theory of change**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 32 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Diagnose behavioural barriers and co-design, test and refine an intervention
- Examine how identity, group membership, social context or institutions relate to attitudes and participation, comparing appropriate evidence and alternative explanations.
- Use interviews, observation or documents to understand interaction
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Use interviews, observation or documents to understand interaction**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Discourse and conversation analysis
- Participatory and action research
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Qualitative interview, observation and document inquiry
- NVivo or Taguette for qualitative coding
**Tools attached to Qualitative interview, observation and document inquiry (optional choices for this item):**
- NVivo
- Taguette
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Use interviews, observation or documents to understand interaction**
Requirement lane `useful_optional` — these are the area items for this focus:
- Qualitative interview, observation and document inquiry — use only when its stated condition applies; condition: Plan and conduct ethical interviews/observation/document analysis, preserve context, code material and report evidence-backed themes and counterexamples.
Tools in this selected focus group, with their item relationship shown above:
- NVivo or Taguette for qualitative coding
- NVivo
- Taguette
**Pack 32 action — Use interviews, observation or documents to understand interaction:**
Select this pack's exact choice(s): **NVivo**, **Qualitative interview, observation and document inquiry**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **NVivo or Taguette for qualitative coding**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Qualitative interview, observation and document inquiry — compare and choose within this item context:**
- NVivo
- Taguette
**Pack 32 action — Tools attached to Qualitative interview, observation and document inquiry:**
Select this pack's exact choice(s): **NVivo**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **Taguette**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Behavioural Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Behavioural Scientist: Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.**
**Role learning group 1: role_task:role-task:d078:behavioural-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Experimental psychology
- Anthropology
- Quantitative analysis
- Applied zoology
- Biology
- Multidisciplinary research
Role-task tools for this exact context:
- OpenSesame
- PsychoPy
- PsyToolkit
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
**Pack 32 role action — role_task:role-task:d078:behavioural-scientist:**
Select this pack's exact choice(s): **PsychoPy**, **Experimental psychology**.
Compare **PsychoPy** with **OpenSesame**; for this pack select **PsychoPy** and leave **OpenSesame** unselected.
Leave this exact visible choice unchecked for the skip test: **Anthropology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **PsychoPy** with **OpenSesame**: Both build behavioural experiments; compare required components, online runtime and hardware support.
- Compare **PsychoPy** with **PsyToolkit**: Both support behavioural experiment workflows; compare the required design and online/offline constraints.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **OpenSesame** with **PsyToolkit**: For this role task, PsyToolkit is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **NVivo** with **Taguette**: Both support qualitative coding, but their workflows differ: Taguette focuses on highlighting and tagging text documents, while NVivo provides a broader set of coding workflows, including manual and automatic coding into thematic nodes. Choose by the material you need to handle, project scale, collaboration needs, access and licensing; neither tool decides what a code means or replaces interpretation.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Participatory and action research
- Focus groups and workshops
- Choose evidence methods with participants
- Finding and organising research sources
- Keeping a clear, repeatable research record
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Taguette for highlighting and coding documents
- Case-study and comparative-case design
- Experiments, quasi-experiments and causal inference
- ODK for offline-capable field data collection
- Social Behaviour and Interaction
- Use interviews, observation or documents to understand interaction
- NVivo
- Qualitative interview, observation and document inquiry
- PsychoPy
- Experimental psychology
- Behavioural scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 33: exact screen-by-screen route and selections

**Route key:** `participatory-component-route:d078-survey-method:area:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 33 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Participatory and action research
- Surveys and questionnaire design
After those components are selected, choose **Choose evidence methods with participants** (`combo:participatory-method-choice`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Participatory and action research, Surveys and questionnaire design.
- **Route context:** Finding and organising research sources is linked to Participatory and action research, Surveys and questionnaire design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Participatory and action research, Surveys and questionnaire design.
- **Route context:** Sampling and knowing what evidence represents is linked to Participatory and action research, Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Participatory and action research, Surveys and questionnaire design.
- **Route context:** Keeping a clear, repeatable research record is linked to Participatory and action research, Surveys and questionnaire design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design:**
_Useful and optional:_
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Use AI to draft or improve research-data metadata, then curate and verify it — optional; condition: Optional experimental support for drafting or reviewing metadata. A human curator checks every field against the source and repository schema.
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Find and assess existing social data — useful and optional
- Barnard's unconditional exact test for 2×2 tables — useful and optional
- Boschloo's unconditional exact test for 2×2 tables — useful and optional
- Chi-square tests for categorical counts and association — useful and optional
- Confirmatory factor analysis (CFA) — useful and optional
- Count regression: Poisson and negative binomial models — useful and optional
- Exploratory factor analysis (EFA) — useful and optional
- Fisher's exact test for categorical counts — useful and optional
- Item response theory (IRT) and differential item functioning — useful and optional
- Kendall rank correlation — useful and optional
- Kruskal–Wallis rank test for independent groups — useful and optional
- Simple and multiple linear regression (ordinary least squares) — useful and optional
- Machine learning for survey nonresponse adjustment — useful and optional
- Multinomial logistic regression for unordered categorical outcomes — useful and optional
- Ordinal regression for ordered categorical outcomes — useful and optional
- Pearson product-moment correlation — useful and optional
- Probit regression for binary outcomes — useful and optional
- Scale reliability estimation: alpha, omega and alternatives — useful and optional
- Spearman rank correlation — useful and optional
- One-sample, independent-samples and paired t-tests — useful and optional
- Wilcoxon rank-sum and signed-rank tests — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jamovi for introductory quantitative social-science analysis
- Python
- Statsmodels
- KoboToolbox for electronic form collection
- Power BI for social-research reporting and interactive dashboards
- Tableau for social-research visualisation and dashboards
- JASP for graphical statistical analysis
- SAS/STAT for statistical modelling and survey analysis
- Qualtrics for online survey design and response management
- R psych package for reliability and factor analysis
- R mirt package for item response theory
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Surveys and questionnaire design, Participatory and action research:**
_Useful and optional:_
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ODK for offline-capable field data collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Participatory and action research:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 33 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 33 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 33 action — method_contribution:domain-item:d078-survey-method:**
Select this pack's exact choice(s): **Fisher's exact test for categorical counts**, **Jamovi for introductory quantitative social-science analysis**.
Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**; for this pack select **Fisher's exact test for categorical counts** and leave **Chi-square tests for categorical counts and association** unselected.
Leave this exact visible choice unchecked for the skip test: **Piloting questions before fieldwork**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 33 action — method_contribution:domain-item:d078-survey-method+domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Organise and protect research information when a project uses data**, **ODK for offline-capable field data collection**.
Leave this exact visible choice unchecked for the skip test: **Plan research responsibly when people or sensitive data are involved**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 33 action — method_contribution:domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Focus groups and workshops**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 33 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Design a decision-linked citizen participation process
- Use community evidence and public records in local service oversight
- Design or interpret a political-opinion survey by defining the target population, question wording, sampling and mode, and explaining how nonresponse and measurement affect conclusions.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Design a decision-linked citizen participation process**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Participatory and action research
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Plan inclusive participation and close the feedback loop
- Design, deliver and review a citizen participation process
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Economic development coordinator** — Coordinate evidence-informed economic-development initiatives by analysing local conditions, convening partners and tracking implementation or outcomes.
**Exact area-stage menu for selected focus: Design a decision-linked citizen participation process**
Requirement lane `useful_optional` — these are the area items for this focus:
- Plan inclusive participation and close the feedback loop — use only when its stated condition applies; condition: Maintain an inclusion-and-response log connecting groups, access supports, input themes, official responses and follow-up actions.
- Design, deliver and review a citizen participation process — use only when its stated condition applies; condition: Create a participation plan with decision scope, participants, accessible information, method, facilitation, analysis, response and follow-up.
**Pack 33 action — Design a decision-linked citizen participation process:**
Select this pack's exact choice(s): **Plan inclusive participation and close the feedback loop**.
Leave this exact visible choice unchecked for the skip test: **Design, deliver and review a citizen participation process**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic development coordinator
- Tax policy analyst
- Economic policy officer
After the area-learning check, open **Economic Development Coordinator** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Economic Development Coordinator: Coordinate evidence-informed economic-development initiatives by analysing local conditions, convening partners and tracking implementation or outcomes.**
**Role learning group 1: role_task:role-task:d078:economic-development-coordinator**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Liaise with local authorities
- Manage government-funded programmes
- Market analysis
- Consider economic criteria in decision making
- Develop economic policies
- Maintain relations with local representatives
- Maintain relationships with government agencies
- Financial forecasting
- Public finance
- Advise on legislative acts
- Analyse market financial trends
- Apply statistical analysis techniques
- Assess risk factors
- Carry out strategic research
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- Microsoft Power BI
- QGIS
**Pack 33 role action — role_task:role-task:d078:economic-development-coordinator:**
Select this pack's exact choice(s): **Microsoft Power BI**, **Statistics**.
Compare **Microsoft Power BI** with **R for statistical computing and data analysis**; for this pack select **Microsoft Power BI** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Liaise with local authorities**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Fisher's exact test for categorical counts** with **Chi-square tests for categorical counts and association**: For sparse categorical-count tables, choose the exact or justified resampling procedure when the large-sample chi-square approximation is unsuitable. The tests have different reference distributions and sampling assumptions.
- Compare **Barnard's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Barnard's unconditional test is an exact alternative when conditioning on both margins is not required. Its an extra unknown value the test has to account for method, variance choice and sampling assumptions differ from Fisher's conditional exact test.
- Compare **Boschloo's unconditional exact test for 2×2 tables** with **Fisher's exact test for categorical counts**: For independent-binomial 2×2 data, Boschloo's unconditional test is an exact alternative based on Fisher's p-value and may be more powerful. State the sampling assumptions and two-sided p-value convention.
- Compare **Wilcoxon rank-sum and signed-rank tests** with **One-sample, independent-samples and paired t-tests**: For a two-group independent or paired contrast, a rank-based procedure may fit the outcome/design better. It targets a rank/distribution contrast and is not a drop-in mean test.
- Compare **Spearman rank correlation** with **Pearson product-moment correlation**: For the same association question, use Spearman for ordinal/rank or monotonic association where Pearson's linear quantitative association is not the target. Related but distinct coefficients answer different questions.
- Compare **Kendall rank correlation** with **Pearson product-moment correlation**: For the same association question, Kendall is a rank-based alternative when concordance, ordinal measurement or tie handling better fits than Pearson's linear association.
- Compare **Kendall rank correlation** with **Spearman rank correlation**: Choose between rank coefficients by the result you set out to estimate, tie pattern, sample and inferential procedure; Kendall tau and Spearman rho are related but not numerically interchangeable.
- Compare **Item response theory (IRT) and differential item functioning** with **Confirmatory factor analysis (CFA)**: IRT and CFA can address measurement structure and comparability through different model frameworks. Choose according to item response format, the result you set out to estimate, sample and assumptions rather than treating scores as equivalent.
- Compare **JASP for graphical statistical analysis** with **SAS/STAT for statistical modelling and survey analysis**: Both document common inferential procedures; choose based on the exact model, access and reproducibility needs.
- Compare **JASP for graphical statistical analysis** with **Jamovi for introductory quantitative social-science analysis**: Both provide graphical workflows for common statistical procedures; choose based on analysis coverage, reproducibility and access.
- Compare **JASP for graphical statistical analysis** with **SPSS for statistical analysis when the project calls for it**: Both support common introductory tests and models; procedures and licensing differ, so compare the required analysis.
- Compare **Qualtrics for online survey design and response management** with **ODK for offline-capable field data collection**: Both can implement digital questionnaires; online panel workflows and offline field collection have different strengths.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Microsoft Power BI** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Surveys and questionnaire design** with **Find and assess existing social data**: A survey, interview, observation or existing-data route may answer a question using different evidence. Choose by the question and data needed; these routes can also be combined when the design explains why.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Participatory and action research
- Surveys and questionnaire design
- Choose evidence methods with participants
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Fisher's exact test for categorical counts
- Jamovi for introductory quantitative social-science analysis
- Organise and protect research information when a project uses data
- ODK for offline-capable field data collection
- Taguette for highlighting and coding documents
- Focus groups and workshops
- Politics, Governance and Public Policy
- Political institutions, public authority and policy process
- Design a decision-linked citizen participation process
- Plan inclusive participation and close the feedback loop
- Microsoft Power BI
- Statistics
- Economic development coordinator
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 34: exact screen-by-screen route and selections

**Route key:** `participatory-component-route:d078-observation-ethnography:area:human-geography-population`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 34 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Participatory and action research
- Observation and ethnographic approaches
After those components are selected, choose **Choose evidence methods with participants** (`combo:participatory-method-choice`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Participatory and action research, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Participatory and action research, Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Participatory and action research, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Observation and ethnographic approaches:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Observation and ethnographic approaches, Participatory and action research:**
_Useful and optional:_
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Participatory and action research:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ODK for offline-capable field data collection
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 34 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 34 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 34 action — method_contribution:domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **ATLAS.ti for qualitative data coding and retrieval**.
Leave this exact visible choice unchecked for the skip test: **QualCoder for open-source qualitative analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 34 action — method_contribution:domain-item:d078-observation-ethnography+domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Focus groups and workshops**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Participatory and action research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 34 action — method_contribution:domain-item:participatory-and-action-research:**
Select this pack's exact choice(s): **ODK for offline-capable field data collection**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Human Geography and Population Studies
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Human Geography and Population Studies**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Spatial patterns, place and scale
**Pack 34 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- R for statistical computing and data analysis
- Ethics for AI-assisted and digital-trace research
- Python
- Jupyter
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- QGIS for a human-geography spatial workflow
- Explain spatial patterns without overclaiming
- Geographical random forest for spatially varying prediction
**Tools attached to Spatial analysis and map-based comparison (optional choices for this item):**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Geographer** — Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.
- **Demographer** — Describe and analyse population size, composition and change using births, deaths, migration and related data; explain assumptions in estimates or projections.
**Exact area-stage menu for selected focus: Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Spatial data provenance, geographic units and scale — use only when its stated condition applies; condition: Use when geographic units, coverage, reference period or map scale affect interpretation; inspect data access and anonymisation.
- Spatial analysis and map-based comparison — use only when its stated condition applies; condition: Optional method for questions where spatial pattern or distance is relevant; maps do not establish causation.
- Explain spatial patterns without overclaiming — use only when its stated condition applies; condition: Use when explaining a mapped pattern; state data, scale and uncertainty limits and avoid causal overclaiming.
- Geographical random forest for spatially varying prediction — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- QGIS for a human-geography spatial workflow
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
**Pack 34 action — Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.:**
Select this pack's exact choice(s): **Spatial data provenance, geographic units and scale**, **Spatial analysis and map-based comparison**, **GeoDa**.
Follow this exact graph-reviewed order: **Spatial data provenance, geographic units and scale** → **Spatial analysis and map-based comparison**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Explain spatial patterns without overclaiming**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Spatial analysis and map-based comparison — compare and choose within this item context:**
- GeoDa
- GeoPandas
- PySAL esda
- ArcGIS Spatial Analyst
**Pack 34 action — Tools attached to Spatial analysis and map-based comparison:**
Select this pack's exact choice(s): **GeoDa**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **GeoPandas**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Geographer
- Demographer
After the area-learning check, open **Geographer** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Geographer: Collect and interpret information about places and spatial patterns, including human activity, population, environment and links across scales.**
**Role learning group 1: role_task:role-task:d078:geographer**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Geographic information systems
- Geology
- Scientific modelling
- Surveying
- Urban planning
- Spatial planning
- Cartography
Role-task tools for this exact context:
- ArcGIS Spatial Analyst
- GeoDa
- GeoPandas
- PySAL esda
- QGIS
**Pack 34 role action — role_task:role-task:d078:geographer:**
Select this pack's exact choice(s): **GeoDa**, **Geographic information systems**.
Compare **GeoDa** with **PySAL esda**; for this pack select **GeoDa** and leave **PySAL esda** unselected.
Leave this exact visible choice unchecked for the skip test: **Geology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **GeoDa** with **PySAL esda**: Both support exploratory spatial statistics such as spatial autocorrelation; compare interface, workflow and analytic needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **QGIS** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **QGIS** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoDa** with **GeoPandas**: For this role task, Python with GeoPandas is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **QGIS**: For this role task, QGIS is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **GeoPandas** with **ArcGIS Spatial Analyst**: For this role task, ArcGIS Pro Spatial Analyst is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **ArcGIS Spatial Analyst** with **GeoDa**: For this role task, GeoDa is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Spatial data provenance, geographic units and scale → Spatial analysis and map-based comparison (workflow; When the chosen task uses mapped or spatially aggregated data, check the source, geographic unit, and scale before interpreting the spatial analysis. You may learn the concepts together.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Participatory and action research
- Observation and ethnographic approaches
- Choose evidence methods with participants
- Finding and organising research sources
- Keeping a clear, repeatable research record
- ATLAS.ti for qualitative data coding and retrieval
- Taguette for highlighting and coding documents
- Focus groups and workshops
- ODK for offline-capable field data collection
- Human Geography and Population Studies
- Spatial patterns, place and scale
- Describe how people, services or social conditions vary across places and scales by checking spatial data provenance, geographic units and map choices before interpreting a pattern.
- Spatial data provenance, geographic units and scale
- Spatial analysis and map-based comparison
- GeoDa
- Geographic information systems
- Geographer
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 35: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-scenario-analysis:politics-governance-public-policy`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 35 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Scenario analysis across plausible futures
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Scenario analysis across plausible futures.
- **Route context:** Turning ideas into observable measures is linked to Scenario analysis across plausible futures.
- **Route context:** Finding and organising research sources is linked to Scenario analysis across plausible futures.
- **Route context:** Checking reliability, validity and uncertainty is linked to Scenario analysis across plausible futures.
- **Route context:** Sampling and knowing what evidence represents is linked to Scenario analysis across plausible futures.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Scenario analysis across plausible futures.
- **Route context:** Organise and protect research information when a project uses data is linked to Scenario analysis across plausible futures.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Scenario analysis across plausible futures.
- **Route context:** Keeping a clear, repeatable research record is linked to Scenario analysis across plausible futures.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Scenario analysis across plausible futures:**
_Useful and optional:_
- Scenario analysis across plausible futures — useful edge; condition: Use scenario analysis when the question is about how a policy, programme or social system could respond to several plausible future conditions, rather than predicting one certain future.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 35 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 35 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 35 action — method_contribution:domain-item:d078-scenario-analysis:**
Select this pack's exact choice(s): **Scenario analysis across plausible futures**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Politics, Governance and Public Policy
Open **Politics, Governance and Public Policy**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Political institutions, public authority and policy process
**Pack 35 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Explore plausible futures and stress-test policy choices
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Explore plausible futures and stress-test policy choices**
No separate selected-domain-item support edge is recorded for this focus.
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Build policy scenarios and test a strategy against them
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Economic policy officer** — Examine economic conditions and policy options, monitor evidence on relevant outcomes and contribute analysis or recommendations to policy design/implementation.
- **Political scientist** — Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.
**Exact area-stage menu for selected focus: Explore plausible futures and stress-test policy choices**
Requirement lane `useful_optional` — these are the area items for this focus:
- Build policy scenarios and test a strategy against them — useful and optional; condition: Only when the selected policy question concerns plausible future conditions or strategy resilience.
**Pack 35 action — Explore plausible futures and stress-test policy choices:**
Select this pack's exact choice(s): **Build policy scenarios and test a strategy against them**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Political scientist
- Economic policy officer
After the area-learning check, open **Political Scientist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Political Scientist: Study political systems, institutions, public opinion or political behaviour; analyse documents, events or data and communicate findings about political processes.**
**Role learning group 1: role_task:role-task:d078:political-scientist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- European political studies
- Foreign affairs
- Good governance
- Government policy
- European integration
- Social network analysis
- Political campaigning
- Good governance
- European political studies
- Politics
Role-task tools for this exact context:
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- QGIS
**Pack 35 role action — role_task:role-task:d078:political-scientist:**
Select this pack's exact choice(s): **Stata for quantitative social-science workflows**, **European political studies**.
Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**; for this pack select **Stata for quantitative social-science workflows** and leave **R for statistical computing and data analysis** unselected.
Leave this exact visible choice unchecked for the skip test: **Foreign affairs**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Scenario analysis across plausible futures
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Politics, Governance and Public Policy
- Political institutions, public authority and policy process
- Explore plausible futures and stress-test policy choices
- Build policy scenarios and test a strategy against them
- Stata for quantitative social-science workflows
- European political studies
- Political scientist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 36: exact screen-by-screen route and selections

**Route key:** `method-area-route:case-study-and-comparative-case-design:sociology-social-anthropology`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 36 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Case-study and comparative-case design
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Case-study and comparative-case design.
- **Route context:** Turning ideas into observable measures is linked to Case-study and comparative-case design.
- **Route context:** Finding and organising research sources is linked to Case-study and comparative-case design.
- **Route context:** Checking reliability, validity and uncertainty is linked to Case-study and comparative-case design.
- **Route context:** Sampling and knowing what evidence represents is linked to Case-study and comparative-case design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Case-study and comparative-case design.
- **Route context:** Organise and protect research information when a project uses data is linked to Case-study and comparative-case design.
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Case-study and comparative-case design.
- **Route context:** Keeping a clear, repeatable research record is linked to Case-study and comparative-case design.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design:**
_Useful and optional:_
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Longitudinal, panel and multilevel data — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
- Process tracing for within-case causal mechanisms — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Python
- Scikit-learn
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 36 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 36 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 36 action — method_contribution:domain-item:case-study-and-comparative-case-design:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Investigate how AI systems affect people, groups and institutions**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Archival and historical research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Human Geography and Population Studies
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Sociology and Social Anthropology**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Understand social structures, culture and social change
**Pack 36 area-foundation action:** leave unselected the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Analyze existing qualitative, documentary, and archival evidence
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Python
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Thematic/framework analysis with an auditable codebook
- Reflexive, auditable interpretation
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Criminologist** — Investigate social and psychological conditions related to crime and justice; compare evidence about patterns and possible responses without inferring individual guilt or clinical diagnosis.
- **Sociologist** — Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.
- **Media scientist** — Study how media forms, institutions and use relate to society; document media practices or audience responses and interpret their social significance.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Thematic/framework analysis with an auditable codebook — useful and optional
- Reflexive, auditable interpretation — useful and optional
**Pack 36 action — Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.:**
Select this pack's exact choice(s): **Thematic/framework analysis with an auditable codebook**.
Leave this exact visible choice unchecked for the skip test: **Reflexive, auditable interpretation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
After the area-learning check, open **Criminologist** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Criminologist: Investigate social and psychological conditions related to crime and justice; compare evidence about patterns and possible responses without inferring individual guilt or clinical diagnosis.**
**Role learning group 1: role_task:role-task:d078:criminologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Forensic psychiatry
- International security studies
- Legal research
- Manage database
- Write research proposals
Role-task tools for this exact context:
- Excel for organizing and summarising structured data
- NVivo for organizing and coding substantial qualitative material
- Gephi for visualising relationship data
- R for statistical computing and data analysis
- QGIS
**Pack 36 role action — role_task:role-task:d078:criminologist:**
Select this pack's exact choice(s): **Forensic psychiatry**, **Excel for organizing and summarising structured data**.
Leave this exact visible choice unchecked for the skip test: **International security studies**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Case-study and comparative-case design
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Taguette for highlighting and coding documents
- Investigate how AI systems affect people, groups and institutions
- Sociology and Social Anthropology
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
- Thematic/framework analysis with an auditable codebook
- Forensic psychiatry
- Excel for organizing and summarising structured data
- Criminologist
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 37: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-qualitative-approach:psychology-social-behaviour`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 37 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Qualitative methods (working with words, observations and meaning)
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Turning ideas into observable measures is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Finding and organising research sources is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Checking reliability, validity and uncertainty is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Sampling and knowing what evidence represents is linked to Qualitative methods (working with words, observations and meaning).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Organise and protect research information when a project uses data is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Qualitative methods (working with words, observations and meaning).
- **Route context:** Keeping a clear, repeatable research record is linked to Qualitative methods (working with words, observations and meaning).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Qualitative methods (working with words, observations and meaning):**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Discourse and conversation analysis — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- Critical discourse analysis (CDA) — useful and optional
- Interpretative phenomenological analysis (IPA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- Dedoose for collaborative qualitative and mixed-methods analysis
- MAXQDA for qualitative and mixed-methods analysis
- QualCoder for open-source qualitative analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 37 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 37 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 37 action — method_contribution:domain-item:d078-qualitative-approach:**
Select this pack's exact choice(s): **MAXQDA for qualitative and mixed-methods analysis**, **AI-assisted annotation of social-research text, with human validation**.
Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**; for this pack select **MAXQDA for qualitative and mixed-methods analysis** and leave **ATLAS.ti for qualitative data coding and retrieval** unselected.
Leave this exact visible choice unchecked for the skip test: **Discourse and conversation analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Behaviour and Interaction**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- Social-behavioural concepts and construct meaning
**Pack 37 area-foundation action:** select the listed foundation, then verify its immediate tray state before choosing a task family.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Use interviews, observation or documents to understand interaction
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Use interviews, observation or documents to understand interaction**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Focus groups and workshops
- Discourse and conversation analysis
- Participatory and action research
- NVivo for organizing and coding substantial qualitative material
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Qualitative interview, observation and document inquiry
- NVivo or Taguette for qualitative coding
**Tools attached to Qualitative interview, observation and document inquiry (optional choices for this item):**
- NVivo
- Taguette
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Behavioural scientist** — Formulate evidence-based questions about behaviour in social settings, select suitable observation or measurement methods and interpret behaviour within its context.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
**Exact area-stage menu for selected focus: Use interviews, observation or documents to understand interaction**
Requirement lane `useful_optional` — these are the area items for this focus:
- Qualitative interview, observation and document inquiry — use only when its stated condition applies; condition: Plan and conduct ethical interviews/observation/document analysis, preserve context, code material and report evidence-backed themes and counterexamples.
Tools in this selected focus group, with their item relationship shown above:
- NVivo or Taguette for qualitative coding
- NVivo
- Taguette
**Pack 37 action — Use interviews, observation or documents to understand interaction:**
Select this pack's exact choice(s): **NVivo**, **Qualitative interview, observation and document inquiry**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **NVivo or Taguette for qualitative coding**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Tools for Qualitative interview, observation and document inquiry — compare and choose within this item context:**
- NVivo
- Taguette
**Pack 37 action — Tools attached to Qualitative interview, observation and document inquiry:**
Select this pack's exact choice(s): **NVivo**.
Compare **NVivo** with **Taguette**; for this pack select **NVivo** and leave **Taguette** unselected.
Leave this exact visible choice unchecked for the skip test: **Taguette**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Thanatology researcher
- Criminologist
- Behavioural scientist
After the area-learning check, open **Thanatology Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Thanatology Researcher: Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.**
**Role learning group 1: role_task:role-task:d078:thanatology-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Ethics
- Archaeology
- Gather data
- Social sciences
- Biology
- Conduct psychological research
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
**Pack 37 role action — role_task:role-task:d078:thanatology-researcher:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Ethics**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Archaeology**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **NVivo** with **Taguette**: Both support qualitative coding, but their workflows differ: Taguette focuses on highlighting and tagging text documents, while NVivo provides a broader set of coding workflows, including manual and automatic coding into thematic nodes. Choose by the material you need to handle, project scale, collaboration needs, access and licensing; neither tool decides what a code means or replaces interpretation.
- No reviewed relative-order edge is recorded among these route choices. Keep them within their graph-defined stage and group, preserve each item's requirement lane, and do not infer a prerequisite, teaching sequence, or parallel relationship. Skip only choices whose own status allows it.
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Qualitative methods (working with words, observations and meaning)
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- MAXQDA for qualitative and mixed-methods analysis
- AI-assisted annotation of social-research text, with human validation
- Social Behaviour and Interaction
- Social-behavioural concepts and construct meaning
- Use interviews, observation or documents to understand interaction
- NVivo
- Qualitative interview, observation and document inquiry
- Taguette for highlighting and coding documents
- Ethics
- Thanatology researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 38: exact screen-by-screen route and selections

**Route key:** `combo:case-study-multiple-sources:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 38 pre-method action:** skip (leave unchecked) **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Case-study and comparative-case design
- Interviews
- Document and content analysis
- Observation and ethnographic approaches
After those components are selected, choose **Build a case study from complementary evidence sources** (`combo:case-study-multiple-sources`). Verify this exact design replaces the individual methods' separate downstream menus; do not union other designs' content.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Turning ideas into observable measures is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Finding and organising research sources is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Checking reliability, validity and uncertainty is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Sampling and knowing what evidence represents is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- **Route context:** Keeping a clear, repeatable research record is linked to Case-study and comparative-case design, Interviews, Document and content analysis, Observation and ethnographic approaches.
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design:**
_Useful and optional:_
- Process tracing for within-case causal mechanisms — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Document and content analysis:**
_Useful and optional:_
- Investigate how AI systems affect people, groups and institutions — use only when its stated condition applies; condition: Optional when the research question concerns an AI system's effects on people, groups, or institutions; scope the assessment and involve affected stakeholders where appropriate.
- Find and assess existing social data — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Document and content analysis, Interviews, Observation and ethnographic approaches:**
_Useful and optional:_
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Psychometrics and scale construction — useful and optional
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jupyter
- Python
- Scikit-learn
- Statsmodels
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Case-study and comparative-case design, Interviews:**
_Useful and optional:_
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Jamovi for introductory quantitative social-science analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis:**
_Useful and optional:_
- Use AI cautiously to assist cross-source social-data harmonisation — optional; condition: Experimental optional support for comparing existing datasets. Verify every proposed mapping against source codebooks, populations, measures, periods, and transformation rules.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Critical discourse analysis (CDA) — useful and optional
- LLM-assisted measurement of constructs in social text — useful and optional
- Natural language processing and computational text mining — useful and optional
- Supervised machine learning for social-research prediction and classification — useful and optional
- Tree-ensemble machine learning for prediction and classification — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Hugging Face Transformers for pretrained NLP models
- NLTK for teaching and prototyping language-data analysis
- Quanteda for quantitative text analysis in R
- SpaCy for natural-language processing
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis, Interviews:**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- MAXQDA for qualitative and mixed-methods analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Document and content analysis, Interviews, Observation and ethnographic approaches:**
_Tools attached to this method contribution; compare and select only what you plan to use:_
- ATLAS.ti for qualitative data coding and retrieval
- QualCoder for open-source qualitative analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews:**
_Useful and optional:_
- Interpretative phenomenological analysis (IPA) — useful and optional
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Dedoose for collaborative qualitative and mixed-methods analysis
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Interviews, Observation and ethnographic approaches:**
_Useful and optional:_
- Conversation analysis (CA) of talk-in-interaction — useful and optional
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 38 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Sampling and knowing what evidence represents**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Keeping a clear, repeatable research record**.
Leave this exact visible choice unchecked for the skip test: **Ethics for AI-assisted and digital-trace research**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:case-study-and-comparative-case-design:**
Select this pack's exact choice(s): **Process tracing for within-case causal mechanisms**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **Investigate how AI systems affect people, groups and institutions**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-document-analysis+domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Archival and historical research**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Case-study and comparative-case design**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:case-study-and-comparative-case-design+domain-item:d078-interviews:**
Select this pack's exact choice(s): **Programme evaluation and theory of change**, **Jamovi for introductory quantitative social-science analysis**.
Leave this exact visible choice unchecked for the skip test: **Evidence synthesis: systematic reviews and scoping reviews**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:d078-document-analysis:**
Select this pack's exact choice(s): **Use AI cautiously to assist cross-source social-data harmonisation**, **Hugging Face Transformers for pretrained NLP models**.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:d078-document-analysis+domain-item:d078-interviews:**
Select this pack's exact choice(s): **AI-assisted annotation of social-research text, with human validation**, **MAXQDA for qualitative and mixed-methods analysis**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:d078-document-analysis+domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **ATLAS.ti for qualitative data coding and retrieval**.
Leave this exact visible choice unchecked for the skip test: **QualCoder for open-source qualitative analysis**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:d078-interviews:**
Select this pack's exact choice(s): **Interpretative phenomenological analysis (IPA)**, **Dedoose for collaborative qualitative and mixed-methods analysis**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 38 action — method_contribution:domain-item:d078-interviews+domain-item:d078-observation-ethnography:**
Select this pack's exact choice(s): **Conversation analysis (CA) of talk-in-interaction**.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Focus groups and workshops
- Case-study and comparative-case design
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Programme evaluation and theory of change
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Turn findings into usable, transparent recommendations
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
**Exact area-stage menu for selected focus: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Describe how a programme is expected to produce change — useful and optional
- Select evaluation questions, design and credible evidence — useful and optional
- Use a quantitative analysis workflow only when the design supports it — use only when its stated condition applies; condition: Optional analysis path only when measurement, sample and design support quantitative analysis; qualitative or descriptive alternatives may fit better.
- Turn findings into usable, transparent recommendations — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- IBM SPSS for a justified social-data analysis
**Pack 38 action — Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.:**
Select this pack's exact choice(s): **Describe how a programme is expected to produce change**, **Select evaluation questions, design and credible evidence**, **Use a quantitative analysis workflow only when the design supports it**, **IBM SPSS for a justified social-data analysis**.
Follow this exact graph-reviewed order: **Describe how a programme is expected to produce change** → **Select evaluation questions, design and credible evidence** → **Use a quantitative analysis workflow only when the design supports it**.
Leave this exact visible choice unchecked for the skip test: **Turn findings into usable, transparent recommendations**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 38 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

### Additional selected area: Sociology and Social Anthropology

Select this area in addition to the primary area above. Its choices remain scoped to the same selected method/design.
Area foundation before task-family choice:
- Understand social structures, culture and social change
**Pack 38 additional-area foundation action:** select the listed foundation and check its immediate tray state before selecting a task family.
Task-family choices:
- Gather situated evidence through fieldwork
- Interpret qualitative and mixed-method evidence
- Analyze existing qualitative, documentary, and archival evidence
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
- Plan and conduct a qualitative interview to understand how people describe an experience, relationship or institution; record consent and context, then preserve a traceable account for analysis.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Discourse and conversation analysis
- Case-study and comparative-case design
- Archival and historical research
- Longitudinal, panel and multilevel data
- Keeping a clear, repeatable research record
- Python
- Scikit-learn
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Thematic/framework analysis with an auditable codebook
- Reflexive, auditable interpretation
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Criminologist** — Investigate social and psychological conditions related to crime and justice; compare evidence about patterns and possible responses without inferring individual guilt or clinical diagnosis.
- **Sociologist** — Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.
- **Media scientist** — Study how media forms, institutions and use relate to society; document media practices or audience responses and interpret their social significance.
- **Thanatology researcher** — Investigate social, cultural or psychological aspects of death, dying, bereavement or related practices using a defined disciplinary question and evidence.
Exact additional-area menu for **Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.**:
Requirement lane `useful_optional`:
- Thematic/framework analysis with an auditable codebook — useful and optional
- Reflexive, auditable interpretation — useful and optional
**Pack 38 action — Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.:**
Select this pack's exact choice(s): **Thematic/framework analysis with an auditable codebook**.
Leave this exact visible choice unchecked for the skip test: **Reflexive, auditable interpretation**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
Roles available in this additional area:
- Genealogist
- Thanatology researcher
- Anthropologist
- Criminologist
- Sociologist
- Media scientist
- Archaeologist
Open the selected additional role **Sociologist** only after this area's learning check.
**Role-task context after opening Sociologist: Study how people interact and organise into groups, institutions and societies; gather or interpret evidence and explain social patterns.**
**Role learning group 1: role_task:role-task:d078:sociologist**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Religious studies
- Interpret current data
- Legal studies
- History
- European integration
- Gather data
- Political science
- Interview techniques
- Social network analysis
- Spatial planning
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- Taguette for highlighting and coding documents
- Gephi for visualising relationship data
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
**Pack 38 role action — role_task:role-task:d078:sociologist:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **Religious studies**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Interpret current data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **ATLAS.ti for qualitative data coding and retrieval**: Both support organizing, coding and retrieving qualitative material; compare workflow and access needs.
- Compare **MAXQDA for qualitative and mixed-methods analysis** with **QualCoder for open-source qualitative analysis**: Both support qualitative coding and retrieval; one is commercial and one is open source.
- Compare **ATLAS.ti for qualitative data coding and retrieval** with **Dedoose for collaborative qualitative and mixed-methods analysis**: Both can support coded qualitative projects; collaboration and mixed-method needs may influence the choice.
- Compare **QualCoder for open-source qualitative analysis** with **Taguette for highlighting and coding documents**: Both support document coding workflows; choose according to collaboration, data types and installation needs.
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Document and content analysis** with **Interviews**: Documents, interviews, surveys and observation provide different kinds of evidence. A learner can compare them as possible routes, or combine them when the question and design justify using more than one.
- Compare **Document and content analysis** with **Observation and ethnographic approaches**: Documents, interviews, surveys and observation provide different kinds of evidence. A learner can compare them as possible routes, or combine them when the question and design justify using more than one.
- Compare **Observation and ethnographic approaches** with **Interviews**: Observation, surveys and interviews answer questions with different evidence. They are comparison choices, not mutually exclusive requirements; combine them only when the research design explains how they work together.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Case-study and comparative-case design
- Interviews
- Document and content analysis
- Observation and ethnographic approaches
- Build a case study from complementary evidence sources
- Finding and organising research sources
- Keeping a clear, repeatable research record
- Process tracing for within-case causal mechanisms
- Investigate how AI systems affect people, groups and institutions
- Taguette for highlighting and coding documents
- Archival and historical research
- Programme evaluation and theory of change
- Jamovi for introductory quantitative social-science analysis
- Use AI cautiously to assist cross-source social-data harmonisation
- Hugging Face Transformers for pretrained NLP models
- AI-assisted annotation of social-research text, with human validation
- MAXQDA for qualitative and mixed-methods analysis
- ATLAS.ti for qualitative data coding and retrieval
- Interpretative phenomenological analysis (IPA)
- Dedoose for collaborative qualitative and mixed-methods analysis
- Conversation analysis (CA) of talk-in-interaction
- Social Research and Evaluation
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
- Understand social structures, culture and social change
- Compare interview, observation or documentary accounts to describe a social pattern, explain how context shapes it and report differences or evidence that challenges the interpretation.
- Thematic/framework analysis with an auditable codebook
- Sociologist
- Sociology and Social Anthropology
- Religious studies
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

### Pack 39: exact screen-by-screen route and selections

**Route key:** `method-area-route:d078-mixed-methods:social-research-evaluation`

1. **Social Sciences domain entry.** Confirm these three compulsory foundation cards are already selected:
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
2. **Optional Society choice, before any method appears or is selected.** This is a separate selectable orientation between the compulsory foundations and the method grid:
- Society and the social world: relationships, cultures, communities and institutions
**Pack 39 pre-method action:** select **Society and the social world: relationships, cultures, communities and institutions**. Then verify that the methods are available either way. If selected, its tray row appears immediately; if skipped, no row appears and the next stage is still methods. It is never a fourth compulsory foundation.

3. **Method/design choice, only after the Society select-or-skip check.** Select these exact method card(s):
- Mixed methods (combining numerical and qualitative evidence when justified)
This is a single-method route. The method remains usable on its own; a combined design should appear only if the learner adds a compatible method and the graph has an exact supported design for that selected set.

4. **After method/design selection and before opening an area: domain learning and tools.** Only the groups and cards in this exact route menu should appear. For every group, perform the generated select/skip/compare actions immediately below its menu; no area is opened until this stage is checked.
**Field-wide knowledge and useful learning (Layer 2; optional, route-linked choices):**
_Useful and optional:_
- Finding and organising research sources — useful and optional
- Find and assess existing social data — useful and optional
- Sampling and knowing what evidence represents — useful and optional
- Turning ideas into observable measures — useful and optional
- Checking reliability, validity and uncertainty — useful and optional
- **Route context:** Find and assess existing social data is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Turning ideas into observable measures is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Finding and organising research sources is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Checking reliability, validity and uncertainty is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Sampling and knowing what evidence represents is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Research practices and conditional preparation (Layer 3; optional, route-linked choices):**
_Useful and optional:_
- Plan research responsibly when people or sensitive data are involved — useful edge; condition: Choose this preparation when the selected research task will involve people or identifiable/sensitive information. Use it before collecting or using that information to identify consent, privacy, possible harm and the permissions or review that apply.
- Organise and protect research information when a project uses data — use only when its stated condition applies; condition: Use this when a project creates, receives, stores or shares research information and needs to document what it contains, protect it and control access.
- Keeping a clear, repeatable research record — useful and optional
- Ethics for AI-assisted and digital-trace research — use only when its stated condition applies; condition: Assess human oversight, data quality, provenance, consent, privacy, bias and disclosure when AI or online traces are used.
- **Route context:** Ethics for AI-assisted and digital-trace research is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Organise and protect research information when a project uses data is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Plan research responsibly when people or sensitive data are involved is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- **Route context:** Keeping a clear, repeatable research record is linked to Mixed methods (combining numerical and qualitative evidence when justified).
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Method-linked choices: Mixed methods (combining numerical and qualitative evidence when justified):**
_Useful and optional:_
- AI-assisted annotation of social-research text, with human validation — optional; condition: Optional experimental support on a justified text-analysis task. Compare model annotations with human-coded examples and retain human interpretive responsibility.
- Validate and document AI use in a research workflow — use only when its stated condition applies; condition: Use only when AI is used in the selected workflow; record the system, version, task, data context, checks, and required disclosure.
- Archival and historical research — use only when its stated condition applies; condition: Use records and archives as evidence while checking provenance, context and gaps.
- Case-study and comparative-case design — use only when its stated condition applies; condition: Set defensible boundaries around a case and compare cases without treating one example as universal.
- Discourse and conversation analysis — useful and optional
- Experiments, quasi-experiments and causal inference — useful and optional
- Focus groups and workshops — use only when its stated condition applies; condition: Study how people discuss a topic together and how group interaction shapes evidence.
- Longitudinal, panel and multilevel data — useful and optional
- Participatory and action research — use only when its stated condition applies; condition: Involve affected communities in framing questions, design, interpretation or action.
- Piloting questions before fieldwork — use only when its stated condition applies; condition: Test whether research questions are understood as intended before fieldwork.
- Programme evaluation and theory of change — use only when its stated condition applies; condition: Assess what changed, for whom, why, under what conditions and at what cost.
- Psychometrics and scale construction — useful and optional
- Evidence synthesis: systematic reviews and scoping reviews — use only when its stated condition applies; condition: Find, screen, assess and combine existing studies rather than collecting new data by default.
_Tools attached to this method contribution; compare and select only what you plan to use:_
- Dedoose for collaborative qualitative and mixed-methods analysis
- Jamovi for introductory quantitative social-science analysis
- Jupyter
- MAXQDA for qualitative and mixed-methods analysis
- Python
- Scikit-learn
- Statsmodels
- Stata for quantitative social-science workflows
- R for statistical computing and data analysis
- Taguette for highlighting and coding documents
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- This group is skippable; its placement organizes the route and does not make it a prerequisite.
**Pack 39 action — Field-wide knowledge and useful learning:**
Select this pack's exact choice(s): **Finding and organising research sources**.
Leave this exact visible choice unchecked for the skip test: **Find and assess existing social data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 39 action — Research practices and conditional preparation:**
Select this pack's exact choice(s): **Plan research responsibly when people or sensitive data are involved**.
Leave this exact visible choice unchecked for the skip test: **Organise and protect research information when a project uses data**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.
**Pack 39 action — method_contribution:domain-item:d078-mixed-methods:**
Select this pack's exact choice(s): **Taguette for highlighting and coding documents**, **AI-assisted annotation of social-research text, with human validation**.
Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**; for this pack select **Taguette for highlighting and coding documents** and leave **NVivo for organizing and coding substantial qualitative material** unselected.
Leave this exact visible choice unchecked for the skip test: **Validate and document AI use in a research workflow**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

5. **Area choices after completing domain learning.** Expected areas on this exact method/design route:
- Computational and Digital Social Science
- Economics and Applied Economic Analysis
- Politics, Governance and Public Policy
- Social Behaviour and Interaction
- Social Research and Evaluation
- Sociology and Social Anthropology
Open **Social Research and Evaluation**. Before selecting any task family, follow this pack's explicit select-or-skip action for the area's foundation; it is skippable, not a progression blocker:
- No separate area-foundation item is recorded for this route.
**Area-foundation action:** none; this route begins directly with its task-family choices.

6. **Task-family focus, then area learning/tools:**
Select only the task-family focus or focuses named for this pack; every other focus remains unchecked. A selected focus reveals only its own reviewed area learning and tools. Selecting no focus is also valid and uses only the graph's general-area group.
- Translate a social question into a feasible study design by defining purpose, population, evidence, sampling, method, ethics and the limits of the planned inference.
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
The task-family focus is selected only after the method/design and area. Select the exact focus card(s) named below; do not add unselected focus cards.
**Selected task family: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
**Domain learning that supports this focus (carry it forward only if already selected; never auto-add it):**
- Sampling and knowing what evidence represents
- Turning ideas into observable measures
- Checking reliability, validity and uncertainty
- Focus groups and workshops
- Case-study and comparative-case design
- Participatory and action research
- Experiments, quasi-experiments and causal inference
- Programme evaluation and theory of change
- Longitudinal, panel and multilevel data
- Evidence synthesis: systematic reviews and scoping reviews
- R for statistical computing and data analysis
- Stata for quantitative social-science workflows
- Ethics for AI-assisted and digital-trace research
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- Python
- Statsmodels
- Jupyter
- Scikit-learn
- Jamovi for introductory quantitative social-science analysis
**Area learning linked to this focus — useful and conditional; preserve the item's own condition and skippability:**
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Turn findings into usable, transparent recommendations
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
**Role-task connections opened downstream by this focus (role-owned cards stay hidden until a role is opened):**
- **Social work researcher** — Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.
**Exact area-stage menu for selected focus: Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.**
Requirement lane `useful_optional` — these are the area items for this focus:
- Describe how a programme is expected to produce change — useful and optional
- Select evaluation questions, design and credible evidence — useful and optional
- Use a quantitative analysis workflow only when the design supports it — use only when its stated condition applies; condition: Optional analysis path only when measurement, sample and design support quantitative analysis; qualitative or descriptive alternatives may fit better.
- Turn findings into usable, transparent recommendations — useful and optional
Tools in this selected focus group, with their item relationship shown above:
- IBM SPSS for a justified social-data analysis
**Pack 39 action — Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.:**
Select this pack's exact choice(s): **Describe how a programme is expected to produce change**, **Select evaluation questions, design and credible evidence**, **Use a quantitative analysis workflow only when the design supports it**, **IBM SPSS for a justified social-data analysis**.
Follow this exact graph-reviewed order: **Describe how a programme is expected to produce change** → **Select evaluation questions, design and credible evidence** → **Use a quantitative analysis workflow only when the design supports it**.
Leave this exact visible choice unchecked for the skip test: **Turn findings into usable, transparent recommendations**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

7. **Roles available from this area route:**
- Statistician
- Social work researcher
After the area-learning check, open **Social Work Researcher** from this area. Role learning cards remain hidden until the role itself is open, and only an exact selected-family-to-role-task link may reveal them.
**Role-task context after opening Social Work Researcher: Design or manage research on social issues or social-service practice, gather and analyse evidence and report findings for service or policy learning.**
**Role learning group 1: role_task:role-task:d078:social-work-researcher**
Role learning choices in the `useful_optional` lane (select or skip; no prerequisite is inferred):
- Statistics
- Legal requirements in the social sector
- Meet standards of practice in social services
- Policy analysis
- Research design
- Action research
- Sociology
- Apply problem solving in social service
- Apply quality standards in social services
Role-task tools for this exact context:
- NVivo for organizing and coding substantial qualitative material
- SPSS for statistical analysis when the project calls for it
- KoboToolbox for electronic form collection
- R for statistical computing and data analysis
- REDCap
**Pack 39 role action — role_task:role-task:d078:social-work-researcher:**
Select this pack's exact choice(s): **KoboToolbox for electronic form collection**, **Statistics**.
Compare **KoboToolbox for electronic form collection** with **REDCap**; for this pack select **KoboToolbox for electronic form collection** and leave **REDCap** unselected.
Leave this exact visible choice unchecked for the skip test: **Legal requirements in the social sector**. Other unselected choices stay unchecked.
After each tap, only the selected card is checked and only its row is added to the tray; this choice alone does not change the downstream route.
Toggle one selected optional card off and confirm its tray row disappears; toggle it back on before continuing so the pack's final selected set is restored.

8. **Alternatives and order checks:**
- Compare **Taguette for highlighting and coding documents** with **NVivo for organizing and coding substantial qualitative material**: Taguette and NVivo are separate qualitative-analysis products. Compare project size, coding/retrieval needs, collaboration, licensing, and data-handling terms; the software does not decide what a passage means.
- Compare **Stata for quantitative social-science workflows** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **KoboToolbox for electronic form collection** with **REDCap**: For this role task, REDCap is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **SPSS for statistical analysis when the project calls for it** with **R for statistical computing and data analysis**: For this role task, R for statistical computing is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Compare **Stata for quantitative social-science workflows** with **SPSS for statistical analysis when the project calls for it**: For this role task, IBM SPSS Statistics is another possible tool route when its workflow, access and task fit better. The tools are alternatives for this use case, not interchangeable for every task.
- Follow these reviewed route order relationships:
- Turn a social question into a feasible study design → Sampling, measurement and representativeness (workflow; Frame the research question before deciding what sample and measures can answer it; these activities can be learned together.)
- Describe how a programme is expected to produce change → Select evaluation questions, design and credible evidence (workflow; Use this order when the evaluation uses a programme theory or logic model; a descriptive review may not need one.)
- Select evaluation questions, design and credible evidence → Use a quantitative analysis workflow only when the design supports it (workflow; When the selected evaluation design calls for quantitative analysis, choose an analysis that fits its question, comparison, data, and design. Skip this branch when quantitative analysis is not suitable.)
- Deselecting any optional item/tool removes it from the route and saved selection; it must not block the next stage. Returning to an earlier stage must preserve other still-selected choices.

9. **Exact final tray state for this pack (plus the package's Sociology programme and named institution):**
- Frame a researchable social question and choose a fitting design
- Evaluate evidence and explain what it can and cannot show
- Communicate findings for the intended audience
- Society and the social world: relationships, cultures, communities and institutions
- Mixed methods (combining numerical and qualitative evidence when justified)
- Finding and organising research sources
- Plan research responsibly when people or sensitive data are involved
- Taguette for highlighting and coding documents
- AI-assisted annotation of social-research text, with human validation
- Social Research and Evaluation
- Evaluate a programme by clarifying intended use and stakeholders, describing context and implementation, selecting credible evidence and methods, and reporting justified conclusions and limitations.
- Describe how a programme is expected to produce change
- Select evaluation questions, design and credible evidence
- Use a quantitative analysis workflow only when the design supports it
- IBM SPSS for a justified social-data analysis
- KoboToolbox for electronic form collection
- Statistics
- Social work researcher
Only these selected learning rows, the three compulsory foundations, the selected method/design, the chosen area(s), and the chosen role(s) belong in this pack's final route. Skipped items, tools and alternatives are absent. Save this exact state before leaving the route.

10. **Save, My World, and print/download.** Save the route, open My World, restore this exact selection, and print/download. Confirm the report identifies this package's student name and username, attached institution, exact Sociology programme, Social Sciences, selected method(s)/design, area(s), task focus(es), role(s), and only the rows listed in this pack's final tray state. Skipped choices and unselected alternatives must not appear. Sociology alone is not proof of institution affiliation; if the export reports a missing institution, stop and record the profile attachment issue instead of substituting another university.

<!-- GENERATED GRAPH-EXACT ROUTE INVENTORY END -->
