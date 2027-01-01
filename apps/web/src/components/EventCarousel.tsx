import { useEffect, useState } from "react";
import type { EventSummary } from "@vistara/shared";
import { EventCard } from "./EventList.tsx";

function perView(max: number): number {
  if (typeof window === "undefined") return max;
  if (window.matchMedia("(min-width: 900px)").matches) return max;
  if (window.matchMedia("(min-width: 600px)").matches) return Math.min(2, max);
  return 1;
}

/** Netflix-style row: one page at a time, no Previous on page 1, Next on the last page returns to page 1. */
export default function EventCarousel({ events, max = 3, label = "More events" }: { events: EventSummary[]; max?: number; label?: string }) {
  const [size, setSize] = useState(() => perView(max));
  const [pos, setPos] = useState(0);
  const [snap, setSnap] = useState(false);
  useEffect(() => {
    const on = () => { setSize(perView(max)); setSnap(true); setPos(0); };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [max]);
  const pages: EventSummary[][] = [];
  for (let i = 0; i < events.length; i += size) pages.push(events.slice(i, i + size));
  const n = pages.length;
  const last = n - 1;
  const multi = n > 1;
  const page = pos % n;
  // after sliding onto the copy of page 1 that sits after the last page, jump back to the real page 1 without animating
  const settle = () => { if (pos === n) { setSnap(true); setPos(0); } };
  useEffect(() => { if (snap) { const t = requestAnimationFrame(() => setSnap(false)); return () => cancelAnimationFrame(t); } }, [snap]);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const next = () => {
    if (pos === n) return;
    if (page === last) { if (reduce) { setSnap(true); setPos(0); } else setPos(n); } else setPos(pos + 1);
  };
  return (
    <div className="ecar" role="group" aria-roledescription="carousel" aria-label={label}>
      {multi && page > 0 && (
        <button type="button" className="ecar-btn prev" aria-label="Previous events" onClick={() => setPos(page - 1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" /></svg>
        </button>
      )}
      <div className="ecar-view">
        <div className="ecar-track" onTransitionEnd={settle} style={{ transform: `translateX(calc(${-pos * 100}% - ${pos} * 16px))`, transition: snap ? "none" : undefined }}>
          {(multi ? [...pages, pages[0]] : pages).map((p, i) => (
            <div key={i} className="ecar-page" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }} aria-hidden={i !== pos} inert={i !== pos}>
              {p.map((e) => <EventCard key={e.id} e={e} />)}
            </div>
          ))}
        </div>
      </div>
      {multi && (
        <button type="button" className="ecar-btn next" aria-label={page === last ? "Back to first events" : "Next events"} onClick={next}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" /></svg>
        </button>
      )}
    </div>
  );
}
