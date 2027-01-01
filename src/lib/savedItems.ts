/**
 * The one answer to "where is this saved item?" for every button and list: on
 * the account, only on this device, or on its way. It is what the account last
 * said with what waits on this device, and everyone who shows it hears at once
 * when that changes: a save, a removal, a flush here or in another tab, a
 * sign-out.
 */
import { useCallback, useSyncExternalStore } from "react";
import { careerAccount, isCurrentAccount, onSavesChanged, onWaitingChanged } from "./careerCache";
import { careerData } from "./careerData";
import { savedItemsNotNow } from "./guidedSession";
import { localSavedId, notSavedYet } from "./personalRows";
import { error, locked, type DataState, type SavedEntityType, type SavedItem } from "../types/career";

type List = DataState<SavedItem[]>;
type Entity = { entityType: string; entityId: string };

let shown: List | null = null;
let owner: string | undefined;
let asks = 0;
let looks = 0;
/** Saves and removals done here. */
let changes = 0;
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();

function show(next: List | null): void {
  if (!listeners.size || JSON.stringify(next) === JSON.stringify(shown)) return;
  shown = next;
  [...listeners].forEach((listener) => listener());
}

/** Ask the account for the list. An older answer never replaces a newer one, nor undoes what was done here since. */
export async function askSavedItems(): Promise<void> {
  asks += 1;
  const mine = asks;
  const before = changes;
  const answer = (list: List) => {
    if (mine !== asks) return;
    if (before === changes) show(list);
    else void askSavedItems();
  };
  try {
    answer(await careerData.getSavedItems({ onLate: answer }));
  } catch {
    answer(error("Saved items could not be loaded. Try again."));
  }
}

/** Read again what this device knows. */
async function look(): Promise<void> {
  looks += 1;
  const mine = looks;
  let here: List | null = null;
  try {
    here = await careerData.savedItemsHere(() => shown);
  } catch {
    // The storage could not be read: what is shown stays.
  }
  if (mine !== looks || !here) return;
  show(here);
  // The account has one of them under an id this device has not heard yet.
  if (here.data?.some((item) => item.sent)) void askSavedItems();
}

function changed(): void {
  const now = careerAccount()?.namespace;
  if (now === owner) {
    // Before the first answer there is nothing to correct.
    if (shown) void look();
    return;
  }
  // Someone else, or nobody: nothing of the last list, nor an answer still on its way, is theirs.
  owner = now;
  asks += 1;
  looks += 1;
  show(null);
  if (now) void askSavedItems();
}

function subscribe(listener: () => void): () => void {
  if (!listeners.size) {
    owner = careerAccount()?.namespace;
    // Once something was sent the account can be reached: what it says replaces this device's copy.
    const stops = [onSavesChanged(changed), onWaitingChanged("/api/career/saved", (left) => { if (left && shown) void askSavedItems(); })];
    stop = () => stops.forEach((end) => end());
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    // Nobody is listening, so it would grow old.
    stop?.();
    shown = null;
    asks += 1;
    looks += 1;
  };
}
const ignore = () => () => undefined;

/** The list as it is now; null until the first answer, and while not `enabled`. Ask for it with `askSavedItems`. */
export function useSavedItems(enabled = true): List | null {
  return useSyncExternalStore(enabled ? subscribe : ignore, useCallback(() => (enabled ? shown : null), [enabled]), () => null);
}

const isSame = (a: Entity, b: Entity) => a.entityType === b.entityType && a.entityId === b.entityId;

export const findSaved = (list: List | null, item: Entity): SavedItem | undefined =>
  list?.status === "real" ? list.data?.find((entry) => isSame(entry, item)) : undefined;

/** The saved item as it is known right now, also between two renders. */
export const savedNow = (item: Entity): SavedItem | undefined => findSaved(shown, item);

/** Everything saved, as it is known right now. */
export const savedItemsNow = (): SavedItem[] => (shown?.status === "real" ? shown.data ?? [] : []);

/** What a save button says. */
export type SaveWord = "Save" | "Saving…" | "Only on this device" | "Saved";
export function saveWord(item: SavedItem | undefined, saving = false): SaveWord {
  if (saving || item?.sending) return "Saving…";
  return !item ? "Save" : notSavedYet(item) ? "Only on this device" : "Saved";
}

const done = (result: DataState<unknown>) => result.status === "real" || result.status === "pending";

/**
 * Save or remove. The list is up to date when this answers. If this device
 * could not keep a copy, the account's answer itself is what is known. An
 * answer that comes once someone else is here, or nobody, changes nothing.
 */
export async function saveItem(entityType: SavedEntityType, entityId: string, label?: string): Promise<DataState<SavedItem>> {
  const notNow = savedItemsNotNow("save");
  if (notNow) return locked(notNow);
  const account = careerAccount();
  const result = await careerData.saveItem(entityType, entityId, label);
  if (!isCurrentAccount(account)) return result;
  if (done(result)) changes += 1;
  await look();
  const item = { entityType, entityId };
  if (isCurrentAccount(account) && done(result) && !findSaved(shown, item)) {
    const row: SavedItem = { id: localSavedId(item), ...item, label, createdAt: new Date().toISOString(), ...(result.status === "real" ? { sent: true } : {}), ...result.data };
    show({ ...shown, status: "real", data: [...(shown?.data ?? []), row] });
  }
  return result;
}

export async function removeSavedItem(item: SavedItem): Promise<DataState<null>> {
  const notNow = savedItemsNotNow("remove");
  if (notNow) return locked(notNow);
  const account = careerAccount();
  const result = await careerData.removeSavedItem(item.id);
  if (!isCurrentAccount(account)) return result;
  if (done(result)) changes += 1;
  await look();
  if (isCurrentAccount(account) && done(result) && shown?.data?.some((entry) => isSame(entry, item))) {
    show({ ...shown, data: shown.data.filter((entry) => !isSame(entry, item)) });
  }
  return result;
}
