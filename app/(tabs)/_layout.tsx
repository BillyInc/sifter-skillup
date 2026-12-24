import { Tabs, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { ScreenErrorBoundary } from "../../src/components/ScreenErrorBoundary";
import { NoteClaimCode, useClaimInAddress } from "../../src/components/navigation/NoteClaimCode";
import { AccountLoading } from "../../src/components/shell/AccountLoading";
import { ReferenceShell } from "../../src/components/shell/ReferenceShell";
import { SkipToContent } from "../../src/components/shell/SkipToContent";
import { TabPage } from "../../src/components/shell/WebPageRegions";
import { useAuth } from "@/hooks/useAuth";
import { useSidebarNav } from "@/hooks/useResponsive";
import { CLAIM_PATH, withClaimCode } from "@/lib/claimLink";
import { isOpenedLink, noteSharedLink, useSharedLink } from "@/lib/sharedLink";
import { OpenSharedLink } from "../../src/components/navigation/OpenSharedLink";
import { useEffectiveAccountType, needsLegacyTypeSelection } from "../../src/lib/accountType";

export const unstable_settings = {
  initialRouteName: "explore",
};

/**
 * Leaves the tabs. A claim link from a school's login card keeps its code (and
 * nothing else from the address), so a signed-out student goes to create an
 * account with the code instead of getting a separate, unconnected one.
 * Rendered only while redirecting: the tabs do not follow every address change.
 */
function LeaveTabs({ href, keepClaim, notedClaim, linkOpened }: {
  href: string; keepClaim: boolean; notedClaim: string; linkOpened: boolean;
}) {
  const router = useRouter();
  const cardClaim = useClaimInAddress(CLAIM_PATH);
  // Decided once: the address changes while the redirect is under way.
  const [target] = useState(() => {
    const claim = keepClaim ? cardClaim || notedClaim : "";
    return withClaimCode(claim && href === "/(auth)/sign-in" ? "/(auth)/signup" : href, claim);
  });
  useEffect(() => {
    // Where to go once they have signed in or finished setting up (OpenSharedLink).
    if (linkOpened) noteSharedLink();
    router.replace(target as never);
  }, [linkOpened, router, target]);
  return null;
}

// Navigation chrome (web sidebar + mobile bottom bar) is owned by ReferenceShell,
// so the expo-router Tabs bar is hidden on every platform and every screen is
// registered with `href: null`. The five LevelUp destinations (home, explore,
// build, opportunities, myworld, profile) plus all preserved legacy learning routes
// live behind the shell.
export default function TabsLayout() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const hasSidebar = useSidebarNav();
  const { accountType, hydrated } = useEffectiveAccountType(user?.account_type, user?.id);
  // Someone who was signed in here has left: a code still in the address was
  // theirs, and the next person on this device must not be handed it.
  const [hadUser, setHadUser] = useState(false);
  if (user && !hadUser) setHadUser(true);
  const [notedClaim, setNotedClaim] = useState("");
  // Asked on the first render: the router then rewrites the address.
  const [linkOpened] = useState(isOpenedLink);
  const sharedLink = useSharedLink();
  const redirectHref = loading || (user && !hydrated)
    ? null
      : !user
      ? "/(auth)/sign-in"
      : needsLegacyTypeSelection(user)
        ? "/(auth)/onboarding?restart=1"
      : user.auth_provider !== "guest" && (!user.onboarding_completed || accountType === "pending")
        ? "/(auth)/onboarding"
        : null;

  // Once the tabs are open My school has the code itself: forget the note.
  const checking = loading || Boolean(user && !hydrated);
  if (!checking && !redirectHref && notedClaim) setNotedClaim("");

  if (checking) {
    return <>
      <NoteClaimCode path={CLAIM_PATH} onNote={setNotedClaim} />
      <AccountLoading />
    </>;
  }

  if (redirectHref) {
    return <LeaveTabs key={redirectHref} href={redirectHref} keepClaim={Boolean(user) || !hadUser} notedClaim={notedClaim} linkOpened={linkOpened && !user} />;
  }

  if (sharedLink) return <OpenSharedLink key={sharedLink} href={sharedLink} />;

  return (
    <ScreenErrorBoundary
      screenName="Tabs"
      onGoHome={() => router.replace("/(tabs)/home")}
    >
      {/* With the sidebar, the shell renders its own skip link. */}
      {hasSidebar ? null : <SkipToContent />}
      <ReferenceShell>
        <Tabs
          initialRouteName="explore"
          // Browser Back follows the pages the person visited. The default
          // returns to the first tab, and replaces the history entry of the tab left.
          backBehavior={Platform.OS === "web" ? "fullHistory" : undefined}
          screenLayout={({ children }) => <TabPage>{children}</TabPage>}
          screenOptions={{
            headerShown: false,
            tabBarStyle: { display: "none" },
          }}
        >
          {/* LevelUp 5-tab IA */}
          <Tabs.Screen name="home" options={{ href: null }} />
          <Tabs.Screen name="explore" options={{ href: null }} />
          <Tabs.Screen name="build" options={{ href: null }} />
          <Tabs.Screen name="opportunities" options={{ href: null }} />
          <Tabs.Screen name="myworld" options={{ href: null }} />
          <Tabs.Screen name="profile" options={{ href: null }} />

          <Tabs.Screen name="settings" options={{ href: null }} />
        </Tabs>
      </ReferenceShell>
    </ScreenErrorBoundary>
  );
}
