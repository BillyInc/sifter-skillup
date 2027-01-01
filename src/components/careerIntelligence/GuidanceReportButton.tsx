import React, { useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, FontSize, Spacing } from "../../theme";
import { SifterButton } from "../ui";
import { SaveButton } from "./SaveButton";
import { careerData } from "../../lib/careerData";
import { onQueueFlushed } from "../../lib/careerCache";
import { provisioningData } from "../../lib/provisioningData";
import { isKindWord } from "../../lib/savedItemNames";
import type { SavedEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import { changeGuidancePath, type GuidancePath } from "../../lib/guidanceSave";
import { planState } from "../../lib/planTurns";

type BranchKind = "programmes" | "domains" | "subgroups" | "roles" | "learningFocus";
type GuidanceListItem = {
  id: string;
  name?: string;
  programme?: { id?: string };
  domainId?: string;
  domainName?: string;
  subgroupId?: string;
  subgroupName?: string;
  roleId?: string;
  roleName?: string;
  matchType?: string;
  routeKeys?: string[];
};
export type GuidancePathRecord = Record<string, GuidanceListItem[] | unknown>;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

function hasStableIdentity(value: unknown): boolean {
  const record = asRecord(value);
  return Boolean(
    typeof record?.id === "string" && record.id.trim()
    && typeof record?.name === "string" && record.name.trim(),
  );
}

/** A report may only be completed once its academic context is explicit. */
export function hasGuidanceReportContext(path: Record<string, unknown> | null | undefined): boolean {
  return hasStableIdentity(path?.programme) && hasStableIdentity(path?.university);
}

/**
 * A restored report path must belong to the route that is currently being
 * reviewed. Empty route values mean that the caller has no constraint (for
 * example, a context-free resume link), but a supplied programme or university
 * identity must match exactly. This prevents a completed path for another
 * offering from unlocking the current route's report actions.
 */
export function hasGuidanceReportContextForRoute(
  path: Record<string, unknown> | null | undefined,
  expected: { programmeId?: string; schoolId?: string },
): boolean {
  if (!hasGuidanceReportContext(path)) return false;
  const programmeId = String(asRecord(path?.programme)?.id ?? "");
  const schoolId = String(asRecord(path?.university)?.id ?? "");
  return (!expected.programmeId || programmeId === expected.programmeId)
    && (!expected.schoolId || schoolId === expected.schoolId);
}

/** Review completion is a deliberate checkpoint, not merely reaching the tab. */
export function isGuidanceReviewComplete(path: Record<string, unknown> | null | undefined): boolean {
  const resume = asRecord(path?.resume);
  return resume?.stage === "review" && resume?.status === "complete";
}

export function isGuidanceReportReady(path: Record<string, unknown> | null | undefined): boolean {
  return hasGuidanceReportContext(path) && isGuidanceReviewComplete(path);
}

/** Complete Review is usable only when its academic context matches the
 * programme/university route that is currently open. */
export function isGuidanceReportReadyForRoute(
  path: Record<string, unknown> | null | undefined,
  expected: { programmeId?: string; schoolId?: string },
): boolean {
  return hasGuidanceReportContextForRoute(path, expected) && isGuidanceReviewComplete(path);
}

function guidanceItems(path: GuidancePathRecord, kind: BranchKind): GuidanceListItem[] {
  const value = path[kind];
  return Array.isArray(value)
    ? value.filter((entry): entry is GuidanceListItem => Boolean(
      entry && typeof entry === "object" && (
        ("id" in entry && typeof (entry as { id?: unknown }).id === "string")
        || (kind === "programmes" && "programme" in entry && typeof (entry as { programme?: { id?: unknown } }).programme?.id === "string")
      ),
    ))
    : [];
}

function selectionId(entry: GuidanceListItem, kind: BranchKind): string {
  return kind === "programmes" ? String(entry.programme?.id ?? entry.id ?? "") : entry.id;
}

// The record is deliberately loose: alongside the branch arrays it also
// carries academicContext, subjects, notes and other non-array members. That
// is already expressed by the declaration above -- this file briefly carried
// two `GuidancePathRecord` declarations after a merge, which is a hard tsc
// error (TS2300). `unknown` is kept over `any` because `guidanceItems` does
// the narrowing properly.

const pathCache = new Map<string, GuidancePathRecord>();
const pathReads = new Map<string, Promise<GuidancePathRecord | null>>();
/** `unsaved`: the learner has to do something about it, so the notice stays. */
type SelectionWriteResult = { selected: boolean; notice?: string; unsaved?: boolean };
const pathWrites = new Map<string, Promise<SelectionWriteResult>>();

/** External path writes (onboarding/programme selection) must invalidate the
 * shared read snapshot before detail rows paint their selected state. */
export function invalidateGuidancePathCache() {
  pathCache.clear();
  pathReads.clear();
}

// Sending can change the path: it may have been set aside in favour of the
// account's, here or in another tab. careerData knows which one to build on.
onQueueFlushed(invalidateGuidancePathCache);

/** What the trays last knew of each plan, for when a button cannot read it itself. Not cleared with the copies above. */
const trayPaths = new Map<string, GuidancePathRecord>();
const buttonsOnScreen = new Set<() => void>();

/** A tray knows what the plan holds: the buttons beside it say the same. */
export function useTellGuidanceButtons(path: GuidancePath | undefined, ownerId: string | undefined, targetStudentId?: string) {
  React.useEffect(() => {
    if (!path || !ownerId) return;
    const key = pathCacheKey(targetStudentId, ownerId);
    trayPaths.set(key, path);
    pathCache.set(key, path);
    buttonsOnScreen.forEach((look) => look());
  }, [ownerId, path, targetStudentId]);
}

function pathCacheKey(targetStudentId: string | undefined, ownerId: string): string {
  return targetStudentId ? `admin:${ownerId}:${targetStudentId}` : `student:${ownerId}`;
}

/** Null when the answer may be out of date: whoever still wants it asks again. */
function readGuidancePath(targetStudentId: string | undefined, ownerId: string): Promise<GuidancePathRecord | null> {
  const key = pathCacheKey(targetStudentId, ownerId);
  const cached = pathCache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = pathReads.get(key);
  if (pending) return pending;
  const owner = targetStudentId ?? ownerId;
  const { moment } = planState(owner);
  const request: Promise<GuidancePathRecord | null> = (targetStudentId
    ? provisioningData.getGuidancePath(targetStudentId).then((value) => value?.path ?? {})
    : careerData.getGuidancePath().then((value) => value.status === "real" ? value.data?.path ?? {} : null)
  ).catch(() => null).then((value) => {
    const isLatest = pathReads.get(key) === request;
    if (isLatest) pathReads.delete(key);
    // Saved, or the caches cleared, since this read began: what it says may be out of date.
    if (!isLatest || planState(owner).moment !== moment) return null;
    // A failed read is not an empty path, so it is not remembered as one.
    if (value) pathCache.set(key, value);
    return value ?? trayPaths.get(key) ?? {};
  });
  pathReads.set(key, request);
  return request;
}

export interface GuidanceReportSelection {
  kind: BranchKind;
  id: string;
  name: string;
  domainId?: string;
  domainName?: string;
  subgroupId?: string;
  subgroupName?: string;
  roleId?: string;
  roleName?: string;
  /** The route-local membership of a learning-focus choice. */
  routeKey?: string;
  matchType?: string;
  contextLevel?: "programme" | "domain" | "subgroup" | "role";
  contextKey?: string;
  itemType?: string;
  itemKey?: string;
  programmeId?: string;
}

const ENTITY_TYPE: Partial<Record<BranchKind, SavedEntityType>> = { programmes: "programme", domains: "domain", subgroups: "subgroup", roles: "role" };

/** A page has only a stand-in title until its record is read, and that must not be stored as the name. */
function isNamed({ kind, name }: GuidanceReportSelection): boolean {
  const entityType = ENTITY_TYPE[kind];
  return !entityType || !isKindWord(entityType, name);
}

/** Is this choice in the path (and, for a focus item, in this route)? */
function isSelected(path: GuidancePathRecord, selection: GuidanceReportSelection): boolean {
  const removedHere = selection.kind === "learningFocus" && selection.routeKey ? asRecord(path.learningPlanRemovedIdsByRoute)?.[selection.routeKey] : null;
  if (Array.isArray(removedHere) && removedHere.includes(selection.id)) return false;
  return guidanceItems(path, selection.kind).some((entry) => selectionId(entry, selection.kind) === selection.id
    && (selection.kind !== "learningFocus" || !selection.routeKey || !Array.isArray(entry.routeKeys) || entry.routeKeys.includes(selection.routeKey)));
}

/**
 * Toggle one guidance selection without dropping the academic context or
 * leaving a previously completed Review checkpoint valid for a changed path.
 */
export function toggleGuidanceSelectionPath(
  path: GuidancePathRecord,
  selection: GuidanceReportSelection,
): GuidancePathRecord {
  const list = guidanceItems(path, selection.kind);
  const selectedEntry = list.find((entry) => selectionId(entry, selection.kind) === selection.id);
  const removedByRoute = asRecord(path.learningPlanRemovedIdsByRoute);
  const routeRemovedIds = selection.routeKey && Array.isArray(removedByRoute?.[selection.routeKey])
    ? removedByRoute[selection.routeKey] as string[]
    : [];
  const removedFromRoute = routeRemovedIds.includes(selection.id);
  const selected = Boolean(selectedEntry && (selection.kind !== "learningFocus"
    || !selection.routeKey
    || !Array.isArray(selectedEntry.routeKeys)
    || selectedEntry.routeKeys.includes(selection.routeKey)) && !removedFromRoute);
  const item = {
    id: selection.id,
    name: selection.name,
    ...(selection.kind === "programmes" ? { programme: { id: selection.id, name: selection.name } } : {}),
    ...(selection.domainId ? { domainId: selection.domainId } : {}),
    ...(selection.domainName ? { domainName: selection.domainName } : {}),
    ...(selection.subgroupId ? { subgroupId: selection.subgroupId } : {}),
    ...(selection.subgroupName ? { subgroupName: selection.subgroupName } : {}),
    ...(selection.matchType ? { matchType: selection.matchType } : {}),
    ...(selection.kind === "learningFocus" ? {
      contextLevel: selection.contextLevel,
      contextKey: selection.contextKey,
      itemType: selection.itemType,
      itemKey: selection.itemKey,
      ...(selection.routeKey ? { routeKeys: [selection.routeKey] } : {}),
    } : {}),
  };
  const isLegacyGlobal = selection.kind === "learningFocus"
    && selectedEntry
    && (!Array.isArray(selectedEntry.routeKeys) || selectedEntry.routeKeys.length === 0);
  const nextList = selection.kind === "learningFocus" && selectedEntry && selection.routeKey
    ? isLegacyGlobal
      ? list
      : selected
        ? list.flatMap((entry) => {
          if (selectionId(entry, selection.kind) !== selection.id) return [entry];
          const routeKeys = Array.isArray(entry.routeKeys) ? entry.routeKeys : [];
          const remaining = routeKeys.filter((routeKey) => routeKey !== selection.routeKey);
          return remaining.length ? [{ ...entry, routeKeys: remaining }] : [];
        })
        : list.map((entry) => selectionId(entry, selection.kind) === selection.id
          ? { ...entry, routeKeys: [...new Set([...(Array.isArray(entry.routeKeys) ? entry.routeKeys : []), selection.routeKey!])] }
          : entry)
    : selected
      ? list.filter((entry) => selectionId(entry, selection.kind) !== selection.id)
      : [...list.filter((entry) => selectionId(entry, selection.kind) !== selection.id), item];
  const resume = asRecord(path.resume);
  const nextPath: GuidancePathRecord = {
    ...path,
    [selection.kind]: nextList,
    resume: {
      ...(resume ?? {}),
      stage: "in_progress",
      status: "in_progress",
    },
  };
  if (selection.kind === "learningFocus" && selection.routeKey) {
    const nextRemovedByRoute = { ...(removedByRoute ?? {}) } as Record<string, unknown>;
    const currentRemoved = Array.isArray(nextRemovedByRoute[selection.routeKey])
      ? nextRemovedByRoute[selection.routeKey] as string[]
      : [];
    const nextRemoved = selected
      ? [...new Set([...currentRemoved, selection.id])]
      : currentRemoved.filter((id) => id !== selection.id);
    if (nextRemoved.length) nextRemovedByRoute[selection.routeKey] = nextRemoved;
    else delete nextRemovedByRoute[selection.routeKey];
    if (Object.keys(nextRemovedByRoute).length) nextPath.learningPlanRemovedIdsByRoute = nextRemovedByRoute;
    else delete nextPath.learningPlanRemovedIdsByRoute;
  }
  if (selection.kind === "learningFocus" && !selected) {
    const addRouteItem = (kind: "domains" | "subgroups", id?: string, name?: string, domainId?: string) => {
      if (!id || !name) return;
      const entries = guidanceItems(nextPath, kind);
      if (entries.some((entry) => entry.id === id)) return;
      nextPath[kind] = [...entries, { id, name, ...(domainId ? { domainId } : {}) }];
    };
    addRouteItem("domains", selection.domainId, selection.domainName);
    addRouteItem("subgroups", selection.subgroupId, selection.subgroupName, selection.domainId);
    if (selection.roleId && selection.roleName) {
      const roles = guidanceItems(nextPath, "roles");
      if (!roles.some((entry) => entry.id === selection.roleId)) {
        nextPath.roles = [...roles, {
          id: selection.roleId,
          name: selection.roleName,
          ...(selection.domainId ? { domainId: selection.domainId } : {}),
          ...(selection.subgroupId ? { subgroupId: selection.subgroupId } : {}),
        }];
      }
    }
  }
  return nextPath;
}

const ADDED = "Saved to your plan.";
const REMOVED = "Removed from your plan.";
const SAID_BY_SAVE = new Set([ADDED, REMOVED]);

/** Whether the learning plan has this, and how to add or remove it. */
function useGuidanceChoice(selection: GuidanceReportSelection, targetStudentId?: string, onOpenPlan?: () => void) {
  const { user } = useAuth();
  const ownerId = user?.id ?? "unknown";
  // A guest has no plan to add to or take from.
  const isGuest = user?.auth_provider === "guest";
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (isGuest) return;
    let active = true;
    const look = (): void => void readGuidancePath(targetStudentId, ownerId).then((path) => {
      // Only a button that is still there asks again: the next account's plan is not read for this one.
      if (active && path) setSelected(isSelected(path, selection));
      else if (active) look();
    });
    look();
    buttonsOnScreen.add(look);
    return () => {
      active = false;
      buttonsOnScreen.delete(look);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selection` is a new object on every render
  }, [isGuest, ownerId, selection.kind, selection.id, selection.routeKey, targetStudentId]);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    let keepNotice = false;
    const wanted = !selected;
    try {
      const key = pathCacheKey(targetStudentId, ownerId);
      const previous = pathWrites.get(key);
      const operation = (previous ?? Promise.resolve({ selected: false }))
        .catch(() => ({ selected: false }))
        .then(async (): Promise<SelectionWriteResult> => {
          // The path is read again before it is saved: this button's copy can be
          // out of date, or empty because an earlier read failed.
          const saved = await changeGuidancePath({
            userId: user?.id,
            studentId: targetStudentId,
            edit: (stored) => isSelected(stored, selection) === wanted
              ? null
              : { path: toggleGuidanceSelectionPath(stored, selection) as GuidancePath },
          });
          if (saved.status === "cancelled") {
            pathCache.delete(key);
            return { selected: wanted };
          }
          if (saved.status === "failed") {
            return { selected, notice: user ? saved.notice : "Create an account to save this report path.", unsaved: true };
          }
          // A pending one is kept on this device: the next choice builds on it.
          pathCache.set(key, saved.path);
          return { selected: isSelected(saved.path, selection), notice: saved.notice };
      });
      pathWrites.set(key, operation);
      try {
        const result = await operation;
        setSelected(result.selected);
        keepNotice = result.unsaved === true;
        setNotice(result.notice ?? (result.selected ? ADDED : REMOVED));
        if (targetStudentId && !result.notice) {
          setNotice(result.selected ? "Added to this student's guidance." : "Removed from this student's guidance.");
        }
        // Make the destination visible immediately after a learner saves an
        // item. Admins editing another student's plan stay on this screen.
        if (result.selected && !keepNotice && selection.kind === "learningFocus" && !targetStudentId) onOpenPlan?.();
      } finally {
        if (pathWrites.get(key) === operation) pathWrites.delete(key);
      }
    } catch (error) {
      // The session-changed message needs a reload, so it stays until then.
      keepNotice = error instanceof SessionChangedError;
      setNotice(keepNotice
        ? FINISH_ERROR_SESSION_CHANGED
        : targetStudentId ? "Could not save this student's selection yet."
          : user ? "Could not save this choice. Try again." : "Create an account to save this report path.");
    } finally {
      setBusy(false);
      if (timer.current) clearTimeout(timer.current);
      if (!keepNotice) timer.current = setTimeout(() => setNotice(null), 3200);
    }
  };

  return { selected, busy, notice, toggle: add };
}

const SAVED_TYPE: Partial<Record<BranchKind, SavedEntityType>> = { programmes: "programme", domains: "domain", subgroups: "subgroup", roles: "role" };

interface GuidanceReportButtonProps {
  selection: GuidanceReportSelection;
  targetStudentId?: string;
  onOpenPlan?: () => void;
}

/**
 * Keeps something. A learner has one Save: a field, specialisation, job or
 * programme goes to My World and to the plan together. Staff who guide a student
 * choose for that student's plan only.
 */
export function GuidanceReportButton(props: GuidanceReportButtonProps) {
  const entityType = props.targetStudentId ? undefined : SAVED_TYPE[props.selection.kind];
  return entityType ? <SaveToBoth entityType={entityType} {...props} /> : <PlanChoiceButton {...props} />;
}

function SaveToBoth({ entityType, selection, onOpenPlan }: GuidanceReportButtonProps & { entityType: SavedEntityType }) {
  const { colors } = useTheme();
  const choice = useGuidanceChoice(selection, undefined, onOpenPlan);
  // An Undo can come while the plan is still being written: it waits its turn.
  const [wanted, setWanted] = useState<boolean | null>(null);
  const { busy, selected, toggle } = choice;
  React.useEffect(() => {
    if (wanted === null || busy) return;
    setWanted(null);
    if (wanted !== selected) void toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `toggle` is new on every render
  }, [wanted, busy, selected]);
  // The Save itself says what was saved; only a problem with the plan is added.
  const problem = choice.notice && !SAID_BY_SAVE.has(choice.notice) ? choice.notice : null;
  return (
    <View style={styles.wrap}>
      <SaveButton
        entityType={entityType}
        entityId={selection.id}
        label={isNamed(selection) ? selection.name : undefined}
        compact
        disabled={!selected && !isNamed(selection)}
        plan={{ selected, set: setWanted }}
      />
      {problem ? <ChoiceNotice text={problem} color={colors.textRole.muted} /> : null}
    </View>
  );
}

function ChoiceNotice({ text, color }: { text: string; color: string }) {
  const ended = text === FINISH_ERROR_SESSION_CHANGED;
  return (
    <Text accessibilityRole={ended ? "alert" : undefined} accessibilityLiveRegion={ended ? "assertive" : "polite"} style={[styles.notice, { color }]}>
      {text}
    </Text>
  );
}

function PlanChoiceButton({ selection, targetStudentId, onOpenPlan }: GuidanceReportButtonProps) {
  const { colors } = useTheme();
  const { selected, busy, notice, toggle } = useGuidanceChoice(selection, targetStudentId, onOpenPlan);
  const guest = useAuth().user?.auth_provider === "guest";
  const words = targetStudentId ? ["Select", "Selected"] : ["Save", "Saved"];
  // A guest has no plan. What they can keep has a Save that leads to an account.
  if (guest) return null;
  return (
    <View style={styles.wrap}>
      <SifterButton
        label={busy ? "Saving..." : words[selected ? 1 : 0]}
        icon={busy ? undefined : selected ? "check-circle" : "bookmark"}
        onPress={toggle}
        variant="ghost"
        size="sm"
        fullWidth={false}
        disabled={busy || (!selected && !isNamed(selection))}
      />
      {busy ? <ActivityIndicator size="small" color={colors.textRole.muted} /> : null}
      {selected && selection.kind === "learningFocus" && onOpenPlan ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open my learning tray" onPress={onOpenPlan} style={[styles.trayIcon, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        <Feather name="briefcase" size={17} color={colors.accentRole.action} />
      </TouchableOpacity> : null}
      {notice ? <ChoiceNotice text={notice} color={colors.textRole.muted} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "flex-start", gap: Spacing.xs },
  trayIcon: { width: 44, height: 44, borderWidth: 1, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  notice: { fontSize: FontSize.md, maxWidth: 230 },
});

export default GuidanceReportButton;
