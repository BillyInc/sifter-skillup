import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { API } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { AdminOrganizationContext, AdminOrganizationStatusContext } from "@/hooks/useAdminOrganization";
import { LearningInterestScreen } from "./LearningInterestScreen";

jest.mock("@/lib/api", () => ({ API: { getLearningInterestAnalytics: jest.fn(), getLearningInterestFilterOptions: jest.fn(), getLearningInterestSchools: jest.fn() } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/admin/InterestQuestions", () => ({ InterestQuestions: () => null }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

/** Opens the page and its figures. The two questions at the top have their own test. */
const openPage = async () => {
  const page = render(<ThemeProvider><LearningInterestScreen /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
  const more = screen.queryByText("More figures and filters");
  if (more) await act(async () => { fireEvent.press(more); });
  return page;
};

const base = {
  scope: "school",
  updated_at: "2026-10-27T10:00:00Z",
  activity_window: { since: "2026-09-27T10:00:00Z", until: "2026-10-27T10:00:00Z" },
  learners_who_added: 3,
  learners_who_removed: 1,
  currently_selected_learners: 4,
  currently_selected_contexts: 6,
  currently_selected_route_patterns: 1,
  selection_additions: 9,
  selection_removals: 2,
  route_combinations_total: 1,
  previous_period: null,
  top_selections: [],
  top_current_routes: [],
  top_routes: [],
  daily_activity: [],
};

function mount(data: object, user: object = { is_internal_staff: false }) {
  (useAuth as jest.Mock).mockReturnValue({ user });
  (API.getLearningInterestAnalytics as jest.Mock).mockResolvedValue(data);
  (API.getLearningInterestFilterOptions as jest.Mock).mockResolvedValue({ options: [] });
  (API.getLearningInterestSchools as jest.Mock).mockResolvedValue({ schools: [
    { school_id: "school-1", school_name: "School One", institution_type: "secondary_school" },
  ] });
  return openPage();
}

const cohort = (name: string) => screen.getByTestId(`learning-interest-cohort-${name}`);
const metric = (name: string) => screen.getByTestId(`learning-interest-metric-${name}`);

describe("LearningInterestScreen denominators", () => {
  it("shows X of Y against the opted-in total and the cohort cards", async () => {
    await mount({ ...base, affiliated_learners: 40, opted_in_learners: 12 });
    await screen.findByLabelText("Learners who added a choice: 3");
    expect(within(cohort("affiliated-learners")).getByText("40")).toBeTruthy();
    expect(within(cohort("opted-in-to-analytics")).getByText("12")).toBeTruthy();
    expect(within(cohort("opted-in-to-analytics")).getByText("of 40 affiliated learners (30%)")).toBeTruthy();
    expect(within(metric("learners-who-added-a-choice")).getByText("of 12 opted-in learners (25%)")).toBeTruthy();
    expect(within(metric("learners-who-removed-a-choice")).getByText("of 12 opted-in learners (8%)")).toBeTruthy();
    expect(within(metric("learners-with-choices-selected-now")).getByText("of 12 opted-in learners (33%)")).toBeTruthy();
    // Existing labels are unchanged.
    expect(screen.getByLabelText("Learners with choices selected now: 4")).toBeTruthy();
  });

  it("says No data yet for a zero denominator and never prints a percentage", async () => {
    await mount({ ...base, learners_who_added: 0, learners_who_removed: 0, currently_selected_learners: 0, affiliated_learners: 0, opted_in_learners: 0 });
    await screen.findByLabelText("Learners who added a choice: 0");
    expect(within(cohort("affiliated-learners")).getByText("No learners are affiliated yet")).toBeTruthy();
    expect(within(cohort("opted-in-to-analytics")).getByText("No affiliated learners yet")).toBeTruthy();
    expect(within(metric("learners-who-added-a-choice")).getByText("No learners have opted in yet")).toBeTruthy();
    // A real 0 stays 0 on the plain metric.
    expect(screen.getByLabelText("Learners with choices selected now: 0")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/NaN|Infinity|%\)/);
  });

  it("keeps exact tiny-cohort numbers (no suppression)", async () => {
    await mount({ ...base, learners_who_added: 1, learners_who_removed: 0, currently_selected_learners: 1, affiliated_learners: 2, opted_in_learners: 1 });
    await screen.findByLabelText("Learners who added a choice: 1");
    expect(within(metric("learners-who-added-a-choice")).getByText("of 1 opted-in learners (100%)")).toBeTruthy();
  });

  it("does not claim a ratio when recorded activity exceeds today's opted-in total", async () => {
    await mount({ ...base, learners_who_added: 5, affiliated_learners: 10, opted_in_learners: 3 });
    await screen.findByLabelText("Learners who added a choice: 5");
    const line = within(metric("learners-who-added-a-choice")).getByTestId("learning-interest-denominator");
    expect(JSON.stringify(line.props.children)).toMatch(/More than the 3 opted-in learners counted today/);
    expect(JSON.stringify(line.props.children)).not.toMatch(/%/);
  });

  it("explains a missing denominator on an older server instead of showing zero", async () => {
    await mount({ ...base });
    await screen.findByLabelText("Learners who added a choice: 3");
    expect(within(cohort("affiliated-learners")).getByText("Not available right now")).toBeTruthy();
    expect(within(metric("learners-who-added-a-choice")).getByText("Opted-in total not available right now")).toBeTruthy();
  });

  it("explains the platform-wide view has no cohort until a school filter is chosen", async () => {
    await mount({ ...base, scope: "platform", affiliated_learners: null, opted_in_learners: null }, { is_internal_staff: true });
    await screen.findByLabelText("Learners who added a choice: 3");
    expect(within(cohort("affiliated-learners")).getByText(/Not calculated in the platform-wide view/)).toBeTruthy();
    expect(within(metric("learners-who-added-a-choice")).getByText(/Opted-in total is not calculated in the platform-wide view/)).toBeTruthy();
  });

  it("puts the definition behind a button that opens it inline", async () => {
    await mount({ ...base, affiliated_learners: 40, opted_in_learners: 12 });
    await screen.findByLabelText("Learners who added a choice: 3");
    const card = metric("learners-who-added-a-choice");
    expect(within(card).queryByText(/counted once each however many choices they added/)).toBeNull();
    fireEvent.press(within(card).getByRole("button", { name: "What “Learners who added a choice” means" }));
    expect(within(card).getByText(/counted once each however many choices they added/)).toBeTruthy();
    expect(within(card).getByText(/comes from recorded events, so it can be higher than that total/)).toBeTruthy();
    // Window language never reads as growth or intent.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/growth|trend|benchmark|target/i);
  });

  it("states that learner totals ignore the window and filters", async () => {
    await mount({ ...base, affiliated_learners: 40, opted_in_learners: 12 });
    await screen.findByLabelText("Learners who added a choice: 3");
    expect(screen.getByText(/do not change with the time window/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Programmes" }));
    await waitFor(() => expect(screen.getByText(/or with the choice and filter selections below/)).toBeTruthy());
  });

  it("says the totals are narrowed to the intersection when the affiliation facet is set (school scope)", async () => {
    await mount({ ...base, affiliated_learners: 5, opted_in_learners: 2 });
    (API.getLearningInterestFilterOptions as jest.Mock).mockResolvedValue({ options: [
      { filter_type: "affiliation_school", filter_id: "school-9", filter_label: "Other School", learners: 3 },
    ] });
    await screen.findByLabelText("Learners who added a choice: 3");
    expect(screen.queryByText(/narrowed to learners affiliated with both/)).toBeNull();
    fireEvent.changeText(screen.getByPlaceholderText(/For example, Sociology/), "Other");
    fireEvent.press(await screen.findByRole("button", { name: /Other School/ }));
    await waitFor(() => expect(screen.getByText(/narrowed to learners affiliated with both/)).toBeTruthy());
  });
});

it.each([[403, /opens for the owner, administrators, deans, HODs and counsellors/], [500, /Try refreshing the page/]])("explains a %s when the institutions are read", async (status, shown) => {
  (useAuth as jest.Mock).mockReturnValue({ user: {} });
  (API.getLearningInterestSchools as jest.Mock).mockRejectedValue(Object.assign(new Error("no"), { status }));
  await openPage();
  expect(await screen.findByRole("alert")).toHaveTextContent(shown);
});

it.each([["none", /^Learner interest opens after your organisation is verified, for its owner, administrators, deans, HODs and counsellors\. Send or check your proof in Verification\./], ["ready", /ask your organisation’s owner\.$/], ["error", /ask your organisation’s owner\.$/]] as const)("says what opens it to someone whose seat is: %s", async (seat, shown) => {
  (useAuth as jest.Mock).mockReturnValue({ user: {} });
  (API.getLearningInterestSchools as jest.Mock).mockRejectedValue(Object.assign(new Error("no"), { status: 403 }));
  render(<ThemeProvider><AdminOrganizationStatusContext.Provider value={seat}><LearningInterestScreen /></AdminOrganizationStatusContext.Provider></ThemeProvider>);
  expect(await screen.findByRole("alert")).toHaveTextContent(shown);
});

it.each([
  ["owner", "pending", /organisation is verified\. Send or check your proof in Verification\.$/],
  ["counsellor", "pending", /organisation is verified\. Its owner can check that in Verification\.$/],
  [undefined, "pending", /opens after your organisation is verified, for its owner.*We could not confirm your role\. If you should have access, ask your organisation’s owner\.$/],
  [undefined, "verified", /^Learner interest opens for the owner.*We could not confirm your role\. If you should have access, ask your organisation’s owner\.$/],
  ["educator", "pending", /This account does not have that access.*ask your organisation’s owner\.$/],
  ["data_viewer", "pending", /This account does not have that access.*ask your organisation’s owner\.$/],
  ["educator", "verified", /ask your organisation’s owner\.$/],
] as const)("says what opens it to the %s of a %s organisation", async (role, verificationStatus, shown) => {
  (useAuth as jest.Mock).mockReturnValue({ user: {} });
  (API.getLearningInterestSchools as jest.Mock).mockRejectedValue(Object.assign(new Error("no"), { status: 403 }));
  render(<ThemeProvider><AdminOrganizationStatusContext.Provider value="ready"><AdminOrganizationContext.Provider value={{ role, verificationStatus } as never}><LearningInterestScreen /></AdminOrganizationContext.Provider></AdminOrganizationStatusContext.Provider></ThemeProvider>);
  expect(await screen.findByRole("alert")).toHaveTextContent(shown);
});
