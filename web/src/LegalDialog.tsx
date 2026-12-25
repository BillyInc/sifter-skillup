import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LEGAL_OPERATOR_ADDRESS, LEGAL_OPERATOR_NAME } from "../../src/lib/legal";
import { TERMS_SECTIONS, privacySections } from "../../src/lib/legalContent";
import { useEscapeToClose } from "../../src/hooks/useEscapeToClose";

type InertSnapshot = { element: Element; hadInert: boolean; ariaHidden: string | null };

/**
 * While the dialog is open the page behind it cannot be scrolled, focused or
 * read: every other child of <body> is made inert (and aria-hidden for
 * assistive technology without `inert` support), including anything added to
 * <body> later (a late toast or portal). Only what this hook changed is
 * restored on close.
 *
 * The opener is captured BEFORE anything becomes inert, because engines that
 * blur synchronously when the focused element turns inert (WebKit, Firefox)
 * would otherwise leave document.activeElement on <body>. Focus returns to it
 * from this hook's own cleanup, after inert is removed. Must be declared BEFORE
 * useEscapeToClose so this cleanup runs first.
 */
function useModalPageLock(hostRef: { current: Element | null }) {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const host = hostRef.current;
    const body = document.body;
    const html = document.documentElement;
    const opener = document.activeElement as HTMLElement | null;
    const previousBodyOverflow = body.style.overflow;
    const previousHtmlOverflow = html.style.overflow;
    body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    const snapshots = new Map<Element, InertSnapshot>();
    const lock = (element: Element) => {
      if (element === host || element.contains(host) || snapshots.has(element)) return;
      snapshots.set(element, { element, hadInert: element.hasAttribute("inert"), ariaHidden: element.getAttribute("aria-hidden") });
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    };
    Array.from(body.children).forEach(lock);
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => { if (node.nodeType === 1) lock(node as Element); }));
    });
    observer?.observe(body, { childList: true });
    return () => {
      observer?.disconnect();
      body.style.overflow = previousBodyOverflow;
      html.style.overflow = previousHtmlOverflow;
      snapshots.forEach(({ element, hadInert, ariaHidden }) => {
        if (!hadInert) element.removeAttribute("inert");
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      });
      if (opener && opener !== body && opener.isConnected) opener.focus?.();
    };
  }, [hostRef]);
}

export function LegalDialog({ kind, version, onClose, onAccept }: { kind: "terms" | "privacy"; version: string; onClose: () => void; onAccept: () => void }) {
  const [atEnd, setAtEnd] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const sections = kind === "terms" ? TERMS_SECTIONS : privacySections(LEGAL_OPERATOR_NAME, LEGAL_OPERATOR_ADDRESS);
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
