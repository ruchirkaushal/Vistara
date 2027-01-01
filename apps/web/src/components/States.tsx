import type { ReactNode } from "react";

export function Skeleton({ lines = 3, height = 18, label = "Loading" }: { lines?: number; height?: number; label?: string }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: lines }, (_, i) => <span key={i} className="skel" style={{ height, width: i === lines - 1 ? "60%" : "100%", marginBottom: 12 }} />)}
    </div>
  );
}

// What is missing, why, and one thing to do about it.
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="state"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}

export function ErrorState({ title = "Something went wrong", children, onRetry }: { title?: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div className="state" role="alert">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {onRetry && <button type="button" className="btn btn-dark" onClick={onRetry}>Try again</button>}
    </div>
  );
}
