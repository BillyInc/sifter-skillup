import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ErrorBoundary } from "../../src/components/ErrorBoundary";

const TITLE = "Something went wrong";

function currentUrl() {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Shown in place of the whole app after a render error. It never receives the
 * error, so no technical detail or user data can reach the page.
 */
function WebErrorScreen({ onNavigate }: { onNavigate: () => void }) {
  const heading = useRef<HTMLHeadingElement | null>(null);

  // The failed page took focus and its title with it. Name this one and put
  // keyboard and screen-reader users at its start.
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${TITLE} | Sifter LevelUp`;
    heading.current?.focus();
    return () => { document.title = previousTitle; };
  }, []);

  // Browser Back/Forward and in-app redirects all arrive as popstate. Only a
  // different address clears the error, so a page that fails while re-announcing
  // its own address cannot loop.
  useEffect(() => {
    const failedUrl = currentUrl();
    const onPopState = () => { if (currentUrl() !== failedUrl) onNavigate(); };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [onNavigate]);

  return (
    <main className="shell" style={{ display: "grid", alignItems: "center", padding: 20 }}>
      <section className="auth-card" aria-labelledby="web-error-title" style={{ maxWidth: 480, margin: "0 auto" }}>
        <h1 id="web-error-title" ref={heading} tabIndex={-1} aria-describedby="web-error-text" style={{ margin: 0, fontSize: 28, outline: "none" }}>{TITLE}</h1>
        <p id="web-error-text" style={{ color: "#475569", lineHeight: 1.5 }}>This page could not be shown. Reload it, or go to Home and carry on from there.</p>
        <div className="stack">
          <button type="button" className="primary" onClick={() => window.location.reload()}>Reload page</button>
          {/* A plain link, so Home starts from a clean load even if app files failed. */}
          <a href="/home" className="secondary" style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Go to Home</a>
        </div>
      </section>
    </main>
  );
}

/** Catches render errors anywhere in the web app. The shared boundary logs them. */
export function WebErrorBoundary({ children }: { children: ReactNode }) {
  // A new key remounts the app, which is how the error is cleared.
  const [attempt, setAttempt] = useState(0);
  const recover = useCallback(() => setAttempt((n) => n + 1), []);
  return <ErrorBoundary key={attempt} fallback={<WebErrorScreen onNavigate={recover} />}>{children}</ErrorBoundary>;
}
