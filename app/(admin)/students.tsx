import { StudentProvisioningScreen } from "../../src/screens/admin/StudentProvisioningScreen";
import { parseStudentsRouteParams } from "../../src/lib/provisioningFlow";
import { useLocalSearchParams, useRouter } from "expo-router";

// The consent-aware student area. Individual visibility is still governed by the
// server-side rule (provisioned-unclaimed OR active consent) — this screen only
// renders what the roster endpoint returns, and hosts the provisioning funnel.
//
// Only the allow-listed ?tab and ?mode are read (see parseStudentsRouteParams);
// the rest of the query never reaches the screen. The tab is mirrored back to
// the URL with a replace, so a refresh or shared link reopens the same tab and
// Back leaves the page instead of stepping through tab switches.
export default function StudentsRoute() {
  const params = useLocalSearchParams<{ mode?: string; tab?: string }>();
  const router = useRouter();
  const { tab, mode, hasMode } = parseStudentsRouteParams(params);
  return (
    <StudentProvisioningScreen
      initialMode={mode}
      initialTab={tab}
      onTabChange={(next) => router.setParams({ tab: next, mode: hasMode ? mode : undefined })}
    />
  );
}
