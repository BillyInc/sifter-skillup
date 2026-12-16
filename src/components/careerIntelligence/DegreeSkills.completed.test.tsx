import React from "react";
import { render, screen } from "@testing-library/react-native";
import { DegreeSkills } from "./DegreeSkills";
import { ThemeProvider } from "@/theme";

function renderIt(completed?: boolean) {
  return render(
    <ThemeProvider>
      <DegreeSkills curriculumContract={null} completed={completed} />
    </ThemeProvider>,
  );
}

describe("DegreeSkills for a completed programme", () => {
  it("keeps the forward-looking heading for a prospective student", () => {
    renderIt();
    expect(screen.getByText("What you will study")).toBeTruthy();
  });

  it("describes what the programme covers for a graduate", () => {
    renderIt(true);
    expect(screen.getByText("What this programme covers")).toBeTruthy();
    expect(screen.queryByText("What you will study")).toBeNull();
  });
});

describe("DegreeSkills curriculum wording for a completed programme", () => {
  const contract = {
    status: "available",
    outcomes: [],
    abilities: [
      { abilityId: "a1", displayTitle: "Ask questions", studentText: "You will analyse social data", dataState: "source_backed" },
    ],
  } as never;
  const view = (completed: boolean) =>
    render(
      <ThemeProvider>
        <DegreeSkills curriculumContract={contract} completed={completed} />
      </ThemeProvider>,
    );

  it("keeps 'you' wording for a prospective student", () => {
    view(false);
    expect(screen.getByText(/Across your programme, you practise/)).toBeTruthy();
    expect(screen.getByText(/You will learn to|You will analyse/)).toBeTruthy();
  });

  it("restates the same lines without 'you will / your' for a graduate", () => {
    view(true);
    expect(screen.getByText(/Across the programme, students practise/)).toBeTruthy();
    expect(screen.getByText(/Students analyse social data/)).toBeTruthy();
    expect(screen.queryByText(/\byou will\b|\byour\b/i)).toBeNull();
  });
});
