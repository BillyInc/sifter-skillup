import type { SavedEntityType } from "@/types/career";

export interface EntityMeta { icon: string; label: string }

const ENTITY_META: Record<SavedEntityType, EntityMeta> = {
  resource: { icon: "🔗", label: "Resource" },
  programme: { icon: "🎓", label: "Programme" },
  school: { icon: "🏫", label: "School" },
  domain: { icon: "🧭", label: "Field" },
  subgroup: { icon: "🧱", label: "Specialisation" },
  role: { icon: "💼", label: "Job" },
  comparison: { icon: "⚖️", label: "Comparison" },
  opportunity: { icon: "📌", label: "Opportunity" },
  organisation: { icon: "🏢", label: "Employer" },
  elite_pathway: { icon: "⭐", label: "Pathway" },
};

/** True for the types this version of the app can name and open. */
export function isSavedEntityType(type: unknown): type is SavedEntityType {
  return typeof type === "string" && Object.prototype.hasOwnProperty.call(ENTITY_META, type);
}

/**
 * Icon and label for a saved row. The type comes from the server or from this
 * device, so it may be missing or newer than this app: there is always an answer.
 */
export function savedItemMeta(type: unknown): EntityMeta {
  return isSavedEntityType(type) ? ENTITY_META[type] : { icon: "bookmark", label: "Item" };
}

/** Icon and label for a note. "global" is a quick note, written without a page. */
export function noteMeta(type: unknown): EntityMeta {
  if (isSavedEntityType(type)) return ENTITY_META[type];
  return { icon: "edit-3", label: type === "global" ? "Quick note" : "Note" };
}
