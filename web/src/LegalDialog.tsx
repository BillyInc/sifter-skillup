import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TERMS_SECTIONS, privacySections } from "../../src/lib/legalContent";
import { useEscapeToClose } from "../../src/hooks/useEscapeToClose";

type InertSnapshot = { element: Element; hadInert: boolean; ariaHidden: string | null };

/**
 * While the dialog is open the page behind it cannot be scrolled, focused or
 * read: every other child of <body> is made inert (and aria-hidden for
 * assistive technology without `inert` support). Everything is restored on
 * close. Must be declared BEFORE useEscapeToClose so its cleanup runs first and
 * focus can return to the opener, which is inert until then.
 */
function useModalPageLock(hostRef: { current: Element | null }) {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const host = hostRef.current;
    const body = document.body;
    const html = document.documentElement;
    const previousBodyOverflow = body.style.overflow;
    const previousHtmlOverflow = html.style.overflow;
    body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    const snapshots: InertSnapshot[] = [];
    Array.from(body.children).forEach((element) => {
      if (element === host || element.contains(host)) return;
      snapshots.push({ element, hadInert: element.hasAttribute("inert"), ariaHidden: element.getAttribute("aria-hidden") });
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    });
    return () => {
      body.style.overflow = previousBodyOverflow;
      html.style.overflow = previousHtmlOverflow;
      snapshots.forEach(({ element, hadInert, ariaHidden }) => {
        if (!hadInert) element.removeAttribute("inert");
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      });
    };
  }, [hostRef]);
}

export function LegalDialog({ kind, version, onClose, onAccept }: { kind: "terms" | "privacy"; version: string; onClose: () => void; onAccept: () => void }) {
  const [atEnd, setAtEnd] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const sections = kind === "terms" ? TERMS_SECTIONS : privacySections("Sifter LevelUp", "");
  useModalPageLock(hostRef);
  // Escape closes, Tab stays inside, and focus returns to the opening button.
  useEscapeToClose(true, onClose, () => dialogRef.current);
  // Initial focus is the Close button: it is the first tab stop, so Shift+Tab
  // wraps to the last stop instead of leaving the modal.
  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = 0;
      setAtEnd(element.scrollHeight <= element.clientHeight + 8);
    }
  }, [kind, sections.length]);
  const name = kind === "terms" ? "Terms & Conditions" : "Privacy Policy";
  const dialog = (
    <div ref={hostRef} className="modal-backdrop" role="presentation">
      <section ref={dialogRef} tabIndex={-1} className="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-title">
        <div className="modal-head"><h3 id="legal-title">{name}</h3><button ref={closeRef} type="button" className="text-button" onClick={onClose}>Close</button></div>
        <div ref={scrollRef} className="legal-scroll" tabIndex={0} role="region" aria-labelledby="legal-title" onScroll={(event) => { const element = event.currentTarget; setAtEnd(element.scrollTop + element.clientHeight >= element.scrollHeight - 8); }}>
          {sections.map(([title, body]) => <section key={title}><h4>{title}</h4><p>{body}</p></section>)}
          <p>Document version: {version}</p>
          <p>Reaching the end only enables the acceptance button; it does not accept the document for you.</p>
        </div>
        <button type="button" className="primary" disabled={!atEnd} onClick={onAccept}>{atEnd ? `I have read and accept the ${name}` : "Scroll to read the document"}</button>
      </section>
    </div>
  );
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
