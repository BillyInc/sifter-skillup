import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { StudentStageTable, stageLabel } from "./StudentStageTable";

describe("StudentStageTable", () => {
  it("renders plain counts per stage, split by signup route", () => {
    render(
      <ThemeProvider>
        <StudentStageTable
          rows={[
            { stage: "ss3_secondary", total: 3, selfSignedUp: 2, provisionedByYou: 1 },
            { stage: "not_recorded", total: 2, selfSignedUp: 1, provisionedByYou: 1 },
          ]}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.getByText("Stage not recorded yet")).toBeTruthy();
    expect(screen.getByText("Self-signed-up")).toBeTruthy();
    expect(screen.getByText("Added by you")).toBeTruthy();
  });

  it("renders nothing when there are no rows and falls back for unknown stages", () => {
    const { toJSON } = render(
      <ThemeProvider>
        <StudentStageTable rows={[]} />
      </ThemeProvider>,
    );
    expect(toJSON()).toBeNull();
    expect(stageLabel("some_new_stage")).toBe("some new stage");
  });

  it("labels JS1, JS2 and JS3 instead of printing the raw value", () => {
    expect(stageLabel("js1")).toBe("JS1 student");
    expect(stageLabel("js2")).toBe("JS2 student");
    expect(stageLabel("js3")).toBe("JS3 student");
    render(
      <ThemeProvider>
        <StudentStageTable showJsStages rows={[{ stage: "js2", total: 1, selfSignedUp: 0, provisionedByYou: 1 }]} />
      </ThemeProvider>,
    );
    expect(screen.getByText("JS2 student")).toBeTruthy();
    expect(screen.queryByText("js2")).toBeNull();
  });

  const mixed = [
    { stage: "js1", total: 2, selfSignedUp: 1, provisionedByYou: 1 },
    { stage: "js3", total: 5, selfSignedUp: 0, provisionedByYou: 5 },
    { stage: "ss3_secondary", total: 3, selfSignedUp: 2, provisionedByYou: 1 },
  ];

  it("shows JS1-JS3 with real zeros and a class-stage note to a permitted viewer", () => {
    render(
      <ThemeProvider>
        <StudentStageTable showJsStages rows={mixed} />
      </ThemeProvider>,
    );
    expect(screen.getByText("JS1 student")).toBeTruthy();
    expect(screen.getByText("JS2 student")).toBeTruthy();
    expect(screen.getByText("JS3 student")).toBeTruthy();
    expect(screen.getByText("Senior secondary (SS3)")).toBeTruthy();
    // The group must not collapse its children into one label: the counts stay
    // individually reachable by assistive tech.
    const group = screen.getByTestId("js-stage-group");
    expect(group.props.accessible).not.toBe(true);
    expect(group.props.accessibilityLabel).toBeUndefined();
    for (const label of ["JS1 student", "JS2 student", "JS3 student"]) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getAllByText("5").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/separate from O-level and UTME/)).toBeTruthy();
    expect(screen.queryByText(/No JS1-JS3 students are recorded yet/)).toBeNull();
  });

  it("draws nothing about JS when the server returned no JS row, even for a permitted viewer", () => {
    render(
      <ThemeProvider>
        <StudentStageTable
          showJsStages
          rows={[{ stage: "ss3_secondary", total: 3, selfSignedUp: 2, provisionedByYou: 1 }]}
        />
      </ThemeProvider>,
    );
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
    expect(screen.queryByText("JS2 student")).toBeNull();
    expect(screen.queryByTestId("js-stage-group")).toBeNull();
    expect(screen.getByText("Senior secondary (SS3)")).toBeTruthy();
  });

  it("renders nothing for a permitted viewer with an empty rollup", () => {
    const { toJSON } = render(
      <ThemeProvider>
        <StudentStageTable showJsStages rows={[]} />
      </ThemeProvider>,
    );
    expect(toJSON()).toBeNull();
  });

  it("drops every JS row for a viewer who may not see them, whatever the payload holds", () => {
    render(
      <ThemeProvider>
        <StudentStageTable rows={mixed} />
      </ThemeProvider>,
    );
    expect(screen.queryByText("JS1 student")).toBeNull();
    expect(screen.queryByText("JS3 student")).toBeNull();
    expect(screen.queryByTestId("js-stage-group")).toBeNull();
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
    expect(screen.getByText("Senior secondary (SS3)")).toBeTruthy();
  });

  it("renders nothing for a non-permitted viewer when only JS rows exist", () => {
    const { toJSON } = render(
      <ThemeProvider>
        <StudentStageTable rows={[{ stage: "js2", total: 4, selfSignedUp: 0, provisionedByYou: 4 }]} />
      </ThemeProvider>,
    );
    expect(toJSON()).toBeNull();
  });
});
