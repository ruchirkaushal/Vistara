import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { rupees, type EventSummary } from "@vistara/shared";
import { Skeleton } from "./States.tsx";
import { stillFor, coverFor } from "./venueStill.ts";

const SPORT: Record<string, string> = { football: "Football", cricket: "Cricket", motorsport: "F4 racing", concert: "Concert" };

export function EventCard({ e, next }: { e: EventSummary; next?: boolean }) {
  const still = stillFor(e.category);
  return (
    <Link className={"evcard" + (next ? " next" : "")} to={`/events/${e.id}`}>
      <img className="evcard-img" src={coverFor(e.title, e.category)} alt="" loading="lazy" width="430" height="285" />
      <span className="evcard-body">
        <span className="evcard-sport">{SPORT[e.category] ?? e.category}{e.competition ? ` · ${e.competition}` : ""}</span>
        <span className="evcard-title">{e.title}</span>
        <span className="evcard-meta">{e.when}</span>
        <span className="evcard-meta">{e.venue}, {e.city}</span>
        <span className="evcard-foot">
          <span className="evcard-price">{e.onSale ? <>from <b>{rupees(e.fromPrice)}</b></> : "Not on sale"}</span>
          <span className="evcard-go">View details <span aria-hidden="true">→</span></span>
        </span>
      </span>
    </Link>
  );
}

export function EventListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="evgrid" aria-busy="true">
      <span className="sr-only" role="status">Loading events…</span>
      {Array.from({ length: count }, (_, i) => (
        <div className="evcard skeleton" key={i}><span className="skel evcard-img" /><span className="evcard-body"><Skeleton lines={3} label="Loading event" /></span></div>
      ))}
    </div>
  );
}

// events undefined = still loading. `empty` is what to show when the list is empty.
export default function EventList({ events, empty }: { events?: EventSummary[]; empty?: ReactNode }) {
  if (!events) return <EventListSkeleton />;
  if (!events.length) return <>{empty ?? <p className="hint">No events match.</p>}</>;
  return <div className="evgrid">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>;
}
