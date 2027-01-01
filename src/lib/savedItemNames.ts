import { useEffect, useState } from "react";
import { careerData } from "@/lib/careerData";
import { formatCareerLabel } from "@/lib/careerLabels";
import { programmeOwnName } from "@/lib/programmeIdentity";
import { withoutPageCodes } from "@/lib/programmeName";
import { savedItemMeta } from "@/screens/myworld/entityMeta";
import type { SavedEntityType } from "@/types/career";

/**
 * Names for saved rows. Older saves from detail pages stored no name, so the
 * row only holds an id (a UUID or a code such as "D001"). The stored row is
 * never rewritten: the name is read from the catalogue when the row is shown.
 */
export type NameableSavedItem = { entityType: SavedEntityType; entityId: string; label?: string | null };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DOMAIN_CODE = /^D\d{3}$/i;

const keyOf = (item: NameableSavedItem) => `${item.entityType}\n${item.entityId}`;

/** "Domain" is the title of a field page that is still loading, not a field's name. */
const KIND_WORDS: Partial<Record<SavedEntityType, RegExp>> = {
  programme: /^programme$/i, domain: /^(?:domain|field)$/i, subgroup: /^(?:area|subgroup|specialisation)$/i, role: /^(?:role|job)$/i,
};
export const isKindWord = (entityType: SavedEntityType, label: string): boolean => KIND_WORDS[entityType]?.test(label.trim()) ?? false;

/** The stored name, unless it is missing, or is only an internal code or the word for its kind. */
export function storedSavedName(item: NameableSavedItem): string | null {
  const label = typeof item.label === "string" ? item.label.trim() : "";
  if (!label || isKindWord(item.entityType, label) || label === item.entityId || UUID.test(label) || DOMAIN_CODE.test(label)) return null;
  return item.entityType === "programme" ? withoutPageCodes(label) : label;
}

/** Honest text for a row whose name is not known (yet), also while only this device has it. Never the raw id. */
export function neutralSavedName(item: NameableSavedItem): string {
  return `Bookmarked ${savedItemMeta(item.entityType).label.toLowerCase()}`;
}

/** The name from existing catalogue data, or null when it cannot be found. */
export async function lookupSavedName({ entityType, entityId }: NameableSavedItem): Promise<string | null> {
  try {
    if (entityType === "role") {
      // Role keys are "<field code>|<role name>".
      const inKey = entityId.split("|").slice(1).join("|").trim();
      const name = inKey || (await careerData.getRoleV2ForStudent(entityId)).data?.name;
      return name ? formatCareerLabel(name) : null;
    }
    if (entityType === "domain") {
      // One list request names every saved field.
      const listed = (await careerData.getDomainClusters()).data?.flatMap((group) => group.domains).find((domain) => domain.id === entityId)?.name;
      return listed || (await careerData.getDomainV2ForStudent(entityId)).data?.name || null;
    }
    if (entityType === "programme") {
      // Programmes are saved under either a JAMB id or a curriculum id.
      const jamb = (await careerData.getJambProgramme(entityId)).data?.jambName;
      if (jamb) return jamb;
      const programme = (await careerData.getProgrammeForStudent(entityId)).data;
      return programme?.name ? programmeOwnName(programme) : programme?.studentName || null;
    }
    if (entityType === "subgroup") {
      const area = (await careerData.getSubgroupV2ForStudent(entityId)).data?.subgroups.find((entry) => entry.id === entityId);
      return area?.name ? formatCareerLabel(area.name) : null;
    }
    if (entityType === "opportunity") return (await careerData.getOpportunity(entityId)).data?.title || null;
  } catch {
    // The neutral label stays; opening the row still works.
  }
  return null;
}

/** Returns the display name for any of `items`, filling in missing names. */
export function useSavedItemNames(items: readonly NameableSavedItem[]): (item: NameableSavedItem) => string {
  const [found, setFound] = useState<Record<string, string>>({});
  const missingKey = [...new Set(items.filter((item) => !storedSavedName(item)).map(keyOf))].sort().join("\n\n");

  useEffect(() => {
    if (!missingKey) return undefined;
    let active = true;
    for (const key of missingKey.split("\n\n")) {
      const [entityType, entityId] = key.split("\n") as [SavedEntityType, string];
      void lookupSavedName({ entityType, entityId }).then((name) => {
        if (active && name) setFound((current) => ({ ...current, [key]: name }));
      });
    }
    return () => { active = false; };
  }, [missingKey]);

  return (item) => storedSavedName(item) ?? found[keyOf(item)] ?? neutralSavedName(item);
}
