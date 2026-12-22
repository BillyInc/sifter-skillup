# Platform Redesign: User Types and Mockup Reference

## Why this guide exists

This guide connects the three new user experience mockups to the earlier
platform redesign documents. These mockups and requirements are part of the
active redesign scope and must be carried into the current redesign and
implementation work. They are not a future-only idea or an optional backlog
item. Read this guide before changing account selection, student journeys,
career intelligence, or an institution's admin experience. The PDFs are
structural wireframes. They show content order and user tasks; they are not
final visual designs.

## Read the source documents

Read the three earlier redesign documents first:

1. [Platform redesign feedback](../2026-11-18/platform_redesign_feedback_verbatim.pdf)
2. [Student experience blueprint](../2026-11-18/student_experience_ux_ui_blueprint.pdf)
3. [Career intelligence admin blueprint](../2026-11-18/career_intelligence_admin_ux_detailed.pdf)

Then use these new mockups for the additional user journeys:

1. [JS1-JS3: Before You Choose](js1_js3_before_you_choose_mockup.pdf)
2. [JS1-JS3: School owner admin addendum](school_owner_js1_js3_admin_dashboard_addendum.pdf)
3. [Graduate and professional career intelligence](graduate_professional_career_intelligence_mockup.pdf)

The ZIP contained a second copy of the school-owner addendum. It was byte-for-
byte identical, so the repository keeps one copy.

## Product audience model

The platform serves separate user types. Each type has its own reason for using
the product, starting information, and experience. Do not make one type a mode,
sub-profile, or later step inside another type.

| User type | Main outlook | Starting point |
| --- | --- | --- |
| JS1 student | Explore without pressure | Interests, broad fields, and early questions |
| JS2 student | Explore and compare | Fields, programmes, and possible subject routes |
| JS3 student | Prepare for a subject and stream decision | School-confirmed streams and verified programme requirements |
| Graduate | Connect completed education and acquired skills to possible directions | Programme, skills, tools, or methods |
| Professional | Grow in current work or plan a change | Current role and a self-described professional stack |

JS1, JS2, and JS3 are distinct student stages with stage-aware experiences.
Graduates and professionals are also first-class, separate user types. They are
not undergraduate variants, student add-ons, or one shared "adult" type. Give
each group a clear entry, suitable home and exploration prompts, and saved
journeys that retain the context from which the person started.

The types may use the same product shell and connected career knowledge model.
Shared infrastructure must not erase their different outlooks. The mockups
retain the current Home, Explore, Opportunities, Build, My World, and Settings
navigation; they do not add a new main tab.

## JS1-JS3 student experience

"Before You Choose" belongs inside the existing student experience, mainly in
Explore. Home can show a card that opens or resumes an unfinished exploration.
Keep Search for a known destination. Do not turn Opportunities into a stream
decision tool or add another main navigation tab.

Students can begin from a career they have in mind, a field they like, an
open-ended discovery prompt, or a comparison of streams. Preserve their choices
as they move between these routes. Show domains, fields or professions,
programmes, specialisations, roles, streams, and subjects as connected but
different things. For example, Cardiology is a specialisation and Cardiologist
is a role; Physiotherapy is a separate profession and education route.

Make the level of guidance fit the student's stage:

- **JS1:** explore interests, fields, and broad career families without
  pressure to choose a stream now.
- **JS2:** compare fields, programmes, and possible subject routes; save options
  and questions for discussion with a trusted adult or school adviser.
- **JS3:** compare school-confirmed streams and subject combinations against
  target programmes, with the requirement source, date, and verification state.

Stream comparisons are decision support, not universal stream-to-career rules.
Never state that a stream guarantees a career or closes every other route. Use
verified, institution-specific programme requirements and school-confirmed
stream data. Identify missing or unverified information. Do not promise
admission, a later stream change, or career success. Keep language age-appropriate
and protect student privacy.

## School-owner admin access for JS1-JS3

Only secondary school owners may see and manage JS1, JS2, and JS3 on the admin
side. This restriction applies to the whole admin workflow, not just to the
visible stage selector:

- Secondary school owners may select and filter JS stages, create individual
  students, bulk-create or import them, and open their saved student journey.
- Tutorial-centre owners must not see or use JS stages. Keep their existing
  O'Level and UTME context.
- University owners must not see or use JS stages.
- Enforce the restriction in UI permissions, API authorization, and import
  validation. Hiding a control alone is not sufficient.

Extend current student, cohort, and batch workflows where supported. Do not
create a separate JS dashboard, invent student counts or activity, or show
cross-institution student records. JS school stages are not O'Level or UTME
exam contexts.

## Graduate experience

Treat graduates as their own user type. A graduate may start from a completed
programme or from skills, tools, and methods gained through study, projects,
placements, volunteering, independent learning, or other experience. Show
programme connections separately from capability connections. Keep Direct
applications separate from Extended pathways, and explain when extra learning
may be needed. A wish to learn a skill is not evidence that the person already
has it.

Use the existing connected career model; do not create a graduate-only career
database. Retain the existing meanings of Direct, Functional, and Adjacent
programme relationships. Do not add Confidence or Evidence fields to the
student-facing Skills Matcher.

## Professional experience

Treat professionals as their own user type, with an outlook based on current
work and future development. Let them create and edit a professional stack
containing their current role, domain or field, optional specialisation, skills,
tools, methods, and responsibilities or work activities. This stack is
self-described context, not automatic proof of competence or certification.

Offer two distinct goals: grow in the current role, or explore a transition to
another role, field, or specialisation. Compare the person's reviewed stack with
the selected role context. Show transferable capabilities, capabilities to
strengthen, additional capabilities to develop, and related tools or methods
where supported. Saved plans should retain their starting context and target.

Never infer a capability from a job title or promise promotion, salary growth,
employment, or successful career change. Where role requirements or market
signals are missing, say so and show the source and date for supported claims.

## Shared design and data rules

- Reuse the current connected knowledge model and product shell; do not create
  duplicate career taxonomies for graduates, professionals, or JS students.
- Keep user types and entry experiences distinct even when they share services,
  data, or components.
- Do not invent eligibility, stream definitions, subject combinations,
  programme requirements, market demand, salary information, metrics, or career
  guarantees.
- Preserve source, date, and verification details where requirements are shown.
- Do not change database schemas, API contracts, matching rules, canonical data,
  or Supabase state as part of a visual redesign unless separately requested.
  If a mockup needs unsupported data, document the smallest gap instead of
  fabricating an answer.

## Implementation review checklist

Before calling a redesign complete, confirm that:

1. JS1, JS2, JS3, graduates, and professionals are recognized as distinct user
   types with their own appropriate starting outlook.
2. The JS journey changes its prompts and detail by stage and can be resumed.
3. Only secondary school owners can view or manage JS1-JS3 in every admin,
   import, and API path.
4. Graduate programme exploration remains distinct from skills exploration.
5. Professionals can review their self-described stack and choose role growth
   or a career transition.
6. Shared navigation and the existing career knowledge model remain intact.
7. Requirements and claims use supported sources and do not promise outcomes.
8. The actual screens are checked against current code and available data; these
   wireframes alone are not treated as proof that a feature exists.
