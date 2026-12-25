/** While the choices wait on this device, no line of the report card calls them saved. */
import { guidanceReportCopy, type GuidanceReportFacts } from "./guidanceReportCopy";
import { CHOICES_ON_DEVICE } from "./heldOnDevice";

const base: GuidanceReportFacts = {
  onDeviceOnly: true, olderVersionOpen: false, roleOnly: false, readerUnknown: false, canOpenRoute: true, plan: "plan",
  checkingReport: false, ready: false, programmeName: "Law", institution: "University: Test University", resumeInProgress: false,
};
const both = [true, false];
const every: GuidanceReportFacts[] = both.flatMap((olderVersionOpen) => both.flatMap((roleOnly) => both.flatMap((readerUnknown) => both.flatMap((canOpenRoute) =>
  both.flatMap((checkingReport) => both.flatMap((ready) => both.flatMap((resumeInProgress) => [undefined, "Sociology"].flatMap((sociologyProgramme) =>
    (["plan", "current without plan", "nothing current"] as const).map((plan) => ({ ...base, olderVersionOpen, roleOnly, readerUnknown, canOpenRoute, checkingReport, ready, resumeInProgress, sociologyProgramme, plan }))))))))));
const lines = (facts: GuidanceReportFacts) => Object.values(guidanceReportCopy(facts)).map((value) => (typeof value === "function" ? (value as (x: unknown) => string)(1) : value ?? ""));
/** What will be true later is no claim about now. */
const claims = (facts: GuidanceReportFacts) => lines(facts).filter((line) => /\bsaved\b/i.test(line.replace(/once (it has|they have) been saved to your account/, "")));

it("claims no save in any combination, and always says where the choices are", () => {
  expect(every).toHaveLength(768);
  expect(every.flatMap(claims)).toEqual([]);
  expect(every.filter((facts) => !/only on this device/.test(guidanceReportCopy(facts).note ?? ""))).toEqual([]);
});

it("says saved again once the account has them", () => {
  const copy = guidanceReportCopy({ ...base, onDeviceOnly: false, ready: true });
  expect([copy.planTitle, copy.versionsTitle, copy.editLabel, copy.deleteLabel("1 Dec")]).toEqual(["Focused learning plan saved", "Saved versions", "Edit saved learning plan", "Delete saved version 1 Dec"]);
  expect(copy.body).toMatch(/^Your saved route connects Law with University: Test University/);
  expect(copy.note).toBeNull();
  expect(every.map((facts) => guidanceReportCopy({ ...facts, onDeviceOnly: false }).note ?? "").filter((note) => /device/.test(note))).toEqual([]);
});

it.each([
  [{}, "Your choices are kept here so you can read or change them.", /^This path is only on this device/],
  [{ olderVersionOpen: true }, "You can read or reopen this version here, but it cannot be printed yet.", /^Your latest choices are only on this device/],
  [{ sociologyProgramme: "Sociology" }, "Your Social Sciences route can be reopened, but it cannot be printed yet.", /^This path is only on this device/],
  [{ roleOnly: true }, "Open your choices to keep reading or to change them.", new RegExp(CHOICES_ON_DEVICE)],
] as const)("words %j on the device", (facts, body, note) => {
  const copy = guidanceReportCopy({ ...base, ...facts });
  expect(copy.body).toBe(body);
  expect(copy.note).toMatch(note);
});

it("gives the server's reason, or its own, when the account's route cannot be printed", () => {
  const account = { ...base, onDeviceOnly: false };
  expect(guidanceReportCopy({ ...account, refusedBecause: "Add a name first." }).note).toBe("Add a name first.");
  expect(guidanceReportCopy(account).note).toMatch(/^Printing is unavailable until/);
  expect(guidanceReportCopy({ ...account, roleOnly: true }).note).toBeNull();
  expect(guidanceReportCopy({ ...account, checkingReport: true }).note).toBeNull();
});

it("joins a programme only with a university that was chosen for it", () => {
  const inSetUp = { ...base, onDeviceOnly: false, ready: true, programmeName: "Library Science", institution: "University in your set-up: University of Ibadan" };
  expect(guidanceReportCopy(inSetUp).body).toBe(
    "Your saved route for Library Science is ready to print, save or share. The report names University of Ibadan only as the university in your set-up.",
  );
  const guided = guidanceReportCopy({ ...inSetUp, sociologyProgramme: "Sociology" }).body;
  expect(guided).toMatch(/^Your saved Social Sciences route is ready to print\. The report names University of Ibadan only as/);
  expect(guidanceReportCopy({ ...inSetUp, sociologyProgramme: "Sociology", institution: "University: Test University" }).body).toMatch(/ready to print with University: Test University\. /);
});
