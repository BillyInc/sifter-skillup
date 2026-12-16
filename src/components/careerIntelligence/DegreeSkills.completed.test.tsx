import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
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

describe("no second person in the completed layout", () => {
  beforeEach(() => { jest.spyOn(global, "requestAnimationFrame").mockImplementation(() => 0); });
  afterEach(() => jest.restoreAllMocks());
  const out = (id: string, code: string, text: string) => ({
    outcomeId: id, courseCode: code, courseTitle: `Course ${code}`, displayGroup: "sociology_programme",
    outcomeIndex: 1, sourceText: text, studentText: text, sourceLocator: { page: 1 }, dataState: "source_backed",
  });
  const contract = {
    status: "available",
    outcomes: [out("o1", "SOC101", "Ability to analyse social data"), out("o2", "SOC201", "Ability to plan a research study")],
    abilities: [],
  } as never;
  const texts = (node: unknown): string[] => {
    if (typeof node === "string") return [node];
    if (Array.isArray(node)) return node.flatMap(texts);
    if (!node || typeof node !== "object") return [];
    return texts((node as { children?: unknown[] }).children ?? []);
  };

  it("never says you/your once the theme cards are open", () => {
    const view = render(
      <ThemeProvider>
        <DegreeSkills curriculumContract={contract} completed />
      </ThemeProvider>,
    );
    // Open every theme card so its narration, abilities note and guidance copy render.
    for (const title of screen.queryAllByRole("header")) {
      try { fireEvent.press(title); } catch { /* not pressable */ }
    }
    const all = texts(view.toJSON()).join("\n");
    expect(all).toMatch(/What this programme covers/);
    expect(all).toMatch(/aims to help students develop/);
    expect(all).not.toMatch(/\b(you|your|yours)\b/i);
  });
});
