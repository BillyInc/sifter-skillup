/**
 * Holds every admin page until the server has said which organisation, and
 * which seat, the admin works in. Nothing below it has to guess a type:
 *  - loading: a neutral spinner;
 *  - error, or a security code still to enter: what happened and the way on.
 *    Pages that do not depend on an organisation type open all the same;
 *  - no active seat: those pages and anonymous guidance open. The others say
 *    whether a claim is waiting and lead to Verification;
 *  - ready: the page. The confirmed profile is also in AdminOrganizationContext
 *    so the shell paints the right menu on its first render.
 *
 * It is a display gate only. The server checks the seat on every request.
 */
import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { useSignOutWarning } from "@/hooks/useSignOutWarning";
import { AdminOrganizationContext, AdminOrganizationStatusContext, useAdminOrganization } from "@/hooks/useAdminOrganization";
import { adminData } from "@/lib/adminData";
import { typedOrganizationName } from "@/lib/educatorProfile";
import { adminAudienceForProfile, adminHomeForProfile, isAdminHomePath } from "@/lib/adminAudience";
import { AdminShell } from "@/screens/admin/AdminShell";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

/** What staff without a seat can use. The mapping form is opened from Feedback. */
const STAFF_PAGES = ["analytics", "market-intelligence", "workspace-explore", "explore", "feedback", "expert-dossier"];
/** Sifter's own staff only, with or without a seat. The page itself answers anyone else. */
const STAFF_ONLY_PAGE = "organisation-reviews";
/** Pages that are the same for every organisation type. */
const TYPE_FREE_PAGES = ["workspace-explore", "explore", "market-intelligence", "analytics", "workspace-profile", "verify", "feedback"];
/** Anonymous guidance asks for the student's stage itself, so a waiting claim can use it. */
const NO_SEAT_PAGES = [...TYPE_FREE_PAGES, "guidance-start"];

type Gate = ReturnType<typeof useAdminOrganization> & { staffWithoutSeat: boolean };
const GateContext = createContext<Gate | null>(null);

/**
 * Asks for the organisation and shares the answer. A navigator belongs inside
 * this and outside AdminOrganizationPage, mounted from the start: while the
 * admin navigator is missing the router rewrites the address to another admin
 * page, and a reload during a failure would then lose the page that was open.
 */
export function AdminOrganizationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const organization = useAdminOrganization(user?.id);
  const { status, profile } = organization;
  // Internal staff open the admin side without a seat of their own.
  const staffWithoutSeat = user?.is_internal_staff === true && (status === "error" || status === "none");
  return (
    <GateContext.Provider value={{ ...organization, staffWithoutSeat }}>
      <AdminOrganizationStatusContext.Provider value={status}>
        <AdminOrganizationContext.Provider value={profile}>{children}</AdminOrganizationContext.Provider>
      </AdminOrganizationStatusContext.Provider>
    </GateContext.Provider>
  );
}

/** Shows the page only when this seat has one here. */
export function AdminOrganizationPage({ children }: { children: ReactNode }) {
  const gate = useContext(GateContext);
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const status = gate?.status ?? "loading";
  const profile = gate?.profile ?? null;
  const retry = gate?.retry ?? (() => undefined);
  const segments = pathname.split("/").filter((part) => part && part !== "admin" && !part.startsWith("("));

  // An advisory Home opened by a university (the fallback landing while the
  // type was not known, or an old link) goes to the university Home.
  const wrongHome = profile !== null && adminAudienceForProfile(profile) === "university" && isAdminHomePath(pathname, "school");
  const home = adminHomeForProfile(profile);
  useEffect(() => {
    if (wrongHome) router.replace(home as never);
  }, [home, router, wrongHome]);

  if (segments[0] === STAFF_ONLY_PAGE) return <>{children}</>;
  if (gate?.staffWithoutSeat) {
    if (STAFF_PAGES.includes(segments[0])) return <>{children}</>;
    return (
      <AdminShell title="Staff account" eyebrow="LevelUp">
        <Notice
          title={status === "error" ? "We could not load your organisation" : "This page belongs to an organisation"}
          body={`${status === "error" ? "This page needs one. Check your connection and try again." : "We found no organisation for this staff account."} Organisation reviews, Learner interest, Market intelligence, the Knowledge library and Feedback open without one.`}
          primary={{ label: "Open Learner interest", onPress: () => router.push("/(admin)/analytics" as never) }}
          extra={{ label: "Open Organisation reviews", onPress: () => router.push(`/(admin)/${STAFF_ONLY_PAGE}` as never) }}
          onRetry={retry}
        />
      </AdminShell>
    );
  }
  if (status === "loading" || wrongHome) return <Loading />;
  if (status === "ready" || (status === "none" ? NO_SEAT_PAGES : TYPE_FREE_PAGES).includes(segments[0])) return <>{children}</>;
  if (status === "none") return <AdminShell title="Your organisation" eyebrow="Workspace"><NoOrganization retry={retry} /></AdminShell>;
  return <OrganizationProblem needsCode={status === "code"} onRetry={retry} signOut />;
}

/** Both steps, for a shell that has no navigator of its own (the Vite app). */
export function AdminOrganizationGate({ children }: { children: ReactNode }) {
  return <AdminOrganizationProvider><AdminOrganizationPage>{children}</AdminOrganizationPage></AdminOrganizationProvider>;
}

/** Why the organisation is not known, and what to do. Also shown by pages that open without it. */
export function OrganizationProblem({ needsCode, onRetry, signOut = false }: { needsCode: boolean; onRetry: () => void; signOut?: boolean }) {
  const router = useRouter();
  if (!needsCode) {
    return <Notice title="We could not load your organisation" body="Check your connection and try again." onRetry={onRetry} signOut={signOut} />;
  }
  return (
    <Notice
      title="Enter your security code"
      body="This account has extra security, so admin pages open after you enter a code. In Settings, choose “Send a new security code”, enter the code, then come back here and try again."
      primary={{ label: "Open Settings", onPress: () => router.push("/settings" as never) }}
      onRetry={onRetry}
      signOut={signOut}
    />
  );
}

type Claim = Awaited<ReturnType<typeof adminData.getWaitingClaim>>;

/** No active seat: a claim that waits, or no organisation at all. */
function NoOrganization({ retry }: { retry: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const userId = user?.id;
  const [held, setHeld] = useState<{ userId: string; claim: Claim; name: string | null } | null>(null);
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    void Promise.all([adminData.getWaitingClaim(), typedOrganizationName(userId)]).then(([claim, name]) => {
      if (active) setHeld({ userId, claim, name });
    });
    return () => { active = false; };
  }, [userId]);
  // Tagged with the account: another account never reads this one's name.
  if (!held || held.userId !== userId) return <Loading />;
  return (
    <Notice
      {...claimCopy(held.claim, held.name)}
      primary={{ label: "Open Verification", onPress: () => router.push("/(admin)/verify" as never) }}
      extra={{ label: "Start anonymous guidance", onPress: () => router.push("/(admin)/guidance-start" as never) }}
      onRetry={retry}
    />
  );
}

function claimCopy(claim: Claim, name: string | null): { title: string; body: string } {
  if (claim === "none" || claim === "unknown") {
    return {
      title: "No active organisation on this account",
      body: "If you claimed an organisation, it opens here after we approve proof that you work there. You can send proof in Verification. If you had access before, your seat may be paused or removed: ask the organisation’s owner. If you should have access now, try again.",
    };
  }
  const closed = "Until then, student and team pages stay closed.";
  return {
    title: name ? `Your claim for ${name} is waiting` : "Your organisation claim is waiting",
    body: claim === "proof-sent"
      ? `We have your proof. The workspace opens after it is approved. ${closed}`
      : claim === "proof-rejected"
        ? `The proof you sent was not accepted. Send another document in Verification. The workspace opens after it is approved. ${closed}`
        : `We need proof that you work there. Send an official document in Verification. The workspace opens after it is approved. ${closed}`,
  };
}

function Loading() {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.accentRole.action} />
      <Text style={[styles.body, { color: colors.textMuted }]}>Loading your organisation…</Text>
    </View>
  );
}

type Action = { label: string; onPress: () => void };

function Notice({ title, body, onRetry, primary, extra, signOut = false }: {
  title: string;
  body: string;
  onRetry: () => void;
  /** The main button, when it is not Try again. */
  primary?: Action;
  extra?: Action;
  /** Offered where the admin menu, which has its own Sign out, is not shown. */
  signOut?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { signOut: endSession } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [asked, setAsked] = useState(false);
  const { warning, mayLeave } = useSignOutWarning(asked);
  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    setAsked(true);
    try {
      if (!(await mayLeave())) return;
      await endSession();
      router.replace("/(auth)/sign-in" as never);
    } finally {
      setLeaving(false);
    }
  };
  const again: Action = { label: "Try again", onPress: onRetry };
  const [main, ...others] = [primary, extra, again, signOut ? { label: warning ? "Sign out anyway" : "Sign out", onPress: () => void leave() } : undefined]
    .filter((item): item is Action => Boolean(item));
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <View accessibilityRole="alert" style={styles.copy}>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
      </View>
      {warning ? <Text testID="sign-out-warning" accessibilityRole="alert" style={[styles.body, styles.copy, { color: colors.accentRole.danger }]}>{warning}</Text> : null}
      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button" onPress={main.onPress} style={[styles.button, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]}>
          <Text style={[styles.buttonText, CompassFonts.bodyBold, { color: colors.textRole.inverse }]}>{main.label}</Text>
        </TouchableOpacity>
        {others.map((item) => (
          <TouchableOpacity key={item.label} accessibilityRole="button" disabled={leaving} onPress={item.onPress} style={[styles.button, { borderColor: colors.border, opacity: leaving ? 0.6 : 1 }]}>
            <Text style={[styles.buttonText, CompassFonts.bodyBold, { color: colors.text }]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, minHeight: 320, alignItems: "center", justifyContent: "center", gap: Spacing.lg, padding: Spacing.xl },
  copy: { gap: Spacing.sm, maxWidth: 480 },
  title: { fontSize: FontSize.xl, textAlign: "center" },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm },
  button: { minHeight: 44, minWidth: 132, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: FontSize.sm },
});
