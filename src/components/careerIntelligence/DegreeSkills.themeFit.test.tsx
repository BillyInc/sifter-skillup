import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { DegreeSkills } from "./DegreeSkills";
import { ThemeProvider } from "@/theme";
import type { ProgrammeCurriculumContract } from "@/types/career";

jest.mock("./SaveButton", () => ({ SaveButton: () => null }));

test("marks partial theme matches as supplementary and omits adjacent or rejected mappings", () => {
  const curriculumContract: ProgrammeCurriculumContract = {
    status: "available",
    outcomes: [{
      outcomeId: "research-fit",
      courseCode: "SOC 301",
      courseTitle: "Methods of Social Research and Statistics",
      displayGroup: "sociology_programme",
      outcomeIndex: 1,
      sourceText: "Choose a suitable research method.",
      studentText: "Choose a suitable research method.",
      sourceLocator: { page: 1 },
      dataState: "source_backed",
    }],
    abilities: [],
  };
  const makeResource = (id: string, targetName: string, fitStatus: string, learningNeed?: string) => ({
    id,
    programmeId: "sociology",
    ownershipScope: "programme" as const,
    reviewStatus: "approved_guidance_v1" as const,
    resourceType: "programme_reading" as const,
    targetName,
    provider: "Reviewed publisher",
    region: "global" as const,
    accessType: "free" as const,
    url: `https://example.org/${id}`,
    sourceUrl: `https://example.org/${id}`,
    description: "Theme-mapped learning material.",
    dataState: "source_backed" as const,
    sourceProvenance: {
      theme_keys: ["research"],
      theme_fit_status: { research: fitStatus },
      ...(learningNeed ? { theme_learning_needs: { research: learningNeed } } : {}),
    },
  });
  const resources = [
    makeResource("research-direct", "Research methods chapter", "direct", "Compare methods for a defined question."),
    makeResource("research-partial", "General culture lesson", "partial", "Background only before method selection."),
    makeResource("research-unverified", "Legacy theme link", ""),
    makeResource("research-adjacent", "Adjacent lesson", "adjacent"),
    makeResource("research-rejected", "Rejected lesson", "rejected"),
  ];

  render(<ThemeProvider><DegreeSkills curriculumContract={curriculumContract} resources={resources} /></ThemeProvider>);
  fireEvent.press(screen.getByRole("button", { name: "Open Research and evidence" }));

  expect(screen.getByText("Direct fit")).toBeTruthy();
  expect(screen.getByText("Supplementary match")).toBeTruthy();
  expect(screen.getByText("Fit review pending")).toBeTruthy();
  expect(screen.getByText("Learning need: Compare methods for a defined question.")).toBeTruthy();
  expect(screen.queryByText("Adjacent lesson")).toBeNull();
  expect(screen.queryByText("Rejected lesson")).toBeNull();
});
