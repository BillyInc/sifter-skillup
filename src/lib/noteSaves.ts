/**
 * Saves of one item's note, sent in the order they were pressed. The account
 * shows the last note it received, so an older text that arrives, or is tried
 * again, after a newer one would take its place. A text that has to wait is kept
 * on this device meanwhile, so that leaving or signing out does not lose it.
 */
import { careerAccount, isCurrentAccount, queueNote } from "./careerCache";
import { careerData } from "./careerData";
import { comingSoon, type DataState, type Note, type SavedEntityType } from "../types/career";

export interface NoteSave {
  body: string;
  answer: Promise<DataState<Note>>;
}

/** The newest save of each note that has no answer yet. */
const unanswered = new Map<string, NoteSave>();
const listeners = new Set<(key: string, save: NoteSave) => void>();
const keyOf = (entityType: SavedEntityType, entityId: string) => JSON.stringify([careerAccount()?.namespace, entityType, entityId]);

export function saveNote(entityType: SavedEntityType, entityId: string, body: string): NoteSave {
  const account = careerAccount();
  const key = keyOf(entityType, entityId);
  const send = async () => isCurrentAccount(account)
    ? careerData.upsertNote(entityType, entityId, body)
    : comingSoon<Note>("Couldn't save that note right now.");
  const earlier = unanswered.get(key)?.answer;
  const kept = earlier && queueNote({ entityType, entityId, body }, account).catch(() => undefined);
  const next = () => Promise.resolve(kept).then(send);
  const save: NoteSave = { body, answer: earlier ? earlier.then(next, next) : send() };
  unanswered.set(key, save);
  const done = () => { if (unanswered.get(key) === save) unanswered.delete(key); };
  save.answer.then(done, done);
  // After the caller has the save, so that it knows this one as its own.
  void Promise.resolve().then(() => [...listeners].forEach((listener) => listener(key, save)));
  return save;
}

/** This account's newest save of the note that has no answer yet. */
export const noteOnItsWay = (entityType: SavedEntityType, entityId: string): NoteSave | undefined =>
  unanswered.get(keyOf(entityType, entityId));

/** Hear when this note is saved, also from another page that is still open. */
export function onNoteSave(entityType: SavedEntityType, entityId: string, listener: (save: NoteSave) => void): () => void {
  const hear = (key: string, save: NoteSave) => { if (key === keyOf(entityType, entityId)) listener(save); };
  listeners.add(hear);
  return () => { listeners.delete(hear); };
}
