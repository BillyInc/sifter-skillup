/**
 * The names people see, in one place. One idea has one name on every screen:
 * the database and the API keep their own terms (domain, subgroup, role).
 * `words.test.ts` fails when an old term comes back into text people read.
 */
export const WORDS = {
  programme: { one: "Programme", many: "Programmes" },
  field: { one: "Field", many: "Fields" },
  specialisation: { one: "Specialisation", many: "Specialisations" },
  job: { one: "Job", many: "Jobs" },
} as const;

export type ConnectionKind = "direct" | "functional" | "adjacent";

/** How a field connects to what someone studies: the label, and what it means. */
export const CONNECTION_WORDS: Record<ConnectionKind, { label: string; meaning: string }> = {
  direct: {
    label: "Directly connected to your programme",
    meaning: "What you study is the main work of these fields.",
  },
  functional: {
    label: "Related to what you study",
    meaning: "These fields use some of what you study. You would still have more to learn about the field itself.",
  },
  adjacent: {
    label: "Another direction you can explore",
    meaning: "These fields share a few ideas with what you study. You would need to learn new things first.",
  },
};

export const CONNECTION_ORDER: readonly ConnectionKind[] = ["direct", "functional", "adjacent"];

/** `own` is false where the programme on screen may not be the reader's own. */
export function connectionLabel(kind: string | null | undefined, own = true): string {
  if (!kind || !(kind in CONNECTION_WORDS)) return "Connected field";
  if (!own && kind === "direct") return "Directly connected to this programme";
  if (!own && kind === "functional") return "Related to what this programme teaches";
  return CONNECTION_WORDS[kind as ConnectionKind].label;
}
