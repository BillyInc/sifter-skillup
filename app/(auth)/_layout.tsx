import { Stack, useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";

import { useAuth } from "@/hooks/useAuth";
import { Colors } from "../../src/theme";
import { NoteClaimCode } from "../../src/components/navigation/NoteClaimCode";
import { withClaimCode } from "../../src/lib/claimLink";
import { WebMainRegion } from "../../src/components/shell/WebPageRegions";
import { consumePendingPostAuthRedirect } from "../../src/lib/postAuthRedirect";
import { useEffectiveAccountType, isAdminAccount, needsLegacyTypeSelection } from "../../src/lib/accountType";
import { useAdminLanding } from "@/hooks/useAdminLanding";
import { resolvePostAuthHref } from "../../src/lib/resumeNavigation";
import { hasExplicitLogout } from "../../src/lib/logoutState";

export const unstable_settings = {
  initialRouteName: "sign-in",
};

/**
 * Puts a claim code back on the setup page after a refresh (see NoteClaimCode).
 * On a cold load the router first leaves for another page of this group, and
 * the redirect back to setup mounts this layout again: hence both the code on
 * that redirect and this second step.
 */
function RestoreClaimCode({ code, onDone }: { code: string; onDone: () => void }) {
  const router = useRouter();
  useEffect(() => {
    router.setParams({ claim: code });
    onDone();
  }, [code, onDone, router]);
  return null;
}

export default function AuthLayout() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useLocalSearchParams<{ intent?: string }>();
  const { accountType, hydrated } = useEffectiveAccountType(
    user?.account_type,
    user?.id,
  );
  const { ready: landingReady, adminHref } = useAdminLanding(isAdminAccount(accountType) ? user?.id : null);
  const [explicitLogoutHydrated, setExplicitLogoutHydrated] = useState(false);
  const [explicitLogout, setExplicitLogout] = useState(false);
  const [notedClaim, setNotedClaim] = useState("");
  const forgetClaim = useCallback(() => setNotedClaim(""), []);

  useEffect(() => {
    let active = true;
    hasExplicitLogout()
      .then((value) => {
        if (!active) return;
        setExplicitLogout(value);
        setExplicitLogoutHydrated(true);
      })
      .catch(() => {
        if (!active) return;
        setExplicitLogout(false);
        setExplicitLogoutHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const authReady = !(
    loading ||
    (!user && !explicitLogoutHydrated) ||
    (user && (!hydrated || !landingReady))
  );

  const isSignInRoute =
    pathname === "/sign-in" || pathname?.endsWith("/sign-in");
  const isSignupRoute = pathname === "/signup" || pathname?.endsWith("/signup");
  const isForgotRoute =
    pathname === "/forgot-password" || pathname?.endsWith("/forgot-password");
  const isOnboardingRoute =
    pathname === "/onboarding" || pathname?.endsWith("/onboarding");
  const isExplicitAuthRoute = isSignInRoute || isSignupRoute || isForgotRoute;

  // Public auth screens must not wait for the saved-session/profile lookup.
  // A stale backend connection used to leave forgot-password spinning forever,
  // even though password reset does not need an existing app session.
  // The same holds for a guest: swapping the pages for a spinner while a saved
  // guest session loads would unmount them and lose the address, so a sign-up
  // link opened by a guest ended on Explore.
  const isGuest = user?.auth_provider === "guest";
  const publicAuthRouteReady = (!user || isGuest) && isExplicitAuthRoute;

  const pendingRedirect =
    authReady && user && !isGuest && user.onboarding_completed
      ? consumePendingPostAuthRedirect(user.id)
      : null;

  // Nobody is signed in: the code belonged to someone else's setup.
  if (authReady && !user && notedClaim) forgetClaim();

  let redirectHref: string | null = null;
  if (
    authReady &&
    !user &&
    explicitLogout &&
    !isSignInRoute &&
    !isSignupRoute &&
    !isForgotRoute
  ) {
    redirectHref = "/(auth)/sign-in";
  } else if (authReady && !user && isOnboardingRoute) {
    redirectHref = "/(auth)/sign-in";
  } else if (authReady && isGuest) {
    // Guests are created with onboarding completed, so no later rule may see
    // them: the last one would send them away from the pages where a guest
    // creates an account or signs in. Signing in replaces the guest session.
    redirectHref = isExplicitAuthRoute ? null : "/(tabs)/explore";
  } else if (authReady && user && needsLegacyTypeSelection(user) && !isOnboardingRoute) {
    redirectHref = withClaimCode("/(auth)/onboarding?restart=1", notedClaim);
  } else if (
    authReady &&
    user &&
    (!user.onboarding_completed || accountType === "pending") &&
    !isOnboardingRoute
  ) {
    redirectHref = withClaimCode("/(auth)/onboarding", notedClaim);
  } else if (
    authReady &&
    user &&
    user.onboarding_completed &&
    accountType !== "pending" &&
    !isOnboardingRoute &&
    isAdminAccount(accountType)
  ) {
    redirectHref = adminHref;
  } else if (authReady && user && user.onboarding_completed && accountType !== "pending" && !isOnboardingRoute) {
    redirectHref = pendingRedirect ?? resolvePostAuthHref(user);
  }

  useEffect(() => {
    if (redirectHref) router.replace(redirectHref as never);
  }, [redirectHref, router]);

  if ((!authReady && !publicAuthRouteReady) || redirectHref) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={Colors.accent} size="large" />
        {authReady ? null : <NoteClaimCode path="/onboarding" onNote={setNotedClaim} />}
      </View>
    );
  }

  return (
    <WebMainRegion>
      <Stack screenOptions={{ headerShown: false }} initialRouteName="sign-in">
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="onboarding" />
      </Stack>
      {notedClaim && user && isOnboardingRoute ? <RestoreClaimCode code={notedClaim} onDone={forgetClaim} /> : null}
    </WebMainRegion>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: Colors.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
});
