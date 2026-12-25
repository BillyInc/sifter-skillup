/**
 * Each admin page's visible h1 (the AdminShell title) and the web document
 * title come from the same nav label as the row that opens the page, so the
 * two cannot drift. The pages read the label from ADMIN_NAV_LABELS rather than
 * repeating the string.
 */
import fs from "fs";
import path from "path";

import { ADMIN_NAV_LABELS, getAdminNavGroups } from "../src/lib/adminNav";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

// page source -> the nav label its shell title must be
const PAGES: Record<string, keyof typeof ADMIN_NAV_LABELS> = {
  "src/screens/admin/GeneralDashboardScreen.tsx": "home",
  "src/screens/admin/ProgrammeDashboardScreen.tsx": "home",
  "src/screens/admin/SchoolGuidanceDashboardScreen.tsx": "home",
  "src/screens/admin/StudentManagementScreen.tsx": "students",
  "src/screens/admin/SessionModeScreen.tsx": "sessions",
  "src/screens/admin/AffiliationScreen.tsx": "referrals",
  "src/screens/admin/SkillsGapScreen.tsx": "programmeSkillCoverage",
  "src/screens/admin/DomainReachAuditScreen.tsx": "domainReachAudit",
  "src/screens/admin/MarketIntelligenceScreen.tsx": "marketIntelligence",
  "src/screens/admin/PeersScreen.tsx": "peerBenchmarks",
  "src/screens/admin/LearningInterestScreen.tsx": "learnerInterest",
  "app/(admin)/workspace-explore/_layout.tsx": "knowledgeLibrary",
  "src/screens/admin/InstitutionProfileScreen.tsx": "profileTeam",
  "src/screens/admin/ClassSubjectsScreen.tsx": "classSubjects",
  "src/screens/admin/VerificationScreen.tsx": "verification",
  "src/screens/admin/OrganisationReviewsScreen.tsx": "organisationReviews",
  "src/screens/admin/AdminFeedbackScreen.tsx": "feedback",
  "src/screens/SettingsScreen.tsx": "accountSettings",
};

describe("admin page headings match their nav labels", () => {
  for (const [file, key] of Object.entries(PAGES)) {
    it(`${file} uses ADMIN_NAV_LABELS.${key}`, () => {
      expect(read(file)).toContain(`ADMIN_NAV_LABELS.${key}`);
    });
  }

  it("the Students/JAMB accounts page picks between exactly those two labels", () => {
    expect(read("src/screens/admin/StudentProvisioningScreen.tsx")).toContain(
      'title={effectiveMode === "jamb" ? ADMIN_NAV_LABELS.jambAccounts : ADMIN_NAV_LABELS.students}',
    );
  });

  it("the web shell's Explore page (web/src/WebApp.tsx) is titled with the Knowledge library label", () => {
    expect(read("web/src/WebApp.tsx")).toContain("<AdminShell title={ADMIN_NAV_LABELS.knowledgeLibrary}>");
  });

  it("no page repeats a nav label as a string literal title", () => {
    const labels = Object.values(ADMIN_NAV_LABELS).map((l) => l.toLowerCase());
    const files = [...Object.keys(PAGES), "src/screens/admin/StudentProvisioningScreen.tsx", "web/src/WebApp.tsx"];
    for (const file of files) {
      for (const match of read(file).matchAll(/<AdminShell\s+title="([^"]+)"/g)) {
        expect(labels).not.toContain(match[1].toLowerCase());
      }
    }
  });

  it("every nav row label that opens a page has a page above", () => {
    const rowLabels = new Set<string>();
    for (const ctx of [
      { organizationType: "university" as const, role: "owner" as const },
      { organizationType: "secondary_school" as const, role: "owner" as const },
      { organizationType: "tutorial_centre" as const, role: "owner" as const },
      { isInternalStaff: true },
    ]) {
      for (const item of getAdminNavGroups(ctx).flatMap((g) => g.items)) rowLabels.add(item.label);
    }
    const covered = new Set<string>([
      ...Object.values(PAGES).map((k) => ADMIN_NAV_LABELS[k]),
      ADMIN_NAV_LABELS.jambAccounts,
    ]);
    for (const label of rowLabels) expect(covered).toContain(label);
  });
});
