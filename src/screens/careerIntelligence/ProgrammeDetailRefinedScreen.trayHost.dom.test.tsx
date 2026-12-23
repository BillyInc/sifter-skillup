/**
 * @jest-environment jsdom
 *
 * The programme page's learning tray in its real host inside the real dock: the
 * boxes that place it take no presses, so the page under them still works.
 */
jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ user_type: "jamb" }),
  usePathname: () => "/explore/programme/jamb-1",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: () => undefined,
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/theme/motion", () => ({ ...jest.requireActual("@/theme/motion"), useReducedMotion: () => true }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/components/careerIntelligence/PersistentLearningPlanDockPortal", () => jest.requireActual("@/components/careerIntelligence/PersistentLearningPlanDockPortal.web"));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = async (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: () => real(null),
      getSaved: () => real([]),
      getJambProgramme: () => real({ jambName: "Sociology", studentName: "Sociology", requirements: null }),
      getJambProgrammeDomains: () => real({ domains: [] }),
      getJambProgrammeSchools: () => real([]),
    },
  };
});

import React from "react";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { click, flush, mount, q, qa, type Mounted } from "@/components/onboarding/domTestHarness";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

let m: Mounted;
const dock = () => q(document.body, '[data-testid="persistent-learning-plan-dock-viewport-anchor"]')!;
const openButton = () => q(dock(), '[aria-label*="pen learning plan tray"]')!;

beforeEach(async () => {
  m = mount(
    <ThemeProvider>
      <PersistentLearningPlanDockProvider>
        <ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" />
      </PersistentLearningPlanDockProvider>
    </ThemeProvider>,
  );
  await flush(50);
});
afterEach(() => m.unmount());

/** The boxes from the dock down to what is drawn: the first one with a border. */
function around(drawn: HTMLElement) {
  while (!(parseFloat(getComputedStyle(drawn.parentElement!).borderTopWidth) > 0) && drawn.parentElement !== dock()) drawn = drawn.parentElement!;
  drawn = drawn.parentElement!;
  const boxes: string[] = [];
  for (let el = drawn.parentElement!; el !== document.body; el = el.parentElement!) boxes.push(getComputedStyle(el).pointerEvents);
  return { drawn: getComputedStyle(drawn).pointerEvents, boxes };
}

it.each(["collapsed", "open but empty"])("only the %s tray takes presses", async (state) => {
  if (state !== "collapsed") {
    click(openButton());
    await flush();
    expect(dock().textContent).toContain("Your learning plan is empty");
  }
  const { drawn, boxes } = around(openButton());
  expect(drawn).toBe("auto");
  // Anchor, portal box, dock layer, the page's own host and the tray's row.
  expect(boxes).toHaveLength(5);
  expect(boxes).not.toContain("auto");
  expect(qa(dock(), "[role='button']").map((b) => getComputedStyle(b).pointerEvents)).not.toContain("none");
});

it("the empty tray can shrink to a narrow phone, down to its text", async () => {
  click(openButton());
  await flush();
  const row = openButton().parentElement!.parentElement!;
  expect(getComputedStyle(row).maxWidth).toBe("100%");
  let el = qa(row, "*").find((node) => !node.children.length && node.textContent === "Your learning plan is empty")!;
  for (; el !== row; el = el.parentElement!) expect(getComputedStyle(el).flexShrink).toBe("1");
});
