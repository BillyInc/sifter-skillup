/**
 * The admin chrome is styled by class names, and the deployed site is the Expo
 * web export, which does not load web/src/styles.css. These checks fail when a
 * shared component uses a class the export's stylesheet has no rule for, when
 * the stylesheet stops being loaded, or when a rule in it could restyle a
 * student page.
 */
import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import ts from "typescript";

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const SHARED_CSS = "src/styles/shared-web.css";

function sources(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" || path === "src/data" ? [] : sources(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
  });
}

/** Class names written in `className` JSX attributes, wherever the literal sits in the expression. */
function classNamesIn(source: string): string[] {
  const found = new Set<string>();
  const literals = (node: ts.Node): void => {
    // `a === "x" ? …` compares a value; only what the expression can evaluate to is a class.
    if (ts.isConditionalExpression(node)) {
      literals(node.whenTrue);
      literals(node.whenFalse);
      return;
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      node.text.split(/\s+/).filter(Boolean).forEach((name) => found.add(name));
    }
    ts.forEachChild(node, literals);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && node.name.getText() === "className" && node.initializer) literals(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return [...found];
}

type Rule = { selector: string; body: string };
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));
}
/** Selectors of a rule, split on commas outside parentheses. */
const selectorsOf = (rule: Rule) => rule.selector.split(/,(?![^(]*\))/).map((s) => s.trim());

const shared = rules(read(SHARED_CSS));
const vite = rules(read("web/src/styles.css"));
const styledClasses = new Set(shared.flatMap((r) => r.selector.match(/\.[A-Za-z_][\w-]*/g) ?? []).map((c) => c.slice(1)));

describe("classes used by shared components", () => {
  const used = [...sources("src"), ...sources("app")].flatMap((path) =>
    /className=/.test(read(path)) ? classNamesIn(read(path)).map((name) => ({ path, name })) : [],
  );

  it("finds the admin shell's classes, including conditional ones", () => {
    const names = used.map((u) => u.name);
    expect(names).toEqual(expect.arrayContaining(["web-admin-shell", "is-focused", "web-admin-nav", "active", "skip-link"]));
  });

  it("all have a rule in the stylesheet the Expo export loads", () => {
    expect(used.filter((u) => !styledClasses.has(u.name))).toEqual([]);
  });
});

describe("loading", () => {
  it("reaches both web builds from one file, and never native", () => {
    expect(read("src/screens/admin/AdminShell.tsx")).toMatch(/^import "@\/styles\/sharedWebStyles";$/m);
    expect(read("src/styles/sharedWebStyles.web.ts")).toMatch(/^import "\.\/shared-web\.css";$/m);
    expect(read("web/src/main.tsx")).toMatch(/^import "\.\.\/\.\.\/src\/styles\/sharedWebStyles\.web";$/m);
    expect(read("src/styles/sharedWebStyles.ts")).not.toMatch(/^\s*import|require\(/m);
  });
});

describe("the shared stylesheet stays scoped", () => {
  it("has no selector that matches elements outside a class", () => {
    const bare = shared
      .flatMap((r) => selectorsOf(r).map((selector) => ({ selector, body: r.body })))
      .filter(({ selector }) => !/^(:where\()?\.[A-Za-z]/.test(selector));
    expect(bare.map((r) => r.selector)).toEqual([":root"]);
    expect(bare[0].body.split(";").map((d) => d.trim()).filter(Boolean).every((d) => d.startsWith("--"))).toBe(true);
  });

  it("is the only place its classes are styled", () => {
    const own = new Set([...styledClasses].filter((c) => c.startsWith("web-admin-") || c === "skip-link"));
    const repeated = vite.filter((r) => (r.selector.match(/\.[A-Za-z_][\w-]*/g) ?? []).some((c) => own.has(c.slice(1))));
    expect(repeated.map((r) => r.selector)).toEqual([]);
  });

  it("defines the custom properties it uses", () => {
    const css = read(SHARED_CSS);
    const uses = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    for (const name of uses) expect(css).toMatch(new RegExp(`:root \\{[^}]*${name}:`));
  });
});

describe("the Expo web template", () => {
  it("lets the admin shell scroll while the body does not", () => {
    const html = read("public/index.html");
    expect(html).toMatch(/body \{\s*overflow: hidden;/);
    expect(html).toMatch(/#root \.web-admin-shell \{[^}]*align-items: flex-start;[^}]*flex: 1 1 0;[^}]*min-height: 0;[^}]*overflow-y: auto;/);
  });

  it("gives the content region a height wherever the shell wraps a navigator", () => {
    const wrapping = [...sources("app"), ...sources("src")].filter((path) => /<AdminShell[^>]*>\s*<(Stack|Slot|Tabs)\b/.test(read(path)));
    expect(wrapping).toContain("app/(admin)/workspace-explore/_layout.tsx");
    for (const path of wrapping) expect(read(path)).toMatch(/<AdminShell[^>]*\snestedStack>/);
    expect(read("src/screens/admin/AdminShell.tsx")).toContain('data-nested-stack={nestedStack ? "" : undefined}');
    const html = read("public/index.html");
    expect(html).toMatch(/\[data-nested-stack\] \{[^}]*align-items: stretch;/);
    expect(html).toMatch(/\[data-nested-stack\] \.web-admin-main \{[^}]*display: flex;[^}]*flex-direction: column;/);
    expect(html).toMatch(/\[data-nested-stack\] \.web-admin-content \{[^}]*flex: 1 1 0;[^}]*min-height: 0;/);
  });

  it("ships the brand images the admin shell shows, identical to the Vite shell's", () => {
    const paths = [...new Set(read("src/screens/admin/AdminShell.tsx").match(/\/brand\/[\w-]+\.png/g))];
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect(existsSync(join(root, "public", path))).toBe(true);
      expect(readFileSync(join(root, "public", path)).equals(readFileSync(join(root, "web/public", path)))).toBe(true);
    }
  });
});
