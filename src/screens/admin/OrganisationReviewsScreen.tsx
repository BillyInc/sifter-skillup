/**
 * Organisation reviews, for Sifter's own staff: the organisations that wait for
 * a decision, a status filter and a search by name, and one organisation at a
 * time (OrganisationReviewDetail). Anyone else gets the page of an address that
 * does not exist, and the server refuses them the same way.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { OrganizationProblem } from "@/components/admin/AdminOrganizationGate";
import { LiveStatus, SpacePressable, a11yState, radioGroupKeys, webNoTabStop } from "@/components/onboarding/a11y";
import { useAuth } from "@/hooks/useAuth";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";
import { readReviews, statusWords, typeWords, when, type ReviewFilter, type ReviewProblem, type ReviewRow } from "@/lib/organisationReviews";
import { PlanAlert, PlanButton, PlanText, planStyles } from "@/screens/myworld/planUi";
import NotFoundScreen from "@/screens/NotFoundScreen";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, webContainer } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import { AdminShell } from "./AdminShell";
import { OrganisationReviewDetail } from "./OrganisationReviewDetail";

const FILTERS: readonly (readonly [ReviewFilter, string])[] = [
  ["waiting", "Waiting for review"],
  ["all", "All"],
  ["verified", "Verified"],
  ["rejected", "Rejected"],
  ["suspended", "Suspended"],
  ["unverified", "Unverified"],
];
const SEARCH_PAUSE_MS = 350;

export function OrganisationReviewsScreen({ organisationId }: { organisationId?: string }) {
  const { user } = useAuth();
  const [refused, setRefused] = useState(false);
  if (user?.is_internal_staff !== true || refused) return <NotFoundScreen />;
  return (
    <AdminShell title={ADMIN_NAV_LABELS.organisationReviews} eyebrow="Sifter team">
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.scroll, webContainer as object]} keyboardShouldPersistTaps="handled">
        {organisationId
          ? <OrganisationReviewDetail key={`${user.id}:${organisationId}`} userId={user.id} id={organisationId} />
          : <ReviewList key={user.id} userId={user.id} onRefused={() => setRefused(true)} />}
      </ScrollView>
    </AdminShell>
  );
}

type Shown = { rows: ReviewRow[]; more: boolean; page: number };

function ReviewList({ userId, onRefused }: { userId: string; onRefused: () => void }) {
  const { colors } = useTheme();
  const [filter, setFilter] = useState<ReviewFilter>("waiting");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [problem, setProblem] = useState<Exclude<ReviewProblem, { kind: "gone" }> | null>(null);
  const [busy, setBusy] = useState(false);
  /** Only the last question's answer is shown. */
  const asked = useRef(0);

  useEffect(() => {
    const pause = setTimeout(() => setSearch(typed.trim()), SEARCH_PAUSE_MS);
    return () => clearTimeout(pause);
  }, [typed]);

  const load = useCallback(async (page: number) => {
    const mine = ++asked.current;
    setBusy(true);
    setProblem(null);
    const answer = await readReviews(userId, filter, search, page);
    if (mine !== asked.current) return;
    setBusy(false);
    if (answer.kind === "gone") return onRefused();
    if (answer.kind !== "ready") return setProblem(answer);
    const { organisations, more } = answer.data;
    setShown((now) => ({ rows: page && now ? [...now.rows, ...organisations] : organisations, more, page }));
    // onRefused only sets state of the page above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, filter, search]);

  // Also on the way back from an organisation, which may have been decided.
  useFocusEffect(useCallback(() => {
    void load(0);
    return () => { asked.current += 1; };
  }, [load]));

  const choose = (next: ReviewFilter) => {
    if (next === filter) return;
    setShown(null);
    setFilter(next);
  };

  if (problem?.kind === "code") return <OrganizationProblem needsCode onRetry={() => void load(0)} />;
  const count = shown?.rows.length ?? 0;
  const empty = search
    ? `No organisation here matches “${search}”.`
    : filter === "waiting" ? "Nothing is waiting for review." : "There is no organisation with this status.";
  return (
    <View style={styles.page}>
      <View style={planStyles.tight}>
        <PlanText strong>Search by name</PlanText>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          maxLength={100}
          accessibilityLabel="Search by name"
          returnKeyType="search"
          onSubmitEditing={() => setSearch(typed.trim())}
          style={[styles.input, CompassFonts.body, { color: colors.textRole.primary, borderColor: colors.borderRole.control, backgroundColor: colors.surface.raised }]}
        />
      </View>
      <View role="radiogroup" accessibilityLabel="Status" style={planStyles.actions} {...radioGroupKeys()}>
        {FILTERS.map(([key, label]) => {
          const on = key === filter;
          return (
            <SpacePressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={label}
              {...a11yState({ checked: on })}
              {...(on ? null : webNoTabStop())}
              onPress={() => choose(key)}
              style={[styles.filter, { borderColor: on ? colors.accentRole.action : colors.borderRole.control, backgroundColor: on ? colors.accentRole.action : colors.surface.raised }]}
            >
              <Text style={[styles.filterText, CompassFonts.bodyBold, { color: on ? colors.textRole.inverse : colors.textRole.primary }]}>{label}</Text>
            </SpacePressable>
          );
        })}
      </View>

      <LiveStatus message={busy || problem || !shown ? "" : count ? `${count} ${count === 1 ? "organisation" : "organisations"}${shown.more ? " shown. There are more." : ""}` : empty} />
      {problem ? <PlanAlert message={problem.message}><PlanButton label="Try again" onPress={() => void load(0)} /></PlanAlert> : null}
      {!shown ? (problem ? null : (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.accentRole.action} />
          <PlanText>Loading organisations…</PlanText>
        </View>
      )) : count === 0 ? (problem ? null : <PlanText>{empty}</PlanText>) : (
        <View style={planStyles.stack}>
          {shown.rows.map((row) => <ReviewListRow key={row.id} row={row} />)}
          {shown.more ? <PlanButton label={busy ? "Loading…" : "Show more"} busy={busy} onPress={() => void load(shown.page + 1)} /> : null}
        </View>
      )}
    </View>
  );
}

function ReviewListRow({ row }: { row: ReviewRow }) {
  const { colors } = useTheme();
  const router = useRouter();
  const facts = [typeWords(row.type), row.place].filter(Boolean).join(" · ");
  const waiting = row.waitingSince ? `Document waiting since ${when(row.waitingSince)}` : null;
  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel={[row.name, statusWords(row.status), facts, waiting].filter(Boolean).join(", ")}
      onPress={() => router.push(`/(admin)/organisation-reviews/${encodeURIComponent(row.id)}` as never)}
      style={[styles.row, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}
    >
      <Text style={[styles.name, CompassFonts.bodyBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{row.name}</Text>
      <PlanText strong>{statusWords(row.status)}</PlanText>
      <PlanText muted>{facts}</PlanText>
      {waiting ? <PlanText>{waiting}</PlanText> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.lg, flexGrow: 1 },
  page: { gap: Spacing.lg },
  loading: { gap: Spacing.sm, alignItems: "center", padding: Spacing.xl },
  input: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: FontSize.md },
  filter: { minHeight: TOUCH_TARGET_MIN, justifyContent: "center", borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.md },
  filterText: { fontSize: FontSize.sm },
  row: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: 2, minHeight: TOUCH_TARGET_MIN },
  name: { fontSize: FontSize.lg },
});
