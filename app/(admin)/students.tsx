import { StudentProvisioningScreen } from "../../src/screens/admin/StudentProvisioningScreen";
import { ClosedAddStudentsScreen } from "../../src/screens/admin/ClosedAddStudentsScreen";
import { isClosedOrganization } from "../../src/components/admin/ClosedOrganizationNotice";
import { AdminOrganizationContext } from "../../src/hooks/useAdminOrganization";
import { useOrganizationStatus } from "../../src/hooks/useOrganizationStatus";
import { canManageStudents } from "../../src/lib/adminSeat";
import { parseStudentsRouteParams, type StudentsTab } from "../../src/lib/provisioningFlow";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useContext, useEffect, useRef } from "react";

// The consent-aware student area. Individual visibility is still governed by the
// server-side rule (provisioned-unclaimed OR active consent) — this screen only
// renders what the roster endpoint returns, and hosts the provisioning funnel.
//
// Only the allow-listed ?tab and ?mode are read (see parseStudentsRouteParams);
// the rest of the query never reaches the screen. The tab is mirrored back to
// the URL with a replace, so a refresh or shared link reopens the same tab and
// Back leaves the page instead of stepping through tab switches.
//
// A rejected or suspended organisation gets the reason in place of the Add
// students tab. The Students tab opens as before. When the status changes while
// the form is open, the form stays with what was typed and shows the reason.
export default function StudentsRoute() {
  const params = useLocalSearchParams<{ mode?: string; tab?: string }>();
  const router = useRouter();
  const { tab, mode, hasMode } = parseStudentsRouteParams(params);
  const profile = useContext(AdminOrganizationContext);
  const { status, readAgain } = useOrganizationStatus(profile, tab);
  const onTabChange = (next: StudentsTab) => router.setParams({ tab: next, mode: hasMode ? mode : undefined });
  const closed = profile && profile.organizationType !== "university" && canManageStudents(profile) && isClosedOrganization(status) ? status : undefined;
  const formOpen = useRef(false);
  const formShown = tab === "add" && (!closed || formOpen.current);
  useEffect(() => { formOpen.current = formShown; }, [formShown]);
  if (profile && closed && tab === "add" && !formShown) {
    return <ClosedAddStudentsScreen status={closed} profile={profile} routeMode={mode} onTabChange={onTabChange} />;
  }
  return (
    <StudentProvisioningScreen
      initialMode={mode}
      initialTab={tab}
      onTabChange={onTabChange}
      closed={closed}
      role={profile?.role}
      onRefused={readAgain}
    />
  );
}
