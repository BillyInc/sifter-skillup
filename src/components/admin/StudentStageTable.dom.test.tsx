/**
 * @jest-environment jsdom
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));

import { ThemeProvider } from "@/theme";
import { StudentStageTable } from "./StudentStageTable";
import { mount, q, qa } from "../onboarding/domTestHarness";

const rows = [
  { stage: "js1", total: 2, selfSignedUp: 1, provisionedByYou: 1 },
  { stage: "ss3_secondary", total: 3, selfSignedUp: 2, provisionedByYou: 1 },
];

it("is a real table on web: column headers, row headers and cells, with the JS group as a rowgroup", () => {
  const m = mount(
    <ThemeProvider>
      <StudentStageTable showJsStages rows={rows} />
    </ThemeProvider>,
  );
  const table = q(m.container, '[role="table"]')!;
  expect(table.getAttribute("aria-label")).toBe("Students by stage");
  expect(qa(table, '[role="columnheader"]').map((e) => e.textContent)).toEqual(["Stage", "Total", "Self-signed-up", "Added by you"]);
  expect(qa(table, '[role="rowheader"]').map((e) => e.textContent)).toEqual(["JS1 student", "JS2 student", "JS3 student", "Senior secondary (SS3)"]);
  // 4 data rows (JS1-JS3 + SS3) x 3 count cells, plus the one cell that holds the JS note.
  expect(qa(table, '[role="cell"]').map((e) => e.textContent).slice(0, 3)).toEqual(["2", "1", "1"]);
  expect(qa(table, '[role="cell"]')).toHaveLength(4 * 3 + 1);
  expect(q(table, '[role="rowgroup"]')).toBeTruthy();
  // Every cell sits inside a row, every row inside the table or the rowgroup.
  for (const c of qa(table, '[role="cell"], [role="rowheader"], [role="columnheader"]')) expect(c.closest('[role="row"]')).toBeTruthy();
  m.unmount();
});
