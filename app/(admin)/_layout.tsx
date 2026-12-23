import { ActivityIndicator, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { ScreenErrorBoundary } from "../../src/components/ScreenErrorBoundary";
import { AdminOrganizationPage, AdminOrganizationProvider } from "@/components/admin/AdminOrganizationGate";
import { OpenSharedLink } from "@/components/navigation/OpenSharedLink";
import { useAuth } from "@/hooks/useAuth";
import { useSharedLink } from "@/lib/sharedLink";
import { adminRouteDecision, useEffectiveAccountType } from "../../src/lib/accountType";
import { Colors } from "../../src/theme";

// The institutional / administrator side is its own stack, separate from the
// student (tabs) group. Educators are routed here after onboarding when their
// account_type is educator / institution_admin. Plain headerless stack — the
// admin chrome (sidebar) is owned by the AdminShell inside each screen.
export default function AdminStack() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { accountType, hydrated } = useEffectiveAccountType(user?.account_type, user?.id);
  const decision = adminRouteDecision({ user, loading, hydrated, accountType });
  const sharedLink = useSharedLink();
  const redirectHref = decision.kind === "redirect" ? decision.href : null;

  useEffect(() => {
    if (!redirectHref) return;
    router.replace(redirectHref as never);
  }, [redirectHref, router]);

  if (decision.kind !== "allow") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.bg }}>
        <ActivityIndicator color={Colors.accent} />
      </View>
    );
  }

  if (sharedLink) return <OpenSharedLink key={sharedLink} href={sharedLink} />;

  return (
    <ScreenErrorBoundary
      screenName="Admin"
      onGoHome={() => router.replace("/(admin)/dashboard")}
    >
      <AdminOrganizationProvider>
        <Stack
          screenOptions={{ headerShown: false }}
          layout={({ children }) => <AdminOrganizationPage>{children}</AdminOrganizationPage>}
        />
      </AdminOrganizationProvider>
    </ScreenErrorBoundary>
  );
}
