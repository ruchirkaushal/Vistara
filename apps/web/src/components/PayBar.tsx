import type { ReactNode } from "react";

// Fixed bar with the running total and the one button that moves on. Sits inside full screen too when rendered there.
export default function PayBar({ count, total, label, busy, disabled, onClick, className = "", children }: {
  count: number; total: string; label: string; busy?: boolean; disabled?: boolean; onClick: () => void; className?: string; children?: ReactNode;
}) {
  return (
    <div className={"paybar " + className} role="region" aria-label="Your seats and total">
      <div className="sum" aria-live="polite">
        {count} {count === 1 ? "seat" : "seats"}
        <b>{total}</b>
        {children}
      </div>
      <button type="button" className="btn btn-gold" disabled={disabled || busy} onClick={onClick}>{busy ? <span className="spin" aria-hidden="true" /> : null}{label}</button>
    </div>
  );
}
