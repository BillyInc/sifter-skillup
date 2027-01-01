/**
 * A rejected or suspended organisation is told why it cannot add students, on
 * Home and on the Students page, and is not offered the action. Every other
 * organisation and seat sees what it saw before.
 */
import React from "react";
import { AppState } from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getAdminProvisioningDrafts } from "@/lib/adminResume";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { provisioningData } from "@/lib/provisioningData";
import { AdminOrganizationContext } from "@/hooks/useAdminOrganization";
import { SchoolGuidanceDashboardScreen } from "./SchoolGuidanceDashboardScreen";
import StudentsRoute from "../../../app/(admin)/students";

const mockPush = jest.fn();
let mockOpened = 0;
const mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
let mockComeBack: () => void = () => undefined;
let mockRefused: () => void = () => undefined;
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    back: jest.fn(),
    setParams: mockSetParams,
  }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (run: () => void) => {
    mockComeBack = run;
    jest.requireActual("react").useEffect(run, [run]);
  },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" } }),
}));
jest.mock("./AdminShell", () => ({
  AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("./StudentProvisioningScreen", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    StudentProvisioningScreen: ({
      initialTab,
      closed,
      onRefused,
    }: {
      initialTab: string;
      closed?: string;
      onRefused: () => void;
    }) => {
      const [opened] = jest.requireActual("react").useState(() => {
        mockOpened += 1;
        return mockOpened;
      });
      mockRefused = onRefused;
      return (
        <>
          <Text>{`normal page: ${initialTab}`}</Text>
          <Text>{`form ${opened}, ${closed ?? "open"}`}</Text>
        </>
      );
    },
  };
});
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn() }));
jest.mock("@/lib/adminResume", () => ({
  getAdminResume: jest.fn().mockResolvedValue(null),
  getAdminTask: jest.fn().mockResolvedValue(null),
  getAdminProvisioningDrafts: jest.fn(),
}));
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: { getRoster: jest.fn().mockResolvedValue({ students: [] }), listDrafts: jest.fn() },
}));
jest.mock("@/lib/adminData", () => ({
  adminData: {
    getMyOrganization: jest.fn(),
    getInstitutionSummary: jest.fn(),
    getIntelligenceAlerts: jest.fn(),
    getStudentIntelligenceSummary: jest.fn(),
  },
}));

let appState: (state: string) => void = () => undefined;
const mocked = <T,>(fn: T) => fn as unknown as jest.Mock;
const profileOf = (over: object = {}) =>
  ({
    accountType: "institution_admin",
    organizationId: "org-1",
    organizationName: "Test School",
    organizationType: "secondary_school",
    role: "owner",
    verificationStatus: "verified",
    ...over,
  }) as never;
const answer = (status: string | null, id = "org-1") =>
  mocked(adminData.getMyOrganization).mockResolvedValue({
    status: "real",
    data: status ? { id, verificationStatus: status } : null,
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockOpened = 0;
  answer(null);
  mocked(getAdminProvisioningDrafts).mockResolvedValue([]);
  mocked(provisioningData.listDrafts).mockResolvedValue([]);
  mocked(adminData.getInstitutionSummary).mockResolvedValue({
    status: "coming_soon",
    data: null,
  });
  mocked(adminData.getIntelligenceAlerts).mockResolvedValue({
    status: "real",
    data: [],
  });
  mocked(adminData.getStudentIntelligenceSummary).mockResolvedValue({
    status: "coming_soon",
    data: null,
  });
});

const WHY = {
  rejected: "Your organisation’s verification was not accepted",
  suspended: "Your organisation is suspended",
} as const;
const CLOSED = ["rejected", "suspended"] as const;
const SUPPORT = "Message the Sifter team";

const openStudents = async (profile: never) => {
  render(
    <ThemeProvider>
      <AdminOrganizationContext.Provider value={profile}>
        <StudentsRoute />
      </AdminOrganizationContext.Provider>
    </ThemeProvider>,
  );
  await act(async () => {});
};
const openHome = async (profile: never) => {
  mocked(getEducatorProfile).mockResolvedValue(profile);
  render(
    <ThemeProvider>
      <SchoolGuidanceDashboardScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
};

describe.each(["secondary_school", "tutorial_centre", "jamb_cafe"])(
  "%s",
  (organizationType) => {
    it.each(CLOSED)(
      "%s: both pages say why and do not offer adding students",
      async (verificationStatus) => {
        const profile = profileOf({ organizationType, verificationStatus });
        await openStudents(profile);
        expect(screen.getByText(WHY[verificationStatus])).toBeTruthy();
        expect(screen.queryByText(/normal page/)).toBeNull();
        fireEvent.press(screen.getByText(SUPPORT));
        expect(mockPush).toHaveBeenLastCalledWith("/(admin)/feedback");
        screen.unmount();

        await openHome(profile);
        expect(screen.getByText(WHY[verificationStatus])).toBeTruthy();
        expect(screen.queryByText("Add students")).toBeNull();
        expect(screen.getByText(organizationType === "secondary_school" ? "Who are you helping?" : "What does the student already know?")).toBeTruthy();
      },
    );

    it.each([
      "unverified",
      "claimed",
      "pending",
      "verified",
      "revoked",
      undefined,
    ])("%s: both pages are as before", async (verificationStatus) => {
      const profile = profileOf({ organizationType, verificationStatus });
      await openStudents(profile);
      expect(screen.getByText("normal page: add")).toBeTruthy();
      screen.unmount();
      await openHome(profile);
      expect(screen.queryByTestId("closed-organization")).toBeNull();
      expect(screen.getByText("Add students")).toBeTruthy();
    });
  },
);

describe("where to go", () => {
  it.each(["owner", "institution_admin", "admin"])(
    "a rejected organisation's %s can open Verification",
    async (role) => {
      await openStudents(profileOf({ role, verificationStatus: "rejected" }));
      fireEvent.press(screen.getByText("Open Verification"));
      expect(mockPush).toHaveBeenLastCalledWith("/(admin)/verify");
      expect(
        screen.getByText(
          /That starts a new review, and students can be added while it runs/,
        ),
      ).toBeTruthy();
    },
  );
  it.each(["educator", "provisioning_manager"])(
    "a %s, who cannot send a document, is told who can",
    async (role) => {
      await openStudents(profileOf({ role, verificationStatus: "rejected" }));
      expect(
        screen.getByText(
          /Ask an owner or administrator to send another document/,
        ),
      ).toBeTruthy();
      expect(screen.queryByText("Open Verification")).toBeNull();
    },
  );
  it("a suspended organisation is sent to support, not to Verification", async () => {
    await openStudents(profileOf({ verificationStatus: "suspended" }));
    expect(screen.queryByText("Open Verification")).toBeNull();
    expect(
      screen.getByText(/another document does not lift the suspension/),
    ).toBeTruthy();
    expect(screen.queryByText(/starts a new review/)).toBeNull();
  });
  it.each(["data_viewer", "counsellor", "hod"])(
    "a %s never could add students and sees no notice",
    async (role) => {
      const profile = profileOf({ role, verificationStatus: "suspended" });
      await openStudents(profile);
      expect(screen.getByText("normal page: add")).toBeTruthy();
      screen.unmount();
      await openHome(profile);
      expect(screen.queryByTestId("closed-organization")).toBeNull();
    },
  );
  it("a university keeps its own explanation of student accounts", async () => {
    await openStudents(
      profileOf({
        organizationType: "university",
        verificationStatus: "suspended",
      }),
    );
    expect(screen.getByText("normal page: add")).toBeTruthy();
  });
});

describe("a status that changed since sign-in", () => {
  it.each([
    ["on opening the page", async () => {}],
    ["on coming back to it", async () => { mockComeBack(); }],
    ["after a refusal", async () => { mockRefused(); }],
    ["on coming back to the app", async () => { appState("active"); }],
  ])("tells the open form, which stays (%s)", async (_when, look) => {
    let appStates: ((state: string) => void)[] = [];
    const listening = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        appStates.push(listener as never);
        return { remove: () => { appStates = []; } } as never;
      });
    appState = (state) => appStates.forEach((listener) => listener(state));
    if (_when !== "on opening the page") answer("verified");
    else answer("suspended");
    await openStudents(profileOf());
    if (_when !== "on opening the page")
      expect(screen.getByText("form 1, open")).toBeTruthy();
    answer("suspended");
    await act(look);
    expect(screen.getByText("form 1, suspended")).toBeTruthy();
    // It opens again with the same form.
    answer("pending");
    await act(async () => { mockComeBack(); });
    expect(screen.getByText("form 1, open")).toBeTruthy();
    listening.mockRestore();
  });
  it("closes the Add students tab when it is opened after that", async () => {
    mockParams = { tab: "roster" };
    answer("suspended");
    const profile = profileOf();
    await openStudents(profile);
    mockParams = { tab: "add" };
    screen.rerender(
      <ThemeProvider>
        <AdminOrganizationContext.Provider value={profile}>
          <StudentsRoute />
        </AdminOrganizationContext.Provider>
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.getByText(WHY.suspended)).toBeTruthy();
    expect(screen.queryByText(/normal page/)).toBeNull();
  });
  it("opens it again", async () => {
    answer("pending");
    await openStudents(profileOf({ verificationStatus: "rejected" }));
    expect(screen.getByText("normal page: add")).toBeTruthy();
  });
  it("an older answer that arrives last does not open it again", async () => {
    let late!: () => void;
    answer("suspended");
    mocked(adminData.getMyOrganization).mockReturnValueOnce(new Promise((resolve) => {
      late = () => resolve({ status: "real", data: { id: "org-1", verificationStatus: "verified" } });
    }));
    await openStudents(profileOf()); // asks once, without an answer
    await act(async () => { mockComeBack(); });
    expect(screen.getByText(/, suspended/)).toBeTruthy();
    await act(async () => late());
    expect(screen.getByText(/, suspended/)).toBeTruthy();
  });
  it("is not taken from another organisation", async () => {
    answer("suspended", "org-2");
    await openStudents(profileOf());
    expect(screen.getByText("normal page: add")).toBeTruthy();
  });
  it("reaches Home with the summary", async () => {
    mocked(adminData.getInstitutionSummary).mockResolvedValue({
      status: "real",
      data: { verificationStatus: "suspended" },
    });
    await openHome(profileOf());
    expect(screen.getByText(WHY.suspended)).toBeTruthy();
    expect(screen.queryByText("Add students")).toBeNull();
  });
});

describe("what stays", () => {
  const typed = {
    id: "local-draft-1",
    fullName: "Ada Obi",
    studentType: "ss2",
    status: "draft",
  };
  const blank = {
    id: "local-draft-2",
    fullName: "",
    studentType: null,
    status: "draft",
  };
  const sent = {
    id: "local-draft-3",
    fullName: "Bola",
    studentType: "ss1",
    status: "draft",
    sentAs: { name: "Bola", studentType: "ss1" },
  };
  const stored = {
    id: "d-1",
    fullName: "Bola",
    studentType: "ss1",
    status: "draft",
  };

  it("the Students tab opens as before", async () => {
    mockParams = { tab: "roster" };
    await openStudents(profileOf({ verificationStatus: "suspended" }));
    expect(screen.getByText("normal page: roster")).toBeTruthy();
  });
  it("the tab bar leads there", async () => {
    await openStudents(profileOf({ verificationStatus: "suspended" }));
    fireEvent.press(screen.getByLabelText("Students"));
    expect(mockSetParams).toHaveBeenCalledWith({
      tab: "roster",
      mode: undefined,
    });
  });
  it("rows entered before are listed once each", async () => {
    mocked(getAdminProvisioningDrafts).mockResolvedValue([typed, blank, sent]);
    mocked(provisioningData.listDrafts).mockResolvedValue([stored]);
    await openStudents(profileOf({ verificationStatus: "suspended" }));
    await waitFor(() =>
      expect(screen.getByText("Not added yet (2)")).toBeTruthy(),
    );
    expect(screen.getByText("Ada Obi · SS2")).toBeTruthy();
    expect(screen.getAllByText("Bola · SS1")).toHaveLength(1);
    expect(screen.getByText(/removed if you sign out/)).toBeTruthy();
  });
  it("a failed read of the stored rows is said, and the typed ones still show", async () => {
    mocked(getAdminProvisioningDrafts).mockResolvedValue([typed]);
    mocked(provisioningData.listDrafts).mockRejectedValue(new Error("offline"));
    await openStudents(profileOf({ verificationStatus: "suspended" }));
    expect(screen.getByText(/could not load every row/)).toBeTruthy();
    expect(screen.getByText("Ada Obi · SS2")).toBeTruthy();
  });
});
