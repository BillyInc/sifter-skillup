/**
 * The one item a guest pressed Save on before going to create an account.
 *
 * It is kept in memory only: a refresh, the guest leaving, or half an hour
 * drops it, so it cannot turn up later for someone else on a shared device.
 * The sign-up and sign-in pages name it while it waits (see guestSaveName).
 */
import type { SavedEntityType } from "../types/career";

export type GuestSave = { entityType: SavedEntityType; entityId: string; label?: string };

export const GUEST_SAVE_TTL_MS = 30 * 60 * 1000;

let waiting: { item: GuestSave; at: number } | null = null;

export function keepGuestSave(item: GuestSave, now: number = Date.now()): void {
  waiting = { item, at: now };
}

export function peekGuestSave(now: number = Date.now()): GuestSave | null {
  if (waiting && now - waiting.at > GUEST_SAVE_TTL_MS) waiting = null;
  return waiting?.item ?? null;
}

/** Hands the item over once. */
export function takeGuestSave(now: number = Date.now()): GuestSave | null {
  const item = peekGuestSave(now);
  waiting = null;
  return item;
}

export function forgetGuestSave(): void {
  waiting = null;
}

/** What the sign-up and sign-in pages call the waiting item, if there is one. */
export function guestSaveName(): string | null {
  const item = peekGuestSave();
  return item ? item.label ?? "this item" : null;
}
