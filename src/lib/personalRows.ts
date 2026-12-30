/**
 * Saved items, notes and collection items as the screens expect them. The rows
 * come from the server or this device, so one may be incomplete. A row without
 * an id cannot be opened, edited or removed and is left out; any other gap is
 * filled with an empty value, so one bad row cannot break the page it is on.
 */
import type { DataState } from "@/types/career";

type Row = Record<string, unknown>;

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined;

function cleanRows<T>(state: DataState<T[]>, idKey: string, required: string[], optional: string[]): DataState<T[]> {
  if (!state || state.data == null) return state;
  const rows = (Array.isArray(state.data) ? state.data : []) as unknown[];
  const data = rows
    .filter((row): row is Row => Boolean(row && typeof row === "object" && text((row as Row)[idKey])))
    .map((row) => ({
      ...row,
      ...Object.fromEntries([idKey, ...required].map((key) => [key, text(row[key]) ?? ""])),
      ...Object.fromEntries(optional.filter((key) => key in row).map((key) => [key, text(row[key])])),
    }));
  return { ...state, data: data as T[] };
}

export const cleanSavedItems = <T>(state: DataState<T[]>) =>
  cleanRows(state, "id", ["entityType", "entityId", "createdAt"], ["label"]);

export const cleanNotes = <T>(state: DataState<T[]>) =>
  cleanRows(state, "id", ["entityType", "body", "createdAt", "updatedAt"], ["entityId", "category", "entityLabel"]);

export const cleanCollectionItems = <T>(state: DataState<T[]>) =>
  cleanRows(state, "savedItemId", ["entityType", "entityId"], ["label", "note"]);

export const cleanCollections = <T>(state: DataState<T[]>) => cleanRows(state, "id", ["name"], []);

/** The id of a saved item that is on this device but not on the account. */
export const localSavedId = (item: { entityType: string; entityId: string }) => `local_${item.entityType}_${item.entityId}`;
export const isOnlyOnDevice = (item: { id: string; sent?: boolean }) => item.id.startsWith("local_") && !item.sent;
/** What a list says beside an item the account has not confirmed; null once it has. */
export const notSavedYet = (item: { id: string; sending?: boolean; sent?: boolean }) =>
  item.sending ? "Being saved" : isOnlyOnDevice(item) ? "Only on this device" : null;
