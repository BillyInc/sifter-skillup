/** Where the detail header offers "Save as a plan". Who sees it is SavePlanButton's own rule. */
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { DetailScaffold } from "./DetailScaffold";
import { ThemeProvider } from "@/theme";
import { fieldTarget } from "@/lib/planView";
import { real } from "@/types/career";

jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => false }), usePathname: () => "/explore/domain/D001", useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("./SavePlanSheet", () => {
  const { Text } = jest.requireActual("react-native");
  return { SavePlanButton: ({ target }: { target: { label: string } }) => <Text>{`plan for ${target.label}`}</Text> };
});

const show = (props: object) => render(<ThemeProvider><DetailScaffold title="Example field" state={real({})} {...props}>{() => <></>}</DetailScaffold></ThemeProvider>);

it("shows it for the page's target, also when the page draws its own title", () => {
  show({ planTarget: fieldTarget("D001", "Example field"), hideScreenTitle: true });
  expect(screen.getByText("plan for Example field")).toBeTruthy();
});

it("not without a target, and not while staff look at a student's page", () => {
  show({});
  show({ planTarget: fieldTarget("D001", "Example field"), targetStudentId: "student-1" });
  expect(screen.queryByText(/plan for/)).toBeNull();
});
