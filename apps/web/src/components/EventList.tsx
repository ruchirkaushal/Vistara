import { Link } from "react-router-dom";
import { rupees, type EventSummary } from "@vistara/shared";

export default function EventList({ events }: { events?: EventSummary[] }) {
  if (!events) return <p>Loading events…</p>;
  if (!events.length) return <p>No events match. Try another city or search.</p>;
  return (
    <div className="fixtures">
      {events.map((e) => (
        <div className="fixture" key={e.id}>
          <div className="fixture-info">
            <h3>{e.title}</h3>
            <p>{e.competition}{e.subtitle ? ` · ${e.subtitle}` : ""}</p>
            <p>{e.when} · {e.venue}, {e.city}</p>
          </div>
          <div className="fixture-buy">
            <span>from <b>{rupees(e.fromPrice)}</b></span>
            <Link className="btn btn-gold btn-small" to={`/events/${e.id}`}>Book tickets</Link>
          </div>
        </div>
      ))}
    </div>
  );
}
