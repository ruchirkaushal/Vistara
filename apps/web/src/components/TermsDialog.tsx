import { useEffect, useRef } from "react";
import type { EventSummary } from "@vistara/shared";
import { termsFor } from "./terms.ts";

export default function TermsDialog({ open, onClose, event }: { open: boolean; onClose: () => void; event: EventSummary }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); document.body.style.overflow = "hidden"; }
    if (!open && d.open) d.close();
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  let n = 0;
  return (
    <dialog ref={ref} className="termsdlg" aria-labelledby="terms-h" onClose={onClose}
      onClick={(ev) => { if (ev.target === ref.current) onClose(); }}>
      <div className="termsdlg-box">
        <button type="button" className="termsdlg-x" aria-label="Close terms and conditions" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <h2 id="terms-h">Terms &amp; Conditions</h2>
        <p className="termsdlg-lede">These conditions apply to your ticket for {event.title} at {event.venue}, {event.city}.</p>
        <div className="termsdlg-scroll" tabIndex={0}>
          {termsFor(event.category).map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <ol>{g.items.map((t) => <li key={t} value={++n}>{t}</li>)}</ol>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
