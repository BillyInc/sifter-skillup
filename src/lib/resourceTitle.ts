import routeData from "@/data/d078MethodAwareUiData.json";
import type { CareerLearningResource } from "@/types/career";

/**
 * Social Sciences records name a link after what it is for: "<task or item>:
 * <the resource's own title>", and end some locators with "Target: <task>.".
 * The page already says what the link is for, so a reader is shown the
 * resource's own title and the place in it. The records are not changed.
 */
type Named = Pick<CareerLearningResource, "targetName" | "sourceProvenance"> & { url?: string | null };

const TARGET_NOTE = /\s*\bTarget: ([^]*)$/;

/** Where in the resource to start, without the internal note about its target. */
export function placeInResource(locator: unknown): string | null {
  return typeof locator === "string" ? locator.replace(TARGET_NOTE, "").trim() || null : null;
}

/** "Interviews: Field Notes 2.7" without "Interviews", or null when the name does not begin with it. */
function withoutPurpose(name: string, purpose: string): string | null {
  const start = purpose.trim().replace(/[.\s]+$/, "");
  if (!start || !name.toLowerCase().startsWith(start.toLowerCase())) return null;
  return /^\.*(?:: | — )(\S[^]*)$/.exec(name.slice(start.length))?.[1] ?? null;
}

let ownTitles: Map<string, string> | null = null;
/** Every combined name in the Social Sciences records, with the resource's own title. */
function readTitles(): Map<string, string> {
  const titles = new Map<string, string>();
  for (const node of Object.values(routeData.nodes_by_id) as { label?: string; resources?: unknown }[]) {
    if (!Array.isArray(node.resources)) continue;
    const resources = node.resources as Named[];
    const purposes = [node.label ?? "", ...resources.map((entry) => TARGET_NOTE.exec(String(entry.sourceProvenance?.locator ?? ""))?.[1] ?? "")];
    for (const { targetName: name } of resources) {
      if (!name) continue;
      // A task sentence keeps its full stop before the colon.
      const own = [...purposes, name.split(".: ")[0]].map((purpose) => withoutPurpose(name, purpose)).find(Boolean);
      if (own) titles.set(name, own);
    }
  }
  return titles;
}

/** The title to show for a learning link. */
export function resourceTitle(resource: Pick<CareerLearningResource, "targetName" | "provider">): string {
  ownTitles ??= readTitles();
  return ownTitles.get(resource.targetName) ?? (resource.targetName || resource.provider);
}
