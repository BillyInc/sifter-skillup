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

const isClassNameKey = (name: ts.Node | undefined) => !!name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) && name.text === "className";

/**
 * Class names a file can put on an element: `className` JSX attributes and the
 * props of React.createElement. Follows conditions, templates and variables
 * declared in the same file. A value it cannot read is returned as `?text`, so
 * the coverage check fails instead of skipping it.
 */
function classNamesIn(source: string): string[] {
  const file = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const variables = new Map<string, ts.Expression[]>();
  const each = (node: ts.Node, fn: (n: ts.Node) => void) => { fn(node); ts.forEachChild(node, (child) => each(child, fn)); };
  const assign = (name: string, value: ts.Expression) => variables.set(name, [...(variables.get(name) ?? []), value]);
  each(file, (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) assign(n.name.text, n.initializer);
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(n.left)) assign(n.left.text, n.right);
  });

  const found = new Set<string>();
  const add = (text: string) => text.split(/\s+/).filter(Boolean).forEach((name) => found.add(name));
  const read = (node: ts.Expression, seen: string[] = []): void => {
    const go = (next: ts.Expression) => read(next, seen);
    if (ts.isStringLiteralLike(node)) return add(node.text);
    if (ts.isTemplateExpression(node)) {
      [node.head, ...node.templateSpans.map((span) => span.literal)].forEach((part) => add(part.text));
      return node.templateSpans.forEach((span) => go(span.expression));
    }
    if (ts.isConditionalExpression(node)) return [node.whenTrue, node.whenFalse].forEach(go);
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) return go(node.expression);
    if (ts.isBinaryExpression(node)) {
      // `on && "x"` can only add what is on its right.
      if (node.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) go(node.left);
      return go(node.right);
    }
    if ([ts.SyntaxKind.NullKeyword, ts.SyntaxKind.FalseKeyword].includes(node.kind) || node.getText() === "undefined") return undefined;
    if (ts.isIdentifier(node) && variables.has(node.text)) {
      if (!seen.includes(node.text)) variables.get(node.text)!.forEach((value) => read(value, [...seen, node.text]));
      return undefined;
    }
    found.add(`?${node.getText()}`);
    return undefined;
  };

  each(file, (n) => {
    if (ts.isJsxAttribute(n) && isClassNameKey(n.name) && n.initializer) {
      const value = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer;
      if (value) read(value as ts.Expression);
    }
    // `className` is also a school class ("SS2") in this app's data, so only element props count.
    if (ts.isCallExpression(n) && /(^|\.)createElement$/.test(n.expression.getText()) && n.arguments[1] && ts.isObjectLiteralExpression(n.arguments[1])) {
      for (const prop of n.arguments[1].properties) {
        if (ts.isPropertyAssignment(prop) && isClassNameKey(prop.name)) read(prop.initializer);
        if (ts.isShorthandPropertyAssignment(prop) && isClassNameKey(prop.name)) read(prop.name);
      }
    }
  });
  return [...found];
}

/** Text of every top-level `@media <query> { … }` block. */
function mediaBlocks(css: string, query: string): string {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  for (let at = text.indexOf(`@media ${query} {`); at >= 0; at = text.indexOf(`@media ${query} {`, at + 1)) {
    const start = text.indexOf("{", at) + 1;
    let end = start;
    for (let depth = 1; depth > 0; end++) depth += text[end] === "{" ? 1 : text[end] === "}" ? -1 : 0;
    out += text.slice(start, end - 1);
  }
  return out;
}

type Rule = { selector: string; body: string };
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));
}
/** Selectors of a rule, split on commas outside parentheses. */
const selectorsOf = (rule: Rule) => rule.selector.split(/,(?![^()]*(?:\([^()]*\)[^()]*)*\))/).map((s) => s.trim());

const shared = rules(read(SHARED_CSS));
const vite = rules(read("web/src/styles.css"));
/** Classes with at least one declaration; an empty rule styles nothing. */
const classesStyledBy = (list: Rule[]) => new Set(list.filter((r) => r.body).flatMap((r) => r.selector.match(/\.[A-Za-z_][\w-]*/g) ?? []).map((c) => c.slice(1)));
const styledClasses = classesStyledBy(shared);

describe("classes used by shared components", () => {
  const used = [...sources("src"), ...sources("app")].flatMap((path) =>
    /className/.test(read(path)) ? classNamesIn(read(path)).map((name) => ({ path, name })) : [],
  );

  it("finds the admin shell's classes, including conditional ones", () => {
    const names = used.map((u) => u.name);
    expect(names).toEqual(expect.arrayContaining(["web-admin-shell", "is-focused", "web-admin-nav", "active", "skip-link"]));
  });

  it("are found in variables and createElement, and an unreadable value is reported", () => {
    expect(classNamesIn('const base = "a"; const c = on ? base : "b"; <i className={c} />')).toEqual(["a", "b"]);
    expect(classNamesIn('let c = "a"; if (on) c = "b"; <i className={c} />')).toEqual(["a", "b"]);
    expect(classNamesIn('React.createElement("i", { className: kind === "x" ? "a b" : `c ${on && "d"}` })')).toEqual(["a", "b", "c", "d"]);
    expect(classNamesIn("<i className={props.extra} />")).toEqual(["?props.extra"]);
    expect(classNamesIn('open({ className: "SS2" })')).toEqual([]);
  });

  it("do not count as styled by an empty rule", () => {
    expect([...classesStyledBy(rules(".a { } .b { color: red; } @media print { .c {} }"))]).toEqual(["b"]);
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

describe("a printed admin page", () => {
  const print = rules(mediaBlocks(read(SHARED_CSS), "print"));
  const bodiesFor = (selector: string) => print.filter((r) => selectorsOf(r).includes(selector)).map((r) => r.body).join(" ");

  it("leaves out the navigation, search and dialogs", () => {
    for (const name of ["web-admin-sidebar", "web-admin-drawer-layer", "web-admin-modal-backdrop", "skip-link", "web-admin-menu", "web-admin-back", "web-admin-global-search"]) {
      expect([name, bodiesFor(`.${name}`)]).toEqual([name, "display: none;"]);
    }
  });

  it("uses the full sheet, does not repeat or stretch the shell, and keeps rows whole", () => {
    expect(bodiesFor(".web-admin-main")).toContain("margin-left: 0;");
    expect(bodiesFor(".web-admin-header")).toContain("position: static;");
    expect(bodiesFor(".web-admin-shell")).toMatch(/display: block;.*min-height: 0;/);
    const row = print.find((r) => r.body === "break-inside: avoid;");
    expect(row?.selector).toContain('[role="button"]');
    expect(row?.selector).toContain('div:has(> [role="checkbox"])');
  });
});

describe("the Expo web template", () => {
  it("lets the admin shell scroll while the body does not", () => {
    const html = read("public/index.html");
    expect(html).toMatch(/body \{\s*overflow: hidden;/);
    expect(mediaBlocks(html, "screen")).toMatch(/#root \.web-admin-shell \{[^}]*align-items: flex-start;[^}]*flex: 1 1 0;[^}]*min-height: 0;[^}]*overflow-y: auto;/);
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

  it("does not limit the height of a printed admin page", () => {
    const html = read("public/index.html").match(/<style id="expo-reset">([\s\S]*?)<\/style>/)![1];
    // Every rule that makes the shell a fixed-height scroll container is for the screen only.
    const onScreen = rules(mediaBlocks(html, "screen") + mediaBlocks(html, "screen and (max-width: 900px)"));
    const shellRules = rules(html).filter((r) => r.selector.startsWith("#root .web-admin-shell"));
    expect(shellRules.length).toBeGreaterThan(3);
    expect(shellRules).toHaveLength(onScreen.length + 1); // + the print rule below
    const [release, ...others] = rules(mediaBlocks(html, "print"));
    expect(others).toEqual([{
      selector: "#root .web-admin-shell[data-nested-stack] .web-admin-content div",
      body: expect.stringMatching(/position: static !important;\s*overflow: visible !important;/),
    }]);
    expect(selectorsOf(release)).toEqual(["html", "body", "#root", "#root div"].map((box) => `${box}:has(.web-admin-shell)`));
    for (const declaration of ["position: static", "height: auto", "min-height: 0", "overflow: visible"]) {
      expect(release.body).toContain(`${declaration} !important;`);
    }
    // display:none is what hides the earlier screens a navigator keeps mounted.
    expect(release.body).not.toMatch(/display/);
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
