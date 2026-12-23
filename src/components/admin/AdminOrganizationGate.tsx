/**
 * Holds every admin page until the server has said which organisation, and
 * which seat, the admin works in. Nothing below it has to guess a type:
 *  - loading: a neutral spinner;
 *  - error: what happened, Try again, Sign out;
 *  - no active seat: the same, inside the admin shell, whose menu then lists
 *    only pages that do not depend on an organisation type;
 *  - ready: the page. The confirmed profile is also in AdminOrganizationContext
 *    so the shell paints the right menu on its first render.
 *
 * It is a display gate only. The server checks the seat on every request.
 */
import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { AdminOrganizationContext, useAdminOrganization } from "@/hooks/useAdminOrganization";
import { adminAudienceForProfile, adminHomeForProfile, isAdminHomePath } from "@/lib/adminAudience";
import { AdminShell } from "@/screens/admin/AdminShell";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

/** Pages that are the same for every organisation type. */
const TYPE_FREE_PAGES = ["workspace-explore", "explore", "market-intelligence", "analytics", "workspace-profile", "verify", "feedback"];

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
      <AdminOrganizationContext.Provider value={profile}>{children}</AdminOrganizationContext.Provider>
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

  if (gate?.staffWithoutSeat) return <>{children}</>;
  if (status === "loading" || wrongHome) return <Loading />;
  if (status === "error") return <Failed retry={retry} />;
  if (status === "ready" || TYPE_FREE_PAGES.includes(segments[0])) return <>{children}</>;
  return (
    <AdminShell title="Your organisation" eyebrow="Workspace">
      <Notice
        title="No active organisation on this account"
        body="If you claimed a listed school, it opens here once the claim is approved. If you already have access, try again."
        onRetry={retry}
        action={{ label: "Open Verification", onPress: () => router.push("/(admin)/verify" as never) }}
      />
    </AdminShell>
  );
}

/** Both steps, for a shell that has no navigator of its own (the Vite app). */
export function AdminOrganizationGate({ children }: { children: ReactNode }) {
  return <AdminOrganizationProvider><AdminOrganizationPage>{children}</AdminOrganizationPage></AdminOrganizationProvider>;
}

function Failed({ retry }: { retry: () => void }) {
  return (
    <Notice
      title="We could not load your organisation"
      body="Check your connection and try again."
      onRetry={retry}
      signOut
    />
  );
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

function Notice({ title, body, onRetry, action, signOut = false }: {
  title: string;
  body: string;
  onRetry: () => void;
  action?: { label: string; onPress: () => void };
  /** Offered where the admin menu, which has its own Sign out, is not shown. */
  signOut?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { signOut: endSession } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await endSession();
      router.replace("/(auth)/sign-in" as never);
    } finally {
      setLeaving(false);
    }
  };
  const secondary = action ?? (signOut ? { label: "Sign out", onPress: () => void leave() } : null);
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <View accessibilityRole="alert" style={styles.copy}>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={[styles.button, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]}>
          <Text style={[styles.buttonText, CompassFonts.bodyBold, { color: colors.textRole.inverse }]}>Try again</Text>
        </TouchableOpacity>
        {secondary ? (
          <TouchableOpacity accessibilityRole="button" disabled={leaving} onPress={secondary.onPress} style={[styles.button, { borderColor: colors.border, opacity: leaving ? 0.6 : 1 }]}>
            <Text style={[styles.buttonText, CompassFonts.bodyBold, { color: colors.text }]}>{secondary.label}</Text>
          </TouchableOpacity>
        ) : null}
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
