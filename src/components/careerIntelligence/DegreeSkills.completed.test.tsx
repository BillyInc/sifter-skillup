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
