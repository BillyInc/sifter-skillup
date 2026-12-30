/** Order, search and steps for the programmes found from a student's subjects. */
import { exactMatchFirst } from "./exactMatchFirst";

/** How many programmes each step shows. */
export const PROGRAMME_STEP = 20;

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A to Z. Names arrive in capitals and in mixed case, which does not affect their place. */
export function byName<T>(items: readonly T[], nameOf: (item: T) => string): T[] {
  return [...items].sort((a, b) => plain(nameOf(a)).localeCompare(plain(nameOf(b)), "en", { numeric: true }));
}

/** The programmes whose name holds every word typed, with an exact name first. */
export function searchNames<T>(items: readonly T[], typed: string, nameOf: (item: T) => string): T[] {
  const words = plain(typed).split(" ").filter(Boolean);
  if (!words.length) return [...items];
  return exactMatchFirst(items.filter((item) => {
    const name = plain(nameOf(item));
    return words.every((word) => name.includes(word));
  }), typed, nameOf);
}
