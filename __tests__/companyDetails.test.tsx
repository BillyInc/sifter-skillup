/** The company name and address given to the web build reach the Privacy Policy people read. */
const NAME = "EXPO_PUBLIC_LEGAL_OPERATOR_NAME";
const ADDRESS = "EXPO_PUBLIC_LEGAL_OPERATOR_ADDRESS";
const before = { name: process.env[NAME], address: process.env[ADDRESS] };

function setting(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

/** The sign-up dialog, in a build that was given these two settings. */
function privacyDialog(name: string | undefined, address: string | undefined): string {
  setting(NAME, name);
  setting(ADDRESS, address);
  let html = "";
  jest.isolateModules(() => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { LegalDialog } = require("../web/src/LegalDialog");
    html = renderToStaticMarkup(
      React.createElement(LegalDialog, { kind: "privacy", version: "v1", onClose: () => {}, onAccept: () => {} }),
    );
  });
  return html;
}

afterEach(() => {
  setting(NAME, before.name);
  setting(ADDRESS, before.address);
});

it("names the company and its address when both are set", () => {
  const html = privacyDialog("Test Company", "1 Test Street");
  expect(html).toContain("Test Company is the service operator. Service address: 1 Test Street.");
  expect(html).not.toContain("must be supplied");
});

// GitHub passes an unset variable to the build as an empty value.
it.each([[undefined], [""]])("keeps the present wording when they are %p", (value) => {
  const html = privacyDialog(value, value);
  expect(html).toContain("Sifter LevelUp is the service operator. The registered operating entity and Nigerian service address must be supplied");
});
