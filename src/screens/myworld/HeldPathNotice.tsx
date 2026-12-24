/**
 * Shown while a guidance path is kept on this device because it could not
 * replace the one on the account, for example when another device changed that
 * one first. Neither is thrown away until the learner picks.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { invalidateGuidancePathCache } from "@/components/careerIntelligence/GuidanceReportButton";
import { dropRefusedWrite, heldGuidancePath, lastKnownGuidance, onWaitingChanged, waitingGuidancePath, type HeldGuidancePath } from "@/lib/careerCache";
import { careerData, type GuidanceReportPath } from "@/lib/careerData";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

type Path = GuidanceReportPath["path"];

/** What tells two paths apart: programme, university, fields and roles. */
function describe(path: Path): string {
  const names = (list: unknown) =>
    (Array.isArray(list) ? list : []).map((item) => (item as { name?: unknown } | null)?.name);
  return (
    [path.programme?.name, path.university?.name, ...names(path.domains), ...names(path.roles)]
      .filter((name) => typeof name === "string" && name.trim())
      .join(" · ") || "No programme, field or role chosen yet"
  );
}

export function HeldPathNotice({ onChanged }: { onChanged: () => void }) {
  const { colors } = useTheme();
  const [held, setHeld] = useState<HeldGuidancePath | null>(null);
  const [accountPath, setAccountPath] = useState<Path | null>(null);
  const [accountReadAt, setAccountReadAt] = useState<string | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const latestLoad = useRef(0);
  const changed = useRef(onChanged);
  changed.current = onChanged;

  const load = useCallback(async () => {
    const look = ++latestLoad.current;
    const next = await heldGuidancePath().catch(() => null);
    let account: Awaited<ReturnType<typeof careerData.getGuidancePath | typeof lastKnownGuidance>> = null;
    if (next) {
      // A newer path that still waits here is not the account's, and the read
      // answers with that one. Only what the account last said is shown then.
      const waited = await waitingGuidancePath();
      account = await careerData.getGuidancePath({ fresh: true });
      if (waited || (await waitingGuidancePath())) account = await lastKnownGuidance();
    }
    // A later look has newer answers.
    if (look !== latestLoad.current) return;
    if (next) {
      // The path and its version come from one answer, so what is replaced is what was shown.
      setAccountPath((account?.data?.path as Path | undefined) ?? null);
      // Not known when the read failed: then nothing can be replaced yet.
      setAccountReadAt(account?.status !== "real" ? undefined : account.data ? account.data.updatedAt : null);
    }
    setHeld(next);
  }, []);
  useEffect(() => {
    void load();
    return onWaitingChanged("/api/student/guidance-path", () => {
      void load();
      changed.current();
    });
  }, [load]);

  if (!held) return null;
  const path = held.input.path as Path;

  const finish = async () => {
    await dropRefusedWrite(held.id);
    invalidateGuidancePathCache();
    await load();
    changed.current();
  };

  const choose = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      await action();
    } catch {
      setProblem("That didn't work. Both paths are still here, so you can try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendDevicePath = () =>
    choose(async () => {
      if (accountReadAt === undefined) {
        await load();
        setProblem("We could not check the path on your account. Both paths are still here, so you can try again.");
        return;
      }
      // Only onto the account's path that is shown here. The account keeps a copy of its route.
      const result = await careerData.saveGuidancePath({
        source: held.input.source,
        path,
        expectedUpdatedAt: accountReadAt,
        ...(held.input.continuesSnapshotIds ? { continuesSnapshotIds: held.input.continuesSnapshotIds } : {}),
      });
      if (result.status === "real" || result.status === "pending") await finish();
      else if (result.outOfDate) {
        await load();
        setProblem("The path on your account has just changed. Check it, then choose again.");
      } else setProblem(result.meta?.notice ?? "Could not save this guidance path. Try again.");
    });

  const line = (label: string, text: string) => (
    <Text style={[styles.body, CompassFonts.body, { color: colors.textRole.secondary }]}>
      <Text style={[CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{label}: </Text>
      {text}
    </Text>
  );
  const button = (label: string, onPress: () => void) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      style={[styles.button, { borderColor: colors.borderRole.strong, opacity: busy ? 0.5 : 1 }]}
    >
      <Text style={[styles.buttonText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: colors.surface.subtle, borderColor: colors.accentRole.warning }]}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
        Choose which path to keep
      </Text>
      <Text style={[styles.body, CompassFonts.body, { color: colors.textRole.secondary }]}>
        {accountPath
          ? "A path you saved is only on this device. Your account has a different one, so we didn't replace it. Signing out could remove the one on this device."
          : "A path you saved is only on this device, not on your account. Signing out could remove it."}
      </Text>
      {line(`On this device, saved ${new Date(held.savedAt).toLocaleString()}`, describe(path))}
      {accountPath ? line("On your account", describe(accountPath)) : null}
      <View style={styles.actions}>
        {button("Use the one on this device", () => void sendDevicePath())}
        {button(accountPath ? "Keep the one on my account" : "Discard it", () => void choose(finish))}
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={[problem ? styles.body : styles.empty, CompassFonts.body, { color: colors.accentRole.danger }]}
      >
        {problem}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  title: { fontSize: FontSize.lg },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45 },
  empty: { position: "absolute" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  button: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  buttonText: { fontSize: FontSize.md },
});
