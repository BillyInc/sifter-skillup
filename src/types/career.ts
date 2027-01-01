/**
 * Career Intelligence — canonical data contract.
 *
 * This file is the single source of truth for the shape of every
 * career-intelligence entity. The Supabase schema (backend migration) and the
 * FastAPI read routes mirror these names and fields exactly, and the frontend
 * `careerData` client returns them wrapped in {@link DataState}.
 *
 * Modelling rules (CCMAS v3.0 — do not reintroduce "Primary/Secondary"):
 *  - A programme→domain link carries a DOMAIN match type: direct | functional |
 *    adjacent. Ordering is structural; no live labour-market demand signal is
 *    attached until source-backed ingestion is available.
 *  - A role within a matched domain carries a ROLE match: match (>=50% ESCO
 *    coverage) | adjacent (20-49%). Below 20% is not shown.
 *  - Skills are TWO layers: domain-level bridge skills (size scales with the
 *    domain match type) then role-level bridge skills. Adjacent domains add a
 *    conceptual-prerequisite sub-layer that must be learned first.
 *
 * No data ships in this phase — the client returns `coming_soon`/`locked`
 * envelopes. Real NCE/CCMAS rows are imported later with zero UI changes.
 */

import type { DomainMatchType, RoleMatchType } from "../theme";

export type { DomainMatchType, RoleMatchType };
import type {
  EliteScope,
  EliteEntityLevel,
  ElitePublicationStatus,
  EliteVerificationCheckKey,
  NigerianUserTypeKey,
} from "../lib/elitePathwayPolicy";

// ─── Data state envelope ──────────────────────────────────────
// Every data-driven surface handles these uniformly so unbuilt areas render a
// graceful "Coming Soon"/"Locked"/"Pending" state instead of a blank or a fake.
export type DataStatus =
  | "real" // IBASS/CCMAS/NCE-sourced, fully populated
  | "fallback" // standard/national data shown while real data is pending
  | "pending" // request is in flight; show a loading state
  | "coming_soon" // feature designed but not yet populated at all
  | "locked" // gated (e.g. requires an account / not yet released)
  | "error";

export interface DataMeta {
  /** Provenance, shown via the data-freshness badge. */
  verification?: "verified" | "inferred" | "pending";
  /** ISO date the underlying data was last verified. */
  dataDate?: string;
  /** Cited source(s) for the data point. */
  sources?: string[];
  /** Editorial release gates passed for source-backed elite pathway content. */
  verificationChecks?: EliteVerificationCheckKey[];
  /** All or part of this comes from this device, not from the account. `notice` says so. */
  fromDevice?: boolean;
  /** No answer came, because the server could not be reached. Not said of a slow answer. */
  noConnection?: boolean;
  /** Human-readable note for fallback/pending/coming_soon states. */
  notice?: string;
}

export type SourceConfidence = "high" | "medium" | "low" | "unsourced";
export type SourceDataState = "source_backed" | "partial" | "unsourced";

/** Evidence scope used by guidance copy. These are semantic states, not a
 * demand ranking and must not be rendered as scores or ordinal bands. */
export type GuidanceEvidenceState =
  | "source_backed"
  | "context_only"
  | "limited"
  | "not_available"
  | "pending";

export interface GuidanceEvidenceSource {
  id: string;
  label: string;
  url: string;
}

export interface GuidanceEvidenceLens {
  state: GuidanceEvidenceState;
  explanation: string;
  sourceCount?: number;
  sources?: GuidanceEvidenceSource[];
}

export interface GuidanceEvidence {
  /** Nigerian bodies, standards and checked local professional context. */
  nigeria: GuidanceEvidenceLens;
  /** A separate remote-work signal; never inferred from global evidence. */
  remote: GuidanceEvidenceLens;
  /** International occupational or professional evidence. */
  global: GuidanceEvidenceLens;
  limitations?: string[];
}

export interface SourceBackedFields {
  sourceConfidence?: SourceConfidence;
  dataState?: SourceDataState;
  sourceProvenance?: Record<string, unknown>;
  nigerianContext?: Record<string, unknown>;
  guidanceEvidence?: GuidanceEvidence;
}

export interface DataState<T> {
  status: DataStatus;
  data: T | null;
  meta?: DataMeta;
}

// Convenience constructors used by the client and (conceptually) the API.
export function comingSoon<T>(notice?: string): DataState<T> {
  return {
    status: "coming_soon",
    data: null,
    meta: notice ? { notice } : undefined,
  };
}
export function locked<T>(notice?: string): DataState<T> {
  return {
    status: "locked",
    data: null,
    meta: notice ? { notice } : undefined,
  };
}
export function pending<T>(notice?: string): DataState<T> {
  return {
    status: "pending",
    data: null,
    meta: notice ? { notice } : undefined,
  };
}
export function error<T>(notice?: string): DataState<T> {
  return {
    status: "error",
    data: null,
    meta: notice ? { notice } : undefined,
  };
}
export function real<T>(data: T, meta?: DataMeta): DataState<T> {
  return { status: "real", data, meta };
}

// ─── Institution & programme ──────────────────────────────────
export type InstitutionType =
  | "university" // CCMAS / NUC
  | "college_of_education" // NCE / NCCE
  | "polytechnic" // ND / HND / NBTE
  | "monotechnic"
  | "college_of_health" // nursing & allied health
  | "technical_college"; // NABTEB

export interface School {
  id: string;
  name: string;
  institutionType: InstitutionType;
  /** True once IBASS-sourced detail exists for this school (drives the
   *  Data-State-B fallback disclaimer when false). */
  ibassVerified: boolean;
}

export interface ProgrammeCurriculumOutcome {
  outcomeId: string;
  courseCode: string;
  courseTitle: string;
  courseLevel?: number | null;
  /** Source-derived presentation group. It is not a Sociology-only enum. */
  displayGroup?: "programme_core" | "sociology_programme" | "supporting_social_sciences" | "shared_university" | string;
  outcomeIndex: number;
  sourceText: string;
  studentText: string;
  /** Source-derived course summary carried in the locator when available. */
  courseSummary?: string | null;
  sourceLocator: Record<string, unknown>;
  dataState: "source_backed" | "review_only" | "excluded" | string;
}

export interface ProgrammeAbility {
  abilityId: string;
  displayTitle?: string;
  sourceText: string;
  studentText: string;
  sourceLocator: Record<string, unknown>;
  dataState: "source_backed" | "review_only" | "excluded" | string;
}

/** Fixed, source-reviewed explanations attached to a programme curriculum theme.
 * These are not supplemental selections or claims about learner mastery.
 */
export interface ProgrammeThemeGuidance {
  themeKey: string;
  itemKey: string;
  displayOrder?: number | null;
  itemType: "knowledge" | "method" | "competency";
  title: string;
  plainMeaning: string;
  everydayExample: string;
  contextualUse: string;
  expectedOutput: string;
  curriculumAnchors: string[];
  claimEvidence: Record<string, unknown>;
  sources: Array<{
    id: string;
    title: string;
    publisher: string;
    url: string;
    jurisdiction: string;
    locators: Record<string, string>;
  }>;
  learningLabel: string;
  learningUrl: string;
  learningResourceType: "open_course" | "learning_article" | string;
  learningSourceReference: Record<string, unknown>;
  learningLevel?: string | null;
  learningDuration?: string | null;
  learningAccess?: string | null;
  learningVerifiedOn: string;
  selectionState: "fixed_programme_guidance_not_selectable";
  limitations: string[];
}

/** Fixed, source-reviewed explanation of how two learning items connect. */
export interface ProgrammeThemeRelationship {
  themeKey: string;
  relationshipKey: string;
  fromItemType: string;
  fromItemKey: string;
  fromTitle: string;
  toItemType: string;
  toItemKey: string;
  toTitle: string;
  relationshipType: string;
  learnerExplanation: string;
  evidence: string[];
  sources: ProgrammeThemeGuidance["sources"];
  learningLabel: string;
  learningUrl: string;
  learningResourceType: string;
  learningSourceReference: Record<string, unknown>;
  learningVerifiedOn: string;
  selectionState: "fixed_programme_guidance_not_selectable";
  limitations: string[];
}

export interface ProgrammeCurriculumContract {
  status: "available" | "not_seeded" | "unavailable" | string;
  /** Local development fallback from a checked-in reviewed source contract; not DB-seeded. */
  localSourcePreview?: boolean;
  outcomes: ProgrammeCurriculumOutcome[];
  abilities: ProgrammeAbility[];
  /** Fixed Sociology curriculum themes; outcome rows remain evidence, not the student narrative. */
  programmeThemes?: ProgrammeCurriculumTheme[];
  themeGuidance?: ProgrammeThemeGuidance[];
  themeRelationships?: ProgrammeThemeRelationship[];
  sourceAuthority?: {
    parsedSource?: string | null;
    originalPdf?: string | null;
  } | null;
}

export interface ProgrammeCurriculumTheme {
  themeKey: string;
  title: string;
  summary: string;
  narration: string;
  courseCodes: string[];
  courseAnchors: Array<{
    courseCode: string;
    courseTitle?: string | null;
    courseSummary?: string | null;
    sourceLocator?: string | null;
    sourceUrl?: string | null;
  }>;
  source: { title: string; publisher?: string | null; url: string; jurisdiction?: string | null; accessedOn?: string | null };
  groupingStatus: string;
  studentCopyStatus: string;
  studentCopyApproval: string;
  selectionState: "fixed_programme_guidance_not_selectable";
}

export interface Programme {
  id: string;
  /** Standard CCMAS/NCE name. Never shown with the word "CCMAS" in the UI. */
  name: string;
  /** Institution-specific (IBASS) name once available; falls back to `name`. */
  displayName?: string;
  /** Source-backed JAMB name for student-facing headings. */
  studentName?: string | null;
  studentNames?: string[];
  institutionType: InstitutionType;
  discipline: string;
  qualification?: string; // B.Sc, NCE, ND, HND, ...
  durationYears?: number;
  /** Source-backed plain-language programme overview, when the catalogue has one. */
  overview?: string | null;
  /**
   * What this degree teaches. Resolved server-side by following
   * programme_mapping to the JAMB names' CCMAS skills profile, and unioned when
   * several names map to this one programme. Empty means genuinely unmapped —
   * 106 of 239 programmes are.
   */
  /** Legacy compatibility fields; student screens must use curriculumContract. */
  skillsTechnical?: string[] | null;
  skillsTransferable?: string[] | null;
  skillsCount?: number | null;
  /** Clean course-scoped CCMAS contract; legacy skill arrays are not a fallback. */
  curriculumContract?: ProgrammeCurriculumContract;
  /** Reviewed learning/reference links attached to this programme. */
  resources?: CareerLearningResource[];
  /** Source-backed explanations of what the programme capabilities mean here. */
  contextItems?: CareerContextItem[];
  /** Domain links, each with its match type. */
  domains: DomainLink[];
}

// ─── Domain (Step 1: programme → domain) ──────────────────────
export interface DomainLink {
  domainId: string;
  domainName: string;
  /** Plain-language summary of the destination domain, separate from the programme link explanation. */
  domainDescription?: string | null;
  domainDescriptionSources?: Array<{ title: string; shortLabel?: string; url: string; locator: string; jurisdiction?: string | null }>;
  matchType: DomainMatchType; // direct | functional | adjacent
  /** Approved course anchors for this specific programme/domain edge. */
  courseAnchorQuality?: string | null;
  courseAnchorCount?: number | null;
  courseAnchors?: Array<{
    title: string;
    code?: string | null;
    matchedAnchors: string[];
  }>;
  transferableEvidence?: string[];
  /** Edge-specific explanation generated from this programme's approved evidence. */
  explanation?: string | null;
  mappingSource?: string | null;
  eliteFlag?: boolean;
}

export interface Domain {
  id: string;
  name: string;
  cluster: string;
  description?: string;
  /** Domain-level bridge skills — entry conditions for the domain. The set
   *  size scales with the match type (direct: small … adjacent: large). */
  domainBridgeSkills: BridgeSkill[];
  /** Adjacent-only: foundational concepts to acquire before role-level bridge
   *  skills become relevant. Empty for direct/functional links. */
  conceptualPrerequisites?: BridgeSkill[];
  roles: RoleSummary[];
}

// ─── Role (Step 2: domain → role) ─────────────────────────────
export interface RoleSummary {
  id: string;
  name: string;
  alsoKnownAs?: string[];
  match: RoleMatchType; // match (>=50%) | adjacent (20-49%)
  coverageRatio: number; // 0..1, ESCO essential-skill coverage
  eliteFlag?: boolean;
}

export interface Role extends RoleSummary {
  domainId: string;
  description?: string;
  escoCode?: string;
  iscoGroup?: string;
  /** Exact O*NET detailed occupation codes used for tool and competency joins. */
  onetOccupationCodes?: string[];
  /** O*NET Essential Skills records, kept separate from ESCO skills. */
  onetEssentialSkills?: Array<{
    elementId: string;
    elementName: string;
    importance?: number | null;
    source?: string;
    sourceConfidence?: SourceConfidence;
    dataState?: SourceDataState;
  }>;
  /** Role-level bridge skills — ESCO essentials the programme doesn't cover. */
  roleBridgeSkills: BridgeSkill[];
  coveredSkills?: string[];
  careerLadder?: string[];
}

export interface BridgeSkill {
  name: string;
  /** Optional grouping/category from ESCO. */
  category?: string;
  /** Whether the programme already covers this (covered) or it's a gap. */
  covered?: boolean;
}

// ─── Opportunity (employment) ─────────────────────────────────
// Trimmed per scope: no NYSC/PPA, IT placement, or apprenticeship types.
export type OpportunityType =
  | "internship"
  | "graduate_trainee"
  | "entry_level"
  | "fellowship"
  | "contract"
  | "scholarship";

export type WorkMode = "onsite" | "hybrid" | "remote" | "field" | "shift";
export type OpportunityScope = "local" | "global" | "remote";
export type Likelihood = "high" | "medium" | "low";

export interface Organisation {
  id: string;
  name: string;
  sector?: string;
  country?: string;
  nigeriaOffice?: boolean;
  likelihood?: Likelihood;
}

export interface Opportunity {
  id: string;
  title: string;
  organisation: Organisation;
  type: OpportunityType;
  scope: OpportunityScope;
  workMode?: WorkMode;
  /** Which of the six institution types are eligible. */
  eligibleInstitutionTypes: InstitutionType[];
  domainIds?: string[];
  roleIds?: string[];
  country?: string;
  salaryNgnMin?: number;
  salaryNgnMax?: number;
  applicationWindow?: string;
  applicationDeadline?: string;
  careersUrl?: string;
  visaRoute?: string;
  likelihood?: Likelihood;
  /** Long-form detail for the opportunity detail screen. */
  description?: string;
  skills?: string[];
  certifications?: string[];
  meta?: DataMeta;
  /** Funding-opportunity fields when type === scholarship. */
  funded?: "full" | "partial";
  level?: string;
  disciplines?: string[];
  opensLabel?: string;
}

/** Filters for the Opportunities hub. Undefined / empty = no filter. */
export interface OpportunityFilter {
  scope?: OpportunityScope;
  type?: OpportunityType;
  workMode?: WorkMode;
  likelihood?: Likelihood;
  institutionType?: InstitutionType;
  /** Region grouping (e.g. 'nigeria' | 'uk' | 'ireland' | 'remote' | ...). */
  region?: string;
  /** Free-text search query (title/role matching). */
  query?: string;
}

// ─── Scholarships (secondary) ─────────────────────────────────
export interface Scholarship {
  id: string;
  name: string;
  funded?: "full" | "partial";
  level?: string; // Undergrad / Postgrad / PhD ...
  destination?: string;
  disciplines?: string[];
  opensLabel?: string;
  url?: string;
  meta?: DataMeta;
}

// ─── Application windows ──────────────────────────────────────
export type ApplicationWindowStatusValue =
  | "open"
  | "opening_soon"
  | "closing_soon"
  | "closed";

export interface ApplicationWindow {
  id: string;
  title: string;
  organisationName?: string;
  status: ApplicationWindowStatusValue;
  whenLabel: string;
  opportunityId?: string;
  meta?: DataMeta;
}

// ─── User-owned entities (saved / notes / subscriptions) ──────
export type SavedEntityType =
  | "programme"
  | "school"
  | "domain"
  | "subgroup"
  | "role"
  | "comparison"
  | "opportunity"
  | "organisation"
  | "elite_pathway"
  | "resource";

/** What a note can be attached to: any saveable entity, or a global quick note
 *  written from the NoteButton with no entity context. */
export type NoteEntityType = SavedEntityType | "global";

export interface SavedItem {
  id: string;
  entityType: SavedEntityType;
  entityId: string;
  label?: string;
  createdAt: string;
  /** On its way to the account: not stored there or on this device yet. */
  sending?: boolean;
  /** Sent from this device, so the account has it. Its id there is not known yet. */
  sent?: boolean;
}

/** A named collection of the student's saved items (My World). Items are
 *  references to `SavedItem` rows; a collection never owns canonical data. */
export interface Collection {
  id: string;
  name: string;
  kind: "custom" | "starter" | "pathway";
  starterKey?: string | null;
  itemCount: number;
  createdAt?: string;
  updatedAt?: string;
}

/** A suggested collection name. Offered to the student, never auto-created. */
export interface CollectionStarter {
  starterKey: string;
  name: string;
  description: string;
  /** True once the student has already created this starter. */
  created: boolean;
}

/** A saved item as a member of a collection, with the saved object resolved. */
export interface CollectionItem {
  savedItemId: string;
  entityType: SavedEntityType;
  entityId: string;
  label?: string | null;
  savedAt?: string;
  position: number;
  /** Private note; only ever returned to the owner. */
  note?: string | null;
  addedAt?: string;
}

export interface Note {
  id: string;
  /** "global" for a quick note. Read it through `noteMeta`: it can be empty or unknown. */
  entityType: NoteEntityType;
  entityId?: string | null;
  body: string;
  /** User-assigned category for grouping in My World (e.g. "Admissions",
   *  "To research"). Optional; ungrouped notes fall under "Uncategorised". */
  category?: string;
  /** Denormalised label of the entity the note is attached to, so the
   *  My World notes list can render without a second lookup. */
  entityLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionTarget =
  | "opportunity"
  | "organisation"
  | "application_window";

export interface Subscription {
  id: string;
  target: SubscriptionTarget;
  targetId: string;
  createdAt: string;
}

// ─── Search ───────────────────────────────────────────────────
export interface ProgrammeSearchResult {
  id: string;
  name: string;
  institutionType: InstitutionType;
  discipline?: string;
}

// ══════════════════════════════════════════════════════════════
// PHASE 7 — Elite pathways · bridge architecture · special flows
// All data-gated: careerData returns `coming_soon` envelopes for now and the
// screens render structure (fixed model labels) with graceful pending bodies.
// No mock rows are introduced here.
// ══════════════════════════════════════════════════════════════

// ─── Elite pathways (evidence-gated; no fixed count) ──────────
export interface ElitePathwaySummary {
  id: string;
  name: string;
  /** Grouping among the elite domains (e.g. "Finance", "Tech", "Law"). */
  cluster?: string;
  firms?: string[];
  compensationLabel?: string;
  selectivityLabel?: string;
  /** True when Nigerians have a structural edge into this path. */
  nigerianAdvantage?: boolean;
  eliteFlag?: true;
  /** Evidence scope: local, global, or a documented Nigeria-to-global route. */
  eliteScope?: EliteScope;
  /** Whether the label is merely under review or safe to publish. */
  publicationStatus?: ElitePublicationStatus;
  /** Whether the label applies to a domain, subgroup, role, or route. */
  entityLevel?: EliteEntityLevel;
  /** Plain-language explanation shown beside the label. */
  evidenceExplanation?: string;
}

/** A stage in the Formation → Pinnacle progression for an elite path. */
export interface EliteStage {
  title: string;
  body?: string;
  milestones?: string[];
}

export interface ElitePathway extends ElitePathwaySummary {
  description?: string;
  /** "Formation" — how you build toward the path from a Nigerian start. */
  formation?: EliteStage[];
  /** "Pinnacle" — what the top of this path looks like. */
  pinnacle?: EliteStage[];
  /** Links to the per-domain 6-layer bridge plan (Model 5). */
  bridgePlanId?: string;
  meta?: DataMeta;
}

/** "Is Elite Right For Me" — a short self-check, NOT a personality test. */
export interface EliteReadinessQuestion {
  id: string;
  prompt: string;
  options: { value: string; label: string; weight?: number }[];
}

export interface EliteReadinessResult {
  fit: "strong" | "possible" | "explore_first";
  summary: string;
  suggestions?: string[];
}

// ─── Bridge architecture (Model 5 — the honest 6-layer engine) ─
export type BridgeLayerKey =
  | "global_standard" // the global benchmark for the destination
  | "nigerian_qualification_map" // honest NG-equivalence (no over-claiming)
  | "bridge_inventory" // top-ups, Direct Entry, ELR, CFA/ACCA, PLAB, SQE…
  | "timeline_cost" // realistic time + money
  | "employer_entry" // the Nigerian employer entry point
  // Layer 6 — "Proof of Concept": real, named people who have actually walked
  // this route. The wire key stays `ownership_path` for backend compatibility;
  // the user-facing title is the authority on what the layer means.
  | "ownership_path";

/** The fixed, ordered set of bridge layers — the model's spine, not data. */
export const BRIDGE_LAYER_ORDER: {
  key: BridgeLayerKey;
  title: string;
}[] = [
  { key: "global_standard", title: "Global standard" },
  { key: "nigerian_qualification_map", title: "Nigerian qualification map" },
  { key: "bridge_inventory", title: "Bridge inventory" },
  { key: "timeline_cost", title: "Timeline & cost" },
  { key: "employer_entry", title: "Nigerian employer entry point" },
  { key: "ownership_path", title: "Proof of Concept" },
];

export interface BridgeLayer {
  key: BridgeLayerKey;
  title: string;
  body?: string;
  items?: string[];
}

export interface BridgePlan {
  id: string;
  from: string; // starting point
  to: string; // destination
  layers: BridgeLayer[];
  coveredUserTypes?: NigerianUserTypeKey[];
  meta?: DataMeta;
}

// ─── Special flows (dedicated starting-point / pivot screens) ──
export interface PhdRoute {
  id: string;
  /** e.g. "Quant finance & data science", "IO direct research". */
  title: string;
  body?: string;
  /** What actually selects you (e.g. "technical interview, not CV"). */
  signals?: string[];
  bridgePlanId?: string;
}

export type CareerChangeType =
  | "job_switch" // same field, new employer/role
  | "adjacent_pivot" // neighbouring field
  | "significant_change" // a real domain change
  | "forced_change"; // redundancy / sector collapse

export interface SkillsTranslation {
  id: string;
  from: string; // "Banking"
  to: string; // "Tech / fintech"
  bridgeCredential?: string; // "CFA", "PMP", "CIPD"…
  notes?: string;
}

export interface CareerChangerPath {
  type: CareerChangeType;
  title: string;
  body?: string;
  /** Priority Nigerian pivots for this change type. */
  translations?: SkillsTranslation[];
}

export interface QualificationUpgrade {
  id: string;
  /** e.g. "OND → Direct Entry → 200L → B.Sc (3 yrs)". */
  title: string;
  body?: string;
  steps?: string[];
  requirements?: string[];
}

export interface Chartership {
  id: string;
  name: string; // "CFA", "COREN / CEng (ELR)", "ICAN/ACCA"…
  field?: string;
  body?: string;
  exemptions?: string[];
  meta?: DataMeta;
}

// ══════════════════════════════════════════════════════════════
// v2 CONTRACT (post-sweep taxonomy — matches migration_career_v2.sql
// + backend/routes/career_routes.py). The API returns these shapes wrapped
// in DataState. Wired into screens in Phase 6; additive so existing types
// keep compiling. Domain/role ids here are the STABLE keys (D001 / "D001|role").
// ══════════════════════════════════════════════════════════════

/** Readiness = agent-verified domain match_type × role tier (NOT token coverage). */
export type Readiness = "ready" | "bridge" | "stretch";

export interface CertificationV2 extends SourceBackedFields {
  name: string;
  body?: string;
  region?: "global" | "nigeria";
  /** Evidence scope for where the credential is relevant; this is not a demand score. */
  marketScope?: "nigeria" | "global" | "nigeria_and_global" | "not_established";
  marketNote?: string;
  level?: "foundation" | "professional" | "advanced";
  /** Why it gates at its placement level (gateway/subgroup/role_hint). */
  gateReason?: string;
  /** What the record is; these are not interchangeable credential types. */
  credentialType?:
    | "certification_or_qualification"
    | "professional_registration_or_licence"
    | "membership_or_accreditation"
    | "training_or_course";
  /** Provider lifecycle, separate from catalogue retention. */
  availabilityStatus?:
    | "active"
    | "temporarily_unavailable"
    | "retired"
    | "superseded";
  currentRecommendation?: boolean;
  retainInCatalogue?: boolean;
  reopenPossible?: boolean | null;
  availabilityNote?: string | null;
  statusSourceUrl?: string | null;
  statusCheckedAt?: string | null;
  replacementName?: string | null;
  replacementUrl?: string | null;
  guidanceOwner?: "domain" | "subgroup" | "role" | "role_aggregated" | "review_only" | "audit_only" | null;
  reviewStatus?: "approved_guidance_v1" | "review_only" | "unverified" | "rejected" | null;
  ownershipScope?: "domain" | "subgroup" | "role" | "audit_only" | null;
}

export interface ToolV2 extends SourceBackedFields {
  tool: string;
  /** distinctive = characterises the field; common = widely-used, also expected. */
  group: "distinctive" | "common";
  roleFreq?: number | null;
  source?: string; // onet | curated_creative
  elementName?: string | null;
  elementId?: string | null;
  /** Domain-owned purpose-first route; absent for legacy role/subgroup rows. */
  purposeKey?: "collect" | "organise" | "analyse" | "compute" | "map" | "communicate" | "other" | null;
  purposeLabel?: string | null;
  purposeDescription?: string | null;
  purposeSource?: Record<string, unknown>;
  /** Explicit ownership prevents role-aggregated tools becoming domain advice. */
  guidanceOwner?: "domain" | "subgroup" | "role" | "role_aggregated" | "review_only" | "audit_only" | null;
}

export interface ToolGroups {
  distinctive: ToolV2[];
  common: ToolV2[];
}

/**
 * A learner-facing explanation of an item in its selected context.  The same
 * skill or tool may appear more than once because its use can change between
 * a domain, subgroup and role.
 */
export type ContextItemPriority = "start_here" | "build_next" | "useful_later" | "optional";

export interface CareerContextItemRelationship {
  relationshipType: "builds_on" | "works_with" | "supports" | "alternative" | "complements" | "qualifies_for";
  relationshipStatus: "source_backed" | "review_required" | "not_established";
  /** Explicit approval in the consolidated D078 relationship contract; advisory only. */
  reviewedContractRelationship?: boolean;
  /** Plain-language, item-specific reason for this link; never infer from its type or limitations. */
  learnerExplanation?: string | null;
  /** Only an explicitly approved hard prerequisite can constrain saved-plan order. */
  sequenceApproved?: boolean;
  sequencePolicy?: "hard_prerequisite" | "conditional_prerequisite" | "workflow" | "advisory" | "none" | null;
  sequenceCondition?: string | null;
  sequenceScope?: {
    programmeIds?: string[];
    domainIds?: string[];
    areaIds?: string[];
    roleIds?: string[];
  } | null;
  fromItemType: CareerContextItem["itemType"];
  fromItemKey: string;
  toItemType?: CareerContextItem["itemType"] | null;
  toItemKey?: string | null;
  toName?: string | null;
  sourceIds?: string[];
  sourceReferences?: Array<{ id?: string; title?: string; url: string; region?: string | null; evidenceType?: string | null }>;
  evidenceLimitations?: string[];
}

/** Evidence-backed applicability from one learning item to a downstream path.
 * "Supports" is not a guarantee of employment or qualification.
 */
export interface CareerContextItemPathTarget {
  targetLevel: "subgroup" | "role";
  targetKey: string;
  targetLabel: string;
  useCaseKey?: string | null;
  requirementLevel: "needed" | "useful" | "optional";
  pathReason: string;
  relationshipStatus: "source_backed";
  sourceIds: string[];
  sourceReferences: Array<{ id?: string; title?: string; url: string; region?: string | null; evidenceType?: string | null }>;
  evidenceLimitations: string[];
}

export interface CareerContextItem {
  contextLevel: "programme" | "domain" | "subgroup" | "role";
  contextKey: string;
  domainId: string;
  itemType: "skill" | "competency" | "tool" | "certification" | "method" | "knowledge" | "resource";
  itemKey: string;
  name: string;
  plainMeaning: string;
  contextualUse: string;
  expectedOutput?: string | null;
  /** Separately scoped explanations for the programme → domain → area → role handoff. */
  programmeContext?: string | null;
  domainContext?: string | null;
  areaContext?: string | null;
  roleContext?: string | null;
  /** Presentation grouping; does not imply that items share the same requirement status. */
  themeKey?: string | null;
  themeLabel?: string | null;
  useCaseKey?: string | null;
  /** Necessity for this path, separate from the item's learning-order priority. */
  requirementLevel?: "needed" | "useful" | "optional" | null;
  requirementReason?: string | null;
  /** Display contract for the progressive programme → domain → area → role path. */
  learningStage?: string | null;
  sequenceBand?: string | null;
  sequenceKind?: "compulsory" | "recommended" | "conditional" | "alternative" | "complementary" | "specialist" | "tool_support" | "optional" | null;
  sequenceOrder?: number | null;
  selectionGroup?: string | null;
  coLearningGroup?: string | null;
  displayWhyNext?: string | null;
  blocksProgression?: boolean;
  /** Learning order is assigned within a selected specialization or role path, not globally at domain foundation. */
  priority?: ContextItemPriority | null;
  priorityReason?: string | null;
  learningOrder?: ContextItemPriority | null;
  prerequisites: string[];
  /** Reviewed preparation notes; not automatically hard sequencing edges. */
  complements?: string[];
  /** Task-dependent approaches, not necessarily equivalent substitutions. */
  validAlternatives?: string[];
  relatedItems: string[];
  /** Normalized, source-backed cross-type edges when the additive edge table is present. */
  relationships?: CareerContextItemRelationship[];
  /** Verified downstream specializations/roles this item supports. */
  pathTargets?: CareerContextItemPathTarget[];
  sourceIds: string[];
  sourceReferences: Array<{
    id?: string;
    title?: string;
    url: string;
    region?: string | null;
    evidenceType?: string | null;
  }>;
  sourceLocators: Array<Record<string, unknown>>;
  geographicScope: "nigeria" | "global" | "nigeria_to_global";
  evidenceLimitations: string[];
  evidenceType: "source_supported_synthesis";
  sourceConfidence: SourceConfidence;
  dataState: "source_backed";
  /** A learner-facing item requires both approved claims and a verified link. */
  claimReviewState?: "approved" | "review_required" | "excluded";
  claimEvidence?: Record<string, unknown>;
  linkState?: "linked" | "no_link" | "review_required";
  linkUrl?: string | null;
  linkTitle?: string | null;
  linkSourceReference?: Record<string, unknown>;
  linkAccessedAt?: string | null;
  linkConfidence?: SourceConfidence;
  linkEvidence?: Record<string, unknown>;
  linkMediaType?: "book" | "document" | "video" | "course" | "tutorial" | "practice" | "dataset" | "software" | "webpage" | null;
  linkLearningLevel?: "beginner" | "intermediate" | "advanced" | "expert" | "all_levels" | null;
  linkSequenceOrder?: number | null;
  /** Other individually checked links attached to this same item. */
  additionalLearningLinks?: Array<{
    sourceId?: string | null;
    title: string;
    url: string;
    locator?: string | null;
    access?: string | null;
    kind?: string | null;
    rationale?: string | null;
    mediaType?: "book" | "document" | "video" | "course" | "tutorial" | "practice" | "dataset" | "software" | "webpage" | null;
    learningLevel?: "beginner" | "intermediate" | "advanced" | "expert" | "all_levels" | null;
    sequenceOrder?: number | null;
  }>;
  linkKind?: string | null;
  linkLevel?: string | null;
  linkLanguage?: string | null;
  linkAccess?: string | null;
  linkDuration?: string | null;
  noLinkReason?: string | null;
  guidanceOwner?: "programme" | "domain" | "subgroup" | "role" | "role_aggregated" | "review_only" | "audit_only" | null;
  verifiedAt: string;
}

/** A source-backed method or concept. This is not proof that a student has
 * demonstrated competence in it. */
export interface ComputationalMethodEvidence {
  name: string;
  classification: "knowledge" | "skill" | "competence" | "tool" | "unknown";
  competenceStatus: "not_demonstrated" | "demonstrated" | "unknown";
  escoId?: string | null;
  description?: string | null;
  evidenceRoles?: string[];
  sourceProvenance?: Record<string, unknown>;
  dataState?: SourceDataState;
  claimReviewState?: "approved" | "review_required" | "excluded";
  learningUrl?: string | null;
  learningLinkTitle?: string | null;
  learningLinkVerifiedAt?: string | null;
}

export interface SubgroupV2 extends SourceBackedFields {
  id: string;
  iscoSubmajor?: string;
  /** Student-friendly cluster name (e.g. "Traders & Brokers"). */
  name: string;
  description?: string;
  whatPeopleDo?: string | null;
  /** Optional structured orientation owned by this subgroup record. */
  studentOrientation?: DomainStudentOrientation;
  workContext?: Array<{ name: string; frequency?: string; share?: number }>;
  /** Source-defined subgroup presentation order; lower values appear first. */
  displayOrder?: number | null;
  roleCount?: number;
  clusterSkills: string[];
  skillSources?: Record<string, unknown>;
  methodEvidence?: ComputationalMethodEvidence[];
  tools: ToolGroups;
  certifications: CertificationV2[]; // specialization certs
  resources?: CareerLearningResource[];
  contextItems?: CareerContextItem[];
  /** Current specialization/practice area provenance (used by D078). */
  areaSources?: Array<{ id?: string | null; title?: string | null; url: string; locator?: string | null }>;
  areaRoutes?: Array<{
    areaId: string;
    areaName?: string;
    status?: "reviewed_supported" | "reviewed_conditional" | string;
    rationale?: string | null;
    condition?: string | null;
    positiveTaskEvidence?: string | null;
    sourceReferences?: Array<{ url: string }>;
  }>;
  /** Reviewed D078 role-to-area routes, including conditional routes. */
  areaRoleOptions?: Array<DomainRoleSummary & {
    areaRouteStatus: "reviewed_supported" | "reviewed_conditional";
    areaRouteReason?: string | null;
    areaRouteCondition?: string | null;
    areaTaskEvidence?: string | null;
    areaRouteSources?: Array<{ url: string }>;
  }>;
  isCurrentAreaOfSpecialization?: boolean;
}

export interface DomainRoleSummary {
  key: string; // "D011|securities trader"
  name: string;
  description?: string;
  studentOrientation?: DomainStudentOrientation;
  /** Small source-backed work preview shown on subgroup/domain role cards. */
  workProfile?: Pick<RoleWorkProfile, "sourceRecordStatus" | "activities" | "workActivities" | "workContext" | "sourceLinks" | "limitations" | "dataState"> & {
    activityPreview?: string[];
    workActivityPreview?: string[];
  } | null;
  tier?: "entry" | "mid" | "senior";
  alsoKnownAs?: string[];
  subgroupId?: string | null;
  /** Current reviewed D078 area routes; legacy subgroup ownership is not the area taxonomy. */
  areaIds?: string[];
  areaRoutes?: Array<{
    areaId: string;
    areaName?: string;
    status?: "reviewed_supported" | "reviewed_conditional" | string;
    rationale?: string | null;
    condition?: string | null;
    positiveTaskEvidence?: string | null;
    sourceReferences?: Array<{ url: string }>;
  }>;
  eliteStatus?: string;
  resources?: CareerLearningResource[];
  /** True only when this specific role has reviewed, role-owned student guidance. */
  guidanceAvailable?: boolean;
}

/** Source-backed work evidence joined from an occupation profile. */
export interface RoleWorkProfile {
  sourceRecordStatus: "source_backed" | "source_role_only" | "not_available";
  onetOccupationCodes: string[];
  activities: string[];
  workActivities: Array<{ name: string; importance?: number }>;
  jobZones: Array<{
    zone?: number | null;
    name?: string;
    experience?: string;
    education?: string;
    job_training?: string;
  }>;
  educationSignals: Array<{ label: string; share?: number }>;
  workContext: Array<{ name: string; frequency: string; share?: number }>;
  relatedOccupations: string[];
  wefSignals: Array<{
    wefLabel: string;
    categories: string[];
    sourceId?: string;
    sourceUrl?: string;
  }>;
  sourceLinks: Array<{ label?: string; url: string; source_id?: string }>;
  sourceProvenance?: Record<string, unknown>;
  limitations: string[];
  dataState?: SourceDataState;
}

/** A domain-owned foundation item in the student guidance sequence. Legacy
 * role-prevalence fields remain typed for audit/admin compatibility but are not
 * used as student-facing domain recommendations. */
export interface FoundationSkill {
  skill: string;
  /** Fraction of role profiles only when this is explicitly role-derived. */
  prevalence?: number;
  /** Absolute role count only when this is explicitly role-derived. */
  n?: number;
  /** Student-facing stage for a domain-owned learning sequence. */
  stage?: "start_here" | "build_next" | "choose_area" | "prepare_for_role";
  /** Why this item appears at this point in the sequence. */
  priorityReason?: string;
  /** Short evidence note shown when the student opens the explanation. */
  evidenceNote?: string;
}

/** Student-friendly orientation for deciding whether a domain is worth exploring. */
export interface DomainStudentOrientation {
  /** A short student-facing introduction used in the domain hero. */
  shortIntro?: string;
  short_intro?: string;
  whatItStudies?: string;
  what_it_studies?: string;
  questions?: string[];
  whatPeopleDo?: string;
  what_people_do?: string;
  /** Concrete kinds of work or outputs a student can expect to encounter. */
  outputs?: string[];
  /** The evidence-to-explanation sequence used in the field. */
  howWorkHappens?: string[];
  whereProgrammeFits?: string;
  /** Separately scoped, source-backed orientation additions. */
  globalContext?: string;
  nigerianContext?: string;
  entryExpectations?: string;
  opportunitiesAndConstraints?: string;
  /** Evidence shown beside the exact approved overview claim. */
  evidenceByField?: Record<string, Array<{
    title: string;
    shortLabel?: string;
    url: string;
    locator: string;
    jurisdiction?: string | null;
    supports?: string | null;
  }>>;
  /** Helps a student decide whether to explore this field further. */
  decisionGuide?: string;
  relatedProgrammes?: string[];
  /** Short provenance note for student-readable attribution. */
  sourceNote?: string;
}

/** Evidence-backed explanation for one programme-to-domain relationship. */
export interface ProgrammeDomainConnection {
  programmeId: string;
  programmeName: string;
  relationship: DomainMatchType;
  explanation: string;
  /** Separates reviewed programme learning from what the selected domain adds next. */
  curriculumContextHeading?: string;
  domainAddsHeading?: string;
  /** Clarifies shared foundations versus optional and downstream route additions. */
  domainAddsExplanation?: string;
  /** Narrative synthesis of source-backed programme learning that transfers to the selected field. */
  transferableLearningNarrative?: string;
  curriculumAvailable: boolean;
  curriculumCourseCount?: number;
  courseAnchorQuality?: string | null;
  courseAnchors?: Array<{
    title: string;
    code?: string | null;
    matchedAnchors: string[];
  }>;
  /** Exact source-backed programme outcomes whose text supports this domain edge. */
  curriculumOutcomes?: Array<{
    outcomeId?: string | null;
    courseCode?: string | null;
    courseTitle?: string | null;
    studentText: string;
    evidenceText?: string | null;
  }>;
  /** Full reviewed programme themes and course outcomes; not gated by domain transfer matches. */
  programmeCurriculumThemes?: Array<{
    themeKey: string;
    title: string;
    summary: string;
    narration: string;
    connectionExplanation: string;
    directTransferEvidenceStatus: "matched" | "no_exact_match_in_current_transfer_record" | string;
    matchedCourseCodes: string[];
    matchedOutcomeIds: string[];
    courseAnchors: ProgrammeCurriculumTheme["courseAnchors"];
    matchedCourseAnchors: ProgrammeCurriculumTheme["courseAnchors"];
    programmeOutcomes: Array<{
      outcomeId?: string | null;
      courseCode?: string | null;
      courseTitle?: string | null;
      studentText: string;
      courseSummary?: string | null;
      sourceLocator: Record<string, unknown>;
    }>;
    transferableEvidence: string[];
    source?: ProgrammeCurriculumTheme["source"];
    studentCopyStatus?: string;
    studentCopyApproval?: string;
  }>;
  transferableEvidence?: string[];
  mappingSource?: string | null;
  sourceReviewRequired?: boolean;
  reviewRequired?: boolean;
}

export interface DomainV2 extends SourceBackedFields {
  id: string; // domain_key e.g. "D001"
  name: string;
  /** Programme context added by the guided selector; absent in context-free exploration. */
  programmeMatchType?: DomainMatchType;
  /** The specific programme-to-domain explanation when opened from guidance. */
  programmeConnection?: ProgrammeDomainConnection | null;
  cluster?: string;
  clusters: string[];
  description?: string;
  descriptionSources?: Array<{ title: string; shortLabel?: string; url: string; locator: string; jurisdiction?: string | null }>;
  studentOrientation?: DomainStudentOrientation;
  institutionType: string[];
  eliteDomain: boolean;
  /** L1 common skills, prevalence-ranked (≥30% + adaptive floor). */
  foundationSkills: FoundationSkill[];
  foundationSkillSources?: Record<string, unknown>;
  roleCount?: number;
  /** Domain-wide tools (distinctive + also-expected common). */
  tools: ToolGroups;
  /** Field-wide licence-to-practise certs only (may be empty for unlicensed fields). */
  gatewayCertifications: CertificationV2[];
  roleHintCertifications: CertificationV2[];
  /** Domain-level bridge skills (cover/bridge split). */
  domainBridgeSkills?: { name: string; covered?: boolean }[];
  subgroups: SubgroupV2[];
  roles: DomainRoleSummary[];
  resources?: CareerLearningResource[];
  contextItems?: CareerContextItem[];
}

export interface DomainRoleV2 extends SourceBackedFields {
  key: string;
  name: string;
  /** Source-backed occupation explanation, when the role source provides one. */
  description?: string;
  studentOrientation?: DomainStudentOrientation;
  subgroupId?: string | null;
  /** Reviewed D078 routes; can include more than one area and conditional routes. */
  areaIds?: string[];
  areaRoutes?: Array<{
    areaId: string;
    areaName?: string;
    status?: "reviewed_supported" | "reviewed_conditional" | string;
    rationale?: string | null;
    condition?: string | null;
    positiveTaskEvidence?: string | null;
    sourceReferences?: Array<{ url: string }>;
  }>;
  tier?: "entry" | "mid" | "senior";
  alsoKnownAs?: string[];
  iscoGroup?: string;
  escoCode?: string;
  eliteStatus?: string;
  essentialSkills: string[];
  optionalSkills: string[];
  /** The selected programme-to-domain explanation when opened in guidance. */
  programmeConnection?: ProgrammeDomainConnection | null;
  essentialSkillUris?: string[];
  optionalSkillUris?: string[];
  /** O*NET task, activity and preparation evidence, when a code is mapped. */
  workProfile?: RoleWorkProfile | null;
  computationalMethods?: (ComputationalMethodEvidence & { subgroupId?: string | null })[];
  escoOccupationUris?: string[];
  onetOccupationCodes?: string[];
  onetEssentialSkills?: Array<{
    elementId: string;
    elementName: string;
    importance?: number | null;
    source?: string;
    sourceConfidence?: SourceConfidence;
    dataState?: SourceDataState;
  }>;
  /** Tools owned by this role, distinct from domain/subgroup tools. */
  tools?: RoleToolV2[];
  /** Optional tools owned by the selected D078 area route, shown as inherited area options on a role page. */
  areaToolOptions?: CareerContextItem[];
  /** Certifications owned by this role, distinct from domain/subgroup certs. */
  certifications?: CertificationV2[];
  /** Every domain this role is reachable from (multi-domain by design). */
  appearsIn: { domainId: string; domainName: string; roleKey: string }[];
  /** Explicit parent context used to render the programme-to-role continuation. */
  parentContext?: {
    domainId?: string | null;
    domainName?: string | null;
    subgroupId?: string | null;
    subgroupName?: string | null;
    domainFoundation?: FoundationSkill[];
    domainItems?: CareerContextItem[];
    subgroupItems?: CareerContextItem[];
  };
  /** Role-level bridge skills (covered/missing split). */
  coveredSkills?: string[];
  roleBridgeSkills?: { name: string; covered?: boolean }[];
  careerLadder?: string[];
  resources?: CareerLearningResource[];
  contextItems?: CareerContextItem[];
}

/** A programme→domain→role readiness row (from programme_role_score). */
export interface RoleReadiness {
  roleKey: string;
  roleName: string;
  label: Readiness;
  coverage?: number;
  tier?: string;
  subgroupLabel?: string;
  bridgeSkills: string[]; // the gap = LevelUp target
}

// ─── Disambiguation search (grouped) ──────────────────────────
export interface CareerSearchResult {
  /** The user's chosen task for this search, when the command centre supplied one. */
  searchIntent?: SearchIntent;
  /** Starting-point persona used to select the correct destination. */
  userType?: string | null;
  /** Current undergraduate university, when the starting-point profile has one. */
  schoolId?: string | null;
  searchContext?: {
    label: string;
    guidance: string;
  };
  domains: { id: string; name: string; cluster?: string }[];
  subgroups?: {
    id: string;
    name: string;
    domainId?: string;
    domainName?: string;
  }[];
  roles: {
    name: string;
    tier?: string;
    /** The role resolves to these domains — user picks which context. */
    domains: { domainId: string; domainName: string; roleKey: string }[];
  }[];
  programmes: ProgrammeSearchResult[];
  universities?: {
    id: string;
    name: string;
    institutionType?: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
  }[];
  skills?: {
    id: string;
    name: string;
    domainId?: string;
    domainName?: string;
    context?: string;
  }[];
  tools?: {
    id: string;
    name: string;
    domainId?: string;
    domainName?: string;
    group?: string;
  }[];
  certifications?: {
    id: string;
    name: string;
    domainId?: string;
    domainName?: string;
    level?: string;
    region?: string;
  }[];
  opportunities?: {
    id: string;
    title: string;
    type?: string;
    scope?: string;
    region?: string | null;
  }[];
}

export interface RoleToolV2 extends SourceBackedFields {
  name: string;
  group?: "distinctive" | "common";
  description?: string;
  /** Optional structured orientation owned by this role record. */
  studentOrientation?: DomainStudentOrientation;
  toolUrl?: string;
  source?: string;
  elementName?: string | null;
  elementId?: string | null;
}

export interface SkillDiscoveryResult {
  terms: string[];
  matchMode: "both" | "either";
  intent?: "learned" | "intended";
  userType?: string | null;
  userTypes?: string[];
  adminType?: string | null;
  allowedUserTypes?: string[];
  streamOptions?: string[];
  streamRequired?: boolean;
  audience: "student" | "school_guidance" | "provider_guidance" | "university_curriculum";
  categories: string[];
  domains: {
    id: string;
    name: string;
    cluster?: string | null;
    description?: string | null;
    matchedSkills: string[];
    unmatchedSkills: string[];
    gaps: string[];
    matchScore: number;
    matchLabel: string;
    matchExplanation: string;
  }[];
  subgroups: {
    id: string;
    name?: string | null;
    domainId?: string | null;
    domainName?: string | null;
    matchedSkills: string[];
    unmatchedSkills: string[];
    gaps: string[];
    matchScore: number;
    matchLabel: string;
    matchExplanation: string;
  }[];
  roles: {
    key?: string | null;
    name?: string | null;
    domainId?: string | null;
    domainName?: string | null;
    tier?: string | null;
    matchedSkills: string[];
    unmatchedSkills: string[];
    gaps: string[];
    matchScore: number;
    matchLabel: string;
    matchExplanation: string;
  }[];
  /** Competencies returned independently from tools and certifications. */
  competencies: {
    name?: string | null;
    domainId?: string | null;
    domainName?: string | null;
    contextLevel?: "domain" | "subgroup" | "role" | null;
    contextKey?: string | null;
    plainMeaning?: string | null;
    contextualUse?: string | null;
    expectedOutput?: string | null;
    matchedSkills: string[];
    matchScore: number;
    matchLabel: string;
    sourceReferences?: Array<{ title?: string; url: string }>;
    geographicScope?: "nigeria" | "global" | "nigeria_to_global" | null;
  }[];
  tools: { name?: string | null; group?: string | null; domainId?: string | null; domainName?: string | null; matchedSkills: string[]; matchScore: number; matchLabel: string }[];
  certifications: { name?: string | null; body?: string | null; level?: string | null; domainId?: string | null; domainName?: string | null; matchedSkills: string[]; matchScore: number; matchLabel: string }[];
  /** Approved, source-backed learning links owned by matched route layers. */
  resources: Array<CareerLearningResource & {
    domainName?: string | null;
    subgroupName?: string | null;
    roleName?: string | null;
  }>;
  /** Source-backed graph routes surfaced from the selected skills. */
  paths: {
    domainId: string;
    domainName: string;
    domainMatchScore: number;
    subgroupId?: string | null;
    subgroupName?: string | null;
    roleKey?: string | null;
    roleName?: string | null;
    tier?: string | null;
    matchedSkills: string[];
    gaps: string[];
    matchScore: number;
    matchLabel: string;
    explanation: string;
  }[];
  suggestedNext: {
    name: string;
    itemType: "skill" | "competency" | "tool" | "certification" | "method" | "knowledge" | "resource";
    contextLevel: "domain" | "subgroup" | "role";
    contextKey: string;
    domainId?: string | null;
    domainName?: string | null;
    roleName?: string | null;
    priority: ContextItemPriority;
    why: string;
    sourceBacked: boolean;
    plainMeaning?: string | null;
    contextualUse?: string | null;
    expectedOutput?: string | null;
    sourceReferences?: Array<{ title?: string; url: string }>;
    geographicScope?: "nigeria" | "global" | "nigeria_to_global" | null;
  }[];
}

// ─── JAMB name → domains (student entry) ──────────────────────
export interface JambDomainResult {
  jambName: string;
  domains: {
    domainId: string;
    domainName: string;
    cluster?: string;
    matchType: DomainMatchType;
    eliteFlag?: boolean;
  }[];
}

// ─── Career-changer pivot (Scenario A: "fields you can move into") ──
export interface PivotResult {
  fromDomain: { id: string; name: string };
  moves: {
    domainId: string;
    domainName: string;
    cluster?: string;
    eliteFlag?: boolean;
    /** Transferable-skill overlap 0..1 (how much of the target you already have). */
    overlapScore: number;
    sharedSkills: string[];
  }[];
}

// ══════════════════════════════════════════════════════════════
// PHASE 8 — Admission Intelligence (SS → University)
// ══════════════════════════════════════════════════════════════

/** National JAMB minimum floor score (university). */
export interface NationalJambFloor {
  year: number;
  floorScore: number;
  contextNote?: string;
  sourceUrl?: string;
  dataDate: string;
}

/** Per-school × programme cut-off row. */
/** Per-institution requirement delta for a school×programme pair, extracted
 *  from the JAMB brochure's waiver lists. Not currently attached to any
 *  payload (source columns are unpopulated); kept for future admin work on
 *  per-school requirement overrides. */
export interface SchoolRequirements {
  utmeSubjects?: string | null;
  olevelRequirement?: string | null;
  directEntry?: string | null;
  /** The school-specific waiver note ("AAU requires Mathematics…"). */
  institutionNote?: string | null;
  hasInstitutionNote: boolean;
}

export interface ProgrammeSchoolCutoff {
  id: string;
  schoolId: string;
  schoolName: string;
  programmeId: string;
  programmeName: string;
  year: number;
  aggregateCutoff?: number;
  jambCutoff?: number;
  form: "UTME" | "DE";
  sourceUrl: string;
  verifiedAt?: string;
  dataDate: string;
}

/** How a university calculates aggregate (JAMB% + O'level%). */
export interface SchoolAggregateFormula {
  id: string;
  schoolId: string;
  schoolName: string;
  year: number;
  jambWeight: number;       // 0.50 = 50%
  olevelWeight: number;
  description?: string;
  sourceUrl?: string;
  dataDate: string;
}

/** National broad-course competitiveness (faculty-level, not programme-level). */
export interface CourseCompetitiveness {
  id: string;
  broadCourse: string;
  year: number;
  applied?: number;
  admitted?: number;
  ratio?: number;           // admitted/applied
  source?: string;
  note?: string;            // "approximate, faculty-level only"
  dataDate: string;
}

/** Admission snapshot version (what cycle the user is seeing). */
export interface AdmissionSnapshotVersion {
  id: string;
  label: string;            // "2025/26 Cycle — compiled Jan 2025"
  year: number;
  compiledAt: string;
  compiler?: string;
  notes?: string;
  isActive: boolean;
  meta?: DataMeta;
}

/** Admission insight badge for JAMB-name → domains flow. */
export interface AdmissionInsight {
  hasCutoffData: boolean;
  year: number;
  label: string;
  programmeCount: number;
}

// ══════════════════════════════════════════════════════════════
// PHASE 9 — Enrichment & Refresh (ongoing)
// ══════════════════════════════════════════════════════════════

/** Certification enrichment fields (Phase 4b). */
export interface CertificationEnrichment {
  officialUrl?: string;          // deep link to register/verify
  seniorityTier?: number;        // 1=entry, 2=mid, 3=senior (scoped to family)
  tierType?: "ladder" | "stages"; // Cisco/AWS/PMI = ladder; CFA/ICAN = stages
  price?: number;
  currency?: "USD" | "NGN" | "GBP" | "EUR";
  priceAsOf?: string;            // ISO date
  priceSource?: string;
}

/** Skill URI map (parallel to skill arrays, keyed by skill name). */
export interface SkillUriMap {
  uris: Record<string, string>;  // "skill name" -> "https://data.europa.eu/esco/skill/..."
}

/** Role currency status (Phase 9 L4). */
export interface RoleCurrencyStatus {
  currencyStatus: "current" | "legacy" | "emerging";
  currencyVerifiedAt?: string;
  currencySource?: "wef_foj_2025" | "onet_emerging" | "lightcast" | "curated";
}

/** Enrichment version stamp (tracks seed runs). */
export interface EnrichmentVersion {
  id: string;
  appliedAt: string;
  sourceCommitHash?: string;
  seedName: string;
  rowsUpserted: number;
}

// ─── Extended v2 types with enrichment fields ────────────────

export interface CertificationV2Enriched extends CertificationV2 {
  officialUrl?: string;
  seniorityTier?: number;
  tierType?: "ladder" | "stages";
  price?: number;
  currency?: "USD" | "NGN" | "GBP" | "EUR";
  priceAsOf?: string;
  priceSource?: string;
}

export interface FoundationSkillEnriched extends FoundationSkill {
  uri?: string;
}

export interface ToolV2Enriched extends ToolV2 {
  toolUrl?: string;
}

export interface DomainRoleV2Enriched extends DomainRoleV2 {
  currencyStatus?: "current" | "legacy" | "emerging";
  currencyVerifiedAt?: string;
  currencySource?: "wef_foj_2025" | "onet_emerging" | "lightcast" | "curated";
  essentialSkillUris?: string[];
  optionalSkillUris?: string[];
}

export interface DomainV2Enriched extends DomainV2 {
  foundationSkillUris?: Record<string, string>;
  gatewayCertifications: CertificationV2Enriched[];
  roleHintCertifications: CertificationV2Enriched[];
  subgroups: SubgroupV2Enriched[];
  resources?: CareerLearningResource[];
}

export interface SubgroupV2Enriched extends SubgroupV2 {
  clusterSkillUris?: Record<string, string>;
  certifications: CertificationV2Enriched[];
  tools: ToolGroupsEnriched;
  resources?: CareerLearningResource[];
}

export interface ToolGroupsEnriched {
  distinctive: ToolV2Enriched[];
  common: ToolV2Enriched[];
}

/** Clickable learning, competency, professional-body, tool and exam resource. */
export interface CareerLearningResource {
  id: string;
  programmeId?: string | null;
  domainId?: string | null;
  subgroupId?: string | null;
  roleId?: string | null;
  ownershipScope?: "programme" | "domain" | "subgroup" | "role" | "audit_only" | null;
  reviewStatus?: "approved_guidance_v1" | "review_only" | "unverified" | null;
  resourceType:
    | "programme_reading"
    | "domain_overview"
    | "role_reference"
    | "skill_reference"
    | "skill_learning"
    | "competency_reference"
    | "certification_exam"
    | "professional_body"
    | "tool_learning";
  targetName: string;
  provider: string;
  region: "nigeria" | "global" | "global_proxy";
  accessType: "free" | "paid" | "mixed" | "dynamic";
  delivery?: string | null;
  mediaType?: "book" | "document" | "video" | "course" | "tutorial" | "practice" | "dataset" | "software" | "webpage" | null;
  learningLevel?: "beginner" | "intermediate" | "advanced" | "expert" | "all_levels" | null;
  sequenceOrder?: number | null;
  url: string;
  price?: number | null;
  currency?: string | null;
  pricePeriod?: string | null;
  priceAsOf?: string | null;
  priceSource?: string | null;
  sourceUrl?: string | null;
  description?: string | null;
  sourceConfidence?: SourceConfidence;
  dataState?: SourceDataState | "limited" | "dynamic";
  sourceProvenance?: Record<string, unknown>;
}

// ── Mapping feedback (expert review) ──────────────────────────
// Values must match the backend/DB check constraint (confirm|flag|suggest).
export type FeedbackType = "confirm" | "flag" | "suggest";

export interface MappingFeedback {
  id: string;
  edgeType: string; // "programme_domain" | "domain_role" | "role_skill"
  sourceId: string;
  targetId: string;
  feedbackType: FeedbackType;
  notes?: string;
  trustWeight: number; // 1.0 standard, 3.0 educator/institution_admin
  expertVerified?: boolean;
  createdAt: string;
  resolvedAt?: string | null;
}

// ─── Search UI types ────────────────────────────────────────────

export type SearchResultType =
  | "programme"
  | "domain"
  | "subgroup"
  | "role"
  | "skill"
  | "tool"
  | "certification"
  | "university"
  | "scholarship"
  | "opportunity"
  | "admin";

export type SearchScope =
  | "all"
  | "programmes"
  | "universities"
  | "domains"
  | "subgroups"
  | "roles"
  | "skills"
  | "tools"
  | "certifications"
  | "opportunities";

/** The job the user is asking the global search to help them complete. */
export type SearchIntent =
  | "programme_guidance"
  | "university_requirements"
  | "career_exploration"
  | "skills_and_tools"
  | "opportunities";

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle?: string;
  /** Mono metadata line (e.g. salary range, cut-off, role count). */
  meta?: string;
  /** Feather icon name for the left icon slot. */
  icon?: string;
  /** Source attribution (e.g. "JAMB 2025", "NUC CCMAS"). */
  source?: string;
  /** ISO date string for freshness display. */
  freshness?: string;
  /** When true, render with lock icon and reduced opacity. */
  locked?: boolean;
  /** When true, the row is not navigable. */
  disabled?: boolean;
  /** Optional entity-specific route, used for contextual skill/tool matches. */
  href?: string;
  /** Plain-language next action shown beneath a search hit. */
  actionLabel?: string;
  /** Why this result is relevant in the selected search context. */
  contextHint?: string;
}
