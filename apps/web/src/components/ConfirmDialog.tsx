import { useEffect, useRef, type ReactNode } from "react";

// Asks before anything that cannot be undone. Esc or Cancel keeps things as they are; focus returns to the button that opened it.
export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = "Keep as it is", danger, busy, onConfirm, onCancel }: {
  open: boolean; title: string; children?: ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      opener.current?.focus();
    }
  }, [open]);
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id="confirm-title">{title}</h2>
      <div>{children}</div>
      <div className="actions">
        <button type="button" className="btn btn-light" autoFocus onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className={"btn " + (danger ? "btn-danger" : "btn-gold")} disabled={busy} onClick={onConfirm}>{busy ? <span className="spin" aria-hidden="true" /> : null}{confirmLabel}</button>
      </div>
    </dialog>
  );
}
