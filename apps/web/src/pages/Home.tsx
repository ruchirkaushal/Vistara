import { Link, useOutletContext } from "react-router-dom";
import { CATEGORIES, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import { EventCard, EventListSkeleton } from "../components/EventList.tsx";
import { ErrorState, EmptyState } from "../components/States.tsx";
import { STILLS, stillFor, coverFor } from "../components/venueStill.ts";

const TILE_IMG: Record<string, string> = { football: STILLS.football.cover, cricket: STILLS.cricket.cover, motorsport: STILLS.motorsport.cover };
const TILE_TEXT: Record<string, string> = { football: "Mumbai Football Arena", cricket: "Narendra Modi Stadium", motorsport: "Buddh International Circuit" };

export default function Home() {
  const city = useOutletContext<string>();
  const { data, error, reload } = useApi<{ events: EventSummary[] }>(`/events?city=${encodeURIComponent(city)}`);
  const events = data?.events;
  const next = events?.[0];
  const still = stillFor(next?.category ?? "football");
  return (
    <>
      <section className="home-hero" aria-labelledby="home-h1">
        <div className="shell home-hero-row">
          <div className="home-hero-text">
            <h1 id="home-h1">Pick the seat, not just the ticket.</h1>
            <p>See the view from your exact seat in 3D, pay, and get tickets on your phone.</p>
            <Link className="btn btn-gold" to="/events">See events</Link>
          </div>
          <figure className="home-hero-still">
            <img src={next ? coverFor(next.title, next.category) : still.cover} alt={next ? next.title : still.place} width="860" height="570" />
            <figcaption>{next ? next.venue : "Live sport across India"}</figcaption>
          </figure>
        </div>
      </section>

      <section className="section shell" aria-labelledby="next-h">
        <div className="section-head"><h2 id="next-h">Next event</h2></div>
        {error ? <ErrorState title="We could not load events" onRetry={reload}>{error}</ErrorState>
          : !events ? <EventListSkeleton count={1} />
          : !next ? <EmptyState title={`No events in ${city} yet`} action={<Link className="btn btn-dark" to="/events">See events in all cities</Link>}>Try another city from the menu at the top.</EmptyState>
          : <div className="evgrid one"><EventCard e={next} next /></div>}
      </section>

      <section className="section shell" aria-labelledby="sports-h">
        <div className="section-head"><h2 id="sports-h">Choose a sport</h2></div>
        <ul className="sport-tiles">
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              {c.soon
                ? <div className="sport-tile soon" aria-disabled="true"><span className="sport-name">{c.label}</span><span className="sport-sub">Coming soon</span></div>
                : <Link className="sport-tile" to={`/events?category=${c.id}`} style={{ backgroundImage: `linear-gradient(180deg, rgba(6,23,15,.05) 30%, rgba(6,23,15,.9)), url(${TILE_IMG[c.id]})` }}>
                  <span className="sport-name">{c.label}</span><span className="sport-sub">{TILE_TEXT[c.id]}</span>
                </Link>}
            </li>
          ))}
        </ul>
      </section>

      {events && events.length > 1 && (
        <section className="section shell" aria-labelledby="more-h">
          <div className="section-head"><h2 id="more-h">More events</h2><p><Link to="/events">See all events</Link></p></div>
          <div className="evgrid">{events.slice(1, 4).map((e) => <EventCard key={e.id} e={e} />)}</div>
        </section>
      )}

      <section className="section shell" aria-labelledby="how-h">
        <div className="section-head"><h2 id="how-h">How it works</h2></div>
        <ol className="how">
          <li><b>1</b><span><strong>Choose a seat in 3D</strong>Walk the ground and see the view before you book.</span></li>
          <li><b>2</b><span><strong>Pay</strong>Your seats are held while you pay by card.</span></li>
          <li><b>3</b><span><strong>Get tickets on your phone</strong>QR tickets arrive on screen and by email.</span></li>
        </ol>
      </section>
    </>
  );
}
