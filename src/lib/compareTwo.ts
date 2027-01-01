/** Two saved fields or two saved jobs next to each other, from what their own pages show. */
import { shortList } from "@/components/careerIntelligence/DetailLines";
import { firstSentences, formatCareerLabel, studentSummary } from "@/lib/careerLabels";
import { visibleDomainAreas } from "@/lib/d078RoutePresentation";
import { fieldJobs, isJobCategory, jobDescription } from "@/lib/fieldJobs";
import type { DomainRoleV2, DomainV2, SavedEntityType, SavedItem } from "@/types/career";

export type ComparedKind = "domain" | "role";

export interface ComparedSide {
  name: string;
  /** What it is, in a sentence or two. Empty when that is not recorded. */
  what: string;
  /** The same questions in the same order on both sides. No value: not recorded. */
  facts: { label: string; value?: string }[];
  /** What the two can have in common. */
  parts: { label: string; own: string; names: string[] }[];
}

export function comparedField(domain: DomainV2): ComparedSide {
  const { shortIntro, whatPeopleDo, whatItStudies } = domain.studentOrientation ?? {};
  const jobs = fieldJobs(domain.roles, domain.name).map((job) => formatCareerLabel(job.name));
  const areas = visibleDomainAreas(domain).filter((area) => !isJobCategory(area)).map((area) => area.name);
  return {
    name: domain.name,
    what: firstSentences(studentSummary({ shortIntro, whatPeopleDo, whatItStudies, description: domain.description, fallback: "" }, 400)),
    facts: [
      { label: "Jobs", value: shortList(jobs, 5) || undefined },
      { label: "Specialisations", value: shortList(areas, 5) || undefined },
    ],
    parts: [{ label: "Jobs in both", own: "Jobs only here", names: jobs }],
  };
}

export function comparedJob(role: DomainRoleV2): ComparedSide {
  const { shortIntro, whatPeopleDo, whatItStudies } = role.studentOrientation ?? {};
  const activities = [...new Set((role.workProfile?.activities ?? []).map((item) => item.trim()).filter(Boolean))];
  const fields = [...new Set(role.appearsIn.map((entry) => entry.domainName).filter(Boolean))];
  const education = [...(role.workProfile?.educationSignals ?? [])].sort((a, b) => (b.share ?? 0) - (a.share ?? 0))[0]?.label;
  return {
    name: formatCareerLabel(role.name),
    what: firstSentences(studentSummary({ shortIntro, whatPeopleDo, whatItStudies, description: jobDescription(role), fallback: "" }, 400)),
    facts: [
      { label: "What people do", value: activities.slice(0, 3).map((item) => `• ${item}`).join("\n") || undefined },
      { label: "Fields", value: shortList(fields, 4) || undefined },
      { label: "Education most common in United States records", value: education || undefined },
    ],
    parts: [{ label: "Work in both", own: "Work only here", names: activities }, { label: "Fields of both", own: "Fields only here", names: fields }],
  };
}

/**
 * What sets a side apart. Most fields have no approved description yet, so then
 * it is what only this side has: the jobs of a field, the work of a job.
 */
export function whatSetsApart(side: ComparedSide, other: ComparedSide): string | undefined {
  if (side.what) return side.what;
  const there = new Set(other.parts[0].names.map((name) => name.toLocaleLowerCase()));
  const own = side.parts[0].names.filter((name) => !there.has(name.toLocaleLowerCase()));
  return own.length ? `${side.parts[0].own}: ${shortList(own)}` : undefined;
}

/** What is in both, by part. Parts with nothing in common are left out. */
export function inBoth(a: ComparedSide, b: ComparedSide): { label: string; names: string[] }[] {
  return a.parts.map((part, index) => {
    const other = new Set(b.parts[index].names.map((name) => name.toLocaleLowerCase()));
    return { label: part.label, names: part.names.filter((name) => other.has(name.toLocaleLowerCase())) };
  }).filter((part) => part.names.length);
}

const COMPARABLE: readonly SavedEntityType[] = ["programme", "domain", "role"];

/** The page that shows how the two newest saved items of a type differ. Undefined with fewer than two. */
export function compareHref(items: SavedItem[] | null | undefined, type: SavedEntityType, base = "/(tabs)/explore"): string | undefined {
  if (!COMPARABLE.includes(type)) return undefined;
  const ids = [...new Set((items ?? []).filter((item) => item.entityType === type)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((item) => item.entityId))].slice(0, 2);
  if (ids.length < 2) return undefined;
  const list = `ids=${ids.map((id) => encodeURIComponent(encodeURIComponent(id))).join(",")}`;
  return `${base}/compare?${type === "programme" ? "" : `kind=${type}&`}${list}`;
}
