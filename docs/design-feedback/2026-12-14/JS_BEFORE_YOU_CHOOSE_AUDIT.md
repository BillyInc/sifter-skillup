# JS1-JS3 "Before You Choose": audit, plan and gap list

Repo `BillyInc/sifter-skillup`, branch `feat/js-before-you-choose` from `main`.
Sources read: CLAUDE.md (redesign brief incl. 2026-12-14 addition, Mandatory
Design brief), `docs/design-feedback/2026-12-14/PLATFORM_REDESIGN_USER_TYPES_REFERENCE.md`,
`js1_js3_before_you_choose_mockup.pdf`. Nothing below was applied to any database;
no schema, seed, API contract or matching rule was changed.

## 1. Audit

### 1.1 How student stage is stored today

| Place | What it holds | JS1-JS3? |
| --- | --- | --- |
| `src/types/onboarding.ts` `UserType` | `senior_secondary` (SS1/SS2), `ss3_secondary`, `jamb`, `student`, `skilled_worker`, `professional`, `graduate` | No |
| `StartingPointProfile.ssClass` | `"ss1" \| "ss2" \| "ss3"` (TS union) | No |
| Backend `StartingPointIn` / student profile row (`ss_class`) | `ssClass: Optional[str]`, stored via `_clean_text`, no enum or check | Accepts any string, so a `js1..js3` value would round-trip without a contract change |
| `src/screens/onboarding/AccountTypeGate.tsx` | Stage cards: SS1, SS2, SS3, JAMB, Undergraduate, Graduate, Professional, Skilled | No JS card |
| `src/lib/homeStage.ts` `resolveHomeStage` | `early_secondary` (SS1/SS2), `admission` (SS3/JAMB), `undergraduate` | No |
| `ProvisioningStudentType` (school-owner provisioning) | `"ss1" \| "ss2" \| "ss3" \| "jamb"` | No |
| `StartingPointProfile.stream` | `science \| art \| commercial \| technical`, labelled a guidance hint, never an eligibility gate | n/a |
| `src/lib/startingPoint.ts` | Server first (`careerData.getStartingPoint`), AsyncStorage fallback, key `@levelup_starting_point_v1[:userId]` | n/a |

Conclusion: JS stages are not selectable or stored anywhere today. Account type,
onboarding, profile, Home stage resolution and school provisioning all stop at
SS1.

### 1.2 What existing data supports

| Need | Exists? | Where |
| --- | --- | --- |
| Domains, sub-groups (areas of specialisation), roles | Yes | `careerData.getDomainClusters/getDomainV2/getSubgroupV2/getRoleV2`, Explore search scopes, `exploreNav.domains` |
| Roles to programme connections | Yes | Role/domain screens, JAMB programme domains (`getJambProgrammeDomains`, Direct/Functional/Adjacent) |
| JAMB programmes (420 identities) and universities | Yes | `searchJambProgrammes`, `getJambProgramme`, `getJambProgrammeSchools`, admission hub |
| Programme requirements with source, date, verification | Yes, per programme/school | `src/lib/programmeTrust.ts` (`Verified`, `Needs confirmation`, `Not available`, source label, parse date, official URL) shown by `ProgrammeTrustPanel` |
| Subject catalogue and subject-to-programme matcher | Yes | `getSubjects`, `getProgrammesBySubjects`; `grade_check` is an indication only (open item 2 in CLAUDE.md) |
| National subject stream tags | Partly | `skillup_dev` subject catalogue `stream_tags` (national, not school-specific) |
| School-confirmed streams, stream names, subject combinations per school | **No** | No table, endpoint or type. `StudentAffiliation` is only a self-reported school-code link. A provisioned student has a `stream` string set by the school, but no subject set |
| Specialisation vs role distinction (e.g. Cardiology vs Cardiologist) | Partly | "Areas of specialisation" = sub-groups exist; no curated specialisation-to-role link is guaranteed for every field |
| Resume of an unfinished exploration | Partly | `browseSessionState` (session scroll/search), guidance path (`/api/student/guidance-path`, programme/domain/role/subject selections). Nothing records "I was comparing streams" |
| Saved pathways / My World | Yes | `SaveButton`, `saved_items`, guidance path report |

### 1.3 Explore screens and components

- Route: `app/(tabs)/explore/index.tsx` renders `src/screens/ExploreScreen.tsx`
  (1,574 lines). Sub-routes under `app/(tabs)/explore/`: `domains`, `domain`,
  `subgroup`, `role`, `programme`, `admission`, `compare`, `pathways`,
  `skills-matcher`, `elite`, `domain-guidance`.
- ExploreScreen: header, `ExploreGuide`, filter chips, `AdmissionEntryCard`,
  Skills Matcher card, "Browse by type" chips, `ExploreIdle` (cluster carousel,
  suggested searches), typed search results. Global Search is a header launcher
  (`useSearchLauncher`); Explore filters only narrow results.
- Navigation helper: `src/lib/exploreNav.ts` (`domains`, `skillsMatcher`,
  `compare`, `admissionHub(mode, entry, userType, ...)`), base-aware for admin.
- Home: `src/screens/CareerHomeScreen.tsx` with `StageHome` and a context card.
- Shared pieces reused here: `SessionChangedAlert`, `checkedWriteHeaders` /
  `SessionChangedError` (`src/lib/onboardingDraft.ts`), theme tokens
  (`useTheme`, `Spacing`, `Radius`, `FontSize`, `CompassFonts`), `useResponsive`.
- Navigation: six tabs unchanged. No tab added.

### 1.4 UX findings

| Severity | Finding | Impact | Fix |
| --- | --- | --- | --- |
| Critical | A JS1-JS3 student cannot identify their stage anywhere (onboarding, profile, provisioning). They are forced into SS1 or "Undergraduate" copy | Wrong prompts; SS1 copy talks about O-level subject matching and admission | Stage selection (gap G1) |
| High | JS3 stream comparison has no school-confirmed data source | The mockup's core view cannot be populated without inventing streams | Honest "school has not confirmed streams" state now; data contract G2 |
| High | Nothing records which exploration route a student was on | Home cannot resume "the exact unfinished exploration" | On-device resume marker now; account-level persistence G4 |
| Medium | Explore leads with admission/JAMB cards for every student | Early-secondary students see applicant framing | Stage-aware panel placed above the admission card (done); further reordering in later PRs |
| Medium | Specialisation and role are not consistently separate steps in Explore | Student may conflate "Cardiology" with "Cardiologist" | Concept definitions shown in the panel; curated specialisation-to-role links G5 |
| Low | Stream hint `technical` exists in the profile but `ProvisioningStream` has only science, art, commercial | Inconsistent stream vocabulary | Out of scope; recorded |

## 2. Gap list and smallest change for each (NOT implemented, nothing applied)

| # | Gap | Smallest change needed (needs separate approval) |
| --- | --- | --- |
| G1 | JS1/JS2/JS3 cannot be selected in onboarding, account type or profile | Frontend only: widen `StartingPointProfile.ssClass` to include `"js1" \| "js2" \| "js3"`; add three presets to `AccountTypeGate` (`userType: "senior_secondary"`, `ssClass: "jsN"`) and a copy-safe setup form variant. Backend column `ss_class` is already a free string, so no migration is expected (confirm there is no CHECK constraint on `student_starting_points.ss_class` before relying on this); optionally add an API validator accepting the six values. Also `homeStage.resolveHomeStage` must return a JS key so Home does not fall into SS copy |
| G2 | No school-confirmed stream names or subject combinations | A school-owned record: `school_streams(id, school_id, name, subjects[], source_note, confirmed_by, confirmed_on, verification)` plus a read endpoint scoped to the student's affiliated school. Secondary school owners (only) maintain it. Migration to be prepared and not applied |
| G3 | Requirement view per stream needs subject-set-to-programme requirement lookup with source, date, state | Read-only endpoint that, for a given confirmed subject set, returns programmes with `programmeTrust`-style status per programme. Matching rules unchanged; indication wording retained until CLAUDE.md open item 2 is confirmed |
| G4 | Resume and saved decisions are device-only | Either store `{route, openedAt}` and stream/subject/programme choices in the guidance-path JSON (`path` is `dict[str, Any]`, but the client sanitizer and report renderer would need to allow a `beforeYouChoose` key), or a small `student_byc_state` table. JS2 trusted-adult questions are minors' free text: keep device-only unless a privacy review approves storage and a guardian/adviser sharing design |
| G5 | Curated specialisation-to-role and profession-to-programme links (Cardiology to Cardiologist, Physiotherapy as a separate route) | Data review only: confirm which fields have such links in the existing relationship tables and add the missing rows through the normal seed review. UI must hide the section where links do not exist |
| G6 | Alternative routes ("other programmes to investigate") | Needs a reliable relationship source. The existing Direct/Functional/Adjacent programme-domain links may serve it; confirm before surfacing |
| G7 | School-owner side (JS stage selector, import validation, API authorization, owner-only visibility) | Separate admin PR (addendum PDF). Includes widening `ProvisioningStudentType`, API enum, import validation, and owner-type authorization |

## 3. Journey and screen plan

Entry routes (all inside Explore, no new tab, Search stays for known
destinations, Opportunities untouched):

1. **Career in mind** -> Search roles (existing) -> role page (field, programmes) -> programme requirements (existing trust panel).
2. **Field I like** -> domains (existing) -> areas of specialisation -> roles -> programmes.
3. **Help me discover** -> domains and Skills Matcher; several fields, no single verdict.
4. **Compare streams** -> stage dependent:
   - JS1 "What are streams?": explanation as options, no decision, no comparison.
   - JS2: subject-and-programme connections (existing matcher, indication only), plus up to 5 on-device questions for a trusted adult.
   - JS3: school-confirmed stream comparison (empty state until G2), status legend, deep link to programme requirement pages.

Screen contract, `BeforeYouChoosePanel` (Explore, signed-in student with JS stage):

- Data: starting point (`getStartingPoint`), on-device resume record, on-device questions. No other reads.
- States: loading (resume read is non-blocking, panel renders immediately), no route selected, route selected, resumed route, JS3 not-confirmed (empty/locked), JS3 confirmed (only when complete verified records are supplied), session changed (alert), question empty/duplicate/full/saved.
- Events: press route -> select + write resume (guarded) -> detail shown; press action -> existing screen; save question -> clean, dedupe, cap, guarded write -> list updated, polite status.
- Persistence: AsyncStorage keys per user id; ignored if the signed-in user changes; no network.
- Failure: stale-session check throws `SessionChangedError`; nothing is written and the assertive alert shows. Other storage errors are non-fatal.
- Accessibility: header roles, button roles with `selected`/`disabled` state, 44px minimum targets, polite live regions, text inputs labelled, no colour-only state.
- Responsive: entry cards one column below the tablet breakpoint, two above.
- Home: `BeforeYouChooseHomeCard` (stage, resume line) opens Explore; Home layout otherwise unchanged.

### PR split

1. (this PR) Stage-aware panel in Explore and Home card keyed off a recorded JS stage; honest JS3 empty state; on-device resume and questions; tests; audit.
2. Stage selection (G1): onboarding preset, profile edit, `resolveHomeStage`, copy-safe setup form.
3. School-confirmed streams contract (G2) prepared for approval, then JS3 comparison and programme requirement lookup (G3).
4. Account-level resume and saved decisions into My World (G4), after privacy review.
5. Specialisation and role steps and alternative routes (G5, G6) where data exists.
6. School-owner admin JS stage management (G7).

## 4. Implemented in this PR (step 1)

- `src/lib/beforeYouChoose.ts`: stage resolution, stage copy, entry routes, JS3 stream-comparison view model, on-device resume and questions with the stale-session guard.
- `src/components/careerIntelligence/BeforeYouChoosePanel.tsx`, `BeforeYouChooseHomeCard.tsx`.
- Wiring in `ExploreScreen.tsx` (above the admission card) and `CareerHomeScreen.tsx`.
- Stage source: `ssClass` of a `senior_secondary` profile equal to `js1|js2|js3`. Nothing derives a JS stage from SS values. Because nothing writes such a value yet (G1), the panel is dormant for real users until G1 lands. It is not enabled by a flag or guess.
- Deliberately not done: stream definitions, subject combinations, requirement values, metrics, match percentages, saved-pathway writes to the server, school-owner admin, any backend or SQL change.

## 5. Pre-existing breakage found on main (not part of this feature)

`main` is red (CI gate, Frontend Checks, all jest shards, Backend, Migration lint). Merge commit
`3a8da90` ("Merge main into new-mockups", #388) collapsed `src/screens/admin/LearningInterestScreen.tsx`
and the tail of `src/components/onboarding/LiveAdmissionSearchField.test.tsx` into text with literal
`\n` sequences, so tsc, jest and `expo export` fail with syntax errors. After expanding the literal
`\n`, LearningInterestScreen is identical to its #381 version apart from one whitespace-only line. This PR
carries a separate, whitespace-only commit restoring both files so its own CI can run. Backend Checks and
Migration lint failures are unrelated to this change and were not touched.

## 6. Verification

- jest (one file per process): `beforeYouChoose.test.ts` 28 tests, `BeforeYouChoosePanel.test.tsx` 17 tests, `src/screens/admin` 113 tests.
- Mutation checks: 10 unit/component mutations plus 2 wiring mutations (Explore and Home gate) in a rebuilt web export; all killed (one initial survivor, resume stage check, was found and a test added).
- Playwright (Chromium, network stubbed, 360x800 and 1440x900): JS1/JS2/JS3 panel shown, JS3 not-confirmed state and legend, JS2 question saved and restored after reload, Home card opens Explore, no panel for SS2 or graduate, no horizontal overflow, no page errors, no network writes from the feature.
