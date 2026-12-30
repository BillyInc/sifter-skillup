import { PRIVACY_VERSION, TERMS_VERSION } from "./legal";
import { TERMS_SECTIONS, privacySections } from "./legalContent";

describe("learning-interest analytics disclosure", () => {
  it("distinguishes affiliated school aggregates from the institution explored", () => {
    const terms = TERMS_SECTIONS.find(([title]) => title === "Learning-interest selections and public-interest reporting")?.[1] ?? "";
    const privacy = privacySections("Sifter LevelUp", "").find(([title]) => title === "Learning-interest analytics")?.[1] ?? "";
    expect(terms).toContain("affiliated school and state");
    expect(privacy).toContain("affiliated school and state");
    expect(privacy).toContain("recorded separately");
    expect(privacy).toContain("current-selection snapshot");
    expect(privacy).toContain("clears the current-selection snapshot");
  });

  // Owner-approved wording. The versions stay as they are (next test), so nobody
  // has to accept again and analytics choices are not reset.
  it("says that a professional's description and saved plans are stored", () => {
    const collected = privacySections("Sifter LevelUp", "").find(([title]) => title === "What data we collect")?.[1] ?? "";
    expect(collected).toContain(
      "If you use Sifter as a professional, we store the role, skills and goal you describe. If you save a plan, we also store what you write in it.",
    );
  });

  it("requires renewed legal acceptance for the expanded analytics context", () => {
    expect(TERMS_VERSION).toBe("2026-10-29.1");
    expect(PRIVACY_VERSION).toBe("2026-10-29.1");
  });
});
