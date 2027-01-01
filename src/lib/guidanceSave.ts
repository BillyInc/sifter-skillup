/**
 * How every page saves a guidance path: read the account's path, change that,
 * and send it back only onto the version that was read. The server's side is in
 * docs/GUIDANCE_PATH_SAVING.md.
 */
import { careerAccount, comparablePath, continuesList, whileChoosing } from "./careerCache";
import { careerData, type GuidanceReportPath } from "./careerData";
import { ApiError } from "./errors";
import { notForOwnRecord } from "./guidedSession";
import { savePlan } from "./planTurns";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { programmeOwnName } from "./programmeIdentity";
import { provisioningData } from "./provisioningData";

export type GuidancePath = GuidanceReportPath["path"];
type Snapshot = Record<string, unknown>;

/** A saved version always has its own id: the stored copy of an id wins over a later one. */
export function newSnapshotId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** The mark of a version somebody pressed Save for. Copies of it must not carry the mark. */
export function markKept<T extends Snapshot>(snapshot: T, kept: boolean): T {
  const { keptAs: _copied, ...plain } = snapshot;
  return (kept ? { ...plain, keptAs: { snapshotId: snapshot.snapshotId, kind: "deliberate" } } : plain) as unknown as T;
}

export const isDeliberate = (snapshot: Snapshot) =>
  (snapshot.keptAs as Snapshot | undefined)?.kind === "deliberate" && (snapshot.keptAs as Snapshot).snapshotId === snapshot.snapshotId;

const MAX_OWN_VERSIONS = 20; // the server's limit

/** The deliberate version that one more would push out. Unmarked ones always go first. */
export function versionToReplace(path: GuidancePath): Snapshot | null {
  const own = path.learningPlanSnapshots ?? [];
  return own.length >= MAX_OWN_VERSIONS && own.every(isDeliberate) ? own[0] : null;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim().toLocaleLowerCase() : "");

/** The same programme can be known by its own id or by its JAMB id. */
export function sameProgramme(first: unknown, second: unknown): boolean {
  const [a, b] = [first, second].map((value) => (value && typeof value === "object" ? value as Snapshot : {}));
  const ids = (value: Snapshot) => [value.id, value.jambProgrammeId, value.jamb_programme_id].map(text).filter(Boolean);
  return ids(a).some((id) => ids(b).includes(id)) || (Boolean(text(a.name)) && text(a.name) === text(b.name));
}

const hasProgramme = (value: unknown) => Boolean(value && typeof value === "object" && (text((value as Snapshot).id) || text((value as Snapshot).name)));

/** Everything in a path that was chosen for its programme. */
const PROGRAMME_CHOICES = [
  "university", "requirements", "universityRequirements", "subjectMatch", "domains", "subgroups", "roles",
  "learningFocus", "learningPlanRemovedIds", "learningPlanRemovedIdsByRoute", "learningPlanOrderByRoute",
] as const;

/**
 * The path for this programme (none: the programme was removed). Choices made
 * for another one go, so that a report can never mix two. The server keeps a
 * copy of the route they belonged to. Reopening a saved route of the new
 * programme (`openedId`) brings back what was saved with it.
 */
export function forProgramme(path: GuidancePath, programme: Snapshot | undefined, openedId?: string): GuidancePath {
  if (!hasProgramme(path.programme)) return programme ? { ...path, programme } : path;
  if (programme && sameProgramme(path.programme, programme)) return path;
  const next: GuidancePath = { ...path, learningPlanSnapshot: null, resume: { ...(path.resume ?? {}), stage: "domains", status: "in_progress" } };
  PROGRAMME_CHOICES.forEach((key) => { delete next[key]; });
  if (programme) next.programme = programme;
  else delete next.programme;
  const opened = programme ? savedRoute(path, openedId) : undefined;
  const context = opened?.reportPathContext as Partial<GuidancePath> | undefined;
  if (!context || !sameProgramme(context.programme, programme)) return next;
  return {
    ...next,
    ...Object.fromEntries(PROGRAMME_CHOICES.filter((key) => context[key] != null).map((key) => [key, context[key]])),
    learningPlanSnapshot: opened,
  };
}

/** What a page can change, in groups that only make sense together. */
const PAGE_GROUPS: (keyof GuidancePath)[][] = [
  ["programme", "programmes", "university", "requirements", "universityRequirements", "subjectMatch"],
  ["domains", "subgroups", "roles", "learningFocus", "learningPlanRemovedIds", "learningPlanRemovedIdsByRoute", "learningPlanOrderByRoute"],
  ["academicContext"], ["subjects"], ["discoveryDoor"], ["notes"], ["resume"],
];

/** One change of programme: the plan before it, and as it was stored after it. */
export interface ProgrammeChange { before: GuidancePath; after: GuidancePath }

/**
 * The plan with that change taken back, so that Undo also returns what went
 * with the programme. Null when what it touched has changed since.
 */
export function undoProgramme(stored: GuidancePath, { before, after }: ProgrammeChange): GuidancePath | null {
  const keys: (keyof GuidancePath)[] = [...PAGE_GROUPS[0], ...PAGE_GROUPS[1], "learningPlanSnapshot"];
  const touched = (path: GuidancePath) => comparablePath(Object.fromEntries(keys.map((key) => [key, path[key] ?? null])) as GuidancePath);
  if (touched(stored) !== touched(after)) return null;
  const next: GuidancePath = { ...stored };
  [...keys, "resume" as const].forEach((key) => {
    if (before[key] === undefined) delete next[key];
    else (next as Snapshot)[key] = before[key];
  });
  return next;
}

/** One learning item, whichever route it is on. */
export const focusKey = (entry: NonNullable<GuidancePath["learningFocus"]>[number]) => [entry.contextLevel, entry.contextKey, entry.itemType, entry.itemKey].join(":");

/**
 * The learner chose the same in both: fields, the primary one, areas, roles and
 * learning items. What a page adds by itself (numbering, match types, the
 * step) is no choice. `ignored`: learning items the page took out by itself.
 */
export function sameChoices(first: GuidancePath, second: GuidancePath, ignored: ReadonlySet<string> = new Set()): boolean {
  const focus = [first, second].map((path) => (path.learningFocus ?? []).filter((entry) => !ignored.has(focusKey(entry))));
  const routes = [...new Set([first, second].flatMap((path) => Object.keys(path.learningPlanOrderByRoute ?? {})))].sort();
  const [mine, other] = [first, second].map((path, index) => {
    const ids = (entries: { id?: unknown }[] | undefined) => (entries ?? []).map((entry) => String(entry.id ?? ""));
    const domains = path.domains ?? [];
    return JSON.stringify([
      ids(domains).sort(),
      String((domains.find((entry) => entry.intent === "primary") ?? domains[0])?.id ?? ""),
      ids(path.subgroups).sort(),
      (path.roles ?? []).map((entry) => `${entry.id}@${entry.subgroupId ?? ""}`).sort(),
      focus[index].map((entry) => `${focusKey(entry)}@${[...(entry.routeKeys ?? [])].sort()}`).sort(),
      // An order the learner set. Without one, items are in the order they were added.
      routes.map((route) => {
        const chosen = focus[index].filter((entry) => !entry.routeKeys?.length || entry.routeKeys.includes(route))
          .map((entry) => focusKey(entry).replace(/^subgroup:/, "area:"));
        return [...new Set([...(path.learningPlanOrderByRoute?.[route] ?? []).filter((id) => chosen.includes(id)), ...chosen])];
      }),
    ]);
  });
  return mine === other;
}

type Entries = { id?: unknown }[];
const isEntries = (value: unknown): value is Entries => Array.isArray(value);

/** The same for a list of plain values. Anything else is what the page has. */
function mergeValues(stored: unknown, base: unknown, page: unknown): unknown {
  if (![stored, base, page].every(Array.isArray)) return page;
  const [there, old, mine] = [stored, base, page] as unknown[][];
  return [...there.filter((value) => !old.includes(value) || mine.includes(value)), ...mine.filter((value) => !old.includes(value) && !there.includes(value))];
}

/** The plan's order and removed items. The page's own changes, route by route, go onto what is stored. */
function mergePlan(key: string, stored: unknown, base: unknown, page: unknown): unknown {
  if (JSON.stringify(page) === JSON.stringify(base)) return stored;
  if (key === "learningPlanRemovedIds") return mergeValues(stored ?? [], base ?? [], page ?? []);
  const [onAccount, before, now] = [stored, base, page].map((value) => (value ?? {}) as Snapshot);
  const merged: Snapshot = { ...onAccount };
  [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((route) => JSON.stringify(before[route]) !== JSON.stringify(now[route])).forEach((route) => {
    // An order is one thing: two of them cannot be mixed.
    merged[route] = key === "learningPlanOrderByRoute" ? now[route] : mergeValues(onAccount[route] ?? [], before[route] ?? [], now[route] ?? []);
    if (merged[route] === undefined) delete merged[route];
  });
  return merged;
}

/** Both sides changed this list: keep what is stored, less what the page removed, plus what it added. */
function mergeEntries(stored: unknown, base: unknown, page: unknown): unknown {
  if (![stored, base, page].every((value) => value === undefined || isEntries(value))) return page;
  const [onAccount, before, now] = [stored, base, page].map((value) => (value ?? []) as Entries);
  const has = (list: Entries, entry: { id?: unknown }) => list.some((other) => other.id === entry.id);
  const byId = (list: Entries, entry: { id?: unknown }) => list.find((other) => other.id === entry.id) as Snapshot | undefined;
  const kept = onAccount.filter((entry) => !(has(before, entry) && !has(now, entry))).map((entry) => {
    const [was, is] = [byId(before, entry), byId(now, entry)];
    if (!was || !is) return entry;
    // Only the fields the page changed, such as which field is the primary one.
    const merged: Snapshot = { ...entry };
    [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((key) => JSON.stringify(was[key]) !== JSON.stringify(is[key])).forEach((key) => {
      merged[key] = mergeValues(merged[key], was[key], is[key]);
      if (merged[key] === undefined) delete merged[key];
    });
    return merged as { id?: unknown };
  });
  return [...kept, ...now.filter((entry) => !has(before, entry) && !has(kept, entry))];
}

/**
 * For a page that holds the whole path: what the learner changed on it since
 * `base` (the path it showed before) goes onto the stored path, and everything
 * else stays as it is stored now.
 */
export function withPageChanges(stored: GuidancePath, base: GuidancePath, page: GuidancePath): GuidancePath {
  const switched = hasProgramme(page.programme) && hasProgramme(stored.programme) && !sameProgramme(stored.programme, page.programme);
  const next: GuidancePath = switched ? forProgramme(stored, page.programme) : { ...stored };
  PAGE_GROUPS.forEach((group, index) => {
    const changed = group.some((key) => JSON.stringify(page[key]) !== JSON.stringify(base[key]));
    if (!changed && !(switched && index < 2)) return;
    const changedElsewhere = !switched && index === 1 && group.some((key) => JSON.stringify(stored[key]) !== JSON.stringify(base[key]));
    group.forEach((key) => {
      if (changedElsewhere) {
        const merge = key.startsWith("learningPlan") ? mergePlan.bind(null, key) : mergeEntries;
        (next as Snapshot)[key] = merge(stored[key], base[key], page[key]);
        if (next[key] === undefined) delete next[key];
        return;
      }
      if (page[key] === undefined) delete next[key];
      else (next as Snapshot)[key] = page[key];
    });
  });
  return next;
}

/** The name of a programme a page knows only by its id. */
export async function lookUpProgrammeName(programmeId: string, jambProgrammeId?: string): Promise<string | undefined> {
  if (jambProgrammeId) {
    const found = await careerData.getJambProgramme(jambProgrammeId).catch(() => null);
    return found?.data?.studentName || found?.data?.jambName || undefined;
  }
  // The record carries the first JAMB name linked to the programme, which can be another programme's.
  const found = (await careerData.getProgrammeForStudent(programmeId).catch(() => null))?.data;
  return (found?.name ? programmeOwnName(found) : found?.studentName) || undefined;
}

/** A route in this path by its id: the current one, a saved version, or one kept automatically. */
export function savedRoute(path: GuidancePath, snapshotId?: string | null): Snapshot | undefined {
  if (!snapshotId) return undefined;
  return [path.learningPlanSnapshot, ...(path.learningPlanSnapshots ?? []), ...(path.automaticLearningPlanSnapshots ?? [])]
    .find((entry): entry is Snapshot => entry?.snapshotId === snapshotId);
}

/** How a version is named to the learner: its programme and since when it is kept (on this device or in the account). */
export function versionLabel(version: Snapshot): string {
  const programme = (version.reportPathContext as Snapshot | undefined)?.programme as Snapshot | undefined;
  const saved = typeof version.createdAt === "string" ? new Date(version.createdAt) : null;
  const date = saved && !Number.isNaN(saved.getTime()) ? `kept since ${saved.toLocaleString()}` : "with no date";
  return [typeof programme?.name === "string" ? programme.name : "", date].filter(Boolean).join(", ");
}

const CLEARED_LISTS = [["domains", "field"], ["subgroups", "specialisation"], ["roles", "job"], ["learningFocus", "learning choice"]] as const;

/** What a programme change cleared, in words, or null when nothing was. */
export function clearedNotice(before: GuidancePath, after: GuidancePath): string | null {
  if (!hasProgramme(before.programme) || (hasProgramme(after.programme) && sameProgramme(before.programme, after.programme))) return null;
  const name = (value: unknown) => String((value as Snapshot | undefined)?.name ?? "").trim();
  const had = (value: unknown) => Boolean(value && typeof value === "object" && Object.keys(value).length);
  const university = name(before.university);
  const cleared = [
    university && university !== name(after.university) ? university : "",
    (had(before.requirements) && !had(after.requirements)) || (had(before.universityRequirements) && !had(after.universityRequirements)) ? "the entry requirements" : "",
    ...CLEARED_LISTS.map(([key, word]) => {
      const kept = new Set((after[key] ?? []).map((entry) => entry.id));
      const count = (before[key] ?? []).filter((entry) => !kept.has(entry.id)).length;
      return count ? `${count} ${word}${count === 1 ? "" : "s"}` : "";
    }),
  ].filter(Boolean);
  const old = name(before.programme) || "another programme";
  const list = cleared.length > 1 ? `${cleared.slice(0, -1).join(", ")} and ${cleared.at(-1)}` : cleared[0];
  // The server keeps a copy of a route that another programme replaces.
  const route = before.learningPlanSnapshot?.snapshotId;
  return [
    list ? `Cleared, because they were chosen for ${old}: ${list}.` : "",
    route && route !== after.learningPlanSnapshot?.snapshotId ? `The route for ${old} is still in My World.` : "",
  ].filter(Boolean).join(" ") || null;
}

export interface GuidanceEdit {
  path: GuidancePath;
  /** The route on the page, and the page's own earlier saves. Not listed: the server keeps a copy of what it replaces. */
  continues?: unknown[];
}

export type GuidanceChange =
  /** `path` is the account's path after this save; a pending one waits on this device. */
  | { status: "saved"; path: GuidancePath; cleared: string | null; notice?: undefined }
  | { status: "pending"; path: GuidancePath; cleared: string | null; notice?: string }
  /** Nothing was written. `error` is what the server answered, if it did. */
  | { status: "failed"; notice: string; error?: unknown; /** The server said no, so this save cannot have arrived. */ refused?: boolean; /** The server could not be reached, and this device has no copy of the plan. */ noConnection?: boolean }
  /** The edit asked for nothing to be written. */
  | { status: "cancelled" };

const READ_FAILED = "Nothing was saved, because the saved guidance could not be loaded. Try again.";
const SAVE_FAILED = "Could not save this guidance. Try again.";
/** Trying again does not help, so no page offers it. */
export const SEAT_REFUSED = "Not saved. Your role cannot change this student's guidance.";
export const isSeatRefused = (error: unknown) => error instanceof ApiError && error.status === 403;
const CHANGED = "Not saved. This guidance was changed somewhere else at the same time. Try again.";
const ATTEMPTS = 3;

const REPORT_CONTEXT = [
  "academicContext", "subjects", "programme", "programmes", "notes", ...PROGRAMME_CHOICES,
] as const;

/** An edit that leaves the route itself alone still makes a new save of it, with what changed around it. */
function withOwnRoute(stored: GuidancePath, next: GuidanceEdit): GuidanceEdit {
  const route = next.path.learningPlanSnapshot;
  if (!route?.snapshotId || route.snapshotId !== stored.learningPlanSnapshot?.snapshotId) return next;
  const changed = REPORT_CONTEXT.filter((key) => next.path[key] !== stored[key]);
  const now = new Date().toISOString();
  return {
    path: {
      ...next.path,
      learningPlanSnapshot: markKept({
        ...route,
        snapshotId: newSnapshotId("guided"),
        createdAt: now,
        updatedAt: now,
        reportPathContext: {
          ...(route.reportPathContext as Snapshot | undefined),
          ...Object.fromEntries(changed.map((key) => [key, next.path[key] ?? null])),
        },
      }, false),
    },
    continues: [...(next.continues ?? []), route.snapshotId],
  };
}

type Stored = { path: GuidancePath; updatedAt?: string | null; onDevice?: boolean };

/** Also when nobody's sign-in is stored: a guest without a connection may be here by now. */
async function headersOf(userId: string | null | undefined): Promise<Record<string, string> | undefined> {
  const headers = await checkedWriteHeaders(userId);
  const here = careerAccount()?.userId;
  if (userId && here && here !== userId) throw new SessionChangedError();
  return headers;
}

async function readStored(studentId: string | undefined, userId: string | null | undefined): Promise<Stored | { notice: string; error?: unknown; refused?: boolean; noConnection?: boolean }> {
  // Before the read too: a stale tab must not show or store another account's path.
  const headers = await headersOf(userId);
  if (studentId) {
    try {
      const answer = await (headers ? provisioningData.getGuidancePath(studentId, headers) : provisioningData.getGuidancePath(studentId));
      return { path: (answer?.path ?? {}) as GuidancePath, updatedAt: answer?.updatedAt };
    } catch (error) {
      return { notice: READ_FAILED, error };
    }
  }
  const answer = await careerData.getGuidancePath({ fresh: true, ...(headers ? { headers } : {}) })
    .catch(() => null);
  if (answer?.status !== "real") return { notice: answer?.meta?.notice ?? READ_FAILED, ...(answer?.status === "locked" ? { refused: true } : {}), ...(answer?.meta?.noConnection ? { noConnection: true } : {}) };
  return { path: answer.data?.path ?? {}, updatedAt: answer.data?.updatedAt, onDevice: answer.meta?.verification === "pending" };
}

/** The versions the account already has stay there by themselves; only a new one is sent. */
function toSend(stored: GuidancePath, next: GuidancePath): GuidancePath {
  const { automaticLearningPlanSnapshots: _readOnly, learningPlanSnapshots, ...path } = next;
  const known = new Set((stored.learningPlanSnapshots ?? []).map((entry) => entry.snapshotId));
  const added = (learningPlanSnapshots ?? []).filter((entry) => !known.has(entry.snapshotId));
  return added.length ? { ...path, learningPlanSnapshots: added } : path;
}

interface PathChange {
  userId?: string | null;
  studentId?: string;
  source?: "self" | "onboarding" | "explore";
  /** Nothing the learner chose: the question before a sign-out need not name it. */
  notAChoice?: boolean;
  /** The mark of a page that hears the plan (planTurns), so it is not told about its own save. */
  page?: object;
  /** It must not change the path itself: saves of one plan take turns, so it would wait for itself. */
  edit: (stored: GuidancePath, onDevice: boolean) => GuidanceEdit | null | Promise<GuidanceEdit | null>;
}

/**
 * Change the account's guidance path (or a student's, for an administrator).
 *
 * `edit` gets the path as it is stored now, and runs again if it was changed
 * elsewhere before the save arrived. `onDevice`: there is no connection, so
 * this is only the copy this device has. If the path cannot be read, nothing is
 * saved. Throws SessionChangedError, sending nothing, when the stored token is
 * not `userId`'s.
 *
 * While staff are guiding someone, only a change that names a student is sent:
 * the staff member's own path is never changed for the person being guided.
 *
 * Every page and tray that shows this plan is told what it holds afterwards.
 */
export function changeGuidancePath(options: PathChange): Promise<GuidanceChange> {
  const notice = options.studentId ? null : notForOwnRecord();
  if (notice) return Promise.resolve({ status: "failed", notice, refused: true });
  const mine = !options.studentId && !options.notAChoice;
  const owner = options.studentId ?? options.userId;
  if (!owner) return whileChoosing(mine, () => changePath(options));
  return savePlan(owner, options.page, mine, () => changePath(options));
}

async function changePath(options: PathChange): Promise<GuidanceChange> {
  const { userId, studentId, source = "explore", edit } = options;
  let sent: GuidancePath | undefined;
  let cleared: string | null = null;
  let noReply: unknown; // a second save without a reply: only look whether it arrived
  for (let attempt = 0; attempt < ATTEMPTS || noReply; attempt += 1) {
    const stored = await readStored(studentId, userId);
    if ("notice" in stored) return { status: "failed", ...stored };
    // The save before this one may have arrived with only its reply lost.
    if (sent && comparablePath(stored.path) === comparablePath(sent)) {
      return { status: "saved", path: stored.path, cleared };
    }
    if (noReply) return { status: "failed", notice: SAVE_FAILED, error: noReply };
    const edited = await edit(stored.path, Boolean(stored.onDevice));
    if (!edited) return { status: "cancelled" };
    const next = withOwnRoute(stored.path, edited);
    const path = toSend(stored.path, next.path);
    cleared = clearedNotice(stored.path, next.path) ?? cleared;
    // A route of another programme is replaced, not continued.
    const switched = hasProgramme(stored.path.programme) && !(hasProgramme(path.programme) && sameProgramme(stored.path.programme, path.programme));
    const onto = {
      continuesSnapshotIds: switched ? [] : continuesList(next.continues ?? []),
      expectedUpdatedAt: stored.updatedAt ?? null,
    };
    const headers = await headersOf(userId);
    if (studentId) {
      try {
        const saved = await provisioningData.saveGuidancePath(studentId, path as Record<string, unknown>, headers, onto);
        return { status: "saved", path: (saved?.path ?? next.path) as GuidancePath, cleared };
      } catch (error) {
        if (error instanceof ApiError && error.status !== 409) return { status: "failed", notice: isSeatRefused(error) ? SEAT_REFUSED : SAVE_FAILED, error, refused: !sent && error.status >= 400 && error.status < 500 && error.status !== 408 };
        if (!(error instanceof ApiError) && attempt > 0) noReply = error;
        sent = path; // changed elsewhere, or no reply: look at what is stored
      }
      continue;
    }
    const saved = await (headers
      ? careerData.saveGuidancePath({ source, path, ...onto }, headers)
      : careerData.saveGuidancePath({ source, path, ...onto }));
    if (saved.status === "real") return { status: "saved", path: saved.data?.path ?? next.path, cleared };
    if (saved.status === "pending") return { status: "pending", path: next.path, cleared, notice: saved.meta?.notice };
    if (!saved.outOfDate) return { status: "failed", notice: saved.meta?.notice ?? SAVE_FAILED, refused: !sent && saved.status === "locked" };
    sent = path;
  }
  return { status: "failed", notice: CHANGED };
}
