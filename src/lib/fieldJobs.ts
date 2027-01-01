/** The jobs a field or specialisation page lists, and what each says about itself. */
import { compareCareerRoles } from "@/lib/careerRoleOrdering";
import { endAtSentence, studentSummary } from "@/lib/careerLabels";
import type { DomainRoleSummary, DomainV2 } from "@/types/career";

type Described = { description?: string | null; studentOrientation?: DomainRoleSummary["studentOrientation"] };

/** Some records hold a note about their source where the description belongs. */
const SOURCE_NOTE = /^WEF Future of Jobs\b/i;

/** What the work is, in the record's own words. Undefined when it does not say. */
export function jobDescription(job: Described): string | undefined {
  const text = job.description?.trim();
  return text && !SOURCE_NOTE.test(text) ? endAtSentence(text) : undefined;
}

/** The same in a line or two, for a list. */
export function jobSummary(job: Described): string | undefined {
  const { shortIntro, whatPeopleDo, whatItStudies } = job.studentOrientation ?? {};
  const first = jobDescription(job)?.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? jobDescription(job);
  return studentSummary({ shortIntro, whatPeopleDo, whatItStudies, description: first, fallback: "" }, 120) || undefined;
}

/** A name that shares a word with its field comes first: nurses before first aid instructors, in Nursing. */
function namesField(name: string, field: string): boolean {
  const stems = (text: string) => (text.toLocaleLowerCase().match(/\p{L}{4,}/gu) ?? []).map((word) => word.slice(0, 4));
  const own = new Set(stems(field));
  return stems(name).some((stem) => own.has(stem));
}

/** Jobs with a page worth opening, the most typical of the field first. */
export function fieldJobs(roles: DomainRoleSummary[] | undefined, fieldName: string): DomainRoleSummary[] {
  return (roles ?? [])
    .filter((role) => role.guidanceAvailable !== false)
    .sort((a, b) =>
      Number(!jobSummary(a)) - Number(!jobSummary(b))
      || Number(!namesField(a.name, fieldName)) - Number(!namesField(b.name, fieldName))
      || compareCareerRoles(a, b));
}

/**
 * A group of jobs from the international job classification, such as "Health
 * professionals". It says nothing about the field, so pages go straight to its jobs.
 */
export const isJobCategory = (area: DomainV2["subgroups"][number]): boolean => Boolean(area.iscoSubmajor);
