import {
  adoptSentDrafts,
  isDraftTicked,
  markSent,
  matchSentDrafts,
  moveTicks,
  newLocalDraftId,
  provisioningDraftsNeedTicks,
  parseStudentsRouteParams,
  provisioningModeFor,
  selectedProvisioningDraftIds,
} from "../src/lib/provisioningFlow";
import type { ProvisionDraft } from "../src/types/institution";

describe("school account creation flow", () => {
  it("uses the saved secondary-school organization even if the route says JAMB", () => {
    expect(provisioningModeFor("secondary_school", "jamb")).toBe("school");
  });

  it("keeps tutorial centres and JAMB cafes on JAMB accounts", () => {
    expect(provisioningModeFor("tutorial_centre", "school")).toBe("jamb");
    expect(provisioningModeFor("jamb_cafe", "school")).toBe("jamb");
  });

  it("uses route mode only when organization type is not yet known", () => {
    expect(provisioningModeFor(null, "school")).toBe("school");
    expect(provisioningModeFor(undefined, "jamb")).toBe("jamb");
  });

  it("does not require a selection tick for a single named student", () => {
    expect(selectedProvisioningDraftIds([{ id: "one", fullName: "Ada" }], {})).toEqual(["one"]);
    expect(provisioningDraftsNeedTicks([{ id: "one" }])).toBe(false);
  });

  it("requires explicit ticks when selecting among multiple students", () => {
    const drafts = [{ id: "one", fullName: "Ada" }, { id: "two", fullName: "Bola" }];
    expect(selectedProvisioningDraftIds(drafts, {})).toEqual([]);
    expect(selectedProvisioningDraftIds(drafts, { two: true })).toEqual(["two"]);
    expect(provisioningDraftsNeedTicks(drafts)).toBe(true);
  });

  it("does not implicitly select a single unnamed draft", () => {
    expect(selectedProvisioningDraftIds([{ id: "one", fullName: " " }], {})).toEqual([]);
  });
});

describe("students route params (allow-list)", () => {
  it("honours the known tabs and modes", () => {
    expect(parseStudentsRouteParams({ tab: "roster", mode: "jamb" })).toEqual({ tab: "roster", mode: "jamb", hasMode: true });
    expect(parseStudentsRouteParams({ tab: "add", mode: "school" })).toEqual({ tab: "add", mode: "school", hasMode: true });
  });
  it("falls back to the defaults for missing or unknown values", () => {
    const d = { tab: "add", mode: "school", hasMode: false };
    expect(parseStudentsRouteParams({})).toEqual(d);
    expect(parseStudentsRouteParams({ tab: "ROSTER", mode: "university" })).toEqual(d);
    expect(parseStudentsRouteParams({ tab: "__proto__", mode: "constructor" })).toEqual(d);
    expect(parseStudentsRouteParams({ tab: "", mode: "" })).toEqual(d);
    expect(parseStudentsRouteParams({ tab: "roster%20", mode: "jamb " })).toEqual({ ...d, tab: "add" });
  });
  it("uses the first value of a repeated param and ignores other keys", () => {
    expect(parseStudentsRouteParams({ tab: ["roster", "x"], mode: ["bogus", "jamb"] })).toEqual({ tab: "roster", mode: "school", hasMode: false });
    expect(parseStudentsRouteParams({ tab: "roster", id: "x", return_to: "//evil" } as never)).toEqual({ tab: "roster", mode: "school", hasMode: false });
  });
});

describe("rows typed by hand", () => {
  const row = (id: string, fullName: string, studentType: ProvisionDraft["studentType"] = "ss1"): ProvisionDraft =>
    ({ id, fullName, studentType, needsReview: false, guardianConsent: false, status: "draft" });

  it("are ticked once named, until someone unticks them; rows from a document are not", () => {
    const id = newLocalDraftId();
    expect(isDraftTicked({ id, fullName: "Ada" }, {})).toBe(true);
    expect(isDraftTicked({ id, fullName: " " }, {})).toBe(false);
    expect(isDraftTicked({ id, fullName: "Ada" }, { [id]: false })).toBe(false);
    expect(isDraftTicked({ id: "server", fullName: "Ada" }, {})).toBe(false);
  });

  it("are paired one to one with the drafts the server holds", () => {
    const [a, b, c] = [newLocalDraftId(), newLocalDraftId(), newLocalDraftId()];
    const sent = markSent([row(a, "Ada"), row(b, "Ada"), row(c, "Bola")], new Set([a, b]));
    // A draft may come back without its class; another class is another student.
    const pairs = matchSentDrafts(sent, [row("s1", "Ada", "ss3"), row("s2", "Ada"), row("s3", "Ada", null), row("s4", "Bola")]);
    expect([...pairs].map(([id, draft]) => [id, draft.id])).toEqual([[a, "s2"], [b, "s3"]]);
    const adopted = adoptSentDrafts(sent.map((draft) => (draft.id === a ? { ...draft, fullName: "Ada Obi" } : draft)), pairs);
    expect(adopted.map((draft) => [draft.id, draft.fullName, draft.sentAs])).toEqual([["s2", "Ada Obi", undefined], ["s3", "Ada", undefined], [c, "Bola", undefined]]);
  });

  it("take their ticks to the new id", () => {
    expect(moveTicks({ a: false, z: true }, [["a", "s1"], ["b", "s2"]])).toEqual({ s1: false, s2: true, z: true });
  });
});
