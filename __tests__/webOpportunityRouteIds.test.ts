/**
 * The web shell must pass the id in the URL to the opportunity and organisation
 * pages. Without it the page asked the server for "undefined", and the learner's
 * notes and subscriptions were saved against no item.
 */
import fs from "fs";
import path from "path";

const source = fs.readFileSync(path.join(__dirname, "../web/src/WebApp.tsx"), "utf8");

describe.each([
  ["opportunity", "OpportunityDetailScreen", "opportunityId"],
  ["organisation", "OrganisationProfileScreen", "organisationId"],
])("web route /opportunities/%s/:id", (segment, screen, prop) => {
  it("renders the page with the decoded id from the URL", () => {
    const pattern = source.match(new RegExp(`const ${segment} = path\\.match\\(/(.+)/\\)\\?\\.\\[1\\];`))?.[1];
    expect(pattern).toBeDefined();
    const id = `/opportunities/${segment}/a%20b`.match(new RegExp(pattern as string))?.[1];
    expect(decodeURIComponent(id as string)).toBe("a b");
    expect(source).toContain(`<${screen} ${prop}={decodeURIComponent(${segment})} />`);
    expect(source).not.toContain(`<${screen} />`);
  });
});
