import { Link, useOutletContext } from "react-router-dom";
import { CATEGORIES, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import EventList from "../components/EventList.tsx";

export default function Home() {
  const city = useOutletContext<string>();
  const { data, error } = useApi<{ events: EventSummary[] }>(`/events?city=${encodeURIComponent(city)}`);
  return (
    <>
      <div className="hero">
        <div className="shell hero-row">
          <div className="hero-text">
            <h1>Pick the seat, not just the ticket.</h1>
            <p>Walk the ground in 3D, see the view from your seat, then book it.</p>
          </div>
        </div>
      </div>
      <div className="section shell">
        <div className="cat-cards">
          {CATEGORIES.map((c) =>
            c.soon ? <div key={c.id} className="cat-card soon"><b>{c.label}</b>Coming soon</div>
              : <Link key={c.id} className="cat-card" to={`/events?category=${c.id}`}><b>{c.label}</b>Book seats</Link>)}
        </div>
      </div>
      <div className="section shell">
        <div className="section-head"><h2>Coming up</h2><p><Link to="/events">See all</Link></p></div>
        {error ? <p className="error">{error}</p> : <EventList events={data?.events} />}
      </div>
    </>
  );
}
