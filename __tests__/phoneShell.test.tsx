/**
 * The app shell on a phone: readable tab labels with a marker under the active
 * one, 44px controls, and nothing hidden behind the tab bar. Real layout was
 * measured on the served Expo web export; these pin the styles behind it.
 */
import React from "react";
import { StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";

let mockWidth = 390;
let mockPath = "/(tabs)/explore";
let mockParams: Record<string, string> = {};
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  usePathname: () => mockPath,
  useSegments: () => [],
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: ({ children }: any) => children,
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", username: "tester", email: "a@b.c", auth_provider: "email", account_type: "student" },
    signOut: jest.fn(), deleteAccount: jest.fn(), clearDeleteAttempt: mockClear, refreshUser: jest.fn(),
  }),
}));
const mockClear = jest.fn();
jest.mock("expo-image-picker", () => ({}));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn().mockResolvedValue(null), wasProfessional: async () => false }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getSavedItems: jest.fn().mockResolvedValue({ status: "real", data: [] }),
    getAllNotes: jest.fn().mockResolvedValue({ status: "real", data: [] }),
  },
}));
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);

import { ReferenceShell } from "../src/components/shell/ReferenceShell";
import { CareerDisclaimer } from "../src/components/careerIntelligence/CareerDisclaimer";
import { DOCK_GAP, DOCK_SPACE } from "../src/components/careerIntelligence/floatingClearance";
import { usePersistentLearningPlanDock } from "../src/components/careerIntelligence/PersistentLearningPlanDock";
import CareerProfileScreen from "../src/screens/CareerProfileScreen";
import SettingsScreen from "../src/screens/SettingsScreen";
import { ThemeProvider } from "../src/theme";
import { TEXT_MIN, TOUCH_TARGET_MIN } from "../src/theme/touchTarget";

const flat = (node: any) => StyleSheet.flatten(node.props.style) as Record<string, any>;
const show = async (ui: React.ReactElement) => {
  render(<ThemeProvider>{ui}</ThemeProvider>);
  await act(async () => undefined);
};
const smallTexts = () => screen.UNSAFE_getAllByType(Text).flatMap((t: any) => {
  const size = (StyleSheet.flatten(t.props.style) as any)?.fontSize;
  return typeof size === "number" && size < TEXT_MIN ? [String(t.props.children)] : [];
});

beforeEach(() => { mockWidth = 390; mockPath = "/(tabs)/explore"; mockParams = {}; });
afterEach(() => jest.restoreAllMocks());

describe("tab bar", () => {
  it.each([[320, 13], [360, 13], [390, 13]])("at %ipx labels are %ipx on one line in columns as wide as they need", async (width, size) => {
    mockWidth = width;
    await show(<ReferenceShell>{null}</ReferenceShell>);
    for (const name of ["Home", "Explore", "My World"]) {
      const tab = screen.getByRole("tab", { name });
      expect(flat(tab)).toMatchObject({ flexBasis: "auto", flexGrow: 1, minWidth: TOUCH_TARGET_MIN });
      expect(flat(tab).height).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
      const label = screen.getAllByText(name).find((n) => n.props.numberOfLines === 1 && flat(n).textAlign === "center")!;
      expect(flat(label).fontSize).toBe(size);
    }
  });

  it("centres the marker on the measured active tab", async () => {
    // The shared Reanimated stub drops animated styles; keep the value and read the style when asked.
    jest.spyOn(Reanimated, "useSharedValue").mockImplementation(((v: unknown) => React.useRef({ value: v }).current) as any);
    jest.spyOn(Reanimated, "useAnimatedStyle").mockImplementation(((fn: any) => ({ get transform() { return fn().transform; } })) as any);
    await show(<ReferenceShell>{null}</ReferenceShell>);
    expect(screen.queryByTestId("tab-marker")).toBeNull(); // not measured yet: no marker in the wrong place
    fireEvent(screen.getByRole("tab", { name: "Explore" }), "layout", { nativeEvent: { layout: { x: 50, y: 6, width: 60, height: 44 } } });
    const marker = flat(screen.getByTestId("tab-marker"));
    expect(marker).toMatchObject({ left: 0, width: 56 });
    expect(marker.transform).toEqual([{ translateX: 52 }]);
  });

  it("takes its own space, so pages end above it", async () => {
    await show(<ReferenceShell>{null}</ReferenceShell>);
    let bar: any = screen.getByRole("tab", { name: "Home" }).parent;
    while (bar && flat(bar)?.flexDirection !== "row") bar = bar.parent;
    expect(flat(bar).position).toBeUndefined();
  });
});

describe("top bar targets", () => {
  it("gives every top-bar control 44px", async () => {
    await show(<ReferenceShell>{null}</ReferenceShell>);
    for (const name of ["Open contextual search", "Switch to dark theme", "Open your profile and settings"]) {
      expect(flat(screen.getByRole("button", { name }))).toMatchObject({ width: TOUCH_TARGET_MIN, height: TOUCH_TARGET_MIN });
    }
  });

});

describe("floating controls and the end of a page", () => {
  const pageRoom = () => flat(screen.UNSAFE_getByProps({ nativeID: "main-content", role: "main" })).paddingBottom ?? 0;
  function DockPage() {
    const dock = usePersistentLearningPlanDock();
    React.useEffect(() => { dock?.register(() => <Text testID="dock">Plan</Text>, "k"); }, [dock]);
    return <CareerDisclaimer />;
  }
  const dockBottom = () => {
    let node: any = screen.getByTestId("dock").parent;
    while (node && flat(node)?.zIndex !== 1000) node = node.parent;
    return flat(node).bottom;
  };
  const TABBAR = 6 + 52 + 6; // TAB_HEIGHT in ReferenceShell

  it("keeps no strip free where nothing floats", async () => {
    await show(<ReferenceShell><CareerDisclaimer /></ReferenceShell>);
    expect(pageRoom()).toBe(0);
  });

  it("puts the learning-plan dock just above the tab bar, and ends the page above the dock", async () => {
    mockPath = "/explore/domain/D078"; // where a route is put together
    await show(<ReferenceShell><DockPage /></ReferenceShell>);
    expect(dockBottom()).toBe(TABBAR + DOCK_GAP);
    expect(pageRoom()).toBe(DOCK_GAP + DOCK_SPACE);
  });

  it("keeps the plan, with its Save and Print, on a Social Sciences job", async () => {
    for (const path of ["/explore/role/D078|analyst", "/explore/role/D078%7Canalyst"]) {
      mockPath = path;
      const view = await show(<ReferenceShell><DockPage /></ReferenceShell>);
      expect(screen.getByTestId("dock")).toBeTruthy();
      (view as any)?.unmount?.();
      screen.unmount();
    }
    mockPath = "/explore/role/D001|developer";
    await show(<ReferenceShell><DockPage /></ReferenceShell>);
    expect(screen.queryByTestId("dock")).toBeNull();
  });
});

describe("Profile and Settings", () => {
  it("Profile has no text under 12px and calls the saved area My World", async () => {
    await show(<CareerProfileScreen />);
    expect(smallTexts()).toEqual([]);
    expect(screen.getAllByText("My World")).toHaveLength(1);
    expect(screen.getByText("Open My World")).toBeTruthy();
    expect(screen.queryByText(/^Saved/)).toBeNull();
  });

  it("Settings has no text under 12px, and 44px Sign Out, Delete account and link buttons", async () => {
    await show(<SettingsScreen />);
    expect(smallTexts()).toEqual([]);
    for (const label of ["Sign Out", "Delete account", "Open My School", "View terms"]) {
      let node: any = screen.getByText(label);
      while (node && !(typeof node.type !== "string" && node.props?.onPress)) node = node.parent;
      expect(flat(node).minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    }
  });
});
