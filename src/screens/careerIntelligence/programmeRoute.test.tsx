/** The Explore programme route remembers an opened programme by its JAMB id when the address has one. */
import React from "react";
import { render } from "@testing-library/react-native";
import ProgrammeRoute from "../../../app/(tabs)/explore/programme/[id]";
import { useRecordOpenedProgramme } from "@/hooks/useRecordOpenedProgramme";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams }));
jest.mock("@/hooks/useRecordOpenedProgramme", () => ({ useRecordOpenedProgramme: jest.fn() }));
jest.mock("@/screens/careerIntelligence/ProgrammeDetailRefinedScreen", () => ({ __esModule: true, default: () => null }));

it.each([
  [{ id: "p1" }, "p1"],
  [{ id: "p1", jamb_programme_id: "j1" }, "j1"],
])("%j", (params, id) => {
  mockParams = params as Record<string, string>;
  render(<ProgrammeRoute />);
  expect(useRecordOpenedProgramme).toHaveBeenLastCalledWith(id);
});
